---
name: external-change-logger
description: "Documenta cambios realizados fuera de Companion Gest (Meta Ads Manager, Tiendanube, WordPress, Google Ads, DNS)."
category: operations
---

# Skill: Registro de Cambios Externos

## Cuándo usarla
Únicamente cuando el cambio ocurrió **afuera** de Companion Gest (ej. ajuste de presupuesto en Meta Ads Manager, cambio de pixel en Tiendanube, edición en WordPress o Google Ads).

## Cuándo NO usarla
Si estás modificando un campo interno del dossier, **no** uses `log_external_change`: usá `update_client_dossier_field`.

## Formato de resumen
Escribir en español directo: **Qué cambió + motivo/hipótesis + fecha/alcance** (ej. *"Se subió presupuesto diario de campaña Ventas de $15.000 a $22.000 tras mantener CPA estable 7 días"*).

## Tools MCP relacionadas
- `list_clients`
- `get_client_dossier`
- `log_external_change`

## Parámetros sugeridos
  - `clientName` (requerido): Nombre del cliente
  - `system` (requerido): Plataforma externa (ej. Meta Ads Manager)
  - `summary` (requerido): Qué cambió y por qué
