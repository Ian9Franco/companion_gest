<p align="left">
  <img src="./frontend/public/companion.jpg" alt="Companion Gest" width="72" height="72" style="border-radius: 16px;" />
</p>

# Companion Gest

**Plataforma web y PWA de gestión operativa para agencias de marketing, diseño y desarrollo web**, construida sobre una arquitectura *multi-flavor* (marca blanca con aislamiento real de datos por agencia en Supabase RLS), sincronización en tiempo real, Google Drive integrado y caché *stale-while-revalidate* para una experiencia ágil en escritorio y móvil.

- **Demo en vivo:** [companion-gest.vercel.app](https://companion-gest.vercel.app/)
- **Política de Privacidad:** [companion-gest.vercel.app/privacy](https://companion-gest.vercel.app/privacy)
- **Versión actual:** `v0.5.66` (calculada automáticamente en build como `v<version>+<sha>` desde `frontend/package.json`)
- **Stack principal:** Next.js 16 (App Router + precarga explícita de secciones) · React 19 · TypeScript · Tailwind CSS v4 · Framer Motion · Lucide React · Resend · Vitest · Supabase (Auth, PostgreSQL + RLS, Realtime, Storage, Edge Functions)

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
- **Marketing & Ads** (Meta Ads cacheado con gráficos área/línea, **Historial Git → Ver en campañas** con toggle para mostrar/ocultar inactivas/completadas, **tandas manuales de hasta 10** con selector supermanual y ciclo persistido en `localStorage`, aislamiento estricto de tokens por flavor `META_TOKEN_ENV_BY_FLAVOR` + System User Token para crons automáticos y User Token solo manual en `fanger`, carga inicial opcional de **30 días** para comparativas semanales/mensuales), **Sitio web** (Tiendanube OAuth 2.0 con métricas y tabla de ventas colapsable), **Historial Git** unificado y **solapas personalizadas**.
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
- **Control de acceso y altas:** aprobación manual de registros por email o panel admin (`/cuenta-pendiente`, `/cuenta-rechazada`, ver [docs/SIGNUP-APPROVAL.md](./docs/SIGNUP-APPROVAL.md)), solicitudes de acceso cross-flavor y panel de accesos a clientes.

### 7. Bitácora de Trabajo (`/bitacora`)
- Accesible desde el menú desplegable del avatar del usuario en la sidebar (*Bitácora* / *Editar perfil*).
- Seguimiento automático de tareas creadas, en proceso, producción completada (`PUB / DIS / VID`), publicaciones planificadas/programadas/publicadas y borradores/pendientes, con cadena completa de autoría (`createdBy`, `assigneeIds`, `productionChange`, `publicationChange`).
- **Control por rol:** los administradores ven el comparativo de todo el equipo y pueden inspeccionar cualquier integrante; cada miembro ve únicamente su propio registro.
- Filtro directo por **Mes / Año** o historial completo, enlaces directos a la pieza exacta en `/planner` o `/tasks` preservando la última vista usada, y **exportación a PDF** A4 con el reporte del período visible.

### 8. Comisiones & Honorarios (`/commissions`)
- Cálculo automático mensual de entregables `PUB / DIS / VID` desde el Planificador (contabilizando piezas donde el integrante figura como responsable o creador) multiplicado por tarifas unitarias configurables por integrante + registro de trabajos adicionales.

### 9. Dynamic Island, Performance, Temas, Clima, Push y Herramientas Locales
- **Temas horarios, estacionales y clima real:** 3 temas automáticos (`morning`, `afternoon`, `night`) en `styles/tokens.css`, 4 estaciones de Argentina + overlay de lluvia y **ícono animado de clima en Buenos Aires** dentro de la Dynamic Island (vía OpenWeather server-side, sin geolocalización de usuario).
- **Sidebar viva:** íconos con rotación suave contextual en **Recursos** (carpeta, Pinterest, YouTube, Drive) y **Clientes** (equipo, Facebook, Tiendanube, Instagram), además de acceso a `/privacy`.
- **Caché SWR y Realtime:** caché local *stale-while-revalidate* (`localStorage`/`sessionStorage`) por agencia (incluyendo **Google Drive instantáneo** con revalidación en segundo plano), carga incremental (*delta*) de mensajes por canal y presencia en memoria.
- **PWA & Web Push:** Web App Manifest (`app/manifest.ts`), Service Worker *push-only* (`public/sw.js`) y Edge Function `edge/task-push` para notificaciones push y correos de Meet.
- **Integraciones nativas locales (solo dev):** con `COMPANION_NATIVE_TOOLS=true`, apertura segura de carpetas locales (`/api/open-path`) y widget de control multimedia del sistema operativo para Spotify / YouTube (`/api/media-control`).

---

## Estructura del repositorio

```text
companion_gest/
├── frontend/
│   ├── app/                  # Next.js 16 App Router (/, /planner, /clients, /tasks, /bitacora, /resources, /team, /commissions, /cuenta-pendiente, /cuenta-rechazada, /api/*)
│   ├── components/           # Módulos UI por dominio (auth, bitacora, clients, commissions, dashboard, layout, motion, planner, resources, tasks, team, ui)
│   ├── lib/                  # Store global, flavors, drive, push, signupApproval, caché SWR, compresión WebP y clientes Supabase
│   ├── public/               # Assets por flavor, íconos y Service Worker push-only (sw.js)
│   ├── scripts/              # Scripts de verificación (privacidad Drive, rendimiento RSC, navegación móvil)
│   └── styles/               # Design tokens multi-flavor, temas horarios y estilos estacionales
├── db/
│   ├── scripts/              # Scripts SQL auxiliares / demo
│   └── tests/                # Pruebas de DB en memoria (client-access.mjs con PGlite)
├── supabase/
│   └── migrations/           # Migraciones SQL canónicas (Supabase CLI)
├── edge/
│   ├── task-push/            # Edge Function para Web Push (tareas, comentarios, menciones, chat, Meet + email)
│   └── signup-approval/      # Edge Function legacy de respaldo para aprobación de registros
├── scripts/
│   └── bump-version.mjs      # Actualizador semver de frontend/package.json
├── docs/                     # Documentación técnica, visual y operativa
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
- **Meta Ads / Tiendanube / Inteligencia competitiva / Clima:** ver plantilla completa en [frontend/.env.example](./frontend/.env.example).
- **Herramientas nativas en dev (`localhost`):** `COMPANION_NATIVE_TOOLS=true` y `COMPANION_NATIVE_ROOTS` (rutas absolutas autorizadas separadas por `;` en Windows).

### Scripts útiles

```bash
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run build
node scripts/bump-version.mjs patch   # patch | minor | major
```

---

## Documentación adicional

Consultá el índice completo en [docs/README.md](./docs/README.md).

---

## Autor & Licencia

- Desarrollado por **Ian Pontorno** — [ian-pontorno-portfolio.vercel.app](https://ian-pontorno-portfolio.vercel.app/)
- Licencia: MIT — ver [LICENSE](./LICENSE).
