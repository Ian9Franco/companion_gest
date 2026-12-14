# Asignación de tareas: creador vs responsable

Complementa [TOMAR-TAREA.md](./TOMAR-TAREA.md).

## Dos campos distintos

| Campo | Dónde se guarda | Qué significa |
|-------|-----------------|---------------|
| **Creador** | `created_by` / `TaskItem.createdBy` | Quién creó la pieza. Se asigna solo al guardar (`addTask` en el store). No implica que esa persona sea responsable. |
| **Responsables** | `assignee_ids` / `TaskItem.assigneeIds` | Quién ejecuta la tarea. Puede estar vacío. |

## ¿El creador puede asignarse?

**Sí**, de estas formas:

1. **Al crear (antes de guardar)** — Modal **Programar nueva tarea** (`NewItemModal`):
   - Marcá tu nombre en *Asignar a*, o el botón **Asignarme**.
   - Si solo te asignás a vos, `assignee_ids` incluye tu id: **no** queda libre para Tomar.

2. **Después de crear** — Si `assignee_ids` sigue vacío:
   - Botón **Tomar** en Tareas o en el panel del Planificador (*Responsable*).
   - El creador tiene los mismos permisos que el resto del equipo para tomar una tarea sin responsable.

3. **Después de crear** — Si ya hay responsables:
   - **Tomar** no se muestra. Usá los chips de equipo (dashboard / asignación manual).

## Modal Nuevo ítem (`NewItemModal`)

- Checkboxes de integrantes: parten **desmarcados** al abrir el modal.
- **Asignarme**: alterna tu usuario en `assignee_ids` sin afectar a los demás.
- Al guardar se envía exactamente lo marcado en *Asignar a*; el creador no se agrega solo.

## Botón Tomar (`TakeTaskButton`)

- Visible solo si hay sesión y `assigneeIds.length === 0`.
- Llama a `assignTaskTo(taskId, currentUser.id)` (misma lógica que agregar un responsable).
- Ubicaciones: tarjetas en **Tareas**; inspector del Planificador (Agenda / Semana / Mes).

## Rutas de creación en el Planificador y Hoy

Todas crean borradores con **`assigneeIds: []`** (sin responsable inicial). El creador queda en `created_by`.

| Vista | Acción | Archivo |
|-------|--------|---------|
| Semana | + en columna del día | `WeekGrid.tsx` → `handleAddOnWeekCol` |
| Mes | + en celda del día | `MonthGrid.tsx` → `handleAddOnDay` |
| Agenda cliente | Borrador / nota interna | `ClientAgendaPlanner.tsx` |
| Dashboard Hoy | Creación rápida por título | `TodayRightRail.tsx` → `handleQuickCreate` |

Para quedarte asignado al crear desde el planificador: guardá el borrador y usá **Tomar**, o asignate con los chips del inspector / dashboard.

## Comisiones (Fanger y flavors con módulo activo)

En `CommissionsView`, las piezas del mes de un integrante entran si:

```text
assigneeIds incluye al integrante  O  createdBy === integrante
```

Consecuencias:

- Una publicación **sin responsable** pero creada por vos **sigue contando** en tu comisión como creador.
- Si te **asignás** (al crear o con Tomar), también cuenta por `assignee_ids` (no duplica filas: es la misma tarea en un solo filtro).
- Separar creador y responsable **no rompe** el cálculo histórico: el creador no pierde piezas solo porque `assignee_ids` quedó vacío.

Los totales P/D/V se arman por cliente a partir de `pubCount`, `disCount`, `vidCount` y reglas de fallback del tipo de contenido.

## Resumen para el equipo

| Situación | Resultado |
|-----------|-----------|
| Creás y no marcás a nadie | Sin responsable → **Tomar** disponible (incluido para el creador). |
| Creás y te marcás (o **Asignarme**) | Ya sos responsable → **no** aparece Tomar. |
| Creás y marcás a otros | Responsables asignados → **no** Tomar; el creador no se agrega solo. |
| Solo metadata de creador | `created_by` siempre = quien guardó; independiente de `assignee_ids`. |