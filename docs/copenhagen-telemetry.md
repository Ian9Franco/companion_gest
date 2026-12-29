# Telemetría operativa hacia Copenhagen Intelligence

Companion Gest envía eventos operativos (presencia, pantallas visitadas, auth, tareas, clientes, chat, syncs de Meta/Tiendanube y cuotas de scraping) a Copenhagen (`POST /api/companion/events`) de forma *fire-and-forget* desde el servidor.

## Variables de entorno (Vercel / servidor)

| Variable | Descripción |
|----------|-------------|
| `COPENHAGEN_EVENTS_URL` | Endpoint de ingesta de Copenhagen: `https://copenhagen-brown-sigma.vercel.app/api/companion/events` |
| `COMPANION_INGEST_SECRET` | Secreto compartido (Bearer token). Debe coincidir con `COMPANION_INGEST_SECRET` en Copenhagen. |

Si falta cualquiera de las dos variables, el emisor (`frontend/lib/activity/emitter.ts`) funciona como *no-op* silencioso sin afectar la app.

## Arquitectura y privacidad

- **Server-side (`frontend/lib/activity/emitter.ts`)**: `trackActivity()` agrupa eventos en memoria por request, redacta datos sensibles (`frontend/lib/activity/redact.ts`) y los envía con `fetch` (timeout 2 s) dentro de `after()` de Next.js.
- **Client-side (`POST /api/activity/track`)**: el navegador nunca conoce `COMPANION_INGEST_SECRET`. El hook `useActivityTracker` (montado en `DashboardChrome`) envía `page.view` (sin query strings), `presence.heartbeat` cada 5 min mientras la pestaña está visible y vacía pendientes con `navigator.sendBeacon` al cerrar. El endpoint autentica la sesión en servidor y obtiene `user_id`, `flavor_id` y `user_display_name` desde `profiles` (nunca del body), con rate limit por usuario.
- **Redacción obligatoria**: nunca se envían contraseñas, tokens de Meta, API keys, emails de terceros ni el texto de mensajes de chat (solo metadata estructural: canal, largo y si tiene adjuntos).
