# companion_gest

Aplicación para gestionar **tareas por cliente** con soporte **offline** y **sincronización bidireccional** entre escritorio (Windows) y web móvil (PWA).

## Alcance del MVP

El MVP cubre:

- Crear, editar, completar y eliminar tareas y clientes **sin conexión**, con persistencia local que sobrevive al cierre de la app.
- Subida y descarga de cambios vía **Supabase** (Postgres, Auth, RPC `push_mutation` / `pull_changes`).
- Un **espacio de trabajo** por cuenta, con varios clientes; resolución **manual** de conflictos y estado de sincronización visible.
- Datos básicos de clientes y tareas; informes, animaciones y ventana personalizada quedan fuera del MVP.

Especificación detallada: ver documentación del proyecto (MVP de tareas offline).

## Stack previsto

| Capa | Tecnología |
| --- | --- |
| UI | React, TypeScript, Next.js App Router |
| Escritorio | Next.js (`output: 'export'`) + **Tauri 2**; SQLite y `sqlx` en Rust |
| Web móvil | Next.js **PWA**, service worker, **Dexie** (IndexedDB) |
| Nube | Supabase (Postgres, Auth, `@supabase/supabase-js`) |
| Paquetes compartidos (futuro) | Dominio, UI, motor de sync (`LocalSyncStore`, `SyncTransport`) |

## Estructura del repositorio

En esta fase inicial el frontend vive en **`frontend/`** (elección explícita del equipo). La spec del MVP describe una organización tipo monorepo (`apps/desktop`, `apps/web`, `packages/*`, `supabase/migrations`); esa layout puede adoptarse más adelante sin cambiar el alcance funcional.

```
companion_gest/
├── frontend/          # Next.js (App Router, TypeScript) — punto de partida del MVP
├── docs/              # Documentación adicional (ver CONTRIBUTING)
├── README.md
├── LICENSE
└── CONTRIBUTING.md
```

Más adelante se esperan, entre otros:

- `apps/desktop` / empaquetado Tauri
- `apps/web` o variantes PWA si se separan del mismo código base
- `packages/domain`, `packages/ui`, `packages/sync`
- `supabase/migrations`

## Desarrollo local (frontend)

Requisitos: Node.js LTS y npm.

```bash
cd frontend
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). El scaffold aún no implementa funcionalidad del MVP.

## Licencia

MIT — ver [LICENSE](./LICENSE).

## Contribuir

Ver [CONTRIBUTING.md](./CONTRIBUTING.md).