import type { McpAgentSkill } from "../agentSkills";

export const PERFORMANCE_SKILLS: McpAgentSkill[] = [
  {
    id: "client-audit-360",
    name: "Auditoría Integral 360°",
    category: "performance",
    description:
      "Diagnóstico completo de un cliente cruzando dossier, tareas, Meta Ads, IG orgánico, competencia y ROAS (real o estimado).",
    arguments: [
      { name: "clientName", description: "Nombre o rubro del cliente", required: false },
      { name: "days", description: "Ventana de días para Meta Ads (default 30)", required: false },
    ],
    tools: [
      "list_clients",
      "get_client_dossier",
      "list_tasks",
      "get_client_meta_alerts",
      "estimate_client_ecommerce_ticket",
      "get_client_instagram_organic",
      "get_client_competitors_feed",
    ],
    body: `# Skill: Auditoría Integral 360°

## Objetivo
Generar un diagnóstico accionable y basado exclusivamente en datos reales de Companion Gest.

## Secuencia obligatoria
1. Buscar el cliente con \`list_clients\` (si no tenés el UUID).
2. Leer en paralelo: \`get_client_dossier\`, \`list_tasks\`, \`get_client_meta_alerts\`, \`get_client_instagram_organic\` y \`get_client_competitors_feed\`.
3. Si \`roasSummary.storeConnected === false\` y existe \`websiteUrl\` sin \`catalogBenchmark\`, llamar a \`estimate_client_ecommerce_ticket\`.
4. Nunca inventes gasto, impresiones, ventas ni precios: si falta un dato, marcalo como **Gap de información**.

## Estructura de salida
- **Resumen ejecutivo** (3–5 bullets de alto impacto).
- **Salud de pauta y alertas** (solo señales reales + tendencia 1ª vs. 2ª mitad).
- **ROAS real o estimado** (si es estimado, mostrar rango \`low/mid/high\` y % de eficacia con sus factores).
- **Comparativa creativa** (cliente vs. competencia, formatos y engagement promedio).
- **Cuellos de botella operativos** (tareas bloqueadas o sin planificar).
- **Plan de acción priorizado** (máximo 5 acciones con impacto/esfuerzo).`,
  },
  {
    id: "meta-alerts-triage",
    name: "Triage de Alertas Meta Ads",
    category: "performance",
    description:
      "Prioriza alertas críticas, fatiga creativa, gasto cero, errores de sync y desactivaciones masivas en Meta Ads.",
    arguments: [
      { name: "clientName", description: "Nombre del cliente (opcional; vacío = cartera)", required: false },
      { name: "days", description: "Ventana de días (default 30)", required: false },
    ],
    tools: ["list_clients", "get_client_meta_alerts", "list_tasks", "create_task"],
    body: `# Skill: Triage de Alertas Meta Ads

## Objetivo
Detectar anomalías reales en campañas de Meta Ads y traducirlas en acciones concretas antes de quemar presupuesto.

## Secuencia
1. Ejecutar \`list_clients\` si no se especificó un cliente.
2. Llamar a \`get_client_meta_alerts\` (y \`list_tasks\` para no duplicar tareas ya abiertas).
3. Clasificar hallazgos por severidad:
   - **Crítica**: desactivaciones masivas (≥ 3), cuenta caída o sin gasto estando activa.
   - **Media**: \`fatigueFlag: true\` (frecuencia ≥ 3.2 y CTR cayendo ≥ 15%), errores de sincronización o CTR en baja sostenida.
   - **Info**: cuenta Meta o Tiendanube sin vincular.
4. Proponer tareas concretas; solo ejecutar \`create_task\` cuando el usuario lo pida o confirme.`,
  },
  {
    id: "roas-ecommerce-estimator",
    name: "Estimador de ROAS E-commerce",
    category: "performance",
    description:
      "Calcula ROAS real (Tiendanube verificada) o ROAS estimado leyendo precios públicos del catálogo y aplicando % de eficacia por canales.",
    arguments: [
      { name: "clientName", description: "Nombre del e-commerce", required: true },
      { name: "websiteUrl", description: "URL opcional si falta en la ficha", required: false },
      { name: "refresh", description: "true para re-escanear precios públicos", required: false },
    ],
    tools: [
      "list_clients",
      "get_client_dossier",
      "estimate_client_ecommerce_ticket",
      "get_client_meta_alerts",
      "add_client_note",
    ],
    body: `# Skill: Estimador de ROAS E-commerce

## Objetivo
Estimar con transparencia cuánto ROAS real podría estar generando Meta Ads cuando la tienda online (WooCommerce / Shopify / Tiendanube) no está conectada por OAuth.

## Secuencia
1. Obtener el cliente y su dossier (\`list_clients\` → \`get_client_dossier\`).
2. Llamar a \`get_client_meta_alerts\`.
3. Si \`storeConnected === true\`: usar **ROAS real / MER** verificado y comparar contra \`metaReportedRoas\`.
4. Si \`storeConnected === false\`:
   - Llamar a \`estimate_client_ecommerce_ticket\` (con \`refresh: true\` solo si el usuario pide actualizar precios).
   - Volver a llamar a \`get_client_meta_alerts\` para obtener la banda \`lowRoas / midRoas / highRoas\` ya cruzada con \`attributionEfficiency\`.
5. Explicar **siempre**:
   - Plataforma detectada, cantidad de productos analizados, \`medianPrice\` vs. \`avgPrice\`.
   - Cada ajuste de eficacia aplicado (base Meta -8%, Google Ads -15%, local físico -12%, WhatsApp -8%, marketplace -8%).
   - Advertencia explícita de que es una **estimación** y no reemplaza ventas verificadas.
6. Opcional: si el usuario lo pide, guardar el resumen en \`add_client_note\` (\`sectionKey: "marketing"\`).`,
  },
  {
    id: "creative-vs-competitors",
    name: "Benchmark Creativo vs. Competencia",
    category: "performance",
    description:
      "Compara feed orgánico y carruseles del cliente contra sus competidores monitoreados usando métricas reales y URLs permanentes.",
    arguments: [
      { name: "clientName", description: "Nombre del cliente", required: true },
    ],
    tools: [
      "list_clients",
      "get_client_dossier",
      "get_client_instagram_organic",
      "get_client_competitors_feed",
      "add_client_note",
    ],
    body: `# Skill: Benchmark Creativo vs. Competencia

## Objetivo
Detectar brechas de formato, estética, ganchos y frecuencia entre el cliente y su competencia real.

## Secuencia
1. Leer \`get_client_dossier\`, \`get_client_instagram_organic\` y \`get_client_competitors_feed\`.
2. Si el cliente tiene competidores macro (ej. celebridades o marcas globales), aclararlo y **separar** referencia aspiracional de benchmark comparable local.
3. Comparar:
   - Proporción de Carruseles / Reels / Estáticos.
   - Promedios de likes, comentarios y shares/vistas (sin inventar valores faltantes).
   - Patrones de captions (idioma, tono, CTA, longitud).
   - Si tu cliente MCP soporta visión, inspeccionar las \`thumbnailUrl\` / \`mediaUrls\` permanentes de Supabase Storage.
4. Cerrar con **4 ángulos concretos** (formato, hook visual, copy, CTA e hipótesis medible).`,
  },
  {
    id: "content-calendar-generator",
    name: "Planificador de Contenido Mensual",
    category: "performance",
    description:
      "Arma una grilla mensual de ideas de Reels, carruseles y estáticos alineada a estrategia, promos activas, competencia y fechas locales.",
    arguments: [
      { name: "clientName", description: "Nombre del cliente", required: true },
      { name: "month", description: "Mes y año objetivo (ej. Enero 2027)", required: false },
    ],
    tools: [
      "list_clients",
      "get_client_dossier",
      "get_client_instagram_organic",
      "get_client_competitors_feed",
      "create_task",
    ],
    body: `# Skill: Planificador de Contenido Mensual

## Objetivo
Construir un calendario accionable que conecte negocio, estacionalidad local (Argentina) y hallazgos creativos reales.

## Secuencia
1. Leer dossier (\`brief\`, \`communicationStrategy\`, \`activePromos\`, \`nextMilestone\`).
2. Revisar \`get_client_instagram_organic\` y \`get_client_competitors_feed\` para no repetir ideas ni formatos saturados.
3. Proponer una mezcla balanceada: Alcance (Reels), Educación/Guardados (Carruseles), Conversión (Promos/Ofertas) y Cercanía (Stories/BTS).
4. Para cada pieza incluir: Fecha sugerida, Pilar, Formato, Hook (primeros 3s o slide 1), Copy breve y CTA.
5. No crear tareas en lote sin confirmación explícita del usuario.`,
  },
];
