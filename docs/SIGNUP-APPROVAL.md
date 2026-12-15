# Aprobación manual de registros

Cuando alguien crea cuenta, queda en `profiles.approval_status = pending` y **no puede usar el workspace** hasta que un administrador apruebe (email o panel en **Equipo** para `app_role = admin`).

## Flujo

1. El usuario completa **Crear cuenta y solicitar acceso**.
2. Supabase Auth crea el usuario y `public.profiles` (pendiente).
3. Un trigger inserta un token de un solo uso y llama (vía `pg_net`) a `POST /api/signup-approval/notify` en Vercel.
4. Resend envía un correo al admin con botones **Aceptar** / **Rechazar** (enlaces firmados por token en DB).
5. Hasta `approved`, `current_user_flavor()` devuelve `NULL` (RLS) y la app muestra *Tu cuenta está pendiente de aprobación*.

## Migraciones SQL

Aplicar en orden en el proyecto Supabase `ealoanvogcbyrgdoimje`:

1. `db/migrations/20261214180000_signup_approval.sql` (o `supabase/migrations/…`)
2. `db/migrations/20261215140000_signup_approval_vercel_admin.sql`

La segunda actualiza el webhook hacia Vercel y agrega RPCs `admin_list_pending_signups` / `admin_apply_signup_approval`.

## Variables en Vercel (proyecto `companion-gest`)

| Variable | Obligatorio | Descripción |
|----------|-------------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | URL del proyecto |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sí | Clave anónima |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí | Para aplicar decisiones desde rutas API (no exponer al cliente) |
| `RESEND_API_KEY` | Sí* | Envío de correos (*signup no falla si falta; solo se registra warning) |
| `RESEND_FROM` | Opcional | Remitente (default `Companion <onboarding@resend.dev>`) |
| `SIGNUP_APPROVAL_EMAIL` | Opcional | Admin destino (default `pontornoian@gmail.com`) |
| `SIGNUP_APPROVAL_SECRET` | Sí** | Secreto compartido con Vault para webhook `pg_net` |
| `NEXT_PUBLIC_APP_URL` | Recomendado | Origen público (ej. `https://companion-gest-two.vercel.app`) para enlaces del mail |

\** Sin secreto, el trigger no llama a Vercel; el cliente intenta `POST /api/signup-approval/notify` tras registrarse.

## Vault (Supabase → Database → Vault)

| Nombre | Descripción |
|--------|-------------|
| `signup_approval_webhook_secret` | Mismo valor que `SIGNUP_APPROVAL_SECRET` en Vercel |
| `signup_approval_notify_url` | URL completa, ej. `https://<tu-app>.vercel.app/api/signup-approval/notify` |

Opcional legacy: `signup_approval_function_url` ya no se usa tras la migración `20261215140000`.

## Rutas API (Next.js)

| Ruta | Uso |
|------|-----|
| `GET /api/signup-approval/decision?token=&action=approve\|reject` | Enlaces del email al admin |
| `POST /api/signup-approval/notify` | Webhook del trigger o fallback del cliente |
| `POST /api/signup-approval/notify-applicant` | Email al solicitante tras decisión in-app |

## Edge Function legacy

`edge/signup-approval/` sigue disponible como respaldo en Supabase Functions; el flujo recomendado es Vercel + Resend SDK.

## Prueba end-to-end

1. Aplicar migraciones y configurar Vault + Vercel envs.
2. Registrarse con un email de prueba en un flavor.
3. Verificar correo al admin y probar **Aceptar**.
4. Iniciar sesión con la cuenta aprobada.
5. (Opcional) Admin en **Equipo → Solicitudes de acceso** para otra cuenta pendiente.