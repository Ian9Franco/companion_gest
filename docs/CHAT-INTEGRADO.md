# Chat integrado (`/team`)

El chat de Companion Gest es el eje operativo del equipo: reemplaza hilos de WhatsApp sueltos y enlaces copiados desde otras pantallas. **No es un clon de WhatsApp**: se parece más a **Slack** — una app de chat web en tiempo real, pensada para uso interno de agencia, sin varias capacidades propias de mensajería nativa.

## Qué es (y qué no es)

| | Companion Gest `/team` | WhatsApp (referencia) |
| --- | --- | --- |
| Modelo | Chat web/PWA para equipo interno, canales + DMs | Mensajería móvil E2EE masiva |
| Cifrado | Datos en Postgres bajo login + RLS por agencia (`flavor_id`), como Slack | Cifrado extremo a extremo |
| Cliente | Navegador o PWA (`sw.js` para push) | App nativa, fondo persistente |
| Alcance | Texto, emojis, imágenes/GIFs, canales, DMs, notas en ficha de cliente | + audio, llamadas, cola offline, etc. |

## Dónde corre cada capa

- **Interfaz y lógica de producto:** **Vercel** — Next.js (App Router) en el navegador o como PWA, con Service Worker push-only (`public/sw.js`) para notificaciones cuando la pestaña no está activa.
- **Datos, tiempo real y archivos:** **Supabase**
  - **Postgres:** canales, mensajes, lecturas y mensajes guardados en clientes — tablas `chat_channels`, `chat_channel_participants`, `team_messages`, `channel_reads`, `client_saved_messages` (y notificaciones in-app en `notifications`).
  - **Storage:** fotos y GIFs subidos al bucket privado **`chat-media-private`**; la UI sirve los archivos con **URLs firmadas** que vencen a los **15 minutos** (nunca `base64` en tablas; compresión WebP en cliente, ver [ESTRATEGIA-STORAGE-DB-Y-LOCAL-INDEX.md](./ESTRATEGIA-STORAGE-DB-Y-LOCAL-INDEX.md)).
  - **Web Push:** suscripciones en `push_subscriptions`; deduplicación de envíos en `push_dispatches`; disparo vía Edge Function `edge/task-push`.

## Flujo al enviar un mensaje

1. El mensaje se **persiste en Postgres** (`team_messages`).
2. En paralelo se propaga por **Supabase Realtime WebSocket**:
   - **Broadcast por agencia** en el canal `team:<flavor_id>` (`teamRealtime.ts`) para el canal general y señales de equipo.
   - **Broadcast por DM** en `dm:<channel_id>` para mensajes directos.
   - Los canales de **cliente** usan cambios filtrados por RLS en Postgres / suscripciones por canal, no el broadcast global de agencia (ver comentarios en `store.tsx`).
3. El resto del equipo ve el mensaje **sin recargar** la página.
4. El mismo socket de presencia expone estados **`online`** / **`meeting`** mientras la pestaña está abierta (`useWorkspacePresence.ts`).
5. **`channel_reads`** actualiza no leídos y alimenta recibos de lectura en la UI.
6. Si el destinatario tiene la app cerrada y activó push, entra **Web Push** (y en Meet, también email).

Caché local: al recargar, la app **hidrata desde `localStorage` / `sessionStorage`** y pide solo el **delta** de mensajes nuevos por canal (estrategia SWR descrita en [ARQUITECTURA-UI-Y-MODULOS.md](./ARQUITECTURA-UI-Y-MODULOS.md)).

## Funciones de producto en el chat

- Canales **generales**, por **cliente** (con participantes elegibles) y **DM**.
- Respuestas citadas, `@menciones`, recibos de lectura, presencia / `last_seen`.
- Compartir desde el resto de la app: tareas, posts/historias de Instagram, enlaces de Drive, invitación rápida a **Google Meet** (push + mail).
- **Guardar en cliente:** un mensaje puede fijarse como nota en la ficha (`client_saved_messages`).
- Adjuntos: emojis, Giphy (`/api/giphy`), imágenes pegadas o subidas comprimidas a WebP hacia `chat-media-private`.

## Límites conscientes (vs WhatsApp y apps nativas)

- **Sin E2EE:** los mensajes están en tu proyecto Supabase, protegidos por autenticación y RLS — modelo tipo Slack, no bóveda E2EE.
- **Dependencia navegador / PWA:** no hay proceso en segundo plano como en app nativa; en **iPhone**, las push de PWA suelen requerir **“Agregar a pantalla de inicio”**.
- **Alcance acotado:** no hay mensajes de voz, llamadas integradas ni cola offline robusta si se corta internet; el foco es coordinación ligera con contexto de clientes y entregables.

## Código y módulos de referencia

| Área | Ubicación |
| --- | --- |
| Vista principal | `frontend/components/team/TeamView.tsx` |
| Realtime agencia + DM | `frontend/lib/supabase/teamRealtime.ts` |
| Store / sync mensajes | `frontend/lib/store.tsx`, `frontend/lib/supabase/workspace.ts` |
| Media WebP + upload | `frontend/lib/chatMedia.ts` |
| Registro push / SW | `frontend/lib/push/register.ts`, `public/sw.js` |
| Edge push | `edge/task-push/` |

Migraciones relevantes: prefijo `20261212*` (canales, paging), `20261214*` (`chat-media-private`, aislamiento por flavor).