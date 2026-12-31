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
    name: "log_client_change",
    description:
      "Registra una entrada en el historial tipo Git (`dossier.history`) de un cliente con sección, texto previo opcional y texto nuevo, atribuida automáticamente al usuario · Agente.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente." },
        sectionLabel: {
          type: "string",
          description: "Nombre de la sección cambiada (ej. 'Meta Ads · Presupuesto', 'Brief', 'Web').",
        },
        previousText: { type: "string", description: "Valor previo opcional para el diff." },
        newText: { type: "string", description: "Descripción concisa del cambio realizado." },
      },
      required: ["clientId", "sectionLabel", "newText"],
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
];
