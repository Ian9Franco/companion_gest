# Aprobación manual de registros (Supabase)

Cuando alguien crea cuenta en la app, queda en `profiles.approval_status = pending` y **no puede usar el workspace** hasta que el administrador apruebe desde el email.

## Flujo

1. El usuario completa **Crear cuenta y solicitar acceso**.
2. Se crea el usuario en Supabase Auth y una fila en `public.profiles` (pendiente).
3. Un trigger encola un correo al admin con enlaces **Aprobar** / **Rechazar**.
4. Hasta `approved`, `current_user_flavor()` devuelve `NULL` (RLS bloquea datos) y el cliente cierra la sesión con el mensaje: *Solicitud enviada, esperá aprobación del administrador.*

## Migración SQL

Aplicar en el SQL Editor (o CLI) del proyecto Supabase:

`db/migrations/20261214180000_signup_approval.sql`

## Edge Function `signup-approval`

Desplegar el contenido de `edge/signup-approval/` como función Supabase (mismo patrón que `task-push`).

### Secrets en Supabase (Edge Function → Settings → Secrets)

| Variable | Obligatorio | Descripción |
|----------|-------------|-------------|
| `SUPABASE_URL` | Auto | Inyectado por Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Auto | Inyectado por Supabase |
| `RESEND_API_KEY` | Sí | API key de [Resend](https://resend.com) para enviar el mail al admin |
| `SIGNUP_ADMIN_EMAIL` | Recomendado | Destino (default: `ian9franco@gmail.com`) |
| `SIGNUP_APPROVAL_FROM_EMAIL` | Opcional | Remitente verificado en Resend (default: `Companion Gest <onboarding@resend.dev>`) |

### Vault (Database → Vault), mismos nombres que push

Crear secretos para el trigger `pg_net`:

| Nombre en Vault | Descripción |
|-----------------|-------------|
| `signup_approval_webhook_secret` | String largo aleatorio; debe coincidir con el header `x-signup-approval-secret` |
| `signup_approval_function_url` | Opcional. URL completa de la función, p. ej. `https://<ref>.supabase.co/functions/v1/signup-approval`. Si falta, usa el ref de Fanger en la migración. |

Sin `signup_approval_webhook_secret` el trigger no llama a la función; el cliente intenta un fallback `functions.invoke` tras registrarse (requiere función desplegada y JWT del usuario).

## Panel Supabase Auth

- Podés dejar **Sign ups** habilitados; el control fino es `approval_status`.
- Opcional: exigir **Confirm email** además de la aprobación manual.

## Vercel

No hace falta `SUPABASE_SERVICE_ROLE_KEY` en Vercel para este flujo: la aprobación ocurre en la Edge Function.

Variables habituales del frontend:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Aprobar desde el email

El admin abre **Aprobar acceso** → la Edge Function ejecuta `apply_signup_approval_decision`, marca el perfil como `approved`, inserta `user_flavors` y el usuario ya puede iniciar sesión.

**Rechazar** deja `rejected`; el login muestra que la solicitud fue rechazada.

## Invitaciones legacy

La tabla `agency_profile_invitations` dejó de ser obligatoria para el alta: el trigger `enroll_profile_flavor` ahora asigna `pending` en registros autenticados. Las invitaciones manuales vía service role siguen siendo posibles para casos especiales.