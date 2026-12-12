# Documentación

- **Especificación MVP (planificación y motor offline)**: [MVP-TAREAS-OFFLINE.md](./MVP-TAREAS-OFFLINE.md) — modelo de datos, `push_mutation`, `pull_changes`, offline, conflictos y criterios de aceptación.
- **Estilo Artístico y Sistema Visual**: [ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md](./ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md) — interpretación estética de referencias, paleta pastel editorial, isla oscura, motivos geométricos y Design Tokens.
- **Arquitectura UI y Módulos Funcionales**: [ARQUITECTURA-UI-Y-MODULOS.md](./ARQUITECTURA-UI-Y-MODULOS.md) — pantallas (Hoy, Planificador Semanal/Mensual/Gantt, Clientes, Tareas, Recursos, Equipo) y estructura en Next.js.
- **Sistema de Animaciones y Microinteracciones**: [SISTEMA-DE-ANIMACIONES-Y-MICROINTERACCIONES.md](./SISTEMA-DE-ANIMACIONES-Y-MICROINTERACCIONES.md) — stack de animación (Framer Motion, Motion, Lottie), presets de física, coreografía y accesibilidad.
- **Flavors, Temas por Horario y Escalabilidad**: [FLAVORS-TEMAS-Y-ESCALABILIDAD.md](./FLAVORS-TEMAS-Y-ESCALABILIDAD.md) — sistema de marca blanca (`Palo Alto`), fuentes, 3 temas automáticos, solapas personalizadas y esquema SQL normalizado.
- **Estrategia de Almacenamiento (Supabase vs Local Index)**: [ESTRATEGIA-STORAGE-DB-Y-LOCAL-INDEX.md](./ESTRATEGIA-STORAGE-DB-Y-LOCAL-INDEX.md) — qué datos van a Postgres y qué se indexa localmente para no saturar la DB.
- **Frontend actual**: `frontend/` (Next.js, App Router, TypeScript).

El [README de la raíz](../README.md) resume alcance y stack.