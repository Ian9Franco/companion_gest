---
name: roas-ecommerce-estimator
description: "Calcula ROAS real (Tiendanube verificada) o ROAS estimado leyendo precios públicos del catálogo y aplicando % de eficacia por canales."
category: performance
---

# Skill: Estimador de ROAS E-commerce

## Objetivo
Estimar con transparencia cuánto ROAS real podría estar generando Meta Ads cuando la tienda online (WooCommerce / Shopify / Tiendanube) no está conectada por OAuth.

## Secuencia
1. Obtener el cliente y su dossier (`list_clients` → `get_client_dossier`).
2. Llamar a `get_client_meta_alerts`.
3. Si `storeConnected === true`: usar **ROAS real / MER** verificado y comparar contra `metaReportedRoas`.
4. Si `storeConnected === false`:
   - Llamar a `estimate_client_ecommerce_ticket` (con `refresh: true` solo si el usuario pide actualizar precios).
   - Volver a llamar a `get_client_meta_alerts` para obtener la banda `lowRoas / midRoas / highRoas` ya cruzada con `attributionEfficiency`.
5. Explicar **siempre**:
   - Plataforma detectada, cantidad de productos analizados, `medianPrice` vs. `avgPrice`.
   - Cada ajuste de eficacia aplicado (base Meta -8%, Google Ads -15%, local físico -12%, WhatsApp -8%, marketplace -8%).
   - Advertencia explícita de que es una **estimación** y no reemplaza ventas verificadas.
6. Opcional: si el usuario lo pide, guardar el resumen en `add_client_note` (`sectionKey: "marketing"`).

## Tools MCP relacionadas
- `list_clients`
- `get_client_dossier`
- `estimate_client_ecommerce_ticket`
- `get_client_meta_alerts`
- `add_client_note`

## Parámetros sugeridos
  - `clientName` (requerido): Nombre del e-commerce
  - `websiteUrl` (opcional): URL opcional si falta en la ficha
  - `refresh` (opcional): true para re-escanear precios públicos
