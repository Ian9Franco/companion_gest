# companion_gest · Flavor: Palo Alto

Aplicación web y PWA *offline-first* para gestión integral de agencia de marketing y desarrollo web: **clientes (ficha 360°), tareas y publicaciones, planificador semanal/mensual/Gantt, recursos compartidos y comunicación interna de equipo**.

## Capacidades principales

- **Flavors (Marca Blanca):** Motor base `companion` configurado inicialmente para la agencia **Palo Alto** (`frontend/lib/flavors.ts`).
- **Perfiles de equipo e iconos únicos:** Acceso por integrante con 4 iconos exclusivos (`Estrella`, `Brújula`, `Llama`, `Rayo`) sin repetición entre miembros y color personal libre.
- **3 Temas automáticos por horario:** Mañana (`06:00–12:59`), Tarde (`13:00–19:59`) y Noche (`20:00–05:59`), con tipografía `Bricolage Grotesque` + `DM Sans` + `JetBrains Mono`.
- **Dashboard "Hoy":** Saludo dinámico según la hora, sugerencia inteligente estilo asistente, pulso de carga por integrante, KPIs Bento animados y lista *Master-Detail* acoplada.
- **Planificador y Estados de Agencia:** Vistas **Semana**, **Mes** y **Timeline Gantt** con 6 estados (`A planificar`, `Planificada`, `En progreso`, `En revisión`, `Completada`, `Descartada`).
- **Clientes 360° (`/clients/[id]`):** Página dedicada con contactos, locales, protocolo de respuestas, brief, estrategia, promos, presupuestos, seguimiento de Meta/Google Ads/Mailing, changelog web y **solapas personalizadas** (`+ Nueva solapa`), más agrupación automática por rubro al superar 10 clientes.
- **Notificaciones & PWA:** Centro de notificaciones interno + soporte de Web Push / Service Worker (`public/sw.js` + `app/manifest.ts`) para avisos tipo app nativa en móvil.
- **Base de datos Supabase:** Migraciones SQL normalizadas y listas en `supabase/migrations/`.

## Estructura del repositorio

```text
companion_gest/
├── frontend/               # Next.js 16 (App Router, TypeScript, Tailwind v4, Framer Motion)
├── supabase/migrations/    # Esquema PostgreSQL escalable + RLS + tablas de sync
├── docs/                   # Documentación de diseño, animaciones, arquitectura y MVP offline
├── inspo/                  # Referencias visuales del proyecto
└── README.md
```

## Desarrollo local

```bash
cd frontend
npm install
npm run dev
```

Abrir `http://localhost:3000`. Ver [docs/README.md](./docs/README.md) para la documentación completa.

## Autor & Licencia

- Portfolio: [ian-pontorno-portfolio.vercel.app](https://ian-pontorno-portfolio.vercel.app/)
- Licencia: MIT — ver [LICENSE](./LICENSE).
