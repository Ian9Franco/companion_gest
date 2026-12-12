# Arquitectura UI y Módulos Funcionales — `companion_gest`

Este documento traduce el estilo visual definido en [ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md](./ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md) en pantallas, módulos funcionales y estructura de componentes Next.js para cubrir **gestión de tareas por cliente, calendarización, planificador semanal/mensual, recursos y comunicación de equipo**.

> **Compatibilidad Offline-First:** Todas las vistas consumen el repositorio local (`LocalSyncStore` — SQLite/Tauri o IndexedDB/Dexie) definido en [MVP-TAREAS-OFFLINE.md](./MVP-TAREAS-OFFLINE.md) y muestran el estado de sincronización sin bloquear la interacción del usuario.

---

## 1. Mapa de Módulos y Pantallas

### 1.1 Barra Lateral Flotante (Isla Oscura) y Topbar Global
- **Isla Oscura (`SidebarIsland`):**
  - **General:** `Hoy` (Dashboard), `Planificador` (Calendario / Gantt), `Clientes`, `Tareas`.
  - **Colaboración y Activos:** `Recursos` (Biblioteca y herramientas), `Equipo` (Chat, menciones y estado).
  - **Pie:** Indicador de estado de sincronización (punto verde/ámbar/rojo), `Ajustes` y avatar del usuario.
- **Topbar (`GlobalTopbar`):**
  - **Buscador con Scope Chips** (inspirado en *Intelly*): `Buscar...` + pills seleccionables `En: Clientes | Tareas | Recursos | Mensajes` para filtrar instantáneamente sin cambiar de ruta.
  - **Acciones rápidas:** Botón pill negro `+ Nueva tarea / evento`, indicador de conexión/sync (`Sincronizado` / `Offline · 3 pendientes`) y centro de notificaciones.

---

### 1.2 Módulo 1: Dashboard "Hoy" (Bento Editorial + Master-Detail)
Inspirado en la combinación de *Intelly Dashboard* y *Sophia*:

1. **Cabecera con Saludo y Filtros por Cliente:**
   - Saludo dinámico (`"Buenos días, [Nombre]"` + subtítulo resumen: `"12 tareas activas en 4 clientes · 2 bloques en vivo hoy"`).
   - **Tira de Filtros Pill por Cliente:** Pill `"Todos los clientes"` + una pill por cliente activo con su **icono/monograma en caja pastel** y color identitario. Al pulsar un cliente, todo el dashboard filtra sus métricas y tareas.
2. **Bento Grid de Métricas (4 tarjetas con motivos geométricos):**
   - **Tarjetas activas (Ámbar `#FCE694`):** Mini-gráfico de barras por carga de trabajo o cliente + motivo cruz.
   - **Resumen de ritmo / entregas (Rosa `#F6C8E4`):** Sparkline orgánico de tareas completadas en la semana + motivo corazón/onda.
   - **Estado por prioridad / salud (Salvia `#B3C48A`):** Desglose (`Al día`, `En riesgo`, `Bloqueadas`) + motivo triángulo.
   - **Tiempo y sesiones de equipo (Lavanda `#C3D7F7`):** Horas planificadas vs. reuniones + motivo estrella.
3. **Zona Inferior: Lista `Tareas de Hoy` + Inspector `Detalle` (Patrón Master-Detail Acoplado):**
   - Columna izquierda: Filas tipo pill con icono de cliente, título de tarea, horario/vencimiento y anillo SVG de progreso (%).
   - Al seleccionar una fila, la fila adopta el color pastel del cliente (ej. rosa `#F6C8E4`) y **se acopla visualmente** a la tarjeta derecha (`Detalle de Tarea`), donde se muestran tags, descripción, recursos vinculados, subtareas y acceso directo al hilo de equipo.
4. **Right Rail (`Agenda del Día`):**
   - **Mini-Calendario Mensual:** Selector de mes en pill rosa/acento, columna de número de semana (`W23..W27`) y día activo resaltado en círculo.
   - **Timeline del Día (`Today's timeline`):** Bloques horarios desde las 07:00 con línea de hora actual (`08:12`), avatares de participantes y botón `Ver detalle`.

---

### 1.3 Módulo 2: Calendarización y Planificador (Semanal / Mensual / Timeline Gantt)
Inspirado en *Intelly Schedule* y *Project Tasks*:

- **Selector de Vista en Topbar de Módulo:** Pill segmentada con indicador animado (`Hoy | Semana | Mes | Timeline`).
- **Vista Semanal (`WeekPlanner`):**
  - 7 columnas (`LUN` a `DOM`), día actual resaltado en pill negra (`JUE 14/05`).
  - Línea horizontal punteada con pill de hora actual.
  - **Bloques de eventos/tareas:** Tarjetas redondeadas de color pastel según cliente o tipo (`Trabajo profundo`, `Reunión cliente`, `Entrega`), con hora, avatares del equipo, badge de estado (`En progreso...`, `Pendiente`) y botón `Unirse` si tiene enlace de videollamada.
  - Soporta **arrastrar y soltar (drag & drop)** entre horas/días y redimensionar duración.
- **Vista Mensual (`MonthPlanner`):**
  - Grilla mensual limpia con píldoras compactas por día (color del cliente + título corto), indicador `+N más` que abre un popover animado, y panel lateral con el resumen del día seleccionado.
- **Vista Timeline / Gantt de Cápsulas (`ProjectTimeline` — Ref. *Project Tasks*):**
  - Eje superior por días/semanas y **línea vertical coral de tiempo real**.
  - **Barras de tarea tipo cápsula (`rounded-full`)** con *colored glow shadow*, stack de avatares a la izquierda, título de la tarea y **chips de herramientas/recursos** (ej. Figma, Meet, Docs) a la derecha.
  - **Panel Inspector Derecho (`Upcoming / Seleccionada`):** Muestra la hora clave, barra vertical de color del cliente, participantes, herramientas vinculadas, **checklist interactiva de subtareas** y tarjeta inferior de **Estado del Proyecto** (`19/31` + barra porcentual).

---

### 1.4 Módulo 3: Clientes (Directorio + Ficha 360°)
Inspirado en las tarjetas de curso de *Sophia*:

- **Vista Grid de Clientes:**
  - Tarjetas blancas redondeadas con **banner superior ilustrado/gradiente suave** en el color del cliente, badge de estado/próximo hito (`Próxima entrega: Jue`), stack de avatares asignados y anillo de progreso global.
- **Vista Ficha de Cliente (al abrir un cliente):**
  - Pestañas internas: `Tareas` | `Calendario` | `Recursos` | `Equipo y Notas`.
  - Lista de tareas en progreso con anillo de progreso SVG, cantidad de recursos adjuntos (`5 Recursos`), tiempo estimado y CTA (`Abrir` / `Continuar`).

---

### 1.5 Módulo 4: Tareas y Subtareas (Motor Operativo)
Compatible con la tabla `tasks` del MVP offline y extensible con campos ricos:

- **Vistas disponibles:** Lista agrupada por cliente, Kanban táctil (columnas `Por hacer`, `En progreso`, `En revisión`, `Completado`) o Timeline.
- **Anatomía de una Tarea:**
  - Pertenece a un `client_id` y `workspace_id`.
  - Título, descripción breve, estado, fecha/hora programada (`scheduled_start`, `scheduled_end`) o vencimiento (`YYYY-MM-DD`).
  - **Subtareas:** Checklist ligera almacenada con la tarea para actualizar el porcentaje del anillo de progreso en tiempo real.
  - **Asignados:** Lista de miembros del equipo (avatares).
  - **Recursos vinculados:** Referencias a archivos, enlaces o herramientas.

---

### 1.6 Módulo 5: Recursos (Biblioteca por Cliente y Tarea)
- **Propósito:** Centralizar entregables, enlaces de trabajo y herramientas sin salir de la app.
- **Tipos de recurso:**
  - `Enlace / Herramienta` (Figma, Notion, Google Drive, Meet, GitHub) con icono reconocible en chip circular.
  - `Archivo / Documento` (PDF, imagen, briefing) con vista previa o apertura local/remota.
  - `Credencial / Nota de referencia` (solo metadatos seguros o enlaces internos).
- **Organización:** Filtrable por cliente, tipo de herramienta o tarea asociada. En escritorio (Tauri) puede abrir enlaces externos o carpetas locales; en PWA abre enlaces y previsualizaciones en caché cuando estén disponibles.

---

### 1.7 Módulo 6: Comunicación entre el Equipo
Integrado de forma orgánica sin convertirse en un clon pesado de Slack:

1. **Hilos Contextuales por Tarea y Cliente:**
   - Cada tarjeta de detalle (en Dashboard, Gantt o Ficha de Cliente) incluye una pestaña o sección inferior de **Actividad y Comentarios** con menciones `@miembro` y adjunto rápido de recursos.
2. **Canal de Equipo (`Equipo` en la isla oscura):**
   - Vista dividida: lista de canales por cliente + hilo general del equipo.
   - Tarjetas especiales dentro del chat para **compartir una tarea** (preview tipo cápsula clickable) o **lanzar/unirse a una reunión rápida** (tarjeta con botón `Unirse` estilo *Intelly*).
3. **Presencia y Estado:**
   - Indicadores sutiles en los avatares del equipo (`En línea`, `En reunión`, `Foco`).
   - En modo **offline**, los mensajes escritos quedan en cola local con marca `"Pendiente de envío"` y se sincronizan al recuperar conexión.

---

## 2. Arquitectura de Carpetas y Componentes (Next.js App Router)

Respetando las reglas del proyecto (**sin carpeta `src/`** en `frontend/`, componentes modulares **≤ 600 líneas funcionales** y separación clara):

```text
frontend/
├── app/
│   ├── layout.tsx                 # Carga de fuentes, Theme/Tokens y AppShell
│   ├── page.tsx                   # Módulo 1: Dashboard "Hoy" (Bento + Master-Detail)
│   ├── planner/
│   │   └── page.tsx               # Módulo 2: Semanal / Mensual / Gantt Timeline
│   ├── clients/
│   │   ├── page.tsx               # Módulo 3: Directorio de clientes
│   │   └── [id]/page.tsx          # Ficha 360° del cliente
│   ├── tasks/
│   │   └── page.tsx               # Módulo 4: Vista dedicada de tareas y subtareas
│   ├── resources/
│   │   └── page.tsx               # Módulo 5: Biblioteca de recursos por cliente
│   └── team/
│       └── page.tsx               # Módulo 6: Comunicación de equipo y canales
├── components/
│   ├── layout/
│   │   ├── SidebarIsland.tsx      # Isla oscura flotante + nav móvil
│   │   ├── GlobalTopbar.tsx       # Buscador con scope chips + sync badge
│   │   └── RightRail.tsx          # Contenedor del panel derecho contextual
│   ├── ui/                        # Primitivas reutilizables del sistema visual
│   │   ├── BentoCard.tsx          # Tarjeta pastel con motivo SVG geométrico
│   │   ├── PillFilter.tsx         # Filtro pill con caja de icono pastel
│   │   ├── AvatarStack.tsx        # Stack de avatares con contador "+N"
│   │   ├── ProgressRing.tsx       # Anillo SVG animado (simple y segmentado)
│   │   └── ResourceChip.tsx       # Chip circular de herramienta/archivo
│   ├── planner/
│   │   ├── WeekGrid.tsx           # Grilla semanal + línea de hora actual
│   │   ├── MonthGrid.tsx          # Grilla mensual compacta
│   │   ├── GanttTimeline.tsx      # Cápsulas con colored glow y drag-and-drop
│   │   └── UpcomingInspector.tsx  # Panel derecho de subtareas y progreso
│   ├── clients/
│   │   └── ClientCard.tsx         # Tarjeta con banner orgánico y métricas
│   ├── tasks/
│   │   ├── MasterDetailList.tsx   # Lista acoplada a tarjeta de detalle
│   │   └── SubtaskChecklist.tsx   # Checklist interactiva optimista
│   └── team/
│       ├── TaskThread.tsx         # Hilo de comentarios dentro de una tarea
│       └── TeamChannel.tsx        # Vista de canales por cliente y equipo
├── lib/
│   ├── motion/
│   │   └── presets.ts             # Springs, easings y variants centralizados
│   └── sync/                      # Adaptadores LocalSyncStore (Dexie / Tauri SQLite)
└── styles/
    └── tokens.css                 # Variables CSS de color, radios, sombras y tipografía
```

### Reglas de Modularidad
1. Ningún archivo de componente debe superar las **600 líneas funcionales**. Si `WeekGrid.tsx` o `GanttTimeline.tsx` crecen por lógica de drag-and-drop, extraer hooks dedicados (`useCalendarDrag.ts`, `useTimelineScale.ts`) y subcomponentes (`TimeMarkerLine.tsx`, `EventBlock.tsx`).
2. Los colores de cliente nunca se hardcodean en componentes: se resuelven mediante un mapa de tokens (`CLIENT_PALETTES`) que devuelve `{ bg, motif, accent, glow }`.
