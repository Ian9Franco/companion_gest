import type { McpScope } from "./agentKeys";

export interface McpToolDefinition {
  name: string;
  description: string;
  requiredScope: McpScope;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "list_clients",
    description:
      "Lista los clientes activos de la agencia (flavor) vinculada al token, con id, nombre, rubro, web y próximo hito.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string", description: "Filtro opcional por nombre o rubro." },
        limit: { type: "number", description: "Máximo de resultados (default 50, máx. 100)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_client_dossier",
    description:
      "Obtiene el dossier operativo completo de un cliente (brief, estrategia, promos, campañas activas, últimas entradas de historial Git y notas recientes).",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_client_note",
    description:
      "Agrega una nota en el dossier de un cliente (`client_saved_messages`), estampando automáticamente la atribución del usuario + agente.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente." },
        body: { type: "string", description: "Contenido de la nota en español claro." },
        sectionKey: {
          type: "string",
          enum: ["general", "summary", "marketing", "web"],
          description: "Sección del dossier (default: general).",
        },
        pinned: { type: "boolean", description: "Fijar la nota arriba (default: false)." },
      },
      required: ["clientId", "body"],
      additionalProperties: false,
    },
  },
  {
    name: "update_client_dossier_field",
    description:
      "Actualiza un campo real del dossier o ficha del cliente. El servidor lee el valor anterior, guarda el nuevo y genera automáticamente el diff real en el historial Git (`dossier.history`) atribuido al usuario · Agente.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente." },
        field: {
          type: "string",
          enum: [
            "brief",
            "communicationStrategy",
            "activePromos",
            "responseProtocol",
            "marketingBudget",
            "nextMilestone",
            "description",
            "websiteUrl",
          ],
          description: "Campo exacto a actualizar.",
        },
        value: { type: "string", description: "Nuevo valor completo para ese campo." },
      },
      required: ["clientId", "field", "value"],
      additionalProperties: false,
    },
  },
  {
    name: "log_external_change",
    description:
      "Solo para registrar un cambio ocurrido FUERA de Companion Gest (ej. ajuste en Meta Ads Manager, cambio en Tiendanube o en la web del cliente). Para cambios internos en la ficha usá `update_client_dossier_field`, que genera el diff solo.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente." },
        sectionLabel: {
          type: "string",
          description: "Sistema o sección externa (ej. 'Meta Ads Manager', 'Web / Checkout').",
        },
        summary: { type: "string", description: "Resumen concreto del cambio externo." },
      },
      required: ["clientId", "sectionLabel", "summary"],
      additionalProperties: false,
    },
  },
  {
    name: "list_tasks",
    description:
      "Lista tareas de la agencia (filtrables por cliente, estado o búsqueda).",
    requiredScope: "tasks:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "Filtrar por UUID de cliente." },
        status: {
          type: "string",
          enum: ["a_planificar", "planificada", "en_progreso", "en_revision", "completada", "descartada"],
        },
        limit: { type: "number", description: "Máximo de resultados (default 40, máx. 100)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "create_task",
    description:
      "Crea una tarea nueva ligada a un cliente en Companion Gest, estampando la autoría del agente en la descripción si corresponde.",
    requiredScope: "tasks:write",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente." },
        title: { type: "string", description: "Título corto y accionable de la tarea." },
        description: { type: "string", description: "Detalle opcional." },
        status: {
          type: "string",
          enum: ["a_planificar", "planificada", "en_progreso", "en_revision", "completada"],
        },
        priority: {
          type: "string",
          enum: ["alta", "media", "normal"],
        },
        serviceType: { type: "string", description: "Ej. 'Meta Ads', 'Redes', 'Web', 'Diseño'." },
        dueDate: { type: "string", description: "Fecha YYYY-MM-DD opcional." },
      },
      required: ["clientId", "title"],
      additionalProperties: false,
    },
  },
  {
    name: "update_task_status",
    description: "Actualiza el estado de una tarea existente dentro del mismo flavor.",
    requiredScope: "tasks:write",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "UUID de la tarea." },
        status: {
          type: "string",
          enum: ["a_planificar", "planificada", "en_progreso", "en_revision", "completada", "descartada"],
        },
      },
      required: ["taskId", "status"],
      additionalProperties: false,
    },
  },
  {
    name: "list_resources",
    description: "Lista recursos y SOPs de la agencia (filtrables por búsqueda o tipo).",
    requiredScope: "resources:read",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string", description: "Texto a buscar en título o descripción." },
        entryType: { type: "string", enum: ["link", "sop"] },
        limit: { type: "number", description: "Máximo de resultados (default 40, máx. 100)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "create_resource",
    description: "Crea una guía/SOP o enlace útil en Recursos del flavor activo.",
    requiredScope: "resources:write",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Título del recurso o guía." },
        description: { type: "string", description: "Resumen corto." },
        entryType: { type: "string", enum: ["link", "sop"] },
        url: { type: "string", description: "URL si es de tipo link." },
        content: { type: "string", description: "Contenido Markdown si es SOP/guía." },
        categories: {
          type: "array",
          items: { type: "string" },
          description: "Etiquetas de categoría opcionales.",
        },
        pinned: { type: "boolean", description: "Fijar arriba (default: false)." },
      },
      required: ["title"],
      additionalProperties: false,
    },
  },
  {
    name: "agent_post_message",
    description:
      "Publica un mensaje, estado o handoff (tarea entre agentes) en el canal limpio de coordinación de agentes MCP, sin ensuciar el chat humano principal.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        body: { type: "string", description: "Mensaje o consigna concreta para otro agente." },
        kind: {
          type: "string",
          enum: ["chat", "handoff", "status"],
          description: "Tipo de entrada (default: chat).",
        },
        toAgentLabel: {
          type: "string",
          description: "Opcional: etiqueta del agente destinatario (ej. 'Cursor', 'Grok').",
        },
        clientId: { type: "string", description: "UUID opcional del cliente relacionado." },
      },
      required: ["body"],
      additionalProperties: false,
    },
  },
  {
    name: "agent_read_messages",
    description:
      "Lee mensajes y handoffs pendientes del canal limpio de agentes MCP de esta agencia.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["open", "done"] },
        kind: { type: "string", enum: ["chat", "handoff", "status"] },
        limit: { type: "number", description: "Máximo de resultados (default 30, máx. 80)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "agent_resolve_message",
    description: "Marca como resuelto (`done`) un mensaje o handoff del canal de agentes.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        messageId: { type: "string", description: "UUID del mensaje en el canal de agentes." },
      },
      required: ["messageId"],
      additionalProperties: false,
    },
  },
  {
    name: "get_client_instagram_organic",
    description:
      "Obtiene el caché orgánico de Instagram de un cliente (posts, carruseles con todas sus slides, stories, captions, likes/comentarios/vistas y URLs permanentes de Storage) para análisis creativo y de rendimiento.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
        limit: { type: "number", description: "Máximo de posts a devolver (default 12, máx. 24)." },
        includeStories: { type: "boolean", description: "Incluir stories activas cacheadas (default: true)." },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "get_client_competitors_feed",
    description:
      "Obtiene los competidores monitoreados de un cliente junto con sus publicaciones recientes, promedios de engagement (likes, comentarios, vistas) y URLs permanentes de Storage para comparar creativos.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
        postsPerCompetitor: {
          type: "number",
          description: "Máximo de posts por competidor (default 6, máx. 12).",
        },
        includeInactive: {
          type: "boolean",
          description: "Incluir competidores pausados/inactivos (default: false).",
        },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "get_client_meta_alerts",
    description:
      "Devuelve el estado de rendimiento y alertas de Meta Ads de un cliente (métricas del período, tendencia y fatiga creativa, top anuncios, cambios estructurales recientes y cruce real con Tiendanube si está conectada). Si no hay tienda conectada y se provee `estimatedAvgTicket`, calcula un ROAS estimado explícitamente etiquetado.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
        days: { type: "number", description: "Ventana de días a analizar (default 30, mín. 7, máx. 90)." },
        changesLimit: {
          type: "number",
          description: "Cantidad de cambios estructurales recientes (default 20, máx. 50).",
        },
        estimatedAvgTicket: {
          type: "number",
          description:
            "Opcional: ticket promedio externo de la tienda online (solo se usa para estimar ROAS etiquetado cuando el cliente NO tiene Tiendanube conectada).",
        },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "estimate_client_ecommerce_ticket",
    description:
      "Releva automáticamente los precios públicos del e-commerce de un cliente (WooCommerce Store API, Shopify JSON, Tiendanube / JSON-LD) para calcular mediana y promedio de ticket (sin outliers) y estimar el % de eficacia de atribución de Meta según los canales conocidos (Google Ads, local físico, WhatsApp/DM, marketplace). Cachea el resultado en `dossier.catalogBenchmark` por 7 días.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
        websiteUrl: {
          type: "string",
          description: "URL opcional si la tienda difiere de `websiteUrl` en la ficha.",
        },
        refresh: {
          type: "boolean",
          description: "Forzar re-escaneo aunque el caché tenga menos de 7 días (default: false).",
        },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
];
