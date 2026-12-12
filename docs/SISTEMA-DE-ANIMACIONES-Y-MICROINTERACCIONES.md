# Sistema de Animaciones y Microinteracciones — `companion_gest`

La fluidez animada es parte central de la identidad del producto: cada interacción debe sentirse **táctil, orgánica y con respuesta inmediata** (especialmente importante en una app *offline-first* donde las acciones locales ocurren al instante sin latencia de red).

---

## 1. Stack de Animación y Criterio de Uso

| Librería | Rol en `companion_gest` | Cuándo usarla |
| --- | --- | --- |
| **Framer Motion** *(Estándar principal)* | Transiciones de página (`AnimatePresence`), tabs con indicador compartido (`layoutId`), expansión *master-detail*, listas con `stagger`, drag-and-drop en planificador y micro-interacciones de botones/checkboxes. | 90% de las animaciones de UI y componentes React. |
| **Motion (Motion One)** | Micro-animaciones críticas en listas largas (ej. cientos de filas en móvil PWA) usando Web Animations API. | Cuando el rendimiento de scroll o el tamaño de bundle sea crítico. |
| **Lottie / dotLottie** | Ilustraciones vectoriales animadas para estados vacíos (`Sin tareas hoy`), bienvenida/onboarding o celebración sutil al completar un hito de cliente. | Elementos artísticos decorativos exportados, nunca para controles de UI. |
| **GSAP** *(Opcional / puntual)* | Secuencias complejas encadenadas (ej. tour guiado inicial o transición coreografiada de gráficos complejos). | Solo si Framer Motion no cubre una secuencia timeline multi-etapa. |

---

## 2. Presets de Física y Curvas (`lib/motion/presets.ts`)

Centralizar todas las físicas en un único módulo evita inconsistencias entre pantallas:

```ts
export const MOTION_SPRINGS = {
  // Tacto ágil para pills, tabs, checkboxes y badges
  snappy: { type: "spring", stiffness: 420, damping: 32, mass: 0.8 },
  // Suave y orgánico para tarjetas Bento, paneles y transiciones de layout
  gentle: { type: "spring", stiffness: 260, damping: 26, mass: 1 },
  // Rebote sutil para feedback positivo (completar tarea, soltar cápsula Gantt)
  tactile: { type: "spring", stiffness: 360, damping: 22, mass: 0.9 },
} as const;

export const MOTION_EASING = {
  editorial: [0.22, 1, 0.36, 1] as const, // Ease-out sedoso para entradas
};
```

### Reglas de Duración
- **Micro-interacciones (hover, tap, toggle):** `120ms – 200ms`.
- **Cambios de vista / paneles / *master-detail*:** `240ms – 350ms`.
- **Entrada inicial de dashboard (stagger):** máx. `30ms – 45ms` entre tarjetas; nunca superar `450ms` en total para no retrasar la lectura.

---

## 3. Coreografía por Módulo y Componente

### 3.1 Navegación y Layout Shell
- **Isla Oscura (`SidebarIsland`):**
  - El indicador activo (pill o punto rosa/violeta) usa `layoutId="sidebar-active-pill"` con `MOTION_SPRINGS.snappy`, deslizándose suavemente entre iconos al cambiar de ruta.
  - Al colapsar/expandir el sidebar en escritorio, el ancho anima con `gentle` y las etiquetas hacen fade rápido (`120ms`).
- **Buscador con Scope Chips (`GlobalTopbar`):**
  - Al enfocar el buscador, la barra se expande ligeramente (`scale: 1.01`, sombra suave) y los chips (`Clientes | Tareas | Recursos | Mensajes`) revelan un borde/fondo activo con `layoutId` o transición de color suave.

### 3.2 Dashboard "Hoy" (Bento + Master-Detail)
- **Entrada Bento:** Las 4 tarjetas pastel entran con `initial={{ opacity: 0, y: 12, scale: 0.98 }}` → `animate={{ opacity: 1, y: 0, scale: 1 }}` con `staggerChildren: 0.04` y curva `editorial`.
- **Motivo geométrico de fondo:** Al hacer *hover* sobre una tarjeta Bento, su forma SVG de fondo rota o se desplaza sutilmente (`rotate: 4deg`, `scale: 1.05`) dando sensación de profundidad física.
- **Filtros Pill por Cliente:**
  - Al seleccionar un cliente, las tarjetas y filas filtradas usan `AnimatePresence mode="popLayout"` + `layout` para reordenarse sin saltos bruscos.
- **Patrón Master-Detail Acoplado:**
  - Al pulsar una fila en `Tareas de Hoy`, el fondo pastel de selección usa `layoutId="selected-task-highlight"` para deslizarse de una fila a otra.
  - Simultáneamente, el panel derecho `Detalle de Tarea` actualiza su contenido con un crossfade direccional sutil (`x: 8 → 0`, `opacity: 0 → 1`, `180ms`) y adopta el borde/tinte del cliente seleccionado.
- **Anillos de Progreso (`ProgressRing`):**
  - El `strokeDashoffset` del SVG anima desde `circumference` hasta el porcentaje real al montar o cambiar de valor (`duration: 0.6`, `ease: editorial`).

### 3.3 Planificador Semanal, Mensual y Timeline (Gantt)
- **Cambio de modo (`Hoy | Semana | Mes | Timeline`):**
  - Indicador pill compartido con `layoutId="planner-view-tab"`.
  - El contenido del calendario transiciona con `AnimatePresence mode="wait"` (fade + desplazamiento horizontal de `12px`, `200ms`).
- **Cápsulas Gantt y Bloques Horarios (Drag & Drop):**
  - **Hover:** Elevación sutil (`y: -2`) y aumento de la sombra de color (*colored glow*).
  - **Al arrastrar (`whileDrag`):** `scale: 1.03`, `zIndex: 50`, sombra ampliada y guía visual en la columna/hora destino.
  - **Al soltar:** Encaje magnético (*snap*) a intervalos de 15/30 min o día completo con `MOTION_SPRINGS.tactile`.
- **Línea de Hora Actual:**
  - La pill de hora (`08:12` / `17:27`) incluye un punto indicador con un pulso muy sutil cada 4 segundos (opcional si `prefers-reduced-motion` está desactivado).
- **Checklist de Subtareas (`UpcomingInspector`):**
  - Al marcar una subtarea, el check dibuja su trazo SVG (`pathLength: 0 → 1`), la fila hace un micro-pulso (`scale: [1, 0.98, 1]`), el texto adquiere tachado suave y el contador/barra de `Project Status` (`19/31`) interpola suavemente su ancho.

### 3.4 Clientes, Recursos y Comunicación de Equipo
- **Tarjetas de Cliente (`ClientCard`):** Hover con elevación de `4px` y ligero zoom (`scale: 1.03`) en la ilustración/banner superior dentro de `overflow-hidden`.
- **Hilos y Chat de Equipo:**
  - Nuevos mensajes entran desde abajo (`y: 10 → 0`, `opacity: 0 → 1`, `MOTION_SPRINGS.snappy`).
  - Indicador de escritura (`"escribiendo..."`) con tres puntos en onda suave.
  - Tarjetas de reunión rápida (`Unirse`) con micro-pulso discreto cuando la llamada está activa.

---

## 4. Optimistic UI, Offline-First y Accesibilidad

1. **Feedback Optimista Inmediato:**
   - Como la app persiste localmente en SQLite (Tauri) o IndexedDB (Dexie), toda animación de completar, mover una cápsula en el calendario o enviar un mensaje se ejecuta **en el frame 0** tras la acción del usuario.
   - El badge de sincronización en la topbar cambia suavemente (`layout`) para reflejar `"Guardado local · Pendiente"` sin interrumpir el flujo visual.
2. **Respeto a `prefers-reduced-motion`:**
   - Envolver la aplicación en `<MotionConfig reducedMotion="user">` de Framer Motion.
   - Cuando el usuario tenga activada la reducción de movimiento en Windows o móvil, las traslaciones, rebotes y rotaciones se reemplazan automáticamente por transiciones de opacidad instantáneas o muy cortas (`100ms`), manteniendo intacta la legibilidad y el estado visual.
3. **Rendimiento en Tauri + PWA:**
   - Animar exclusivamente propiedades compuestas por GPU (`transform`, `opacity`, `clip-path`, `stroke-dashoffset`).
   - Evitar animar `width`, `height`, `top` o `left` directamente en grillas grandes; usar `transform` o `layout="position"` de Framer Motion.
