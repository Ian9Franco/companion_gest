---
name: client-whatsapp-report
description: "Transforma métricas técnicas y tareas en un cierre claro listo para copiar y enviar por WhatsApp o correo electrónico."
category: operations
---

# Skill: Reporte para Cliente (WhatsApp + Mail)

## Objetivo
Entregar un resumen profesional, humano y sin jerga innecesaria, listo para mandar.

## Reglas de tono
- Español rioplatense cercano pero profesional (o adaptar al tono definido en el dossier).
- Cero tecnicismos crudos (explicar CPM/CTR/ROAS en términos de negocio si se mencionan).
- Si falta conexión a Meta Ads o Tiendanube, decirlo con claridad sin sonar defensivo ni inventar números.

## Salida obligatoria (3 bloques)
1. **Versión WhatsApp** (corta, con bullets escaneables y un próximo paso / pregunta de cierre).
2. **Versión Email** (con `Asunto`, contexto, logros, hallazgos y próximos pasos).
3. **Tabla interna de próximos pasos** (Responsable | Acción | Entregable).

## Tools MCP relacionadas
- `list_clients`
- `get_client_dossier`
- `get_client_meta_alerts`
- `get_client_instagram_organic`
- `get_client_competitors_feed`
- `list_tasks`

## Parámetros sugeridos
  - `clientName` (requerido): Nombre del cliente
  - `days` (opcional): Período a reportar (default 30)
