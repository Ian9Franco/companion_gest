import type { McpAgentSkill } from "../agentSkills";

export const GROWTH_SKILLS: McpAgentSkill[] = [
  {
    id: "sop-and-resource-builder",
    name: "Creador de SOPs y Recursos",
    category: "growth",
    description:
      "Evita duplicar documentación y redacta guías/SOPs reutilizables en Markdown limpio dentro de Recursos.",
    arguments: [
      { name: "topic", description: "Tema del SOP o recurso", required: true },
    ],
    tools: ["list_resources", "create_resource"],
    body: `# Skill: Creador de SOPs y Recursos

## Secuencia
1. Buscar primero con \`list_resources({ search: "<tema>" })\` para confirmar que no exista ya.
2. Si no existe y el usuario pide guardarlo, usar \`create_resource\` con \`entryType: "sop"\` (guía Markdown) o \`"link"\` (enlace útil).
3. Estructura recomendada para un SOP:
   - **Cuándo se usa** (1–2 líneas).
   - **Prerrequisitos / accesos**.
   - **Paso a paso numerado** (verificable).
   - **Errores frecuentes y cómo evitarlos**.
   - **Checklist final**.`,
  },
  {
    id: "onboarding-new-client",
    name: "Onboarding de Cliente Nuevo",
    category: "growth",
    description:
      "Revisa qué le falta al cliente recién cargado (brief, web, Meta, IG, competencia, Tienda) y arma el checklist inicial.",
    arguments: [
      { name: "clientName", description: "Nombre del cliente nuevo", required: true },
    ],
    tools: [
      "list_clients",
      "get_client_dossier",
      "get_client_meta_alerts",
      "get_client_instagram_organic",
      "get_client_competitors_feed",
      "estimate_client_ecommerce_ticket",
      "create_task",
      "add_client_note",
    ],
    body: `# Skill: Onboarding de Cliente Nuevo

## Objetivo
Dejar al cliente listo para operar sin huecos de información.

## Checklist a verificar
- \`brief\`, \`communicationStrategy\`, \`activePromos\`, \`responseProtocol\`, \`marketingBudget\`, \`websiteUrl\`, \`nextMilestone\`.
- Cuenta de Meta Ads vinculada y sincronizando (\`get_client_meta_alerts\`).
- Tiendanube conectada **o** benchmark de precios públicos calculado (\`estimate_client_ecommerce_ticket\`).
- Caché orgánico de Instagram sincronizado (\`get_client_instagram_organic\`).
- Competidores monitoreados cargados (\`get_client_competitors_feed\`).

## Salida
Listado claro de **Listo / Falta**, riesgos de arrancar pauta sin esos datos y propuesta de primeras 3–5 tareas (crear solo tras confirmación).`,
  },
  {
    id: "campaign-brief-and-hooks",
    name: "Briefs, Ángulos y Copies de Pauta",
    category: "growth",
    description:
      "Redacta ángulos creativos y copies para Meta Ads basados en promos, audiencia real y aprendizajes de competencia.",
    arguments: [
      { name: "clientName", description: "Nombre del cliente", required: true },
      { name: "goal", description: "Objetivo (ej. Ventas, Tráfico IG, Mensajes)", required: false },
    ],
    tools: [
      "list_clients",
      "get_client_dossier",
      "get_client_meta_alerts",
      "get_client_instagram_organic",
      "get_client_competitors_feed",
    ],
    body: `# Skill: Briefs, Ángulos y Copies de Pauta

## Objetivo
Producir piezas listas para producción y testeo A/B, sin frases genéricas.

## Secuencia
1. Revisar \`get_client_dossier\` (tono, promos reales, restricciones y protocolo de respuesta).
2. Revisar \`topAds\` y alertas de fatiga en \`get_client_meta_alerts\` para no repetir ángulos agotados.
3. Revisar \`get_client_instagram_organic\` y \`get_client_competitors_feed\` para detectar hooks visuales ganadores.

## Formato por ángulo (mínimo 3 ángulos)
- **Nombre del ángulo & etapa de funnel** (Frío / Retargeting).
- **Formato** (Reel 9:16, Carrusel 4:5, Estático 4:5).
- **Hook visual / texto 0–3s**.
- **Copy principal** (claro, directo, fiel al tono del cliente).
- **CTA y destino**.
- **Hipótesis y métrica de validación** (ej. CTR, CPA, retención 3s).`,
  },
  {
    id: "weekly-agency-pulse",
    name: "Pulso Semanal de Cartera",
    category: "growth",
    description:
      "Recorre los clientes activos del flavor para detectar urgencias, alertas de Meta, tareas trabadas y prioridades de la semana.",
    arguments: [
      { name: "days", description: "Ventana de días para alertas (default 7)", required: false },
    ],
    tools: [
      "list_clients",
      "list_tasks",
      "get_client_meta_alerts",
      "agent_read_messages",
    ],
    body: `# Skill: Pulso Semanal de Cartera

## Objetivo
Dar una foto rápida de qué clientes necesitan atención hoy y qué está listo para escalar.

## Secuencia
1. Ejecutar \`list_clients\`, \`list_tasks\` y \`agent_read_messages({ status: "open" })\`.
2. Para los clientes prioritarios (o hasta 8 clientes para no sobrecargar), consultar \`get_client_meta_alerts({ days: 7 })\`.
3. Entregar un **ranking Semáforo**:
   - 🔴 **Urgente** (alertas críticas, fatiga fuerte, desactivaciones o bloqueos).
   - 🟡 **Atención** (gap de tracking, tareas en revisión, caída leve de CTR).
   - 🟢 **Estable / Oportunidad** (cuentas listas para testear o escalar).
4. Cerrar con **Top 5 prioridades de la semana** para el equipo.`,
  },
];
