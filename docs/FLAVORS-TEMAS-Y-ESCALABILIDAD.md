# Flavors, Temas por Horario y Escalabilidad — `companion_gest`

Notas técnicas para extender la aplicación hacia producción con Supabase, Tauri y nuevas agencias.

---

## 1. Sistema de Flavors (`frontend/lib/flavors.ts`)
- **`companion`** es el motor base de gestión operativa y sincronización.
- **`Palo Alto`** es el primer *flavor* configurado (`ACTIVE_FLAVOR`), con su catálogo de servicios de marketing y desarrollo web (`Diseño de Flyers`, `Videos & Reels`, `Diseño de Marca`, `Gestión de Redes`, `Meta & Google Ads`, `Desarrollo Web`, `Landing Pages`, `E-Commerce & Mantenimiento`).
- Para dar de alta otra agencia: agregar una entrada en `FLAVORS` e insertar su fila en la tabla `public.flavors` de Supabase.

---

## 2. Tipografía y 3 Temas Automáticos por Horario
- **Fuentes (`frontend/app/layout.tsx`):**
  - Display: `Bricolage Grotesque` (`font-editorial`) para títulos con carácter.
  - UI: `DM Sans` para lectura limpia en tablas, tarjetas y móviles.
  - Monospace: `JetBrains Mono` para versiones (`v1.4.2`) y métricas tabulares.
- **Temas (`frontend/styles/tokens.css`):**
  - `morning` (06:00–12:59): Marfil luminoso `#FAF8F3`.
  - `afternoon` (13:00–19:59): Arena cálida vespertina `#F4EDE2`.
  - `night` (20:00–05:59): Grafito profundo `#111114` para trabajar de noche sin fatiga visual.
  - El atributo `data-theme` en `<html>` se actualiza automáticamente cada minuto desde `store.tsx`, o puede probarse manualmente desde el botón de tema en `GlobalTopbar.tsx`.

---

## 3. Ficha 360° de Cliente y División por Rubro
- **Página dedicada:** `/clients/[id]` (`frontend/app/clients/[id]/page.tsx`) reemplaza el modal para trabajar cómodamente con contactos, locales, protocolo de respuesta, brief, presupuestos, seguimiento de Meta/Google Ads y changelog web.
- **Solapas personalizadas:** El botón `+ Nueva solapa` crea pestañas propias por cliente (almacenadas en `client_custom_tabs` en Postgres).
- **Rubros:** Cuando la agencia supera los **10 clientes** (o al activar el botón `Por rubro`), se habilitan automáticamente los filtros por categoría (`Gastronomía`, `Indumentaria`, `Salud`, `Propiedades`, `Arquitectura & Diseño`, `E-Commerce`, `Tecnología & Fintech`, `Otros`).

---

## 4. Esquema Supabase Escalable (`supabase/migrations/`)
1. `0001_palo_alto_companion_schema.sql`: tablas base (`flavors`, `profiles` con icono único por flavor, `clients`, `tasks` con 6 estados, `resources`, `team_messages`, `notifications`, `sync_cursors`, `sync_changes`, `sync_receipts`) y políticas RLS.
2. `0002_normalized_agency_schema.sql`: normalización escalable en tablas relacionales independientes (`client_contacts`, `client_locations`, `client_custom_tabs`, `client_ads_tracking`, `client_web_changelog`, `task_assignees`, `task_subtasks`).
