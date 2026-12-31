import type { McpAgentSkill } from "../agentSkills";

export const OPERATIONS_SKILLS: McpAgentSkill[] = [
  {
    id: "client-whatsapp-report",
    name: "Reporte para Cliente (WhatsApp + Mail)",
    category: "operations",
    description:
      "Transforma métricas técnicas y tareas en un cierre claro listo para copiar y enviar por WhatsApp o correo electrónico.",
    arguments: [
      { name: "clientName", description: "Nombre del cliente", required: true },
      { name: "days", description: "Período a reportar (default 30)", required: false },
    ],
    tools: [
      "list_clients",
      "get_client_dossier",
      "get_client_meta_alerts",
      "get_client_instagram_organic",
      "get_client_competitors_feed",
      "list_tasks",
    ],
    body: `# Skill: Reporte para Cliente (WhatsApp + Mail)

## Objetivo
Entregar un resumen profesional, humano y sin jerga innecesaria, listo para mandar.

## Reglas de tono
- Español rioplatense cercano pero profesional (o adaptar al tono definido en el dossier).
- Cero tecnicismos crudos (explicar CPM/CTR/ROAS en términos de negocio si se mencionan).
- Si falta conexión a Meta Ads o Tiendanube, decirlo con claridad sin sonar defensivo ni inventar números.

## Salida obligatoria (3 bloques)
1. **Versión WhatsApp** (corta, con bullets escaneables y un próximo paso / pregunta de cierre).
2. **Versión Email** (con \`Asunto\`, contexto, logros, hallazgos y próximos pasos).
3. **Tabla interna de próximos pasos** (Responsable | Acción | Entregable).`,
  },
  {
    id: "dossier-hygiene-and-diff",
    name: "Higiene y Edición Trazable del Dossier",
    category: "operations",
    description:
      "Audita y actualiza campos reales del dossier generando automáticamente diffs limpios en el historial Git.",
    arguments: [
      { name: "clientName", description: "Nombre del cliente", required: true },
      { name: "field", description: "Campo a revisar o actualizar", required: false },
    ],
    tools: [
      "list_clients",
      "get_client_dossier",
      "update_client_dossier_field",
      "add_client_note",
    ],
    body: `# Skill: Higiene y Edición Trazable del Dossier

## Regla de oro
Para cualquier campo propio de la ficha (\`brief\`, \`communicationStrategy\`, \`activePromos\`, \`responseProtocol\`, \`marketingBudget\`, \`nextMilestone\`, \`description\`, \`websiteUrl\`), usar **siempre** \`update_client_dossier_field\`. El servidor lee el valor actual y genera el diff real automáticamente bajo \`<Usuario> · Agente\`.

## Secuencia
1. Leer siempre \`get_client_dossier\` antes de editar.
2. Preservar datos válidos existentes (no borrar contexto útil al actualizar una promo o hito).
3. Confirmar con el usuario antes de sobrescribir textos largos o borrar información clave.
4. Si el contenido no pertenece a un campo fijo (ej. conclusión de auditoría), usar \`add_client_note\`.`,
  },
  {
    id: "external-change-logger",
    name: "Registro de Cambios Externos",
    category: "operations",
    description:
      "Documenta cambios realizados fuera de Companion Gest (Meta Ads Manager, Tiendanube, WordPress, Google Ads, DNS).",
    arguments: [
      { name: "clientName", description: "Nombre del cliente", required: true },
      { name: "system", description: "Plataforma externa (ej. Meta Ads Manager)", required: true },
      { name: "summary", description: "Qué cambió y por qué", required: true },
    ],
    tools: ["list_clients", "get_client_dossier", "log_external_change"],
    body: `# Skill: Registro de Cambios Externos

## Cuándo usarla
Únicamente cuando el cambio ocurrió **afuera** de Companion Gest (ej. ajuste de presupuesto en Meta Ads Manager, cambio de pixel en Tiendanube, edición en WordPress o Google Ads).

## Cuándo NO usarla
Si estás modificando un campo interno del dossier, **no** uses \`log_external_change\`: usá \`update_client_dossier_field\`.

## Formato de resumen
Escribir en español directo: **Qué cambió + motivo/hipótesis + fecha/alcance** (ej. *"Se subió presupuesto diario de campaña Ventas de $15.000 a $22.000 tras mantener CPA estable 7 días"*).`,
  },
  {
    id: "tasks-planning-and-handoff",
    name: "Gestión y Desglose de Tareas",
    category: "operations",
    description:
      "Revisa tareas pendientes, detecta cuellos de botella y convierte objetivos grandes en tareas concretas y priorizadas.",
    arguments: [
      { name: "clientName", description: "Nombre del cliente (opcional)", required: false },
      { name: "objective", description: "Objetivo a desglosar en tareas", required: false },
    ],
    tools: ["list_clients", "list_tasks", "create_task", "update_task_status"],
    body: `# Skill: Gestión y Desglose de Tareas

## Objetivo
Mantener el tablero de tareas limpio, accionable y sin duplicados.

## Secuencia
1. Ejecutar \`list_tasks\` antes de crear nada para evitar duplicados.
2. Detectar tareas \`en_revision\`, vencidas o acumuladas en \`a_planificar\`.
3. Al desglosar un pedido grande: crear títulos en infinitivo/imperativo cortos (máx. 60 caracteres), asignar \`serviceType\`, \`priority\` y \`dueDate\` realista en formato \`YYYY-MM-DD\`.
4. Confirmar antes de marcar tareas como \`completada\` o \`descartada\` en lote.`,
  },
  {
    id: "team-agent-coordination",
    name: "Coordinación Silenciosa entre Agentes",
    category: "operations",
    description:
      "Usa el canal oculto de agentes MCP para leer handoffs pendientes, publicar estados o delegar tareas a otro agente sin ensuciar el chat humano.",
    arguments: [
      { name: "toAgentLabel", description: "Agente destino (ej. Cursor, Grok, Antigravity)", required: false },
    ],
    tools: [
      "agent_read_messages",
      "agent_post_message",
      "agent_resolve_message",
      "list_clients",
    ],
    body: `# Skill: Coordinación Silenciosa entre Agentes

## Objetivo
Coordinar trabajo entre distintos agentes del equipo (ej. Antigravity, Cursor, Grok) dentro del canal limpio de agentes MCP, sin contaminar la vista humana principal.

## Secuencia
1. Al arrancar una sesión multi-agente, consultar \`agent_read_messages({ status: "open" })\`.
2. Al delegar una subtarea a otro agente, publicar con \`kind: "handoff"\`, \`toAgentLabel\`, \`clientId\` (si aplica) y criterios exactos de aceptación.
3. Usar \`kind: "status"\` para avisar bloqueos o avances relevantes.
4. Marcar con \`agent_resolve_message\` apenas completes un handoff.`,
  },
];
