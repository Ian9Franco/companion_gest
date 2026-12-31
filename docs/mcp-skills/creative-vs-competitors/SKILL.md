---
name: creative-vs-competitors
description: "Compara feed orgánico y carruseles del cliente contra sus competidores monitoreados usando métricas reales y URLs permanentes."
category: performance
---

# Skill: Benchmark Creativo vs. Competencia

## Objetivo
Detectar brechas de formato, estética, ganchos y frecuencia entre el cliente y su competencia real.

## Secuencia
1. Leer `get_client_dossier`, `get_client_instagram_organic` y `get_client_competitors_feed`.
2. Si el cliente tiene competidores macro (ej. celebridades o marcas globales), aclararlo y **separar** referencia aspiracional de benchmark comparable local.
3. Comparar:
   - Proporción de Carruseles / Reels / Estáticos.
   - Promedios de likes, comentarios y shares/vistas (sin inventar valores faltantes).
   - Patrones de captions (idioma, tono, CTA, longitud).
   - Si tu cliente MCP soporta visión, inspeccionar las `thumbnailUrl` / `mediaUrls` permanentes de Supabase Storage.
4. Cerrar con **4 ángulos concretos** (formato, hook visual, copy, CTA e hipótesis medible).

## Tools MCP relacionadas
- `list_clients`
- `get_client_dossier`
- `get_client_instagram_organic`
- `get_client_competitors_feed`
- `add_client_note`

## Parámetros sugeridos
  - `clientName` (requerido): Nombre del cliente
