# Flavors, Temas por Horario y Escalabilidad — `companion_gest`

Arquitectura de marca blanca, identidad visual dinámica y aislamiento multi-agencia en Supabase.

---

## 1. Sistema de Flavors (`frontend/lib/flavors.ts`)

Companion Gest separa identidad visual, catálogo de servicios y datos operativos mediante `flavor_id`:

| Flavor | ID | Agencia | Paleta base |
| --- | --- | --- | --- |
| **Palo Alto** *(default)* | `palo-alto` | Palo Alto (`Marketing, Diseño & Desarrollo Web`) | Bordó ciruela `#4A1426`, Vino `#6B1F42`, Oliva `#A09C3E`, Crema `#EFE8D2`, Rosa `#D9A7A8` |
| **Fanger Design** | `fanger` | Fanger Design (`Marketing Digital, Diseño & Performance`) | Negro `#0F0F10`, Azul `#12367A`, Amarillo `#FACC15`, Blanco `#F8F8F7` |
| **Companion Base** | `companion` | Companion Base (`Espacio de trabajo general`) | Carbón `#141413`, Azul `#3B82F6`, Salvia `#B3C48A`, Marfil `#FAF8F3` |

### Feature flags por flavor (`FlavorFeatures`)
Cada flavor define qué capacidades están habilitadas:
- `commissions`: módulo de Comisiones & Honorarios (`/commissions`).
- `perPlatformStatus`: estado independiente por plataforma en el Planificador (`A realizar / Programado / Publicado`).
- `productionCounters`: contadores `PUB / DIS / VID` por entregable.
- `teamChat`: chat en tiempo real y mensajes directos.
- `internalWikiResources`: recursos internos (SOPs) con comentarios y fijado.
- `allowInternalTasks`: tareas internas o personales sin cliente obligatorio.

Actualmente los 3 flavors tienen todas estas capacidades activas. Para dar de alta una nueva agencia: agregar su definición en `FLAVORS` (`frontend/lib/flavors.ts`), sumar sus assets en `frontend/public/flavors/<id>/` y registrar la agencia en Supabase.

---

## 2. Tipografía, 3 Temas Horarios y Eventos Estacionales

- **Fuentes (`frontend/app/layout.tsx`):**
  - Display: `Bricolage Grotesque` (`font-editorial`) para títulos y saludos.
  - UI: `DM Sans` para lectura en tablas, tarjetas y móvil.
  - Monospace: `JetBrains Mono` para versiones (`v0.4.0+<sha>`) y métricas tabulares.
- **Temas por horario (`frontend/styles/tokens.css`):**
  - `morning` (06:00–12:59): Marfil luminoso `#FAF8F3`.
  - `afternoon` (13:00–19:59): Arena cálida vespertina `#F4EDE2`.
  - `night` (20:00–05:59): Grafito profundo `#111114` para trabajar de noche sin fatiga visual.
  - El atributo `data-theme` en `<html>` se actualiza automáticamente desde `store.tsx` y puede alternarse manualmente desde `GlobalTopbar.tsx`.
- **Eventos estacionales (`frontend/lib/seasonalEvents.ts` y `frontend/styles/seasonal.css`):**
  - Modos temporales automáticos por fecha (ej. `doomsday-christmas`, `new-year`) con preferencia configurable por usuario (`auto`, evento específico u `off`) desde `SeasonPicker.tsx` / `SidebarSeason.tsx`.

---

## 3. Ficha 360° de Cliente y División por Rubro

- **Página dedicada (`/clients/[id]`):** ficha completa con contactos, locales, protocolo de respuestas, brief, estrategia, promociones, presupuesto/fee, seguimiento de Ads (Meta/Google/Mailing), changelog web, notas guardadas desde el chat, presets de publicación e historial.
- **Solapas personalizadas:** creación de pestañas propias por cliente (`client_custom_tabs`).
- **Rubros:** filtrado y gestión de rubros predefinidos y personalizados (`INDUSTRY_CATEGORIES` + rubros creados por el equipo).

---

## 4. Aislamiento Multi-Agencia y Migraciones SQL

Las migraciones viven en `db/migrations/` (historial completo) y `supabase/migrations/` (migraciones recientes + Drive):

- **Aislamiento por `flavor_id` y RLS:** `current_user_flavor()` devuelve `NULL` hasta que la cuenta está aprobada (`profiles.approval_status = 'approved'`), bloqueando el acceso al workspace.
- **Onboarding y solicitudes cross-flavor:**
  - `20261213230000_multi_agency_isolation.sql`: aislamiento estricto entre agencias.
  - `20261214150000_private_onboarding_and_chat_media.sql`: invitaciones privadas (`agency_profile_invitations`) y bucket privado `chat-media-private`.
  - `20261214180000_signup_approval.sql` y `20261215140000_signup_approval_vercel_admin.sql`: aprobación manual de registros.
  - `20261215150000_flavor_access_requests.sql`: solicitudes de acceso a otros flavors.
  - `20261215170000_client_access.sql` y `20261215180000_client_access_admin_cross_flavor.sql`: acceso granular a clientes (`client_assignments`, `client_access_requests`).
  - `20261216190000_drive_spaces.sql` y `20261216200000_task_drive_refs.sql`: espacios de Google Drive y referencias en tareas/publicaciones.
