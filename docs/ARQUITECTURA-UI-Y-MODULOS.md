# Arquitectura UI y Módulos Funcionales — `companion_gest`

Este documento describe la arquitectura actual del frontend en `frontend/` (Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4 y Framer Motion), alineada con el sistema visual de [ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md](./ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md) y los presets de [SISTEMA-DE-ANIMACIONES-Y-MICROINTERACCIONES.md](./SISTEMA-DE-ANIMACIONES-Y-MICROINTERACCIONES.md).

---

## 1. Arquitectura de Datos, Navegación y Estado

- **Store Global (`frontend/lib/store.tsx`):** centraliza clientes, tareas, recursos, canales/mensajes, notificaciones, historial, estado de presencia y tema activo.
- **Sincronización y Caché:**
  - Carga inicial instantánea desde caché *stale-while-revalidate* en `localStorage` (`companion_ws_*` y `viewCache.ts`) por agencia.
  - Hidratación y persistencia en **Supabase** (`lib/supabase/workspace.ts`, `roadmapSync.ts`) con suscripciones Realtime (`teamRealtime.ts`, `useWorkspacePresence.ts`) y carga incremental (*delta*) de mensajes por canal.
  - Modo demo offline opcional vía `MOCK_DATA=true` (`lib/seedData.ts`).
- **Navegación sin bloqueos:** `cacheComponents` y `partialPrefetching` están deshabilitados intencionalmente en `next.config.ts`; la navegación fluida se resuelve con `SectionPreloadEffect.tsx`, `lib/sectionPreload.ts` y `SectionNavLink.tsx`.
- **Gate de Autenticación y Aprobación (`LoginOrApp.tsx`, `LoginGate.tsx`, `AccountApprovalScreens.tsx`):**
  - Selección de *flavor* previa al login (`palo-alto`, `fanger`, `companion`).
  - Rutas `/cuenta-pendiente` y `/cuenta-rechazada` para cuentas con registro pendiente o rechazado.

---

## 2. Mapa de Rutas y Módulos

### 2.1 Shell Global (`DashboardChrome.tsx`, `SidebarIsland.tsx`, `GlobalTopbar.tsx`)
- **Isla Oscura (`SidebarIsland`):**
  - Navegación principal: `Hoy` (`/`), `Planificador` (`/planner`), `Clientes` (`/clients`), `Tareas` (`/tasks`), `Recursos` (`/resources`), `Equipo` (`/team`) y `Comisiones` (`/commissions`, según `FlavorFeatures.commissions`).
  - Pie de sidebar: versión automática (`v0.4.0+<sha>`), selector estacional (`SidebarSeason` / `SeasonPicker`), widget multimedia local opcional (`SidebarMediaWidget`), y menú del usuario al pulsar su avatar/nombre con acceso a **Bitácora** (`/bitacora`) y **Editar perfil** (`AvatarEditorModal`).
- **Topbar (`GlobalTopbar`):**
  - Buscador global, toggle de tema horario (`morning` / `afternoon` / `night`), botón `+ Nuevo ítem` (`NewItemModal`), centro de notificaciones (`NotificationCenter`), historial de actividad (`ActivityHistoryDrawer`) y toasts de menciones (`HeaderMentionToast`).

### 2.2 Dashboard "Hoy" (`/`, `DashboardView.tsx`)
- Saludo dinámico por horario, resumen contextual y toggle **Todo el equipo / Mis tareas**.
- **KPIs Bento (`DashboardAnalytics.tsx`):** métricas operativas y pulso de carga por integrante (`TeamMemberFacepile.tsx`).
- **Filtro rápido por cliente:** los **5 clientes con actividad más reciente** + acceso al directorio completo.
- **Master-Detail (`MasterDetailList.tsx`) + Right Rail (`TodayRightRail.tsx`):** listado de tareas, mini-calendario mensual posicionado en el día actual y creación rápida de eventos/tareas.

### 2.3 Planificador (`/planner`, `PlannerView.tsx`)
- **3 vistas sincronizadas:**
  1. **Agenda Visual (`ClientAgendaPlanner.tsx`):** lista diaria cronológica por cliente o vista general.
  2. **Semana (`WeekGrid.tsx`):** grilla semanal con *Drag & Drop*.
  3. **Mes (`MonthGrid.tsx`):** grilla mensual con *Drag & Drop*.
- **Inspector Lateral (`UpcomingInspector.tsx`):** edición de entregables, plataformas independientes (`IG`, `IH`, `FB`, `TT`, `LI`, `YT`, `EM`, `X`), conteos `PUB / DIS / VID`, presets de publicación (`PublicationPresetPickerModal`), botón **Tomar tarea** y adjuntos de **Google Drive** / rutas locales.
- **Borradores locales (`PlannerLocalDraftBar.tsx`)** y presencia en tiempo real de quién está viendo/editando cada cliente.
- **Informe Mensual PDF (`MonthlyReportModal.tsx`, `PdfReportDeliverableStats.tsx`):** vista previa A4 imprimible con branding del flavor activo y gestión de cierres mensuales (`client_monthly_archives`).

### 2.4 Clientes 360° (`/clients` y `/clients/[id]`)
- **Directorio (`ClientsView.tsx`):** vista **Activos / Archivados**, búsqueda instantánea, agrupación y gestión de rubros personalizados, y solicitud de acceso a clientes sin acceso asignado.
- **Ficha 360° (`/clients/[id]`, `ClientDossierPage.tsx`):**
  - Pestañas y paneles: Resumen (`ClientDossierSummaryTab`), Marketing y Promociones (`ClientDossierMarketingTab`), Contactos y Locales, Servicios (`ClientServicesPanel`), Presupuesto e Integraciones (`ClientBudgetIntegrationsPanel`), Meta/Google Ads (`ClientMetaCampaignsPanel`), Audiencias (`ClientAudiencesPanel`), Plantillas de respuesta (`ClientMessageTemplatesPanel`), Presets de publicación (`ClientPublicationPresetsPanel`), Historial (`ClientDossierHistoryPanel` / `ClientDossierActivityTab`) y **Solapas personalizadas** (`ClientDossierCustomTab`).

### 2.5 Tablero de Tareas (`/tasks`, `TasksView.tsx`)
- **Kanban de 7 columnas (`TaskColumn.tsx`):** `Borrador`, `A planificar`, `Planificada`, `En progreso`, `En revisión`, `Completada`, `Descartada` + archivo de finalizadas.
- **Tarjetas y flujo (`TaskList.tsx`, `StageSelect.tsx`, `TaskPriorityBadge.tsx`, `TaskTypeBadge.tsx`, `TakeTaskButton.tsx`):**
  - Prioridades (`Alta`, `Media`, `Baja`), subtareas con anillo de progreso SVG (`ProgressRing`), filtros *Mis tareas* y *No leídos primero*, indicadores `Visto por...`, hilos de comentarios en tiempo real, compartir tarea al chat (`ShareTaskToTeamChat`) y adjuntos de **Google Drive**.

### 2.6 Recursos y Knowledge Base (`/resources`, `ResourcesView.tsx`, `ResourceDetailDrawer.tsx`)
- Carpetas por categoría (`Herramientas`, `Documentación`, `Foros`, `Reportes` + categorías personalizadas), filtro entre **Links rápidos** y **Guías / SOPs internos**, fijado superior y drawer lateral con editor y comentarios en vivo.

### 2.7 Equipo, Chat, Drive y Accesos (`/team`, `TeamView.tsx`)
- **Arquitectura del chat (Slack-style, no WhatsApp):** interfaz en Vercel (PWA + `sw.js`); persistencia y Realtime en Supabase (Postgres + Storage + Web Push). Mensajes en `team_messages`, lecturas en `channel_reads`, notas desde chat en `client_saved_messages`; media en bucket privado `chat-media-private`. Entrega inmediata por WebSocket (`team:<flavor_id>`, `dm:<channel_id>`) sin recargar; presencia `online` / `meeting` en la misma conexión. Especificación completa: [CHAT-INTEGRADO.md](./CHAT-INTEGRADO.md).
- **Chat en tiempo real:** canal general, chats por cliente (con `ChatParticipantsPicker`) y DMs, burbujas diferenciadas (`ChatMessageCard`, `ChatMessageBody`), citas, `@menciones` (`MentionComposer`), tarjetas de tareas compartidas (`SharedTaskCard`), recibos de lectura y botón de **Google Meet** con push + email.
- **Adjuntos (`ChatAttachmentPickers.tsx`):** emojis, Giphy (`/api/giphy`) e imágenes comprimidas a WebP hacia `chat-media-private`.
- **Google Drive (`TeamDrive.tsx`, `DriveLinks.tsx`):** conexión OAuth, Google Picker, espacios de equipo y privados.
- **Integrantes y Accesos:** panel de equipo (`TeamMembersPanel`), aprobación de registros (`SignupApprovalsPanel`) y gestión granular de acceso a clientes (`ClientAccessPanel`).

### 2.8 Bitácora de Trabajo (`/bitacora`, `BitacoraView.tsx`)
- Seguimiento automático por integrante de piezas creadas, en proceso, producción completada (`PUB / DIS / VID`), publicaciones planificadas/programadas/publicadas y pendientes/borradores (`createdBy`, `assigneeIds`, `productionChange`, `publicationChange`).
- **Vista Admin vs Miembro:** los administradores (`appRole === "admin"`) acceden al comparativo de todo el equipo y a la bitácora de cada integrante; cada miembro ve únicamente su propio registro.
- Filtro por **Mes / Año** o historial completo, enlaces directos a la tarea/publicación en `/planner` o `/tasks` respetando la última vista guardada, y **exportación a PDF** A4 (`BitacoraPdfModal` vía `#monthly-pdf-portal`).

### 2.9 Comisiones & Honorarios (`/commissions`, `CommissionsView.tsx`)
- Cálculo mensual automático de piezas `PUB / DIS / VID` desde el Planificador (por `assigneeIds` o `createdBy`), tarifas configurables por integrante y carga de trabajos adicionales.

---

## 3. API Routes (`frontend/app/api/`) y Edge Functions (`edge/`)

| Endpoint / Función | Propósito |
| --- | --- |
| `/api/drive` | OAuth de Google Drive (`drive.file`), subida en bloques, descarga, gestión de espacios e índice |
| `/api/giphy` | Búsqueda y trending de GIFs (con catálogo curado de respaldo si falta `GIPHY_API_KEY`) |
| `/api/signup-approval/notify` | Webhook desde Postgres (`pg_net`) para enviar correo de aprobación vía Resend |
| `/api/signup-approval/decision` | Aprobación o rechazo desde los enlaces firmados del correo al admin |
| `/api/signup-approval/notify-applicant` | Notificación por email al solicitante tras decisión en el panel |
| `/api/open-path` | Apertura segura de carpetas locales autorizadas (`COMPANION_NATIVE_TOOLS=true`) |
| `/api/media-control` | Lectura y control multimedia del SO para Spotify / YouTube en Windows (`COMPANION_NATIVE_TOOLS=true`) |
| `edge/task-push` | Web Push para tareas, comentarios, menciones, chat y avisos/email de Meet |
| `edge/signup-approval` | Edge Function legacy de respaldo para aprobación de registros |
