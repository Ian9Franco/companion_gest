# Tomar una tarea (asignación rápida)

## Cuándo aparece

El botón **Tomar** se muestra solo si iniciaste sesión y la tarea **no tiene ningún responsable asignado** (`assignee_ids` vacío).

Si la tarea ya tiene otros integrantes asignados, **Tomar** no aparece: en ese caso usá la asignación manual (chips en el dashboard o asignación explícita al crear).

## Dónde está

- **Tareas:** en cada tarjeta de tarea, junto a los avatares del equipo.
- **Planificador:** en el panel de detalle de la pieza seleccionada (vistas Agenda, Semana y Mes), sección *Responsable*.

## Qué hace

Un clic te agrega como responsable usando la misma lógica que asignar integrantes (`assignTaskTo` → persistencia en Supabase vía `publishTask`).

## Creación de tareas

Al crear una tarea (modal nuevo ítem, borradores del planificador, notas internas, “Hoy”, etc.) el **creador** queda en `created_by` como metadato, pero **no** se agrega automáticamente a `assignee_ids`. La pieza queda libre para que alguien la tome o se asigne explícitamente en el formulario de creación.

En el modal **Nuevo ítem**, los checkboxes de *Asignar a* parten desmarcados al abrir; solo se asignan las personas que elijas (o **Asignarme**). Si solo te asignás a vos, la tarea **no** queda libre para Tomar.

Más detalle: [ASIGNACION-TAREAS.md](./ASIGNACION-TAREAS.md).

## Permisos

Cualquier integrante del espacio puede **tomar** una tarea sin responsable. Quitar a otro responsable sigue las reglas existentes (solo el creador de la tarea o quien lo agregó).