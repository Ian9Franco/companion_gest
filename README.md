<p align="left">
  <img src="./frontend/public/companion.jpg" alt="Companion Gest" width="72" height="72" style="border-radius: 16px;" />
</p>

# Companion Gest

**Plataforma web y PWA de gestión operativa para agencias de marketing, diseño y desarrollo web**, construida sobre una arquitectura *multi-flavor* (marca blanca con aislamiento real de datos por agencia en Supabase RLS), sincronización en tiempo real, Google Drive integrado y caché *stale-while-revalidate* para una experiencia ágil en escritorio y móvil.

- **Demo en vivo:** [companion-gest.vercel.app](https://companion-gest.vercel.app/)
- **Política de Privacidad:** [companion-gest.vercel.app/privacy](https://companion-gest.vercel.app/privacy)
- **Versión actual:** `v0.6.36` (calculada automáticamente en build como `v<version>+<sha>` desde `frontend/package.json`)
- **Stack principal:** Next.js 16 (App Router + precarga explícita de secciones) · React 19 · TypeScript · Tailwind CSS v4 · Framer Motion · Lucide React · Resend · Vitest · Supabase (Auth, PostgreSQL + RLS, Realtime, Storage, Edge Functions)
- **Contexto completo para IAs / LLMs:** [`llms.txt`](https://raw.githubusercontent.com/Ian9Franco/companion_gest/main/llms.txt) (índice compacto) · [`llms-full.txt`](https://raw.githubusercontent.com/Ian9Franco/companion_gest/main/llms-full.txt) (README + mapa técnico TVA + 25 docs en un solo archivo) · también servido en [companion-gest.vercel.app/llms.txt](https://companion-gest.vercel.app/llms.txt) y [companion-gest.vercel.app/llms-full.txt](https://companion-gest.vercel.app/llms-full.txt).

---

## Arquitectura Multi-Flavor (Marca Blanca)

Companion Gest separa identidad visual, catálogo de servicios y datos operativos por agencia (`flavor_id` en base de datos, aislamiento por RLS y selección previa al login con caché local):

| Flavor | Identidad visual | Datos y módulos |
| --- | --- | --- |
| **Palo Alto** (`palo-alto`) | Paleta borgoña/crema en 3 horarios (`Mañana`, `Tarde`, `Noche`) | Espacio operativo aislado para la agencia |
| **Fanger Design** (`fanger`) | Monocromático blanco/negro con acentos amarillos y sidebar azul en la mañana | Espacio operativo aislado + origen del módulo de Comisiones |
| **Companion Base** (`companion`) | Neutro editorial (`#FAF8F3` / `#141413`) | Motor base sin branding de agencia |

Los 3 flavors tienen habilitados los módulos operativos completos (`commissions`, `perPlatformStatus`, `productionCounters`, `teamChat`, `internalWikiResources`, `allowInternalTasks`). Ver [docs/FLAVORS-TEMAS-Y-ESCALABILIDAD.md](./docs/FLAVORS-TEMAS-Y-ESCALABILIDAD.md).

---

## Funcionalidades principales

### 1. Dashboard operativo (`/`)
- Saludo dinámico por horario, sugerencia contextual de foco y toggle **Todo el equipo / Mis tareas**.
- Mini-planificador con calendario real posicionado en el día actual y botón **Añadir evento** / creación rápida enlazada a la fecha seleccionada.
- Filtro rápido de los **5 clientes con actividad más reciente** (tareas, chat o planificador) + acceso al directorio completo.
- Tarjetas KPI Bento animadas, pulso de carga por integrante, presencia en vivo (`useWorkspacePresence`) y estado *Disponible / En llamada (Ocupado)*.

### 2. Planificador mensual, semanal y agenda visual (`/planner`)
- **3 vistas sincronizadas con calendario real:** *Agenda Visual* (lista diaria), *Semana (Drag & Drop)* y *Mes (Drag & Drop)* con inspector lateral (`UpcomingInspector`).
- Soporte para piezas de cliente o tareas **Internas** de agencia, plataformas de publicación (`IG`, `IH`, `FB`, `TT`, `LI`, `YT`, `EM`, `X`), conteos `PUB / DIS / VID`, presets de publicación, vinculación con **Google Drive** y rutas locales.
- **Generador de Informe Mensual PDF y Cierres Mensuales:** vista previa imprimible con identidad visual, logo y tipografía del flavor activo, paginación A4 limpia (`@media print`) y registro de cierres mensuales (`client_monthly_archives`).

### 3. Clientes 360° (`/clients` y `/clients/[id]`)
- Directorio con vista de **Activos / Archivados**, búsqueda instantánea y agrupación/gestión de **rubros personalizados**.
- Solapa **Resumen & Radar**: contactos, locales, protocolo de respuestas, brief, estrategia, promociones, presupuesto/fee, **Instagram orgánico propio** (con historias del día bajo demanda y cooldown), y **Radar de competencia** que muestra hasta 3 perfiles públicos en simultáneo con redundancia de proveedores, caché en Supabase, métricas y alertas de cuota.
- **Visor colgante interactivo** (hasta 2 credenciales simultáneas en desktop, adaptable en mobile): física de péndulo, arrastre desde el cordón superior, reproducción de video/reels, carrusel con auto-avance y navegación entre posts, y compartir directo a tareas/planificador/chat.
- **Marketing & Ads** (Meta Ads cacheado con gráficos área/línea, **Historial Git → Ver en campañas** con toggle para mostrar/ocultar inactivas/completadas, **tandas manuales de hasta 10** con selector supermanual y ciclo persistido en `localStorage`, **soporte multi-token por flavor** con filtro de cuentas `allowed_account_ids`, **previews HD/video multi-token**, detección de token vencido (código 190), **recomendaciones oficiales de Meta AI** (`/{ad_account_id}/recommendations`) + alertas de salud/fatiga, accesos rápidos a *System Users*, *Graph Explorer* y *Token Debugger*, aislamiento estricto `META_TOKEN_ENV_BY_FLAVOR` + System User Token para crons automáticos y User Token solo manual en `fanger` con límite 1×día AR no-admin), **Sitio web** (Tiendanube OAuth 2.0 con métricas y tabla de ventas colapsable), **Historial Git** unificado y **solapas personalizadas**.
- **Radar de competencia y Stories on-demand:** perfiles públicos en simultáneo con redundancia de proveedores, caché en Supabase, **stories on-demand** para filas de competidores vía InstaGapi/APIs 3rd-party, proxy de media (`/api/instagram-organic/media`) y alertas de cuota diaria (`/api/instagram-providers/quota`).
- **Acceso granular a clientes:** los integrantes sin acceso completo pueden solicitar acceso total o parcial por plataforma/servicio, con aprobación de administradores (ver [docs/CLIENT-ACCESS.md](./docs/CLIENT-ACCESS.md)).

### 4. Tablero de Tareas (`/tasks`)
- 7 columnas de flujo operativo (`Borrador`, `A planificar`, `Planificada`, `En progreso`, `En revisión`, `Completada`, `Descartada`) + archivo de finalizadas y prioridades (`Alta`, `Media`, `Baja`).
- **Tarjetas Liquid Glass 3D Flip** en modo tablero (clic para girar y ver detalles/hilo) y **vista Lista tipo acordeón** con ordenamiento por cliente o antigüedad.
- Subtareas con progreso en anillo SVG, botón **Tomar tarea**, filtros *Mis tareas* y *No leídos primero*, indicadores de lectura (`Visto por...`), hilos de comentarios en tiempo real y adjuntos de **Google Drive** y **Pines de Pinterest** (ver [docs/ASIGNACION-TAREAS.md](./docs/ASIGNACION-TAREAS.md) y [docs/TOMAR-TAREA.md](./docs/TOMAR-TAREA.md)).

### 5. Recursos, Knowledge Base y Pinterest (`/resources`)
- Carpetas estilo **GlassFolder** por tipo (`Herramientas`, `Documentación`, `Foros`, `Reportes`, `Videos / Multimedia`) + filtro entre **Links rápidos** y **Guías / SOPs internos**.
- **Biblioteca visual compartida de Pinterest (API v5):** conexión OAuth 2.0 de solo lectura (más rotación de token desde UI para *Producción limitada* cifrado con AES-256-GCM), grid **Masonry** nativo, vista ampliada, búsqueda y filtros por integrante, tablero, fecha y favoritos.
- Fijado superior, alta/baja de **categorías personalizadas**, eliminación segura con confirmación y drawer lateral con edición y conversación en vivo.

### 6. Chat de Equipo, Google Drive y Administración (`/team`)
- **Modelo de chat:** más parecido a **Slack** que a WhatsApp — chat web en tiempo real para equipo interno (canales + DMs), sin E2EE ni app nativa. UI en **Vercel** (Next.js / PWA + `sw.js`); datos, Realtime y archivos en **Supabase** (`chat_channels`, `team_messages`, `channel_reads`, `client_saved_messages`; media en `chat-media-private` con URLs firmadas de 15 min; push en `push_subscriptions` / `push_dispatches`). Detalle: [docs/CHAT-INTEGRADO.md](./docs/CHAT-INTEGRADO.md).
- **Chat en tiempo real:** canales generales, chats por cliente (con selección de participantes) y mensajes directos (DM), respuestas citadas, `@menciones`, recibos de lectura (`Visto por...`), presencia / `last_seen`, guardado de mensajes como nota de cliente e invitación rápida a **Google Meet** con notificación push y email. Los mensajes se guardan en Postgres y se propagan al instante vía **WebSockets de Supabase Realtime** (`broadcast` en `team:<agencia>` y `dm:<canal>`).
- **Adjuntos multimedia optimizados:** selector de emojis, buscador de GIFs (Giphy vía `/api/giphy`) y subida/pegado (`Ctrl+V`) de imágenes comprimidas en cliente a **WebP** (`≤ 880px`) hacia el bucket privado **`chat-media-private`** de Supabase Storage.
- **Google Drive integrado (`docs/drive.md`):** conexión OAuth limitada (`drive.file`), espacios compartidos de equipo y espacios privados, Google Picker, cifrado AES-256-GCM en servidor y vinculación de archivos en tareas y publicaciones.
- **Control de acceso, altas y contraseñas:** aprobación manual de registros por email o panel admin (`/cuenta-pendiente`, `/cuenta-rechazada`, ver [docs/SIGNUP-APPROVAL.md](./docs/SIGNUP-APPROVAL.md)), solicitudes de acceso cross-flavor, panel de accesos a clientes y **cambio de contraseña desde el panel de equipo** (`/api/auth/change-password`).

### 7. Bitácora de Trabajo (`/bitacora`)
- Accesible desde el menú desplegable del avatar del usuario en la sidebar (*Bitácora* / *Editar perfil*).
- Seguimiento automático de tareas creadas, en proceso, producción completada (`PUB / DIS / VID`), publicaciones planificadas/programadas/publicadas y borradores/pendientes, con cadena completa de autoría (`createdBy`, `assigneeIds`, `productionChange`, `publicationChange`).
- **Control por rol:** los administradores ven el comparativo de todo el equipo y pueden inspeccionar cualquier integrante; cada miembro ve únicamente su propio registro.
- Filtro directo por **Mes / Año** o historial completo, enlaces directos a la pieza exacta en `/planner` o `/tasks` preservando la última vista usada, y **exportación a PDF** A4 con el reporte del período visible.

### 8. Comisiones & Honorarios (`/commissions`)
- Cálculo automático mensual de entregables `PUB / DIS / VID` desde el Planificador (contabilizando piezas donde el integrante figura como responsable o creador) multiplicado por tarifas unitarias configurables por integrante + registro de trabajos adicionales.

### 9. Dynamic Island, AgentRelay, Liquid Glass, Temas, Tour, Push y Herramientas Locales
- **AgentRelay en vivo (Dynamic Island):** monitor multi-proceso en tiempo real para APIs, DB, Auth, Meta, Web y Sync (`apiActivityTracker`), con auto-cierre a los 3s, badge/motivo visible en isla contraída y cooldown para ignorar lecturas pasivas de caché.
- **Liquid Glass UI, Ferrofluid y Login ASCII Liquid:** toggle **Liquid Glass** persistido en desktop (modo sólido por defecto, sidebar estilo cristal, mapas ópticos SVG cacheados, GPU budget en WebGL), fondo ferrofluid por flavor y escenario/login con efecto **ASCII Liquid**.
- **Temas horarios, estacionales y clima real:** 3 temas automáticos (`morning`, `afternoon`, `night`) en `styles/tokens.css`, 4 estaciones de Argentina + overlay de lluvia y **ícono animado de clima en Buenos Aires** dentro de la Dynamic Island (vía OpenWeather server-side, sin geolocalización de usuario).
- **Tour guiado y Sidebar viva:** onboarding interactivo (`components/tour`), íconos con rotación suave contextual en **Recursos** (carpeta, Pinterest, YouTube, Drive) y **Clientes** (equipo, Facebook, Tiendanube, Instagram), además de acceso a `/privacy`.
- **Caché SWR y Realtime:** caché local *stale-while-revalidate* (`localStorage`/`sessionStorage`) por agencia (incluyendo **Google Drive instantáneo** con revalidación en segundo plano), carga incremental (*delta*) de mensajes por canal y presencia en memoria.
- **PWA & Web Push:** Web App Manifest (`app/manifest.ts`), Service Worker *push-only* (`public/sw.js`) y Edge Function `edge/task-push` para notificaciones push y correos de Meet.
- **Integraciones nativas locales (solo dev):** con `COMPANION_NATIVE_TOOLS=true`, apertura segura de carpetas locales (`/api/open-path`) y widget de control multimedia del sistema operativo para Spotify / YouTube (`/api/media-control`).

### 10. TVA — Mapa Técnico y Timeline de Arquitectura (`/tva`)
- Vista interactiva interna (protegida bajo sesión) que modela el flujo real de Companion Gest con **23 nodos**, **12 dominios**, conexiones causales y **9 simulaciones end-to-end** definidas en [`frontend/lib/tva/tvaPipelineData.ts`](https://raw.githubusercontent.com/Ian9Franco/companion_gest/main/frontend/lib/tva/tvaPipelineData.ts), acompañada por `MissMinutesPreloader` con globo de diálogo y barra superior interactiva.
- **Tronco central obligatorio (`SLT-00` → `SLT-05`):** App Principal (Next.js 16 + Zustand + `apiActivityTracker` + `MetaSyncProvider`) → Login, Auth & RLS Guard (JWT SSR, `user_flavors`, `is_flavor_admin`, `approval_status === 'approved'`) → Aislamiento Multi-Tenant (`active_flavor_id`) → Sync Policy / Locks atómicos / Circuit Breaker (cooldown 90s y códigos de rate limit Meta) → Núcleo criptográfico **AES-256-GCM** (IV 12B, AuthTag 16B, AAD por tenant/OAuth) → **Supabase PostgreSQL (66 tablas con RLS)**.
- **Ramas superiores (auto-sync & inteligencia):** Realtime & cola optimista (`sync_changes`, `sync_cursors`), política automática con **System User Token** + cron diario en GitHub Actions (`0 16 * * *`, 13:00 ART), pipeline `/api/meta/*` + Meta Graph (`insights`, `recommendations`, `activities`), feed/stories/competencia vía APIs 3rd-party (Apify + fallback con control de cuota) y Tiendanube OAuth para ROAS web.
- **Ramas inferiores (manual, bóvedas & cloud):** política manual con **User Token** (tandas de 10 y repetir solo admin; 1 refresh/día AR no-admin), bóvedas criptográficas dedicadas para Meta y Pinterest, **Google Drive API v3**, **Pinterest API v5**, **Resend** (aprobación de cuentas), **Web Push VAPID** y persistencia segmentada (clientes/dossier, equipo, Drive, Pinterest y push).
- **Flujos simulados en TVA:** `Traer Ads + Recommendations`, `Feed & Stories (3rd-Party)`, `Monitorear Competencia`, `Subir Tarea`, `Sync Tiendanube`, `Subir a Drive`, `Sync Pinterest`, `Cron 13:00 ART` y `Aprobar Cuenta`.

### 11. Pauta (`/pauta`) y Estudio de Prompts IA (`GlobalAiPromptDrawer`)
- **Panel de Pauta (`/pauta`):** tablero dedicado (`PautaDashboard`) para seguimiento consolidado de cuentas publicitarias, métricas y estado de sincronización Meta Ads por cliente.
- **«Analizar en tu IA»:** drawer transversal (`GlobalAiPromptDrawer`, `AiClientStudioBody`, `AiPortfolioStudioBody`) que arma prompts con contexto real del workspace (**Meta Ads + AdSets + mix de formatos + Tiendanube + notas**) por cliente o cartera, ventanas temporales configurables y presets (`pauta_diagnostico`, `mejoras_proactivas`, `resumen_cliente`, `creativos_contenido`, `prep_reunion`, `informe_mensual`, `estrategia_kickoff`, `pregunta_libre`), con apertura en 1 clic en **ChatGPT / Claude / Gemini** y guardado de la respuesta como nota. Ver [docs/CONECTAR-IA-EN-COMPANION.md](./docs/CONECTAR-IA-EN-COMPANION.md) y [docs/IA-ROADMAP-ETAPAS-2-Y-3.md](./docs/IA-ROADMAP-ETAPAS-2-Y-3.md).

### 12. Telemetría operativa hacia Copenhagen Intelligence
- Emisor server-side *fire-and-forget* (`frontend/lib/activity/emitter.ts` usando `after()` de Next.js con timeout de 2s) y tracker cliente (`POST /api/activity/track` vía `useActivityTracker`, con `sendBeacon` al cerrar pestaña).
- Redacción obligatoria en `frontend/lib/activity/redact.ts`: nunca se envían contraseñas, tokens de Meta, API keys, emails de terceros ni texto de mensajes de chat (solo metadata estructural). Es *no-op* silencioso si faltan `COPENHAGEN_EVENTS_URL` o `COMPANION_INGEST_SECRET`. Ver [docs/copenhagen-telemetry.md](./docs/copenhagen-telemetry.md).

---

## Estructura del repositorio

```text
companion_gest/
├── .github/
│   └── workflows/
│       └── meta-sync.yml     # Cron diario 13:00 ART (0 16 * * *) + workflow_dispatch
├── frontend/
│   ├── app/                  # Next.js 16 App Router (/, /planner, /clients, /pauta, /tasks, /bitacora, /resources, /team, /commissions, /tva, /privacy, /cuenta-pendiente, /cuenta-rechazada, /api/*)
│   ├── components/           # Módulos UI (ai, auth, bitacora, clients, commissions, dashboard, dynamicIsland, layout, meta, motion, pauta, planner, resources, spotify, tasks, team, tour, tva, ui)
│   ├── lib/                  # Store global, flavors, ai, activity, api, meta, tva, tiendanube, pinterest, drive, push, signupApproval, instagram-providers, caché SWR y clientes Supabase
│   ├── public/               # Assets por flavor, íconos, Service Worker push-only (sw.js), llms.txt y llms-full.txt
│   ├── scripts/              # Scripts de verificación (privacidad Drive, rendimiento RSC, navegación móvil)
│   └── styles/               # Design tokens multi-flavor, temas horarios y estilos estacionales
├── db/
│   ├── scripts/              # Scripts SQL auxiliares / demo
│   └── tests/                # Pruebas de DB en memoria (client-access.mjs con PGlite)
├── supabase/
│   └── migrations/           # 67 migraciones SQL canónicas (Supabase CLI)
├── edge/
│   ├── task-push/            # Edge Function para Web Push (tareas, comentarios, menciones, chat, Meet + email)
│   └── signup-approval/      # Edge Function legacy de respaldo para aprobación de registros
├── scripts/
│   ├── bump-version.mjs      # Actualizador semver de frontend/package.json
│   └── generate-llms-txt.mjs # Generador de llms.txt y llms-full.txt (raíz y frontend/public/)
├── docs/                     # Documentación técnica, visual y operativa (docs/env/ ignorado en git)
├── llms.txt                  # Índice compacto para LLMs con links raw a GitHub
├── llms-full.txt             # Bundle único: README + mapa técnico TVA + 25 docs técnicos
└── README.md
```

---

## Desarrollo local

### Requisitos
- Node.js 20+
- Proyecto de Supabase configurado (ver migraciones en `supabase/migrations/`)

### Instalación y ejecución

```bash
cd frontend
npm install
```

Copiar plantilla y configurar credenciales:

```bash
cp frontend/.env.example frontend/.env.local
```

Editar `frontend/.env.local` con la URL y la anon key de tu proyecto Supabase. Con esas variables, `npm run dev` **carga el workspace real** (Auth, Postgres, Realtime y Storage):

```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key
# Opcionales:
# NEXT_PUBLIC_APP_FLAVOR=palo-alto
# GIPHY_API_KEY=tu-giphy-key
# NEXT_PUBLIC_SPOTIFY_CLIENT_ID=tu-spotify-client-id
```

**Modo demo sin Supabase** (datos estáticos de muestra en `frontend/lib/seedData.ts`): agregá `MOCK_DATA=true` o `NEXT_PUBLIC_ENABLE_MOCK_DATA=true` en `.env.local`. Sin credenciales ni flag de mock, la app arranca vacía y pide login contra Supabase.

Iniciar servidor de desarrollo (desde `frontend/`):

```bash
cd frontend
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000). Si antes usaste mocks y ahora conectás Supabase, borrá el caché del flavor en DevTools → Application → Local Storage (`companion_ws_*`) o usá una ventana privada para evitar datos demo obsoletos.

### Integraciones opcionales (servidor / Vercel)
- **Aprobación de registros:** requiere `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `SIGNUP_APPROVAL_SECRET`, `NEXT_PUBLIC_APP_URL` y opcionalmente `SIGNUP_APPROVAL_EMAIL` / `RESEND_FROM`. Ver [docs/SIGNUP-APPROVAL.md](./docs/SIGNUP-APPROVAL.md).
- **Google Drive:** requiere `DRIVE_CLIENT_ID`, `DRIVE_CLIENT_SECRET`, `DRIVE_ENCRYPTION_KEY`, `DRIVE_PICKER_API_KEY`, `DRIVE_TEAM_ROOT_ID`, además de `NEXT_PUBLIC_APP_URL` y `SUPABASE_SERVICE_ROLE_KEY`. Ver [docs/drive.md](./docs/drive.md).
- **Pinterest API v5 (solo lectura):** `PINTEREST_CLIENT_ID`, `PINTEREST_CLIENT_SECRET`, `PINTEREST_REDIRECT_URI` y `PINTEREST_TOKEN_ENCRYPTION_KEY` (cifrado AES-256-GCM; soporta rotación de token desde la UI mientras *Acceso trial* está pendiente).
- **Meta Ads / Tiendanube / Inteligencia competitiva / Clima / Telemetría Copenhagen:** ver plantilla completa en [frontend/.env.example](./frontend/.env.example) y [docs/copenhagen-telemetry.md](./docs/copenhagen-telemetry.md).
- **Herramientas nativas en dev (`localhost`):** `COMPANION_NATIVE_TOOLS=true` y `COMPANION_NATIVE_ROOTS` (rutas absolutas autorizadas separadas por `;` en Windows).

### Scripts útiles

```bash
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run test
npm --prefix frontend run build
node scripts/generate-llms-txt.mjs
node scripts/bump-version.mjs patch   # patch | minor | major
```

---

## Documentación adicional

- Índice completo de `docs/`: [docs/README.md](./docs/README.md)
- Índice compacto para LLMs: [llms.txt](./llms.txt) ([versión raw](https://raw.githubusercontent.com/Ian9Franco/companion_gest/main/llms.txt))
- Contexto técnico completo (README + TVA + 25 docs): [llms-full.txt](./llms-full.txt) ([versión raw](https://raw.githubusercontent.com/Ian9Franco/companion_gest/main/llms-full.txt))
- Regenerar ambos archivos tras actualizar `docs/` o `tvaPipelineData.ts`: `node scripts/generate-llms-txt.mjs`

---

## Autor & Licencia

- Desarrollado por **Ian Pontorno** — [ian-pontorno-portfolio.vercel.app](https://ian-pontorno-portfolio.vercel.app/)
- Licencia: MIT — ver [LICENSE](./LICENSE).
