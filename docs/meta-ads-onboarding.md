# Meta Ads — Onboarding seguro de agencias, flavors y cuentas

Guía operativa para conectar una agencia (`flavor`), una cuenta publicitaria de Meta o un token nuevo sin romper el aislamiento entre agencias ni exponer permisos de escritura. La integración es **estrictamente de solo lectura** (`ads_read`).

> **Compliance y arquitectura de seguridad:** ver [meta-ads-compliance-and-tokens.md](./meta-ads-compliance-and-tokens.md) para el detalle de cifrado por flavor (`AES-256-GCM`), matriz anti-spam/anti-ban y alineación con Meta Platform Terms.

> Regla de oro: **nunca** se dispara un sync de Meta al iniciar sesión. El sync corre por cron diario o por refresh manual habilitado explícitamente.

---

## 1. Permisos en Meta Business Manager

1. Crear un **System User dedicado** dentro del Business Manager de la agencia. No reutilizar tokens personales ni el token de otra agencia.
2. Asignar únicamente el permiso **`ads_read`** sobre las cuentas publicitarias necesarias. No otorgar `ads_management`, `business_management` ni permisos de escritura.
3. Generar el token del System User y guardarlo cifrado en Vercel como variable **server-side** (nunca `NEXT_PUBLIC_*`, nunca en el repo).
4. Asignar al System User solo las cuentas publicitarias de esa agencia. Si una agencia tiene varias cuentas o colaboradores, se pueden cargar varios tokens en orden de intento (ver sección 2).
5. Al rotar o revocar un token, actualizar la variable en Vercel y redeployar.

La app solo llama a Graph API para leer insights, campañas, conjuntos y anuncios. No crea, edita, pausa ni publica nada en Meta.

---

## 2. Tokens aislados por flavor (`META_TOKEN_ENV_BY_FLAVOR`)

Cada flavor debe tener su propio token para que no comparta cuota, rate limit ni privilegios con otro. El mapeo se define en `META_TOKEN_ENV_BY_FLAVOR` (JSON) y la resolución vive en `frontend/lib/meta/credentials.ts`.

Ejemplo exacto de variables en Vercel (Project → Settings → Environment Variables, entorno Production):

```env
# Mapeo flavor -> nombres de variables de entorno con sus tokens.
META_TOKEN_ENV_BY_FLAVOR={"fanger":["META_FANGER_SYSTEM_USER_TOKEN"],"palo-alto":["META_PALO_ALTO_SYSTEM_USER_TOKEN"]}

# Un System User dedicado por agencia, solo ads_read.
META_FANGER_SYSTEM_USER_TOKEN=EAAG...
META_PALO_ALTO_SYSTEM_USER_TOKEN=EAAG...

# Versión de Graph API (opcional, default v21.0)
META_API_VERSION=v21.0
```

Notas de funcionamiento:

- Los nombres de las variables deben matchear `^META_[A-Z0-9_]*TOKEN[A-Z0-9_]*$` y no pueden ser `META_TOKEN_ENV_BY_FLAVOR`.
- Un flavor puede listar **varios tokens** (`["META_FANGER_TOKEN","META_FANGER_COLLAB_TOKEN"]`): se intentan en orden hasta que uno responda.
- Si `META_TOKEN_ENV_BY_FLAVOR` está **definido**, el modo legacy compartido queda deshabilitado. Un flavor que no figure en el mapeo **no tiene credenciales** y falla cerrado (no hereda tokens de otro flavor).
- Si el JSON es inválido, también falla cerrado: no cae al token legacy.
- Si `META_TOKEN_ENV_BY_FLAVOR` **no está definido**, se mantiene el modo legacy (`META_SYSTEM_USER_TOKEN` / `META_USER_TOKEN`) solo para instalaciones de un único flavor. No usarlo en producción multi-agencia.
- El token legacy y los tokens por flavor se resuelven en el servidor; nunca llegan al navegador.

---

## 3. Alta de cuentas publicitarias

Cada cuenta de Meta se vincula a un cliente y a un flavor en `public.client_ad_account_links`. El sync solo procesa filas `source = 'meta'` y `active = true` del flavor activo.

```sql
-- Reemplazar los UUID por los reales del proyecto Supabase.
insert into public.client_ad_account_links (
  client_id,
  flavor_id,
  source,
  external_account_id,
  name,
  active
)
values (
  '<client_uuid>',
  '<flavor_id>',              -- 'fanger' | 'palo-alto' | ...
  'meta',
  'act_<numeros>',            -- ID de la cuenta publicitaria (act_123...)
  'Nombre visible de la cuenta',
  true
)
on conflict (client_id, source, external_account_id) do update
set
  flavor_id = excluded.flavor_id,
  name = excluded.name,
  active = excluded.active,
  updated_at = now();
```

Verificaciones:

- `external_account_id` debe empezar con `act_` y contener solo números (`constraint client_ad_account_links_external_id_chk`).
- El `client_id` debe pertenecer al mismo `flavor_id`.
- La cuenta debe estar asignada al System User del flavor correcto; si no, Meta devolverá error de permisos.
- El alta no dispara ningún sync inmediatamente. El primer sync ocurre en el próximo cron o refresh manual habilitado.

### Alta en un paso desde la app («Importar desde Meta»)

Un **admin del flavor activo** ve el botón **Importar desde Meta** en `/clients`. Abre un modal que:

1. Lista las cuentas publicitarias visibles consultando `GET /api/meta/ad-accounts` (también devuelve `existingLinks`). Si faltan credenciales (`configured === false`) muestra el aviso y permite continuar con el ID manual desde la ficha del cliente.
2. Permite buscar/seleccionar cuentas. Las cuentas ya vinculadas en el flavor aparecen deshabilitadas con el texto **“Ya vinculada a <Nombre>”**.
3. Por cada cuenta seleccionada permite elegir **Crear cliente** (nombre + rubro; se crea el cliente con el usuario admin como miembro y una cuenta `client_ad_account_links` activa) o **Vincular existente** (elige un cliente activo del flavor).
4. Envía `POST /api/meta/ad-accounts/import` con `{ accounts: [...] }` (**máximo 50 cuentas**). La ruta exige `metaAdminSession()` y normaliza/valida cada `act_*`. Si el insert del vínculo devuelve `23505` (duplicado) lo cuenta como **salteado**, sin dejar clientes huérfanos.
5. Devuelve `{ createdClients, linkedAccounts, skipped, errors, results }`; el modal muestra el resultado, recarga los clientes del store y refresca el conteo de vínculos de Meta.

La importación solo escribe en Supabase (`clients` + `client_ad_account_links`); contra Meta únicamente lee con `ads_read`.

---

## 4. Switches por flavor (`meta_sync_status`)

La tabla `public.meta_sync_status` tiene una fila por flavor (se crea sola en el primer lock/sync) con:

| Columna | Default | Efecto |
| --- | --- | --- |
| `auto_sync_enabled` | `true` | Habilita el sync automático del cron (`GET /api/cron/meta-sync`). |
| `manual_sync_enabled` | `true` | Habilita botones de refresh manual y `POST /api/meta/sync` + `sync-lock`. |
| `paused_reason` | `null` | Texto opcional para mostrar en la UI cuando el refresh manual está pausado. |

La migración `supabase/migrations/20261217233000_meta_sync_flavor_switches.sql` inicializa:

- `fanger`: `auto_sync_enabled = true`, `manual_sync_enabled = false` (opera solo con el cron diario).
- `palo-alto`: `auto_sync_enabled = true`, `manual_sync_enabled = true`.

Cambios por SQL (service role / migración):

```sql
-- Ejemplo: pausar el refresh manual de Fanger y dejar motivo visible.
update public.meta_sync_status
set manual_sync_enabled = false,
    paused_reason = 'Refresh manual pausado: Fanger opera con cron diario',
    updated_at = now()
where flavor_id = 'fanger';
```

Cambios desde la app:

- Solo un **admin del flavor activo** (`is_flavor_admin`) puede togglear los switches.
- `PATCH /api/meta/sync-status` con body `{ "autoSyncEnabled": boolean, "manualSyncEnabled": boolean }` (opcional `pausedReason`).
- En la UI aparece el bloque **Switch del workspace** dentro del popover de Meta Sync (isla dinámica expandida del dashboard), visible únicamente para admins.
- Con `manual_sync_enabled = false`, `POST /api/meta/sync` y `POST /api/meta/sync-lock` (`acquire`) responden `403 { "error": "manual_sync_disabled" }`, y los botones de refresh manual («Pasada (tanda 10)», «Todas», «Actualizar») se ocultan con una indicación breve.

El cron consulta los switches antes de adquirir locks o llamar a Meta: si un flavor tiene `auto_sync_enabled = false`, se saltea y se informa en `skippedFlavors` de la respuesta JSON, sin consumir cuota.

---

## 5. Kill switch de emergencia (`META_SYNC_DISABLED_FLAVORS`)

Variable de entorno server-side separada por comas, case-insensitive:

```env
META_SYNC_DISABLED_FLAVORS=fanger
# o varios:
META_SYNC_DISABLED_FLAVORS=fanger,palo-alto
```

- Si un flavor figura en la lista, **tanto el sync automático como el manual quedan bloqueados** de inmediato, sin tocar la base de datos.
- Prioridad: `META_SYNC_DISABLED_FLAVORS` pisa los flags de DB (`auto_sync_enabled`/`manual_sync_enabled`). El flag de DB se conserva para cuando se quite la variable.
- `GET /api/meta/sync-status` expone `disabledByEnv: true` y los valores efectivos en `false`; la UI deshabilita los toggles y muestra el aviso.
- En Vercel, cambiar la variable requiere redeploy para tomar efecto en el runtime.

---

## 6. Política de cron por flavor (13:00 ART, una vez al día)

El cron vive en GitHub Actions: `.github/workflows/meta-sync.yml`.

- **Horario:** `0 16 * * *` UTC = **13:00 ART** (una sola corrida diaria).
- **`frontend/vercel.json`:** sin crons (`"crons": []`) para evitar corridas duplicadas.

Descubrimiento dinámico de flavors:

1. El workflow llama a `GET /api/cron/meta-sync?listFlavors=1`.
2. El endpoint devuelve `{ flavors, skippedFlavors }`:
   - `flavors`: flavors con al menos un vínculo Meta activo (`source='meta'`, `active=true`) y `auto_sync_enabled === true` (considerando el kill switch `META_SYNC_DISABLED_FLAVORS`), ordenados alfabéticamente.
   - `skippedFlavors`: flavors con vínculos activos pero auto-sync apagado o bloqueado por env.
3. Por cada `flavorId` de `flavors`, el workflow ejecuta **hasta 5 tandas** de `GET /api/cron/meta-sync?flavorId=<flavor>&limit=10` con pausa de **60 segundos** entre tandas. Se corta el flavor (y continúa con el siguiente) si:
   - `remaining === 0`,
   - `processed === 0`,
   - `rateLimited === true` (rate limit de Meta),
   - `skippedFlavors` incluye el flavor.
4. No hay flavors hardcodeados: sumar una agencia solo requiere su fila/vínculos y sus switches.

`workflow_dispatch` mantiene inputs opcionales:

- `flavorId`: fuerza un flavor puntual (vacío = todos los activos descubiertos).
- `clientId`: UUID de un cliente puntual (1 llamada dirigida, sin loop).
- `limit`: cuentas por tanda (1–15, default 10).

Autenticación:

- El endpoint exige `Authorization: Bearer <CRON_SECRET>`; sin secreto o con valor distinto responde `401`.
- `CRON_SECRET` debe ser el **mismo** en Vercel (Environment Variables) y en GitHub Actions (Repository secret).

Verificación manual del endpoint:

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  "https://companion-gest.vercel.app/api/cron/meta-sync?flavorId=fanger&limit=10"
```

---

## 7. Protecciones activas del sync

- **Solo lectura:** permisos `ads_read`, sin llamadas de escritura a Meta.
- **Bearer auth:** cron protegido por `CRON_SECRET`; el resto de las rutas exige sesión aprobada + membresía del flavor (y admin para switches / sync total).
- **Corte por cuota:** se leen los headers `X-Business-Use-Case-Usage`, `X-Ad-Account-Usage` y `X-App-Usage`; al alcanzar el **70 %** (`META_USAGE_THROTTLE_PCT`) se pausa el sync para evitar throttling.
- **Abort por rate limit:** ante error de rate limit de Meta se corta la tanda y se informa `rateLimited` + `rateLimitMessage`.
- **Locks atómicos:** `try_acquire_meta_sync_lock` y `try_acquire_meta_sync_cron_lock` en `meta_sync_status` impiden corridas concurrentes; lock stale a los 5 minutos.
- **Cooldowns:** 90 s por cliente, 5 minutos para «tanda 10», 20 minutos para «todas».
- **Sin sync en login:** la app nunca dispara sincronización al autenticarse.
- **Aislamiento RLS:** cada flavor solo lee sus propias cuentas, métricas y estado de sync.

---

## 8. Checklist para una agencia/flavor/cuenta nueva

1. [ ] Crear System User en Meta Business Manager solo con `ads_read` y asignarle las cuentas.
2. [ ] Agregar `META_<FLAVOR>_SYSTEM_USER_TOKEN` en Vercel (server-side).
3. [ ] Actualizar `META_TOKEN_ENV_BY_FLAVOR` incluyendo el nuevo flavor → su(s) variable(s) de token.
4. [ ] (Opcional) Agregar el flavor a `META_SYNC_DISABLED_FLAVORS` si todavía no debe sincronizar.
5. [ ] Importar las cuentas desde `/clients` con **Importar desde Meta** (crear cliente o vincular existente), o insertarlas manualmente en `client_ad_account_links` con `source='meta'`, `active=true` y el `flavor_id` correcto.
6. [ ] Definir switches en `meta_sync_status` (`auto_sync_enabled`, `manual_sync_enabled`) según si la agencia debe operar por cron, manual o ambos. Verificar que exista la fila del flavor.
7. [ ] Si el flavor debe correr por cron, verificar que `auto_sync_enabled` esté en `true` y que el workflow lo descubra vía `?listFlavors=1` (no requiere editar `.github/workflows/meta-sync.yml`).
8. [ ] Confirmar que `CRON_SECRET` coincide entre Vercel y GitHub Actions.
9. [ ] Probar `GET /api/meta/sync-status` con un usuario del flavor y validar flags + `disabledByEnv`.
10. [ ] Ejecutar un sync de prueba controlado (manual si está habilitado, o `workflow_dispatch` con `flavorId`/`clientId` acotado) y revisar logs/respuesta.

---

## 9. Incidentes y rollback

- **Detener todo un flavor sin deploy:** `update public.meta_sync_status set auto_sync_enabled = false, manual_sync_enabled = false where flavor_id = '<flavor>'`.
- **Detener sin tocar DB:** agregar el flavor a `META_SYNC_DISABLED_FLAVORS` y redeployar.
- **Token comprometido:** revocar el System User token en Meta, rotar la variable en Vercel y redeployar; el flavor queda sin credenciales hasta el cambio.
- **Rate limit persistente:** el sync se corta solo; además se puede apagar `auto_sync_enabled` o acotar `limit`/flujos del workflow.

---

## Referencias de código

- Credenciales por flavor: `frontend/lib/meta/credentials.ts`
- Switches y kill switch: `frontend/lib/meta/flavorSyncConfig.ts`
- Sync y corte por cuota: `frontend/lib/meta/sync.ts`, `frontend/lib/meta/accountGraph.ts`, `frontend/lib/meta/metaUsage.ts`
- Locks y estado: `frontend/lib/meta/flavorSyncStatus.ts`, `supabase/migrations/20261217231500_meta_sync_lock_and_batch_cooldown.sql`
- Endpoints: `frontend/app/api/meta/sync/route.ts`, `frontend/app/api/meta/sync-lock/route.ts`, `frontend/app/api/meta/sync-status/route.ts`, `frontend/app/api/cron/meta-sync/route.ts`, `frontend/app/api/meta/ad-accounts/route.ts`, `frontend/app/api/meta/ad-accounts/import/route.ts`
- Importación: `frontend/lib/meta/importAccounts.ts`, `frontend/components/clients/ImportMetaClientsModal.tsx`, botón admin en `frontend/components/clients/ClientsView.tsx`
- Workflow: `.github/workflows/meta-sync.yml`
- Migración de switches: `supabase/migrations/20261217233000_meta_sync_flavor_switches.sql`
