# Tomar una tarea (asignación rápida)

## Cuándo aparece

El botón **Tomar** se muestra si iniciaste sesión y la tarea **no tiene responsables** o **vos no figuras** entre ellos.

## Dónde está

- **Tareas:** en cada tarjeta de tarea, junto a los avatares del equipo.
- **Planificador:** en el panel de detalle de la pieza seleccionada (vistas Agenda, Semana y Mes), sección *Responsable*.

## Qué hace

Un clic te agrega como responsable usando la misma lógica que asignar integrantes (`assignTaskTo` → persistencia en Supabase vía `publishTask`). No quitás a otros responsables ya asignados.

## Permisos

Cualquier integrante del espacio puede **tomar** o **sumarse** a una tarea. Quitar a otro responsable sigue las reglas existentes (solo el creador de la tarea o quien lo agregó).