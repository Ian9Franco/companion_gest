---
name: campaign-brief-and-hooks
description: "Redacta ángulos creativos y copies para Meta Ads basados en promos, audiencia real y aprendizajes de competencia."
category: growth
---

# Skill: Briefs, Ángulos y Copies de Pauta

## Objetivo
Producir piezas listas para producción y testeo A/B, sin frases genéricas.

## Secuencia
1. Revisar `get_client_dossier` (tono, promos reales, restricciones y protocolo de respuesta).
2. Revisar `topAds` y alertas de fatiga en `get_client_meta_alerts` para no repetir ángulos agotados.
3. Revisar `get_client_instagram_organic` y `get_client_competitors_feed` para detectar hooks visuales ganadores.

## Formato por ángulo (mínimo 3 ángulos)
- **Nombre del ángulo & etapa de funnel** (Frío / Retargeting).
- **Formato** (Reel 9:16, Carrusel 4:5, Estático 4:5).
- **Hook visual / texto 0–3s**.
- **Copy principal** (claro, directo, fiel al tono del cliente).
- **CTA y destino**.
- **Hipótesis y métrica de validación** (ej. CTR, CPA, retención 3s).

## Tools MCP relacionadas
- `list_clients`
- `get_client_dossier`
- `get_client_meta_alerts`
- `get_client_instagram_organic`
- `get_client_competitors_feed`

## Parámetros sugeridos
  - `clientName` (requerido): Nombre del cliente
  - `goal` (opcional): Objetivo (ej. Ventas, Tráfico IG, Mensajes)
