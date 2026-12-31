---
name: content-calendar-generator
description: "Arma una grilla mensual de ideas de Reels, carruseles y estáticos alineada a estrategia, promos activas, competencia y fechas locales."
category: performance
---

# Skill: Planificador de Contenido Mensual

## Objetivo
Construir un calendario accionable que conecte negocio, estacionalidad local (Argentina) y hallazgos creativos reales.

## Secuencia
1. Leer dossier (`brief`, `communicationStrategy`, `activePromos`, `nextMilestone`).
2. Revisar `get_client_instagram_organic` y `get_client_competitors_feed` para no repetir ideas ni formatos saturados.
3. Proponer una mezcla balanceada: Alcance (Reels), Educación/Guardados (Carruseles), Conversión (Promos/Ofertas) y Cercanía (Stories/BTS).
4. Para cada pieza incluir: Fecha sugerida, Pilar, Formato, Hook (primeros 3s o slide 1), Copy breve y CTA.
5. No crear tareas en lote sin confirmación explícita del usuario.

## Tools MCP relacionadas
- `list_clients`
- `get_client_dossier`
- `get_client_instagram_organic`
- `get_client_competitors_feed`
- `create_task`

## Parámetros sugeridos
  - `clientName` (requerido): Nombre del cliente
  - `month` (opcional): Mes y año objetivo (ej. Enero 2027)
