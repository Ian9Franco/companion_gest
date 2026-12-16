# Estado migraciones SQL (repo vs Supabase `companion`)

Proyecto Supabase: **ealoanvogcbyrgdoimje** (`companion`, Palo Alto org).

## Fuente de verdad en el repo

- `db/migrations/` — inventario completo (26+ archivos con prefijo `YYYYMMDDHHMMSS_nombre.sql`).
- `supabase/migrations/` — subconjunto usado a veces para aplicar vía dashboard/CLI (no siempre está al día).

**No asumas que todo lo de `db/migrations` está aplicado en producción** hasta contrastar con `supabase migration list` en el proyecto o la tabla `supabase_migrations.schema_migrations`.

## Última revisión (2026-12-16)

Migraciones **en remoto** (nombres en Supabase; timestamps distintos al prefijo del archivo local):

Hasta `client_access_admin_cross_flavor` (aprox. `20261215171847` en remoto).

### Pendientes de verificar / aplicar en remoto (presentes en repo, no vistas en listado MCP)

| Archivo local | Notas |
|---------------|--------|
| `20261215170000_client_access.sql` | Base client access; en remoto solo figura la variante admin cross-flavor |
| `20261215190000_meet_invite_push_email.sql` | Webhook push Meet + email |
| `20261216190000_drive_spaces.sql` | Team Drive (nuevo en main) |
| `20261216200000_task_drive_refs.sql` | Referencias drive en tareas |

Varios archivos tempranos de `db/migrations` pueden estar aplicados bajo **otro timestamp** (p. ej. fixes RLS, multi-agency) tras squashes manuales en Supabase.

## Cómo alinear

1. En Supabase SQL Editor o `supabase db push`, aplicar en orden los archivos pendientes de la tabla anterior.
2. Mantener `db/migrations` y `supabase/migrations` sincronizados al añadir migraciones nuevas.
3. Tras aplicar, redeploy edge functions afectadas (`task-push`, etc.) y variables (`RESEND_API_KEY`, `PUBLIC_APP_URL`).