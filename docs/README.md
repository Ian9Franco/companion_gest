# Documentación — `companion_gest`

Índice central de la documentación técnica, funcional y visual del proyecto.

## Arquitectura, diseño y plataforma

- **Arquitectura UI y Módulos Funcionales**: [ARQUITECTURA-UI-Y-MODULOS.md](./ARQUITECTURA-UI-Y-MODULOS.md) — pantallas reales (`/`, `/planner`, `/clients`, `/tasks`, `/bitacora`, `/resources`, `/team`, `/commissions`), store global, Realtime, SWR y APIs.
- **Flavors, Temas por Horario y Escalabilidad**: [FLAVORS-TEMAS-Y-ESCALABILIDAD.md](./FLAVORS-TEMAS-Y-ESCALABILIDAD.md) — sistema de marca blanca (`palo-alto`, `fanger`, `companion`), tipografía, 3 temas horarios, eventos estacionales y esquema de migraciones en Supabase.
- **Flavor por cuenta y login neutro (roadmap)**: [FLAVOR-POR-CUENTA-LOGIN-NEUTRO.md](./FLAVOR-POR-CUENTA-LOGIN-NEUTRO.md) — una URL para todas las agencias, sin selector en login ni dominios extra; flavor desde Supabase y `?alta=` en registro.
- **Estrategia de Almacenamiento (Supabase vs Local)**: [ESTRATEGIA-STORAGE-DB-Y-LOCAL-INDEX.md](./ESTRATEGIA-STORAGE-DB-Y-LOCAL-INDEX.md) — qué vive en Postgres, Supabase Storage (`chat-media-private`), Google Drive y `localStorage` / `localIndex.ts`.
- **Chat integrado (Slack-style, Vercel + Supabase Realtime)**: [CHAT-INTEGRADO.md](./CHAT-INTEGRADO.md) — modelo tipo Slack (no WhatsApp), capas Vercel/Supabase, WebSocket, Web Push y límites de PWA.
- **Estilo Artístico y Sistema Visual**: [ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md](./ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md) — dirección de arte, paleta editorial, isla oscura, motivos geométricos y Design Tokens.
- **Sistema de Animaciones y Microinteracciones**: [SISTEMA-DE-ANIMACIONES-Y-MICROINTERACCIONES.md](./SISTEMA-DE-ANIMACIONES-Y-MICROINTERACCIONES.md) — Framer Motion, presets de física (`lib/motion/presets.ts`), coreografía y accesibilidad.

## Producto y estrategia

- **Contrato de producto — Inteligencia y operaciones**: [CONTRATO-PRODUCTO-INTELIGENCIA-Y-OPERACIONES.md](./CONTRATO-PRODUCTO-INTELIGENCIA-Y-OPERACIONES.md) — centro de operaciones vs Frankenstein, capas Ops / Performance / Inteligencia, prioridad Meta → TikTok → LinkedIn / YouTube → Google Ads, Pinterest como inspiración, modelo de datos, checklist anti–“tech for tech” y alcance de Inteligencia v1.
- **IA en Companion — Roadmap técnico (Etapas 2 y 3)**: [IA-ROADMAP-ETAPAS-2-Y-3.md](./IA-ROADMAP-ETAPAS-2-Y-3.md) — evolución desde Etapa 1 («Analizar en tu IA») hacia Etapa 2 (BYOK cifrado por flavor con Gemini/OpenRouter, borrador ejecutivo PDF, diagnóstico estructurado JSON) y Etapa 3 (radar proactivo post-sync, memoria histórica y copiloto multi-cliente).
- **Google Drive — go-live definitivo**: [DRIVE-GO-LIVE.md](./DRIVE-GO-LIVE.md) — carpeta raíz `companion` (`1wyL3qoxk8HhYfXG6MkusYHECelQBgoXG`), variables Vercel, bloqueo por enlace público y secuencia de vinculación.

## Guías operativas y de despliegue

- **Google Drive en Companion**: [drive.md](./drive.md) — configuración OAuth (`drive.file`), Google Picker, cifrado AES-256-GCM, espacios de equipo/privados y adjuntos en tareas.
- **Meta Ads — onboarding seguro por flavor**: [meta-ads-onboarding.md](./meta-ads-onboarding.md) — System User solo `ads_read`, tokens aislados por flavor (`META_TOKEN_ENV_BY_FLAVOR`), switches por workspace, kill switch, cron 13:00 ART y checklist de alta.
- **Acceso granular a clientes**: [CLIENT-ACCESS.md](./CLIENT-ACCESS.md) — solicitudes de acceso completo o parcial por plataforma/servicio, aprobación admin, RLS y pruebas con PGlite.
- **Aprobación manual de registros**: [SIGNUP-APPROVAL.md](./SIGNUP-APPROVAL.md) — flujo de registro pendiente, webhook `pg_net` + Resend, variables en Vercel/Vault y panel admin.
- **Asignación de tareas (creador vs responsable)**: [ASIGNACION-TAREAS.md](./ASIGNACION-TAREAS.md) — diferencia entre `created_by` y `assignee_ids`, creación en Planificador/Hoy y cálculo en Comisiones.
- **Tomar una tarea (asignación rápida)**: [TOMAR-TAREA.md](./TOMAR-TAREA.md) — cuándo aparece el botón **Tomar**, dónde se muestra y permisos.

## Especificación fundacional (histórica)

- **Especificación MVP (tareas offline)**: [MVP-TAREAS-OFFLINE.md](./MVP-TAREAS-OFFLINE.md) — diseño fundacional de referencia para sincronización offline-first (`LocalSyncStore`, Tauri/Dexie, `push_mutation`/`pull_changes`). La app actual en producción opera conectada a Supabase con caché SWR y Realtime.

---

El [README de la raíz](../README.md) resume el alcance, stack, variables de entorno y comandos de desarrollo.
