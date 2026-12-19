# Drive — Guía de velocidad e interacción

Complementa [drive.md](./drive.md) (privacidad, OAuth, go-live) y [DRIVE-GO-LIVE.md](./DRIVE-GO-LIVE.md). Este documento describe **cómo funciona hoy el flujo de tokens y las llamadas a Google**, dónde se pierde tiempo percibido, y un **plan priorizado de mejoras solo en la app** sin relajar el modelo `drive.file` ni la verificación en operaciones sensibles.

---

## 1. Modelo de tokens (resumen)

| Concepto | Dónde | Comportamiento actual |
| --- | --- | --- |
| **Refresh token** | `drive_accounts.secret` (Supabase) | Cifrado AES-256-GCM en servidor (`seal` / `unseal` en `frontend/lib/drive/server.ts`), AAD `owner_id:google_id` |
| **Access token** | Solo en memoria durante el request | **No hay caché**: cada acción que necesita Google llama `access()` → `grant_type=refresh_token` contra `oauth2.googleapis.com/token` |
| **Scope** | OAuth | `https://www.googleapis.com/auth/drive.file` únicamente |
| **Superficie HTTP** | `POST` / `GET` `frontend/app/api/drive/route.ts` | Una ruta; acciones en JSON (`list`, `resolve`, `upload`, `chunk`, …) |
| **Índice de archivos** | `drive_entries` (Supabase) | **No** hay sync completo con Drive; solo entradas creadas por upload, carpeta, import o Picker |
| **Cliente UI** | `TeamDrive.tsx`, `DriveLinks.tsx`, `DashboardDriveFoldersCard.tsx` | Caché en memoria + `sessionStorage` (overview 5 min); `fetch` con `no-store` |

**Implicación:** muchas operaciones de “solo leer el índice” igual pagan **refresh + verificación en Google** antes de consultar la base.

---

## 2. Mapa de archivos clave

| Área | Ruta |
| --- | --- |
| OAuth, cifrado, `google()`, `privateItem` | `frontend/lib/drive/server.ts` |
| Acciones, `directory()`, permisos por espacio | `frontend/app/api/drive/route.ts` |
| Picker (navegador del titular) | `frontend/lib/drive/picker.ts` |
| Explorador principal | `frontend/components/team/TeamDrive.tsx` |
| Vínculos en tareas | `frontend/components/team/DriveLinks.tsx` |
| Tarjeta dashboard | `frontend/components/dashboard/DashboardDriveFoldersCard.tsx` |
| Tipos / chunks 2 MiB | `frontend/lib/teamDrive.ts` |
| Migraciones | `supabase/migrations/20261216190000_drive_spaces.sql`, `20261216200000_task_drive_refs.sql` |

---

## 3. Flujo típico y cuellos de botella

### 3.1 Abrir carpeta (`TeamDrive.open`)

1. (Opcional) Mostrar `DRIVE_LIST_CACHE` stale-while-revalidate.
2. Por cada página (200 ítems): `POST` `action: "list"` hasta agotar.
3. En servidor, por cada `list`:
   - `session()` + permisos del espacio
   - `access()` → **refresh token**
   - `privateItem` sobre raíz de equipo y raíz del espacio
   - `directory(parentId)` → cadena de `files.get` por cada carpeta ancestro
   - Lectura de `drive_entries` en Supabase (rápida)

**Problema:** el listado es DB-only, pero el costo de Google es **O(profundidad de carpeta + 1 refresh por página)**.

### 3.2 Resolver rutas en tareas (`DriveLinks`)

- Un `POST` `resolve` **por espacio**, en serie.
- Cada `resolve` repite refresh + `privateItem` aunque el path se arme solo con la DB.

### 3.3 Vista previa / descarga

- `download` proxy completo por el servidor (sin `thumbnailLink` ni range liviano).
- Imágenes/PDF/video: blob en cliente vía URL temporal.

### 3.4 Picker

- Primera apertura: cargar `api.js`, `access()`, abrir diálogo.

### 3.5 Caché cliente

- `DRIVE_LIST_CACHE` / `DRIVE_OVERVIEW_CACHE` no se invalidan de forma sistemática tras `upload`, `move`, `folder`, `import` → riesgo de datos viejos o recargas “a ciegas” con `bypassCache`.

### 3.6 Rate limits

- Google **429** → mensaje amigable en `request()`.
- `/api/drive` **no** usa `checkRateLimit` interno (a diferencia de login u otros endpoints).

---

## 4. Principios para mejorar sin romper privacidad

1. **Mantener verificación fuerte** en: `download`, `upload`, `chunk`, `move`, `import`, y la primera vez que un usuario entra a un espacio en la sesión.
2. **Relajar o cachear verificación** en lecturas de índice (`list`, `resolve`) solo cuando el espacio ya fue validado recientemente para ese usuario.
3. **Reducir llamadas a `oauth2.googleapis.com`** cacheando access tokens por cuenta con margen de ~60 s antes del expiry.
4. **Paralelizar** lo que hoy es serial (páginas de list, resolves por espacio) con límites de concurrencia.
5. **No duplicar fuente de verdad**: el catálogo sigue siendo `drive_entries`; Drive API solo para permisos, mutaciones y metadatos puntuales.

---

## 5. Plan de mejoras priorizado

### Fase A — Alto impacto, bajo riesgo

| # | Mejora | Archivos | Notas |
| --- | --- | --- | --- |
| A1 | **Caché de access token** en `access(account)` | `server.ts` | `Map<accountId, { token, expiresAt }>`; invalidar en `disconnect` |
| A2 | **Invalidar `DRIVE_LIST_CACHE`** al mutar | `TeamDrive.tsx` | Borrar claves del `parentId` afectado o `clear` por `spaceId` |
| A3 | **`Promise.all` en `DriveLinks`** por espacio | `DriveLinks.tsx` | Techo de concurrencia (p. ej. 3) si hay muchos espacios |
| A4 | **Prefetch compartido de `overview`** | `TeamDrive.tsx`, `DashboardDriveFoldersCard.tsx` | Módulo `warmDriveOverview(flavor)` con dedupe de in-flight |

### Fase B — Menos round-trips a Drive v3 en lecturas

| # | Mejora | Archivos | Notas |
| --- | --- | --- | --- |
| B1 | **TTL de “espacio verificado”** por `(userId, spaceId)` en servidor | `route.ts` | Saltar `directory()` en `list`/`resolve` si validó en los últimos N minutos; siempre verificar en `download` |
| B2 | **Paralelizar páginas de `list`** tras la primera | `TeamDrive.tsx` | Solo si el API devuelve `hasMore` / total; cap de páginas en vuelo |
| B3 | **Paralelizar `files.get` en `directory()`** | `route.ts` | Concurrencia 3–5 o batch HTTP de Google |

### Fase C — UX percibida (thumbnails y Picker)

| # | Mejora | Archivos | Notas |
| --- | --- | --- | --- |
| C1 | **Thumbnails** sin download completo | `route.ts`, `TeamDrive.tsx` | Guardar `thumbnailLink` en upload/import; acción `thumb` o campo en `list`; `<img loading="lazy">` |
| C2 | **Precarga del Picker** al montar Archivos / pestaña Conexiones | `TeamDrive.tsx`, `picker.ts` | `import()` + `gapi.load` sin abrir UI |
| C3 | **Upload**: cola con progreso por archivo; no un solo `busy` global | `TeamDrive.tsx` | Chunks secuenciales por archivo está bien; archivos en paralelo con límite |

### Fase D — Operación y límites

| # | Mejora | Archivos | Notas |
| --- | --- | --- | --- |
| D1 | **Un RPC** de uso para todas las cuentas del overview | migración SQL + `route.ts` | Hoy N × `drive_usage` |
| D2 | **Rate limit** en `POST /api/drive` por usuario | `route.ts`, `rateLimit.ts` | Protege cuota Google ante abuso interno |
| D3 | **Métricas** (duración por acción, conteo refresh) | logs estructurados o Vercel | Baseline antes/después de A1–B2 |

---

## 6. Checklist de prueba manual (regresión)

Ejecutar con **dos usuarios** en flavors distintos y un **espacio privado** del titular:

- [ ] Conectar / desconectar cuenta; reconexión tras cambio de `DRIVE_ENCRYPTION_KEY` (debe fallar seal hasta reconectar).
- [ ] Listar carpeta raíz y subcarpeta profunda (≥ 4 niveles): tiempos aceptables y sin 403 cruzado entre equipos.
- [ ] Subir archivo → aparece sin recargar manual; caché de list no muestra carpeta vacía.
- [ ] Mover entre carpetas → listas origen/destino coherentes.
- [ ] Vincular en tarea → `DriveLinks` muestra rutas; usuario sin permiso no descarga.
- [ ] Descarga / preview: sigue bloqueando si se revocó acceso en Permisos de Companion.
- [ ] Picker: elegir carpeta en raíz de equipos solo como titular.
- [ ] Simular 429 (entorno de prueba con muchas carpetas): mensaje claro, sin estado corrupto.

---

## 7. Qué **no** hace esta guía

- No cambia el alcance OAuth ni pide `drive.readonly` completo.
- No sincroniza cambios hechos fuera de Companion en Drive (sigue sin indexar archivos ajenos al flujo de la app).
- No sustituye [drive.md](./drive.md) en go-live ni permisos de Google Cloud.

---

## 8. Referencias Google

- [Permisos `drive.file`](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- [OAuth web y expiración de refresh en Testing](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Campos `thumbnailLink` en files](https://developers.google.com/workspace/drive/api/reference/rest/v3/files)
- [Google Picker](https://developers.google.com/workspace/drive/picker/guides/overview)

---

## 9. Seguimiento sugerido en el repo

Al implementar cada fase, actualizar este doc con:

- Fecha y PR/commits.
- Tiempos medidos (abrir carpeta 200 ítems, resolve 3 espacios, primera apertura Picker).
- Decisiones de TTL de verificación (valor de N minutos) acordadas con el equipo.