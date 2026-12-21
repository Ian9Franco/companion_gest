# Estrategia de Almacenamiento: Supabase DB, Storage, Drive y Caché Local

Para mantener la base de datos de **Supabase** rápida, segura y eficiente dentro de cuotas moderadas, `companion_gest` distribuye los datos según su naturaleza y tamaño:

---

## 1. PostgreSQL en Supabase (Datos estructurados y estado compartido)

Datos relacionales, livianos y sincronizados entre el equipo mediante RLS, Realtime y RPCs:

| Área / Tablas | Qué almacena |
| --- | --- |
| **Agencias y usuarios** (`flavors`, `profiles`, `agency_profile_invitations`, `flavor_access_requests`) | Configuración por agencia, perfiles, estado de aprobación (`pending`/`approved`/`rejected`), `app_role`, `last_seen`, presencia y tarifas de comisiones. |
| **Clientes** (`clients`, `client_assignments`, `client_access_requests`, `client_notes`, `client_monthly_archives`, tablas normalizadas de dossier) | Directorio, acceso granular completo o parcial, dossier 360°, solapas personalizadas, notas guardadas del chat y cierres mensuales. |
| **Tareas y planificador** (`tasks`, `task_assignees`, `task_subtasks`, `task_comments`, `task_reads`, `task_drive_refs`) | Entregables, prioridades (`alta`, `media`, `baja`), estados (7 columnas), conteos `PUB / DIS / VID`, comentarios, lecturas y referencias internas a Drive. |
| **Recursos** (`resources`, `resource_comments`) | URLs, guías SOP internas, categorías y comentarios (nunca binarios pesados). |
| **Chat y notificaciones** (`chat_channels`, `chat_channel_participants`, `team_messages`, `channel_reads`, `client_saved_messages`, `notifications`, `push_subscriptions`, `push_dispatches`) | Canales generales, chats de cliente, DMs, mensajes, recibos de lectura, notas guardadas desde el chat y Web Push deduplicado. Ver [CHAT-INTEGRADO.md](./CHAT-INTEGRADO.md). |
| **Google Drive** (`drive_accounts`, `drive_spaces`, `drive_items`, `drive_upload_sessions`, `drive_audit_logs`) | Tokens cifrados con **AES-256-GCM**, metadatos de espacios de equipo/privados, índice propio y auditoría (últimos 100 movimientos por espacio). |

---

## 2. Supabase Storage (Adjuntos multimedia del chat)

- **Bucket privado `chat-media-private`:** introducido en `20261214150000_private_onboarding_and_chat_media.sql` para reemplazar el bucket público anterior (`chat-media`), manteniendo compatibilidad controlada con adjuntos históricos según permisos del mensaje.
- **Compresión en cliente (`frontend/lib/chatMedia.ts`):** las imágenes subidas o pegadas (`Ctrl+V`) se redimensionan y comprimen a **WebP** (`≤ 880px`) antes de subirlas, minimizando el consumo de Storage y ancho de banda.

---

## 3. Google Drive (`drive.file` + Índice propio)

- Los archivos pesados de producción y carpetas de equipo se almacenan en **Google Drive**, usando el alcance limitado `drive.file`, **Google Picker** y proxy de servidor (`/api/drive`).
- Postgres solo guarda el índice interno y los tokens cifrados; el navegador del equipo nunca recibe credenciales ni URLs directas de Drive de la cuenta titular. Ver [drive.md](./drive.md).

---

## 4. Almacenamiento Local en Navegador (`localStorage` / `localIndex.ts`)

Datos efímeros, preferencias de UI o rutas locales que no requieren persistencia remota:

- **Caché SWR por flavor (`companion_ws_*` en `localStorage`):** snapshot del workspace y caché de vistas (`viewCache.ts`) para carga instantánea al recargar mientras se refresca desde Supabase.
- **Borradores del planificador (`plannerDraftCache.ts`):** borradores locales pendientes de publicar.
- **Preferencias de usuario:** tema estacional (`companion_season_preference_v1`), favoritos/recientes de Drive en el navegador y últimos mensajes vistos (`channel_reads`).
- **Rutas locales (`frontend/lib/localIndex.ts` y `openLocalPath.ts`):** referencias a carpetas o archivos locales del equipo (en desarrollo con `COMPANION_NATIVE_TOOLS=true`, `/api/open-path` abre la carpeta autorizada en el explorador del sistema).

> **Regla de oro:** nunca guardar imágenes en `base64` dentro de tablas de Postgres. Las imágenes del chat se comprimen a WebP hacia `chat-media-private` y los archivos de producción se gestionan vía Google Drive.
