# Google Drive — Go-live definitivo en Companion

Checklist para dejar **Drive operativo en producción** (`companion-gest-two.vercel.app`) para el equipo. El código (`/api/drive`, `TeamDrive`, vínculos en tareas/planificador) ya está en el repo; las migraciones `drive_spaces` y `task_drive_refs` figuran aplicadas en el proyecto Supabase de producción (ver [SUPABASE-MIGRATIONS-STATUS.md](./SUPABASE-MIGRATIONS-STATUS.md)).

**Bloqueo actual (dic. 2026):** en Vercel **no** están las variables `DRIVE_*`. Sin ellas, Equipo → Archivos responde *Falta completar la configuración de Google Drive en el servidor.*

Guía de arquitectura y uso diario: [drive.md](./drive.md).

---

## Carpeta raíz acordada (titular)

| Campo | Valor |
| --- | --- |
| Cuenta titular | `pontornoian@gmail.com` (Ian Franco) |
| Nombre en Drive | `companion` |
| **ID de carpeta** (`DRIVE_TEAM_ROOT_ID`) | `1wyL3qoxk8HhYfXG6MkusYHECelQBgoXG` |
| URL | https://drive.google.com/drive/folders/1wyL3qoxk8HhYfXG6MkusYHECelQBgoXG |

Companion **no** usa el contenido previo de esa carpeta como índice: al **Vincular raíz de equipos**, crea dentro subcarpetas etiquetadas para **Fanger** y **Palo Alto** (App Properties `companion=team_fanger` / `team_palo-alto`). La carpeta puede estar vacía antes del primer provisionado.

---

## Requisito de seguridad (obligatorio antes de vincular)

El servidor llama a `privateItem` antes de cada operación sobre la raíz. **Solo acepta** carpetas donde:

- El titular OAuth es **owner** (`ownedByMe`).
- Hay **exactamente un** permiso en la API: el **owner** (sin lectores, grupos ni “cualquiera con el enlace”).

Estado verificado el 18-dic-2026: la carpeta `companion` tenía permiso **`anyoneWithLink` → writer**. Con eso, Companion **bloquea** el provisionado con *“Acceso detenido. La carpeta y sus archivos deben ser privados…”*.

### Qué hacer en Google Drive (titular)

1. Abrí la carpeta `companion` → **Compartir** (o **Administrar acceso**).
2. **Eliminá** “Cualquier persona con el enlace” (o cualquier usuario/grupo que no sea el owner).
3. Dejá **solo** `pontornoian@gmail.com` como propietario (sin herencia rara desde la carpeta padre en Drive compartido; si falla, mové `companion` a **Mi unidad** del titular).
4. Opcional pero recomendado: carpeta padre también solo del titular.

Volvé a intentar **Vincular raíz de equipos** solo después de esto.

---

## Variables en Vercel (proyecto `companion-gest`)

Mismas claves en **Production** y **Preview**. `NEXT_PUBLIC_APP_URL` debe ser exactamente `https://companion-gest-two.vercel.app` (sin `/` final) en producción.

| Variable | Tipo | Notas |
| --- | --- | --- |
| `DRIVE_TEAM_ROOT_ID` | plain | `1wyL3qoxk8HhYfXG6MkusYHECelQBgoXG` |
| `DRIVE_CLIENT_ID` | encrypted/sensitive | Cliente OAuth **Aplicación web** del proyecto Google exclusivo para Companion |
| `DRIVE_CLIENT_SECRET` | sensitive | Solo servidor |
| `DRIVE_PICKER_API_KEY` | encrypted | Restringida a Picker API + orígenes del dominio |
| `DRIVE_ENCRYPTION_KEY` | sensitive | 32 bytes aleatorios en Base64 (`openssl rand -base64 32`). **Conservar copia**; rotar obliga a reconectar cuentas |
| `NEXT_PUBLIC_APP_URL` | ya existe | Debe coincidir con redirect OAuth |
| `SUPABASE_SERVICE_ROLE_KEY` | ya existe | Drive usa tablas solo `service_role` |

Ya presentes en Vercel (no Drive): Meta, Resend, Supabase público, etc.

### Google Cloud (resumen)

Seguir [drive.md](./drive.md) § Preparar el despliegue:

- Proyecto GCP **solo** para Companion Drive.
- APIs: **Drive** + **Picker**.
- Scope único: `https://www.googleapis.com/auth/drive.file`.
- Redirect: `https://companion-gest-two.vercel.app/api/drive` (y `http://localhost:3000/api/drive` para local).
- OAuth en **Producción** (no solo Testing) para evitar refresh cada 7 días.

Tras cargar variables → **Redeploy** de producción.

---

## Secuencia de primera vinculación (una vez configurado Vercel)

1. Ingresá a Companion como titular con membresía en **Fanger y Palo Alto** (`user_flavors` en ambos).
2. **Equipo** → abrir **Archivos** (o `?drive=1`).
3. Pestaña **Conexiones** → **Conectar Google Drive** → cuenta `pontornoian@gmail.com`.
4. **Vincular raíz de equipos** → en Picker elegí **exactamente** la carpeta `companion` (ID anterior).
5. Confirmá: se crean espacios gestionados **Fanger** y **Palo Alto**; cada flavor ve solo el suyo.
6. **Permisos** del espacio: empezá en *Solo titular* o *Miembros elegidos*; ampliá a *Todo el equipo* cuando el piloto esté validado.
7. Prueba con dos usuarios (un flavor cada uno): subida inocua, visibilidad, vínculo en una **tarea** (Drive → Vincular).

---

## Verificación rápida

| Prueba | Esperado |
| --- | --- |
| `POST /api/drive` action `overview` sin sesión | 403/401, no 503 |
| Con sesión, sin `DRIVE_CLIENT_ID` etc. | 503 configuración |
| Con env completo, overview | `managed: true` si titular en 2 flavors |
| Provision tras quitar enlace público | 200, espacios creados en DB |
| Tarea con `drive_refs` | Persiste en `tasks.drive_refs` |

Script local de modelo de permisos: `frontend/scripts/drive-privacy-test.mjs`.

---

## Relación con el roadmap de producto

Drive definitivo es **prerrequisito operativo** antes del módulo Inteligencia (referencias creativas pueden usar espacios Drive existentes). Ver [CONTRATO-PRODUCTO-INTELIGENCIA-Y-OPERACIONES.md](./CONTRATO-PRODUCTO-INTELIGENCIA-Y-OPERACIONES.md) §11.

---

## Qué no es este go-live

- No migra carpetas históricas del estudio automáticamente a la raíz Companion (usá **Importar copia** o espacios privados por cuenta).
- No sustituye `chat-media-private` para imágenes de chat.
- No requiere plugins de Cursor ni APIs de pago.

*Si la raíz cambia de carpeta en Drive, actualizá `DRIVE_TEAM_ROOT_ID` en Vercel y volvé a provisionar solo tras vaciar espacios `managed` en DB (operación manual; consultar al dev).*