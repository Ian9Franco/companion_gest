<p align="left">
  <img src="./frontend/public/companion.jpg" alt="Companion Gest" width="72" height="72" style="border-radius: 16px;" />
</p>

# Companion Gest

**Plataforma SaaS multi-agencia (marca blanca) de gestión operativa e inteligencia publicitaria**, construida con **Next.js 16**, **React 19**, **TypeScript** y **Supabase** (Auth, PostgreSQL con RLS, Realtime, Storage y Edge Functions).

Resuelve un problema real de agencias de marketing, diseño y desarrollo: centralizar en un solo sistema **clientes, planificación, tareas, chat interno, entregables en Drive, métricas reales de Meta Ads y ventas de Tiendanube** — con aislamiento estricto de datos y credenciales por agencia.

- **Demo en vivo:** [companion-gest.vercel.app](https://companion-gest.vercel.app/)
 feat/motion-squishy-liquid-system
- **Versión:** `v0.7.16` (`frontend/package.json`) · **82 migraciones SQL** · **66 tablas con RLS**

- **Privacidad:** [companion-gest.vercel.app/privacy](https://companion-gest.vercel.app/privacy)

- **Contexto completo para IAs / LLMs:** [`llms.txt`](https://raw.githubusercontent.com/Ian9Franco/companion_gest/main/llms.txt) · [`llms-full.txt`](https://raw.githubusercontent.com/Ian9Franco/companion_gest/main/llms-full.txt) (mapa técnico TVA + 28 docs)

---

## Por qué destaca técnicamente

### 1. Arquitectura Multi-Tenant Real (`flavor_id` + RLS)
Un mismo despliegue sirve múltiples agencias completamente aisladas en base de datos, sesiones, cachés, identidad visual y credenciales:

| Flavor | Marca / Tema | Aislamiento |
| --- | --- | --- |
| **Palo Alto** (`palo-alto`) | Borgoña/crema (3 horarios) | Espacio, clientes y tokens aislados por RLS |
| **Fanger Design** (`fanger`) | Monocromático + acentos amarillos | Espacio aislado + política manual de Meta Ads |
| **Companion Base** (`companion`) | Neutro editorial | Motor base sin branding |

- Validación server-side de sesión JWT SSR, membresía en `user_flavors`, `approval_status === 'approved'` y rol admin vía RPC `is_flavor_admin`.
- Acceso granular por cliente y plataforma/servicio con flujo de solicitud y aprobación ([docs/CLIENT-ACCESS.md](./docs/CLIENT-ACCESS.md)).

### 2. Seguridad y Criptografía en Servidor
- **AES-256-GCM** para secretos en reposo (tokens de Meta Ads y Pinterest, state OAuth), con IV aleatorio de 12 bytes, AuthTag de 16 bytes y AAD contextual por tenant (`meta-credential:<tenantId>`).
- Huellas **SHA-256** no reversibles para auditoría de credenciales sin exponer el token.
- Locks atómicos en DB (`meta_sync_status`), cooldown de 90s y *circuit breaker* contra rate limits de Meta (`4/17/32/613/8000x`).
- Telemetría operativa *fire-and-forget* hacia **Copenhagen Intelligence** con redacción obligatoria de secretos y textos de chat ([docs/copenhagen-telemetry.md](./docs/copenhagen-telemetry.md)).

### 3. Integraciones Reales en Producción
| Integración | Alcance técnico |
| --- | --- |
| **Meta Ads API** | Multi-token por flavor, filtro `allowed_account_ids`, cron diario (GitHub Actions `0 16 * * *`, 13:00 ART), política auto (System User Token) vs manual (User Token, tandas admin / 1×día no-admin), recomendaciones oficiales (`recommendations`), detección de token vencido (190) y previews HD/video. |
| **Tiendanube OAuth 2.0** | Vinculación por cliente, ingesta de órdenes y cruce con gasto en Meta Ads para calcular **ROAS web real**. |
| **Google Drive API v3** | OAuth limitado (`drive.file`), Google Picker, espacios compartidos/privados, cifrado AES-256-GCM y vínculo en tareas/publicaciones. |
| **Instagram & Competencia** | Feed orgánico, historias propias y stories/posts on-demand de competidores (proveedores 3rd-party con fallback, proxy de media y cuota diaria). |
| **Pinterest API v5** | Biblioteca visual compartida OAuth 2.0 de solo lectura + rotación manual de token cifrado desde UI. |
| **Planificador Smart (Orgánico ↔ Pauta)** | Separación nativa entre publicaciones orgánicas y anuncios (`Meta/Google/TikTok/LinkedIn Ads`), botón **"Pautar"** con ranking Meta (Tráfico/Interacción), **doble check automático con triple candado**, huella visual `dHash` + desempate opcional Gemini Vision, funnel de notificaciones/Web Push y acceso directo al **Campaign Manager** ([pauta/verificación](./docs/PLANIFICADOR-SMART-PAUTA-Y-VERIFICACION.md) · [arquitectura visual](./docs/ARQUITECTURA-VERIFICACION-VISUAL-Y-NOTIFICACIONES.md)). |
| **Supabase Realtime & Push** | Chat interno estilo Slack (canales, DMs, menciones, recibos, WebP en bucket privado `chat-media-private`), presencia en vivo y Web Push VAPID + emails con **Resend**. |

### 4. Operación diaria + Inteligencia
- **Dashboard (`/`)**, **Planificador (`/planner`)** (Agenda, Semana y Mes con drag & drop + informe PDF A4), **Clientes 360° (`/clients`)**, **Pauta (`/pauta`)**, **Tareas (`/tasks`)** (tablero 7 estados + subtareas + hilos), **Bitácora (`/bitacora`)**, **Recursos (`/resources`)**, **Equipo & Admin (`/team`)** y **Comisiones (`/commissions`)**.
- **Estudio de Prompts IA (`GlobalAiPromptDrawer`):** arma contexto real del cliente o cartera (Meta Ads, AdSets, mix de formatos, Tiendanube y notas) con apertura en 1 clic en ChatGPT / Claude / Gemini ([docs/CONECTAR-IA-EN-COMPANION.md](./docs/CONECTAR-IA-EN-COMPANION.md)).
- **Mapa técnico TVA (`/tva`):** grafo interactivo interno de **23 nodos**, **12 dominios** y **9 simulaciones end-to-end** definido en [`frontend/lib/tva/tvaPipelineData.ts`](https://raw.githubusercontent.com/Ian9Franco/companion_gest/main/frontend/lib/tva/tvaPipelineData.ts).

---

## Capturas

> Próximamente: capturas de Dashboard, Clientes 360° (Meta Ads + Tiendanube), Planificador y Pauta.

---

## Desarrollo local

### Requisitos
- Node.js 22+ (o 20+)
- Proyecto Supabase (migraciones en `supabase/migrations/`)

### Inicio rápido
```bash
cd frontend
npm install
cp .env.example .env.local
```

Editá `frontend/.env.local` con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`, o usá modo demo sin Supabase agregando `MOCK_DATA=true` / `NEXT_PUBLIC_ENABLE_MOCK_DATA=true`.

```bash
npm run dev
```

Abrí [http://localhost:3000](http://localhost:3000). Las variables opcionales de servidor (Meta, Drive, Pinterest, Resend, Tiendanube, Copenhagen) están documentadas en [`frontend/.env.example`](./frontend/.env.example).

### Scripts
```bash
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run test
npm --prefix frontend run build
node scripts/generate-llms-txt.mjs   # Regenera llms.txt y llms-full.txt
```

---

## Estructura del repositorio

```text
companion_gest/
├── .github/workflows/        # CI (typecheck, test, lint) y meta-sync.yml (cron diario 13:00 ART)
├── frontend/
│   ├── app/                  # Next.js 16 App Router (/, /clients, /pauta, /planner, /tasks, /bitacora, /resources, /team, /commissions, /tva, /api/*)
│   ├── components/           # Módulos UI (ai, auth, clients, dashboard, dynamicIsland, meta, pauta, planner, resources, tasks, team, tour, tva, ui)
│   ├── lib/                  # Store, flavors, crypto, meta, tiendanube, drive, pinterest, ai, activity, tva y caché SWR
│   ├── public/               # Assets, Service Worker (sw.js), llms.txt y llms-full.txt
│   └── styles/               # Tokens multi-flavor y temas horarios
├── supabase/migrations/      # 67 migraciones SQL canónicas
├── edge/                     # Edge Functions (task-push, signup-approval)
├── db/tests/                 # Pruebas DB en memoria con PGlite
├── scripts/                  # bump-version.mjs, generate-llms-txt.mjs
├── docs/                     # Documentación técnica y operativa (docs/env/ ignorado en git)
├── llms.txt                  # Índice compacto para LLMs
└── llms-full.txt             # Bundle único: README + grafo TVA + 25 docs
```

---

## Experiencia y extras (UI)
Capa opcional de polish sobre el motor operativo: toggle **Liquid Glass** persistido, temas automáticos por horario (`morning`, `afternoon`, `night`), monitor **AgentRelay** en la Dynamic Island, login **ASCII Liquid**, clima en Buenos Aires (OpenWeather server-side), tour guiado, caché SWR y widget multimedia local en dev.

---

## Documentación técnica
- Índice completo: [docs/README.md](./docs/README.md)
- Arquitectura y módulos: [docs/ARQUITECTURA-UI-Y-MODULOS.md](./docs/ARQUITECTURA-UI-Y-MODULOS.md)
- Multi-flavor y escalabilidad: [docs/FLAVORS-TEMAS-Y-ESCALABILIDAD.md](./docs/FLAVORS-TEMAS-Y-ESCALABILIDAD.md)
- Meta Ads onboarding: [docs/meta-ads-onboarding.md](./docs/meta-ads-onboarding.md)
- Para LLMs (todo en un archivo): [llms-full.txt](./llms-full.txt) ([raw](https://raw.githubusercontent.com/Ian9Franco/companion_gest/main/llms-full.txt))

---

## Autor & Licencia
Desarrollado por **Ian Pontorno** — [ian-pontorno-portfolio.vercel.app](https://ian-pontorno-portfolio.vercel.app/) · Licencia **MIT** ([LICENSE](./LICENSE)).
