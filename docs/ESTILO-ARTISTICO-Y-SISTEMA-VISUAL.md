# Estilo Artístico y Sistema Visual — `companion_gest`

Este documento define la **dirección de arte**, la **identidad visual** y los **Design Tokens** de `companion_gest`. Surge de sintetizar las cuatro referencias visuales del proyecto para lograr una interfaz con personalidad artística marcada, cálida, táctil y altamente legible para gestionar clientes, tareas, calendario, recursos y comunicación de equipo.

---

## 1. Interpretación de las referencias (Concepto Artístico)

Las cuatro imágenes comparten una sensibilidad moderna que rompe con el SaaS gris y genérico. Su fusión da lugar al estilo **"Warm Editorial Bento + Tactile Pill Timeline"**:

1. **Calidez Editorial y Contraste de Alto Impacto (Refs. *Intelly* — Dashboard y Billing/Schedule):**
   - **Lienzo marfil/crema (`#FAF8F3`)** en lugar de blanco clínico, combinado con una **barra lateral tipo "isla flotante" en negro carbón (`#121212`)** de esquinas muy redondeadas.
   - **Tarjetas Bento en colores pastel curados** (amarillo manteca, rosa empolvado, verde salvia/oliva, azul lavanda) que codifican áreas o métricas sin saturar la vista.
   - **Motivos geométricos sutiles en el fondo de las tarjetas** (cruces, corazones, triángulos, destellos al 8-12% de opacidad en tono sobre tono) que aportan el toque artístico e ilustrativo sin competir con los datos.
   - **Enmarcado limpio:** Contenedores con bordes finos (`1px`) y radios generosos, creando bloques claramente delimitados.

2. **Suavidad Orgánica, Gamificación y Progreso Visual (Ref. *Sophia / EdTech*):**
   - **Tarjetas blancas elevadas** con bordes suaves y sombras difusas casi imperceptibles sobre fondo cálido.
   - **Tipografía con carácter en los saludos y títulos principales** (estilo editorial/semi-serif o display geométrica con peso audaz) que humaniza la herramienta (`"Buenos días, [Nombre]"`).
   - **Pills de filtro con icono en caja pastel** para cambiar rápidamente entre clientes o categorías.
   - **Visualización de progreso inmediata:** Anillos SVG segmentados multicolor y mini-donuts porcentuales en cada fila de tarea o proyecto.

3. **Timeline Táctil, Cápsulas Luminosas y Foco en Equipo (Ref. *Project Tasks*):**
   - **Barras de tareas tipo cápsula (`9999px` radius)** en el planificador/Gantt con **sombra de color difusa (*colored glow*)** acorde a su categoría o cliente.
   - **Presencia humana constante:** Stacks de avatares circulares incrustados dentro de las propias barras de tareas y bloques de calendario.
   - **Chips de recursos integrados:** Pequeños iconos de herramientas/archivos (Figma, Meet, Docs, enlaces) directamente acoplados a la cápsula de la tarea.
   - **Panel inspector derecho (`Upcoming`):** Muestra el bloque activo, participantes, recursos y subtareas interactivas en un solo vistazo.

---

## 2. Paleta de Color y Design Tokens

### 2.1 Superficies y Estructura
| Token CSS | Valor Hex | Uso |
| --- | --- | --- |
| `--bg-canvas` | `#FAF8F3` | Fondo principal de la aplicación (marfil cálido). |
| `--bg-canvas-alt` | `#F2EFE9` | Fondo secundario para rieles, agrupadores y estados de reposo. |
| `--bg-surface` | `#FFFFFF` | Tarjetas principales, modales, filas de lista y paneles inspectores. |
| `--bg-sidebar-island` | `#121212` | Contenedor flotante de navegación izquierda (isla oscura). |
| `--bg-sidebar-hover` | `#1F1F22` | Estado hover dentro de la isla oscura. |
| `--border-subtle` | `#E6E2D8` | Bordes de tarjetas, divisores de grilla horaria y contornos de inputs. |
| `--border-strong` | `#1A1A1A` | Bordes de énfasis (estilo editorial) o botones primarios en contorno. |

### 2.2 Texto e Iconografía
| Token CSS | Valor Hex | Uso |
| --- | --- | --- |
| `--text-primary` | `#141413` | Títulos, cifras KPI, encabezados de tareas. |
| `--text-secondary` | `#5C5A55` | Subtítulos, metadatos, horas, descripciones de cliente. |
| `--text-muted` | `#9A968E` | Placeholders, días inactivos del mini-calendario, etiquetas auxiliares. |
| `--text-on-dark` | `#F7F5F0` | Texto e iconos sobre la isla oscura y botones negros. |

### 2.3 Paleta Pastel Editorial (Bento KPIs, Clientes y Estados)
Cada color incluye su **fondo pastel**, su **motivo/borde tono-sobre-tono** y su **acento intenso** para gráficos o barras Gantt:

| Familia | `--pastel-bg` | `--pastel-motif` | `--accent-vivid` | Uso sugerido |
| --- | --- | --- | --- | --- |
| **Ámbar / Manteca** | `#FCE694` | `#EED06B` | `#F59E0B` | Planificación, reuniones de equipo, carga media. |
| **Rosa / Coral Suave** | `#F6C8E4` | `#E5A7CD` | `#EC4899` | Cliente destacado, estado activo / en progreso, selección *master-detail*. |
| **Salvia / Oliva** | `#B3C48A` | `#95A86A` | `#22C55E` | Tareas completadas, salud del proyecto, entregas a tiempo. |
| **Lavanda / Cielo** | `#C3D7F7` | `#9FBCEB` | `#3B82F6` | Sesiones, llamadas, recursos compartidos, sincronización. |
| **Melocotón / Terracota** | `#FAD4C0` | `#EBB498` | `#F97316` | Urgencias, bloqueos, fechas límite próximas. |
| **Violeta Eléctrico** | `#E5DEFF` | `#C7B8FF` | `#6D28D9` | Diseño / UX, foco creativo, indicador de ítem activo. |

### 2.4 Semántica de Sincronización (Offline-First)
Para respetar el alcance de `companion_gest` sin romper la estética:
- **Sincronizado:** `#22C55E` (punto sutil verde salvia).
- **Pendiente local (outbox):** `#F59E0B` (pill ámbar suave con pulso discreto).
- **Conflicto / Atención:** `#EF4444` (coral intenso con badge accionable).
- **Sin conexión:** `#5C5A55` (badge neutro en la topbar con icono de nube tachada).

---

## 3. Tipografía y Jerarquía

Se recomienda combinar **tres familias** (cargadas vía `next/font/google` o local para soportar modo offline en escritorio/PWA):

1. **Display / Saludos y Títulos de Vista:** `Fraunces` o `Instrument Serif` (para el saludo editorial `"Buenos días, [Usuario]"` si se busca calidez artística) o `Plus Jakarta Sans` en peso `700/800` con tracking `-0.03em` para títulos de sección (`"Tareas de Proyecto"`, `"Planificador"`).
2. **UI / Cuerpo y Controles:** `Plus Jakarta Sans` o `Inter` (pesos `400`, `500`, `600`, `700`). Legibilidad óptima en tablas, tarjetas pequeñas y móviles.
3. **Numérica / Horas y Contadores:** `tabular-nums` activado (`font-variant-numeric: tabular-nums`) en todas las horas (`08:12`, `17:30`), contadores (`19/31`) y métricas para evitar saltos visuales al animar o actualizar en vivo.

---

## 4. Geometría, Sombras y Motivos Artísticos

### 4.1 Radios de Borde
- **Isla Sidebar y Contenedor Principal:** `24px` (`rounded-3xl`).
- **Tarjetas Bento y Paneles Inspectores:** `20px` (`rounded-[20px]`).
- **Tarjetas de Evento en Calendario / Sub-tarjetas:** `14px` (`rounded-xl`).
- **Botones primarios, filtros, barras Gantt y badges:** `9999px` (`rounded-full`).

### 4.2 Sombras (Elevación Suave + Glow de Color)
- **Tarjeta estándar sobre lienzo crema:** Sin sombra pesada; usar `border: 1px solid var(--border-subtle)` + `0 2px 10px rgba(20, 20, 19, 0.03)`.
- **Tarjeta flotante / Inspector / Popover:** `0 12px 32px -8px rgba(20, 20, 19, 0.08)`.
- **Cápsulas Gantt (Ref. *Project Tasks*):** Sombra tintada con el color de la barra al 25-30% de opacidad:
  `0 8px 20px -4px color-mix(in srgb, var(--bar-color) 32%, transparent)`.

### 4.3 Motivos Artísticos en Tarjetas (Firma Visual)
Para replicar el carácter artístico de la referencia *Intelly*:
- Cada tarjeta KPI Bento lleva **una forma geométrica SVG abstracta** posicionada en la esquina inferior/superior derecha, recortada por `overflow-hidden`, en color `--pastel-motif` (ej. cruz redondeada, corazón geométrico, triángulo suave, estrella de 8 puntas).
- En la vista de **Clientes** o **Proyectos destacados**, las cabeceras de tarjeta usan **mini-ilustraciones o gradientes orgánicos suaves** (estilo *Sophia*) con el color identitario del cliente.
- **Línea de tiempo real:** Una línea fina horizontal (en vista Semanal/Día) o vertical (en vista Gantt) en color coral/rosa (`#EC4899` / `#F43F5E`) con una **pill de hora actual** (`08:12`) anclada en el extremo.

---

## 5. Estructura Espacial (Layout Shell)

```text
+-------------------------------------------------------------------------+
| [Isla Oscura] | [Topbar: Buscador inteligente + Chips + Estado Sync]    |
|  Logo         |---------------------------------------------------------|
|  - Hoy        | [Área Central: Bento / Planificador / Clientes]         |
|  - Calendario |                                                         |
|  - Clientes   |   - Saludo + Filtros Pill por Cliente                   |
|  - Tareas     |   - Grid Bento / Grilla Semanal / Gantt                 |
|  - Recursos   |   - Lista Master-Detail acoplada                        |
|  - Equipo     |                                                         |
|               |---------------------------------------------------------|
|  [Config]     | [Right Rail (Ocultable en móvil / Gantt expandido)]     |
|  [Avatar]     |   - Mini-Calendario Mensual o Ficha "Upcoming"          |
|               |   - Timeline del día / Subtareas + Progreso             |
+-------------------------------------------------------------------------+
```

- **Escritorio / Tauri:** Layout completo de 3 zonas (Isla izquierda fija de `72px` colapsada o `220px` expandida, Área central fluida, Right Rail de `320px–360px`).
- **Móvil / PWA:** La isla lateral se transforma en una **barra inferior flotante oscura (`bottom-nav` pill)** con 4-5 accesos clave (`Hoy`, `Agenda`, `Clientes`, `Equipo`) y el Right Rail pasa a ser un *drawer* o pestaña dedicada.
