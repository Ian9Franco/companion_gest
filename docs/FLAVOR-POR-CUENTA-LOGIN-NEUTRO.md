# Flavor por cuenta y login neutro (sin dominios)

**Estado:** planificado (18 dic 2025) — **no implementado** en `main` al redactar este doc.

**Objetivo:** distribuir Companion a otras agencias desde **una sola URL** (`companion-gest.vercel.app`) sin que nadie tenga que elegir flavor en el login ni pueda “colarse” en otra agencia borrando caché. **Sin comprar dominios** por agencia.

**Compromiso aceptado:** el login muestra marca **Companion neutra** hasta que la sesión resuelve la agencia (logo/tema del flavor aparece adentro de la app).

---

## Decisión de producto (resumen)

| Hoy | Objetivo |
| --- | --- |
| El flavor se elige en pantalla y queda en `localStorage` (`companion_selected_flavor_v1`) y cookie `companion_flavor` | El flavor lo fija **la cuenta** en Supabase |
| Login con logo del flavor elegido + botón *Cambiar flavor* | **Login neutro** (Companion), sin selector ni cambio |
| `loginWithEmail` usa `selectedFlavorId ?? readCachedFlavor()` | Tras auth, usar `active_flavor_id` / `flavor_id` + `user_flavors` |
| Cerrar sesión mantiene flavor en navegador | Logout → login neutro; próximo ingreso vuelve a resolver por cuenta |
| Selector solo en login | Selector **solo dentro de la app** si `user_flavors` tiene más de una fila (`switch_active_flavor`) |
| Registro atado al flavor del login | Alta con **link parametrizado** `?alta=<flavor>` en la misma URL |

---

## Comportamiento actual en código (referencia)

- **Selector de flavor:** `frontend/components/auth/LoginGate.tsx` — bloque `if (!selectedFlavorId)` con *¿Con qué flavor vas a ingresar?*; formulario de login usa `activeFlavor` y `clearFlavor` (*Cambiar flavor*).
- **Caché navegador:** `readCachedFlavor` / `writeCachedFlavor` / `clearCachedFlavor` en `frontend/lib/store.tsx` (`FLAVOR_STORAGE_KEY`, `FLAVOR_COOKIE_NAME`).
- **Hidratación:** `useEffect` inicial lee caché y setea `selectedFlavorId` antes del login.
- **Login:** `loginWithEmail` → `desiredFlavor = selectedFlavorId ?? readCachedFlavor() ?? ENV_CONFIG.activeFlavor` → `ensureOwnProfile` + `switch_active_flavor(target_flavor: desiredFlavor)`.
- **Sesión existente:** `boot("full")` prioriza `readCachedFlavor()` sobre el perfil; si el switch falla, hace fallback a `active_flavor_id || flavor_id`. Ya carga `user_flavors` en `allowedFlavorIds` pero **no hay UI** que use `switchAgency` fuera del store.
- **Logout:** `logout()` no llama `clearFlavor()` — la caché de flavor **sigue** tras cerrar sesión.
- **Registro:** `registerMember` usa `selectedFlavorId ?? ENV_CONFIG.activeFlavor`; no existe `?alta=` todavía.

**Backend listo:** migración `20261213230000_multi_agency_isolation.sql` — `profiles.active_flavor_id`, `user_flavors`, RPC `switch_active_flavor`, `current_user_flavor()` para RLS.

---

## Especificación funcional (6 puntos)

### 1. Login neutro

- Eliminar el paso `!selectedFlavorId` del flujo **cuando Supabase está configurado** (producción).
- Mostrar `CompanionLogo`, copy genérico (“Ingresá con tu cuenta de Companion Gest”), formulario email/contraseña (y registro si aplica).
- Mantener modo mock/local sin Supabase como está (un solo flavor de demo) si hace falta para desarrollo.

### 2. Sin *Cambiar flavor* en login

- Quitar botón `clearFlavor` del header del formulario de login en `LoginGate.tsx`.
- No ofrecer cambio de agencia en rutas públicas (`/cuenta-pendiente`, etc.) salvo que el producto lo pida explícitamente.

### 3. Flavor resuelto por cuenta (post-login y refresh)

Orden de resolución **autoritativo** (ignorar caché del navegador como fuente de verdad):

1. Tras `signIn` / `setSession` exitoso, leer perfil: `coalesce(active_flavor_id, flavor_id)`.
2. Validar membresía en `user_flavors` para ese flavor.
3. Si el perfil tiene `active_flavor_id` válido en `user_flavors`, usarlo; si no, usar `flavor_id` “home”.
4. Opcional defensivo: `switch_active_flavor` solo cuando el usuario **elige** otra agencia en el selector interno — no para “adivinar” desde caché.
5. **Sincronizar caché como espejo:** después de resolver en servidor, `writeCachedFlavor(activeFlavorId)` para SWR/tokens CSS, pero **nunca** login contra un flavor que no devolvió la cuenta.

Cambiar `boot("full")` para que **no** haga `desiredFlavor = readCachedFlavor() ?? …` como primer paso; en su lugar:

```text
activeFlavorId = profile.active_flavor_id || profile.flavor_id
(validar user_flavors)
si activeFlavorId no está en membresías → error controlado / signOut
writeCachedFlavor(activeFlavorId)
```

Si en el futuro se usa caché solo como optimización UI antes de que llegue el perfil, debe poder **sobreescribirse** en cuanto llegue Supabase.

### 4. Cierre de sesión limpio

En `logout()` (y flujos que hagan `signOut` completo):

- `clearCachedFlavor()` y `setSelectedFlavorId(null)` (equivalente a `clearFlavor()` sin volver a mostrar selector en login con Supabase).
- Mantener limpieza de workspace existente (`clearAuthenticatedWorkspace`).

### 5. Selector solo adentro (multi-agencia)

- Exponer UI cuando `allowedFlavorIds.length > 1` (ya se popula en `boot`).
- Acción: `switchAgency(flavorId)` → RPC `switch_active_flavor` → `selectFlavor` + `flavorEpoch` (ya implementado en store).
- Ubicación sugerida: menú del avatar / ajustes de perfil (no sidebar principal para no confundir con “cambiar cliente”).
- Ocultar por completo si `length <= 1`.

### 6. Alta por link (`?alta=`)

- Leer en cliente (y opcionalmente persistir en `sessionStorage` solo para el flujo de registro): `?alta=fanger` | `palo-alto` | `companion` (validar contra `FLAVORS` / tabla `flavors`).
- **Registro:** `registerMember` y rutas/API de signup deben enviar ese `flavor_id` a la solicitud (`profiles.flavor_id`, invitaciones, `agency_profile_invitations`, etc.) sin pantalla de elección.
- **Login:** ignorar `?alta=` (solo registro); evitar que quede en cookie.
- Documentar links por agencia para admins (ej. compartir en onboarding interno).

---

## Archivos probables a tocar

| Área | Archivos |
| --- | --- |
| UI login | `frontend/components/auth/LoginGate.tsx` |
| Estado / auth | `frontend/lib/store.tsx` (`loginWithEmail`, `boot`, `logout`, `registerMember`, hidratación) |
| Selector in-app | Nuevo componente pequeño o extensión del menú de usuario en `frontend/components/layout/` |
| Registro / URL | `LoginGate` (modo register), posible helper `lib/flavorFromAltaParam.ts` |
| Docs producto | `docs/FLAVORS-TEMAS-Y-ESCALABILIDAD.md`, `README.md` (flujo de onboarding) |
| Tests | `db/tests/*` si cambia contrato; Vitest si se extrae resolver de flavor |

**No tocar** sin necesidad: políticas RLS, `switch_active_flavor` en SQL (salvo bug).

---

## Casos borde y reglas

- **Cuenta aprobada en Fanger, intenta entrar “como” Palo Alto vía caché vieja:** con flavor por cuenta, debe entrar a su agencia home o `active_flavor_id`, no fallar por flavor cacheado incorrecto.
- **Solicitud de acceso a otra agencia (`flavor_access_requests`):** mantener flujo actual desde login cuando la cuenta no tiene membresía; el mensaje ya no debe depender de “elegiste mal el flavor en el selector”.
- **`ensureOwnProfile`:** revisar que no **cree** perfil con `desiredFlavor` del navegador en login neutro; el flavor de alta debe venir de invitación, `?alta=` o fila existente.
- **Dos pestañas, misma cuenta:** sigue compartiendo `active_flavor_id` en DB (`docs/AUDITORIA-ROADMAP.md`); el selector in-app cambia para ambas al refrescar — fuera de alcance de este plan.
- **PWA / Service Worker:** no cachear respuestas de login que mezclen flavors; la cookie `companion_flavor` puede quedar como hint visual post-auth.
- **ENV `NEXT_PUBLIC_*` flavor:** solo fallback de desarrollo; producción multi-agencia no debe depender de un solo flavor en build.

---

## Criterios de aceptación (QA manual)

1. Usuario nuevo en navegador incógnito: abre la URL → **no** ve selector de flavor → login Companion neutro.
2. Tras login cuenta de Fanger → entra a Fanger aunque `localStorage` tenga `palo-alto` manipulado manualmente.
3. Logout → pantalla login neutra; `localStorage` sin flavor persistente (o ignorado en login).
4. Cuenta con 2+ `user_flavors` → ve selector **solo** dentro de la app; cambio llama RPC y recarga workspace sin mezclar datos.
5. Cuenta con 1 membresía → **no** ve selector de agencia.
6. `https://companion-gest.vercel.app/?alta=fanger` → registro asocia solicitud a Fanger sin elegir flavor.
7. Sin dominios extra ni subdominios por agencia.

---

## Orden de implementación sugerido

1. Resolver flavor en `boot` + `loginWithEmail` desde perfil/membresías (backend ya listo).
2. Login neutro + quitar selector y *Cambiar flavor* (Supabase path).
3. Logout limpia caché de flavor.
4. UI `switchAgency` para `allowedFlavorIds.length > 1`.
5. Parámetro `?alta=` en registro.
6. Actualizar docs de onboarding y checklist de despliegue.

---

## Prompt listo para otro agente

> Implementá el plan en `docs/FLAVOR-POR-CUENTA-LOGIN-NEUTRO.md`: login neutro sin selector de flavor, flavor autoritativo desde `profiles` + `user_flavors` ignorando caché del navegador en auth, logout sin flavor en caché, selector in-app solo multi-agencia vía `switch_active_flavor`, registro con `?alta=<flavor>`. No compres dominios. Seguí convenciones de `frontend/lib/store.tsx` y `LoginGate.tsx`. Entregá diff mínimo y probá los 7 criterios de aceptación del doc.