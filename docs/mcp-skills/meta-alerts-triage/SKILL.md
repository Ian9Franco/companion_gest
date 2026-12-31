---
name: meta-alerts-triage
description: "Prioriza alertas críticas, fatiga creativa, gasto cero, errores de sync y desactivaciones masivas en Meta Ads."
category: performance
---

# Skill: Triage de Alertas Meta Ads

## Objetivo
Detectar anomalías reales en campañas de Meta Ads y traducirlas en acciones concretas antes de quemar presupuesto.

## Secuencia
1. Ejecutar `list_clients` si no se especificó un cliente.
2. Llamar a `get_client_meta_alerts` (y `list_tasks` para no duplicar tareas ya abiertas).
3. Clasificar hallazgos por severidad:
   - **Crítica**: desactivaciones masivas (≥ 3), cuenta caída o sin gasto estando activa.
   - **Media**: `fatigueFlag: true` (frecuencia ≥ 3.2 y CTR cayendo ≥ 15%), errores de sincronización o CTR en baja sostenida.
   - **Info**: cuenta Meta o Tiendanube sin vincular.
4. Proponer tareas concretas; solo ejecutar `create_task` cuando el usuario lo pida o confirme.

## Tools MCP relacionadas
- `list_clients`
- `get_client_meta_alerts`
- `list_tasks`
- `create_task`

## Parámetros sugeridos
  - `clientName` (opcional): Nombre del cliente (opcional; vacío = cartera)
  - `days` (opcional): Ventana de días (default 30)
