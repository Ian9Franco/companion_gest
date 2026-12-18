# Meta Ads — Compliance, Aislamiento de Tokens y Blindaje Anti-Ban

Documentación formal de arquitectura, seguridad de credenciales, cumplimiento de políticas de Meta y protección anti-spam/anti-ban en `companion_gest`.

> **Regla estricta de permisos:** toda la integración con Meta Graph API es **exclusivamente de solo lectura (`ads_read`)**. Nunca se solicita `ads_management`, nunca se mutan campañas/conjuntos/anuncios ni se crean o pausan objetos en Meta.

---

## 1. Arquitectura de Tokens y Aislamiento por Flavor

### Regla de oro por agencia / freelancer
Cada agencia o freelancer independiente (`flavor`) debe operar con **aislamiento total**:
1. **Su propio Business Portfolio** en Meta Business Manager.
2. **Su propia Meta App** registrada bajo ese mismo Business Portfolio (según `https://developers.facebook.com/docs/marketing-api/system-users/overview`).
3. **Un System User de tipo Empleado** dentro de ese portfolio, con acceso parcial (**"Ver rendimiento"**) asignado únicamente a las cuentas publicitarias propias, y token generado con permiso exclusivo **`ads_read`**.

Queda **explícitamente prohibido** compartir tokens, apps o System Users entre portfolios o negocios distintos (alineado con **Meta Platform Terms §6.a.iv** `https://developers.facebook.com/terms` y **Developer Policies** `https://developers.facebook.com/devpolicy/`).

### Prioridad de resolución de credenciales (`frontend/lib/meta/credentials.ts`)
La resolución es **fail-closed entre flavors** (jamás hace fallback al token de otro flavor):
1. **Credencial encriptada del workspace en DB (`public.flavor_meta_credentials`):** si existe una fila con `status = 'active'` para ese `flavor_id`, se desencripta en memoria en el servidor usando `credentialCrypto.ts`.
2. **Variables de entorno por flavor (`META_TOKEN_ENV_BY_FLAVOR`):** comportamiento estándar para workspaces configurados por entorno (`fanger`, `palo-alto`).
3. **Tokens legacy (`META_SYSTEM_USER_TOKEN` / `META_USER_TOKEN`):** únicamente si `META_TOKEN_ENV_BY_FLAVOR` no está definido (instalaciones single-flavor).
4. **Sin credenciales:** devuelve estado vacío y no realiza llamadas a Meta.

### Seguridad criptográfica y privacidad (Platform Terms §3.d)
- **Cifrado autenticado:** `AES-256-GCM` (`frontend/lib/meta/credentialCrypto.ts`) con clave de servidor de 32 bytes (`META_TOKEN_ENCRYPTION_KEY`), IV aleatorio de 12 bytes por escritura y **AAD vinculado al flavor** (`meta-credential:<flavorId>`), de modo que un ciphertext copiado a otro flavor falla al desencriptar.
- **Detección de duplicados sin secreto:** `token_fingerprint` almacenado como `HMAC-SHA256`.
- **RLS estricto:** `public.flavor_meta_credentials` y `public.flavor_meta_credential_tests` tienen **RLS habilitado sin políticas**, `REVOKE ALL` para `public`, `anon` y `authenticated` (acceso exclusivo vía `service_role`), y están excluidas de `supabase_realtime`.
- **Borrado inmediato:** `DELETE /api/meta/credentials` elimina inmediatamente la fila y el ciphertext de la base de datos (cumpliendo **Platform Terms §3.d**).
- **Cero exposición:** los tokens nunca se devuelven al frontend, nunca se imprimen en logs y nunca viajan en querystrings (todas las llamadas salientes usan `Authorization: Bearer <token>` y `stripAccessTokenFromUrl` limpia `access_token` en URLs de paginación).

---

## 2. Flujo Completo de Lectura (Solo Lectura, Cero Mutaciones)

La aplicación **nunca** llama a Meta Graph API al iniciar sesión ni al cargar páginas del dashboard o dossier. Todas las lecturas ocurren únicamente por cron diario o por acción explícita autorizada:

| Ruta / Proceso en Companion | Quién puede dispararlo | Endpoints de Meta Graph API | Frecuencia |
| :--- | :--- | :--- | :--- |
| `GET /api/cron/meta-sync` | Cron (`CRON_SECRET`) | `/{ver}/act_{id}/insights`, `/campaigns`, `/adsets`, `/ads`, `/activities`, `/{ver}/act_{id}` | Diario **13:00 ART** (`16:00 UTC`), en tandas de hasta 10 cuentas |
| `POST /api/meta/sync` | Miembro aprobado del flavor (`manualSyncEnabled = true`) | Ídem lectura de insights y estructura | Manual con cooldowns y lock atómico |
| `GET /api/meta/ad-accounts` | Admin del flavor (`metaAdminSession`) | `/{ver}/me/adaccounts` | Bajo demanda en modal de importación (cache 10 min) |
| `POST /api/meta/credentials/test` y `PUT /api/meta/credentials` | Admin del flavor (`metaAdminSession`) | `/{ver}/me/adaccounts`, `/{ver}/debug_token` (si `META_APP_ID` + `META_APP_SECRET`) | Solo al probar o guardar token |

En `POST /api/meta/credentials/test` y `PUT /api/meta/credentials`, si `META_APP_ID` y `META_APP_SECRET` están configurados, `/debug_token` verifica que el token posea `ads_read` y **rechaza** cualquier token que incluya `ads_management`.

---

## 3. Matriz Anti-Spam y Rate Limiting (Alineada con Meta Docs)

### Referencias oficiales de Meta
- **Marketing API Rate Limiting:** `https://developers.facebook.com/docs/marketing-apis/rate-limiting/` (tier *Limited* vs *Full*: score 60/300s vs 9000/60s; Business Use Case `ads_insights` 600 + 400 × anuncios activos en Limited; códigos `4`, `17`, `32`, `613`, `80000`–`80004`).
- **Graph API Rate Limiting Headers:** `https://developers.facebook.com/docs/graph-api/overview/rate-limiting/` (`X-App-Usage`, `X-Ad-Account-Usage`, `X-Business-Use-Case-Usage`, `X-FB-Ads-Insights-Throttle`, `reset_time_duration` en segundos y **`estimated_time_to_regain_access` en minutos**).
- **Error Handling y Acceso:** `https://developers.facebook.com/docs/graph-api/guides/error-handling/` y `https://developers.facebook.com/docs/marketing-api/access/` (error `190`, requisito de tasa de error `< 15%`, diferencia entre `development_access` y `standard_access`).

### Protecciones implementadas por botón / endpoint

| Acción / Endpoint | Qué pasa si un usuario intenta spamear o si Meta responde error |
| :--- | :--- |
| **Botón «Actualizar» (cliente)** (`POST /api/meta/sync` con `clientId`) | 1. Verifica switch `manual_sync_enabled`.<br>2. Verifica circuit breaker en DB (`rate_limited_until > now()` → `429`).<br>3. Adquiere lock atómico en `meta_sync_status` (`try_acquire_meta_sync_lock` → `409` si ya hay un sync corriendo).<br>4. Cooldown de **90 s** por cliente calculado sobre `greatest(last_synced_at, last_attempt_at)` (incluso tras errores o rate limits). |
| **Botones «tanda 10» / «todas»** (`POST /api/meta/sync` / `/api/meta/sync-lock`) | 1. Lock atómico por flavor (`409` si otra persona o el cron ya corre).<br>2. Cooldown de **5 min** (`batch10`) o **20 min** (`all`, solo admin) usando `greatest(last_batch_synced_at, last_attempt_at)`.<br>3. Máximo 15 cuentas por corrida, pausa de **500–700 ms** entre cuentas.<br>4. Corte preventivo al **70%** de cualquier header de uso (`X-App-Usage`, `X-Ad-Account-Usage`, `X-Business-Use-Case-Usage`, `X-FB-Ads-Insights-Throttle`), persistiendo `rate_limited_until` (mínimo 5 min) en DB.<br>5. Corte **inmediato** de toda la corrida del flavor ante error `190` (mantiene error rate `< 15%`) y marca `status = 'invalid'` en DB. |
| **«Importar desde Meta» / Listar cuentas** (`GET /api/meta/ad-accounts`) | 1. Solo admin del flavor.<br>2. **Cache de 10 minutos** en `flavor_meta_credentials.detected_accounts` (y en memoria para flavors por env).<br>3. Query `?refresh=1` limitada a **1 vez cada 60 s** por flavor (`429` + `Retry-After` si se spamea).<br>4. Respeta el circuit breaker `rate_limited_until > now()` y corta ante `190`. |
| **«Probar / Guardar conexión»** (`POST /api/meta/credentials/test`, `PUT /api/meta/credentials`) | 1. Solo admin del flavor.<br>2. Rate limit persistente en `flavor_meta_credential_tests`: **máximo 5 pruebas cada 10 minutos y mínimo 30 s entre pruebas** (`429`).<br>3. Respeta `rate_limited_until` en DB y exige validación previa antes de habilitar el guardado. |
| **Cron diario 13:00 ART** (`GET /api/cron/meta-sync`) | 1. Protegido por `Authorization: Bearer <CRON_SECRET>`.<br>2. Lock atómico `try_acquire_meta_sync_cron_lock` por flavor.<br>3. Pausa de **60 s** entre tandas en el workflow y freno inmediato por flavor ante rate-limit o `190`. |

---

## 4. Checklist Operativo para Dar de Alta un Nuevo Flavor (ej. Freelancer / Agencia)

1. **En Meta Business Manager (del propio freelancer/agencia):**
   - Crear o usar su propio **Business Portfolio** y su propia **Meta App** dentro de ese portfolio.
   - Confirmar el nivel de acceso de la app (`ads_api_access_tier`: `development_access` para cuentas propias/prueba o `standard_access` para producción multi-cuenta).
   - Crear un **System User (Empleado)**, asignarle acceso parcial ("Ver rendimiento") **solo a sus cuentas publicitarias** y generar un token con permiso **`ads_read`** únicamente.
2. **En Companion (`companion_gest`):**
   - Verificar que `META_TOKEN_ENCRYPTION_KEY` (32 bytes en base64) esté configurada en Vercel.
   - Ingresar como administrador del flavor en `/clients` → **«Conectar Meta Ads»**.
   - Pegar el token y presionar **«Probar conexión»** para confirmar visualmente que solo aparecen las cuentas publicitarias de ese workspace.
   - Presionar **«Guardar conexión»**.
   - Ir a **«Importar desde Meta»** para crear o vincular los clientes con sus cuentas `act_*`.
3. **Monitoreo y revocación:**
   - Si Meta devuelve error `190` (token vencido o revocado), la UI muestra **«Reconectar»** automáticamente y frena el sync de ese flavor sin generar error rate adicional.
   - Ante baja del servicio o rotación, usar **«Desconectar»** en **«Conectar Meta Ads»** para eliminar el ciphertext de inmediato y revocar el token en Meta Business Manager.
