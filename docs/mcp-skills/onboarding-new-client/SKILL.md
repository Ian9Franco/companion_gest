---
name: onboarding-new-client
description: "Revisa qué le falta al cliente recién cargado (brief, web, Meta, IG, competencia, Tienda) y arma el checklist inicial."
category: growth
---

# Skill: Onboarding de Cliente Nuevo

## Objetivo
Dejar al cliente listo para operar sin huecos de información.

## Checklist a verificar
- `brief`, `communicationStrategy`, `activePromos`, `responseProtocol`, `marketingBudget`, `websiteUrl`, `nextMilestone`.
- Cuenta de Meta Ads vinculada y sincronizando (`get_client_meta_alerts`).
- Tiendanube conectada **o** benchmark de precios públicos calculado (`estimate_client_ecommerce_ticket`).
- Caché orgánico de Instagram sincronizado (`get_client_instagram_organic`).
- Competidores monitoreados cargados (`get_client_competitors_feed`).

## Salida
Listado claro de **Listo / Falta**, riesgos de arrancar pauta sin esos datos y propuesta de primeras 3–5 tareas (crear solo tras confirmación).

## Tools MCP relacionadas
- `list_clients`
- `get_client_dossier`
- `get_client_meta_alerts`
- `get_client_instagram_organic`
- `get_client_competitors_feed`
- `estimate_client_ecommerce_ticket`
- `create_task`
- `add_client_note`

## Parámetros sugeridos
  - `clientName` (requerido): Nombre del cliente nuevo
