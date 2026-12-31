---
name: weekly-agency-pulse
description: "Recorre los clientes activos del flavor para detectar urgencias, alertas de Meta, tareas trabadas y prioridades de la semana."
category: growth
---

# Skill: Pulso Semanal de Cartera

## Objetivo
Dar una foto rápida de qué clientes necesitan atención hoy y qué está listo para escalar.

## Secuencia
1. Ejecutar `list_clients`, `list_tasks` y `agent_read_messages({ status: "open" })`.
2. Para los clientes prioritarios (o hasta 8 clientes para no sobrecargar), consultar `get_client_meta_alerts({ days: 7 })`.
3. Entregar un **ranking Semáforo**:
   - 🔴 **Urgente** (alertas críticas, fatiga fuerte, desactivaciones o bloqueos).
   - 🟡 **Atención** (gap de tracking, tareas en revisión, caída leve de CTR).
   - 🟢 **Estable / Oportunidad** (cuentas listas para testear o escalar).
4. Cerrar con **Top 5 prioridades de la semana** para el equipo.

## Tools MCP relacionadas
- `list_clients`
- `list_tasks`
- `get_client_meta_alerts`
- `agent_read_messages`

## Parámetros sugeridos
  - `days` (opcional): Ventana de días para alertas (default 7)
