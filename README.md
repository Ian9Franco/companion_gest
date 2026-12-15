<p align="left">
  <img src="./frontend/public/companion.jpg" alt="Companion Gest" width="72" height="72" style="border-radius: 16px;" />
</p>

# Companion Gest

**Plataforma web y PWA de gestión operativa para agencias de marketing, diseño y desarrollo web**, construida sobre una arquitectura *multi-flavor* (marca blanca con aislamiento real de datos por agencia), sincronización en tiempo real con **Supabase** y caché *stale-while-revalidate* para una experiencia ágil en escritorio y móvil.

- **Demo en vivo:** [companion-gest-two.vercel.app](https://companion-gest-two.vercel.app/)
- **Versión actual:** `v0.4.0`
- **Stack principal:** Next.js 16 (App Router + Cache Components) · React 19 · TypeScript · Tailwind CSS v4 · Framer Motion · Supabase (Auth, PostgreSQL + RLS, Realtime, Storage)

---

## Arquitectura Multi-Flavor (Marca Blanca)

Companion Gest separa completamente identidad visual, funcionalidades opcionales y datos operativos por agencia (`flavor_id` en base de datos y selección previa al login con caché local):

| Flavor | Identidad visual | Datos y módulos |
| --- | --- | --- |
| **Companion Base** | Neutro editorial (`#FAF8F3` / `#141413`) | Motor base sin branding de agencia |
| **Palo Alto** | Paleta borgoña/crema en 3 horarios (`Mañana`, `Tarde`, `Noche`) | Espacio operativo aislado para la agencia |
| **Fanger Design** | Monocromático blanco/negro con acentos amarillos y sidebar azul en la mañana | Espacio aislado + módulo exclusivo de **Comisiones & Honorarios** (`PUB / DIS / VID` + Adicionales) |

---

## Funcionalidades principales

### 1. Dashboard operativo
- Saludo dinámico por horario, sugerencia contextual de foco y toggle **Todo el equipo / Mis tareas**.
- Mini-planificador con calendario real posicionado en el día actual y botón **Añadir evento** enlazado a la fecha seleccionada.
- Filtro rápido de los **5 clientes con actividad más reciente** (tareas, chat o planificador) + acceso al directorio completo.
- Tarjetas KPI Bento animadas, pulso de carga por integrante y estado *Disponible / En llamada (Ocupado)*.

### 2. Planificador mensual, semanal y agenda visual
- **3 vistas sincronizadas con calendario real:** *Agenda Visual* (lista diaria día 01–31), *Semana (Drag & Drop)* y *Mes (Drag & Drop)* con inspector lateral de detalle.
- Soporte para piezas de cliente o tareas **Internas** de agencia, plataformas de publicación (`IG`, `IH`, `FB`, `TT`, `LI`, `YT`, `EM`, `X`), conteos `PUB / DIS / VID` y rutas locales de carpetas/archivos.
- **Generador de Informe Mensual PDF:** vista previa imprimible con identidad visual, logo y tipografía del flavor activo, paginación A4 limpia (portal + `@media print`) y nombre de archivo sugerido automático (`Cliente - Período - Agencia`).

### 3. Clientes 360° (`/clients/[id]`)
- Directorio con vista de **Activos / Archivados**, búsqueda instantánea y agrupación/gestión de **rubros personalizados** (crear y eliminar rubros).
- Ficha 360° dedicada por cuenta: contactos, locales, protocolo de respuestas, brief, estrategia de comunicación, promociones, presupuesto/fee, seguimiento de Ads (Meta/Google/Mailing), changelog web y **solapas personalizadas**.

### 4. Tablero de Tareas (Kanban)
- 7 columnas de flujo operativo (`Borrador`, `A planificar`, `Planificada`, `En progreso`, `En revisión`, `Completada`, `Descartada`) + archivo de finalizadas.
- Subtareas con progreso en anillo SVG, filtros *Mis tareas* y *No leídos primero*, indicadores de lectura (`Visto por...`) e hilos de comentarios en tiempo real.

### 5. Recursos y Knowledge Base (SOPs)
- Carpetas por tipo (`Herramientas`, `Documentación`, `Foros`, `Reportes`) + filtro entre **Links rápidos** y **Guías / SOPs internos**.
- Fijado superior, alta/baja de **categorías personalizadas**, eliminación segura con confirmación y drawer lateral con edición y conversación en vivo.

### 6. Chat de Equipo en tiempo real
- Canales generales, chats por cliente y mensajes directos (DM) con diseño de burbujas diferenciadas estilo WhatsApp / Instagram DM.
- Respuestas citadas, `@menciones` con autocompletado por teclado, recibos de lectura (`Visto por...`), estado de presencia y guardado de mensajes al contexto de un cliente.
- **Adjuntos multimedia optimizados:** selector de emojis, buscador de GIFs (Giphy vía `/api/giphy`) y subida/pegado (`Ctrl+V`) de imágenes comprimidas en cliente a **WebP** (`≤ 880px`) hacia **Supabase Storage** (`chat-media`), manteniendo el consumo mínimo en Free Tier.

### 7. Comisiones & Honorarios (exclusivo Fanger)
- Cálculo automático mensual de entregables `PUB / DIS / VID` desde el Planificador multiplicado por tarifas unitarias configurables por integrante + registro de trabajos adicionales.

### 8. Performance, Caché y PWA
- Caché local *stale-while-revalidate* (`localStorage`) por agencia y carga incremental (*delta*) de mensajes por canal para recargas instantáneas sin re-consultar toda la base.
- Service Worker (`public/sw.js`), Web App Manifest (`app/manifest.ts`), historial de actividad filtrado por sección y centro de notificaciones.

---

## Estructura del repositorio

```text
companion_gest/
├── frontend/
│   ├── app/                  # Next.js 16 App Router (/, /planner, /clients, /tasks, /resources, /team, /commissions)
│   ├── components/           # Módulos UI por dominio + animaciones Framer Motion
│   ├── lib/                  # Store global, flavors, caché SWR, compresión media y clientes Supabase
│   ├── public/               # Assets por flavor, íconos PWA y Service Worker
│   └── styles/               # Design tokens multi-flavor y temas horarios
├── supabase/migrations/      # Esquema PostgreSQL normalizado, RLS, Storage y Realtime
├── docs/                     # Arquitectura, diseño, animaciones y roadmap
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

Editar `frontend/.env.local` con la URL y la anon key de tu proyecto Supabase. Con esas variables, `npm run dev` **carga el workspace real** (misma fuente que producción): auth, Postgres, Realtime y Storage.

```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key
GIPHY_API_KEY=tu-giphy-key-opcional
```

**Modo demo sin Supabase** (datos estáticos de muestra en `frontend/lib/seedData.ts`): agregá `MOCK_DATA=true` o `NEXT_PUBLIC_ENABLE_MOCK_DATA=true` en `.env.local`. Sin credenciales ni flag de mock, la app arranca vacía y pide login contra Supabase.

Iniciar servidor de desarrollo (desde `frontend/`):

```bash
cd frontend
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000). Si antes usaste mocks y ahora conectás Supabase, borrá el caché del flavor en DevTools → Application → Local Storage (`companion_ws_*`) o usá una ventana privada para evitar datos demo obsoletos.

### Scripts útiles

```bash
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

### Aprobación de nuevos registros

Ver [docs/SIGNUP-APPROVAL.md](./docs/SIGNUP-APPROVAL.md). En Vercel, además de las variables públicas de Supabase, configurá `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `SIGNUP_APPROVAL_SECRET` y opcionalmente `SIGNUP_APPROVAL_EMAIL` / `RESEND_FROM`.

---

## Autor & Licencia

- Desarrollado por **Ian Pontorno** — [ian-pontorno-portfolio.vercel.app](https://ian-pontorno-portfolio.vercel.app/)
- Licencia: MIT — ver [LICENSE](./LICENSE).
