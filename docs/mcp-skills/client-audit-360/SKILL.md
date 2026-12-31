---
name: client-audit-360
description: "Diagnóstico completo de un cliente cruzando dossier, tareas, Meta Ads, IG orgánico, competencia y ROAS (real o estimado)."
category: performance
---

# Skill: Auditoría Integral 360°

## Objetivo
Generar un diagnóstico accionable y basado exclusivamente en datos reales de Companion Gest.

## Secuencia obligatoria
1. Buscar el cliente con `list_clients` (si no tenés el UUID).
2. Leer en paralelo: `get_client_dossier`, `list_tasks`, `get_client_meta_alerts`, `get_client_instagram_organic` y `get_client_competitors_feed`.
3. Si `roasSummary.storeConnected === false` y existe `websiteUrl` sin `catalogBenchmark`, llamar a `estimate_client_ecommerce_ticket`.
4. Nunca inventes gasto, impresiones, ventas ni precios: si falta un dato, marcalo como **Gap de información**.

## Estructura de salida
- **Resumen ejecutivo** (3–5 bullets de alto impacto).
- **Salud de pauta y alertas** (solo señales reales + tendencia 1ª vs. 2ª mitad).
- **ROAS real o estimado** (si es estimado, mostrar rango `low/mid/high` y % de eficacia con sus factores).
- **Comparativa creativa** (cliente vs. competencia, formatos y engagement promedio).
- **Cuellos de botella operativos** (tareas bloqueadas o sin planificar).
- **Plan de acción priorizado** (máximo 5 acciones con impacto/esfuerzo).

## Tools MCP relacionadas
- `list_clients`
- `get_client_dossier`
- `list_tasks`
- `get_client_meta_alerts`
- `estimate_client_ecommerce_ticket`
- `get_client_instagram_organic`
- `get_client_competitors_feed`

## Parámetros sugeridos
  - `clientName` (opcional): Nombre o rubro del cliente
  - `days` (opcional): Ventana de días para Meta Ads (default 30)
