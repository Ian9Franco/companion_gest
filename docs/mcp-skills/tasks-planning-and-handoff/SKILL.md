---
name: tasks-planning-and-handoff
description: "Revisa tareas pendientes, detecta cuellos de botella y convierte objetivos grandes en tareas concretas y priorizadas."
category: operations
---

# Skill: Gestión y Desglose de Tareas

## Objetivo
Mantener el tablero de tareas limpio, accionable y sin duplicados.

## Secuencia
1. Ejecutar `list_tasks` antes de crear nada para evitar duplicados.
2. Detectar tareas `en_revision`, vencidas o acumuladas en `a_planificar`.
3. Al desglosar un pedido grande: crear títulos en infinitivo/imperativo cortos (máx. 60 caracteres), asignar `serviceType`, `priority` y `dueDate` realista en formato `YYYY-MM-DD`.
4. Confirmar antes de marcar tareas como `completada` o `descartada` en lote.

## Tools MCP relacionadas
- `list_clients`
- `list_tasks`
- `create_task`
- `update_task_status`

## Parámetros sugeridos
  - `clientName` (opcional): Nombre del cliente (opcional)
  - `objective` (opcional): Objetivo a desglosar en tareas
