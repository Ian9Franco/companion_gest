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
        expectedUpdatedAt: {
          type: "string",
          description: "Opcional: timestamp `updated_at` leído previamente para control de concurrencia.",
        },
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
        expectedUpdatedAt: {
          type: "string",
          description: "Opcional: timestamp `updated_at` leído previamente para control de concurrencia.",
        },
      },
      required: ["clientId", "sectionLabel", "summary"],
      additionalProperties: false,
    },
  },
  {
    name: "create_client",
    description:
      "Crea un nuevo cliente en el flavor del token (solo administradores del flavor). Replica el alta de la app: `member_ids`, defaults del dossier y canal de chat del cliente.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Nombre del cliente." },
        industry: { type: "string", description: "Rubro (default: General)." },
        palette: {
          type: "string",
          enum: ["amber", "rose", "sage", "lavender", "peach", "violet", "sky", "stone"],
        },
        websiteUrl: { type: "string", description: "URL opcional del sitio web." },
        description: { type: "string", description: "Descripción corta opcional." },
        nextMilestone: { type: "string", description: "Próximo hito opcional." },
        memberIds: {
          type: "array",
          items: { type: "string" },
          description: "UUIDs de miembros del flavor con acceso completo (siempre incluye al admin creador).",
        },
        contacts: {
          type: "array",
          items: { type: "object" },
          description: "Contactos iniciales opcionales.",
        },
      },
      required: ["name"],
      additionalProperties: false,
    },
  },
  {
    name: "update_client",
    description:
      "Actualiza nombre, rubro, contactos, paleta, sitio web, miembros (solo admin) o estado archivado de un cliente. Controla concurrencia con `expectedUpdatedAt` y deja el diff en `dossier.history`.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente." },
        name: { type: "string" },
        industry: { type: "string" },
        palette: {
          type: "string",
          enum: ["amber", "rose", "sage", "lavender", "peach", "violet", "sky", "stone"],
        },
        websiteUrl: { type: ["string", "null"] },
        contacts: { type: "array", items: { type: "object" } },
        memberIds: {
          type: "array",
          items: { type: "string" },
          description: "Solo admin: UUIDs de miembros con acceso completo.",
        },
        archived: { type: "boolean", description: "Archivar (true) o restaurar (false) el cliente." },
        expectedUpdatedAt: { type: "string", description: "Timestamp `updated_at` esperado para control de concurrencia." },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "list_tasks",
    description:
      "Lista tareas o publicaciones accesibles de la agencia (filtrables por cliente, estado e `itemType`). Devuelve `item_type`.",
    requiredScope: "tasks:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "Filtrar por UUID de cliente." },
        itemType: {
          type: "string",
          enum: ["task", "publication"],
          description: "Filtrar por tipo de fila (`task` o `publication`).",
        },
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
      "Crea una tarea nueva (`item_type='task'`) ligada a un cliente, derivando `plan_year/plan_month(0-11)/plan_day` de `dueDate` o hoy (Argentina).",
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
        assigneeIds: {
          type: "array",
          items: { type: "string" },
          description: "UUIDs de responsables del flavor.",
        },
        subtasks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              completed: { type: "boolean" },
            },
            required: ["title"],
          },
        },
      },
      required: ["clientId", "title"],
      additionalProperties: false,
    },
  },
  {
    name: "update_task",
    description:
      "Actualiza título, descripción, prioridad, estado, `dueDate`, responsables (`assignee_ids` + `task_assignees`), progreso (0-100) o subtareas de una tarea activa.",
    requiredScope: "tasks:write",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "UUID de la tarea." },
        title: { type: "string" },
        description: { type: "string" },
        status: {
          type: "string",
          enum: ["a_planificar", "planificada", "en_progreso", "en_revision", "completada", "descartada"],
        },
        priority: { type: "string", enum: ["alta", "media", "normal"] },
        dueDate: { type: ["string", "null"], description: "Fecha YYYY-MM-DD o null." },
        assigneeIds: { type: "array", items: { type: "string" } },
        progress: { type: "number", minimum: 0, maximum: 100 },
        subtasks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              completed: { type: "boolean" },
            },
            required: ["title"],
          },
        },
      },
      required: ["taskId"],
      additionalProperties: false,
    },
  },
  {
    name: "archive_task",
    description: "Archiva (soft delete con `deleted_at`) una tarea accesible dentro del flavor.",
    requiredScope: "tasks:write",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "UUID de la tarea." },
      },
      required: ["taskId"],
      additionalProperties: false,
    },
  },
  {
    name: "update_task_status",
    description: "Actualiza el estado de una tarea activa (ignora archivadas con `deleted_at`).",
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
    name: "list_planner_entries",
    description:
      "Lista publicaciones y anuncios del Planificador (`tasks` con `item_type='publication'`), incluyendo `publicationStatus`, `adPlan` (campaña, conjunto, presupuesto, objetivo, público, fechas) y `verification` (`verified` / `suggested` / `missing` + link externo), filtrables por cliente y rango `YYYY-MM-DD`.",
    requiredScope: "planner:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID opcional del cliente." },
        fromDate: { type: "string", description: "Fecha inicial YYYY-MM-DD." },
        toDate: { type: "string", description: "Fecha final YYYY-MM-DD." },
        limit: { type: "number", description: "Máximo de resultados (default 100, máx. 200)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "create_planner_entry",
    description:
      "Crea una publicación en el Planificador (`item_type='publication'`). Convierte `date` (`YYYY-MM-DD`) a `plan_*` y aplica `publicationPresets` del dossier si se pasa `presetId`.",
    requiredScope: "planner:write",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente." },
        date: { type: "string", description: "Fecha YYYY-MM-DD (default: hoy AR)." },
        title: { type: "string", description: "Título (opcional si se pasa `presetId`)." },
        presetId: { type: "string", description: "ID de un preset en `dossier.publicationPresets`." },
        contentType: { type: "string", description: "Formato orgánico (Post, Reel, Carrusel, Historia, Flyer...) o de anuncio (Anuncio, Reel, Video, Carrusel...)." },
        entryMode: {
          type: "string",
          enum: ["organic", "ad"],
          description: "Alterna entre entrada orgánica y pauta (`ad` activa `adPlan.isAd=true` aunque `contentType` sea `Reel` o `Video`).",
        },
        isAd: {
          type: "boolean",
          description: "Alias booleano de `entryMode`: `true` = Pauta/Anuncio, `false` = Orgánico.",
        },
        platforms: { type: "array", items: { type: "string" }, description: "Redes orgánicas: IG, IH, FB, TT, LI, YT, EM, X." },
        platformStatuses: { type: "object", description: "Mapa `{ [plataforma]: estado }`." },
        publicationStatus: {
          type: "string",
          enum: ["pendiente", "planificada", "programada", "parcial", "publicada", "cancelada"],
          description: "Estado de publicación o pauta (para Anuncio: publicada = En pauta, pendiente = A cargar).",
        },
        adPlan: {
          type: "object",
          description:
            "Metadata de pauta para `contentType='Anuncio'`: `{ platforms: { META_ADS: 'pendiente'|'programado'|'publicado', GOOGLE_ADS?, TIKTOK_ADS?, LI_ADS? }, budget?, endDate? (YYYY-MM-DD), endTime? (HH:mm), objective?, audience?, campaignId?, campaignName?, adSetId?, adSetName?, sourceTaskId? }`.",
        },
        pubCount: { type: "number" },
        disCount: { type: "number" },
        vidCount: { type: "number" },
        notes: { type: "string" },
        status: {
          type: "string",
          enum: ["a_planificar", "planificada", "en_progreso", "en_revision", "completada"],
        },
        assigneeIds: { type: "array", items: { type: "string" } },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "update_planner_entry",
    description: "Actualiza una publicación activa del Planificador (`item_type='publication'`).",
    requiredScope: "planner:write",
    inputSchema: {
      type: "object",
      properties: {
        entryId: { type: "string", description: "UUID de la publicación." },
        date: { type: "string", description: "Fecha YYYY-MM-DD." },
        title: { type: "string" },
        contentType: { type: "string" },
        entryMode: { type: "string", enum: ["organic", "ad"] },
        isAd: { type: "boolean" },
        platforms: { type: "array", items: { type: "string" } },
        platformStatuses: { type: "object" },
        publicationStatus: {
          type: "string",
          enum: ["pendiente", "planificada", "programada", "parcial", "publicada", "cancelada"],
        },
        adPlan: {
          type: ["object", "null"],
          description: "Actualiza o limpia (`null`) `adPlan` en `_workflow.adPlan`.",
        },
        pubCount: { type: "number" },
        disCount: { type: "number" },
        vidCount: { type: "number" },
        notes: { type: "string" },
        status: {
          type: "string",
          enum: ["a_planificar", "planificada", "en_progreso", "en_revision", "completada", "descartada"],
        },
        assigneeIds: { type: "array", items: { type: "string" } },
      },
      required: ["entryId"],
      additionalProperties: false,
    },
  },
  {
    name: "archive_planner_entry",
    description: "Archiva (soft delete `deleted_at`) una publicación del Planificador.",
    requiredScope: "planner:write",
    inputSchema: {
      type: "object",
      properties: {
        entryId: { type: "string", description: "UUID de la publicación." },
      },
      required: ["entryId"],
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
    name: "get_resource",
    description:
      "Lee un recurso/SOP completo incluyendo `content` (Markdown), `entry_type`, `categories`, `pinned`, `client_id`, `task_id` y `updated_at`.",
    requiredScope: "resources:read",
    inputSchema: {
      type: "object",
      properties: {
        resourceId: { type: "string", description: "UUID del recurso." },
      },
      required: ["resourceId"],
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
        content: { type: "string", description: "Contenido Markdown si es SOP/guía. Las imágenes `data:image/...` se suben y optimizan automáticamente a WebP en `resource-media` (nunca se guarda base64 en DB)." },
        categories: {
          type: "array",
          items: { type: "string" },
          description: "Etiquetas de categoría opcionales.",
        },
        pinned: { type: "boolean", description: "Fijar arriba (default: false)." },
        clientId: { type: "string", description: "UUID opcional del cliente vinculado." },
        taskId: { type: "string", description: "UUID opcional de la tarea vinculada." },
        createdBy: { type: "string", description: "UUID opcional de un miembro activo del flavor para atribuir autoría." },
        authorName: { type: "string", description: "Alternativa: display_name o alias de email de un miembro del flavor." },
      },
      required: ["title"],
      additionalProperties: false,
    },
  },
  {
    name: "update_resource",
    description:
      "Actualiza un recurso existente (título, descripción, url, contenido, categorías, `pinned`, `clientId`, `taskId`) validando flavor y acceso.",
    requiredScope: "resources:write",
    inputSchema: {
      type: "object",
      properties: {
        resourceId: { type: "string", description: "UUID del recurso." },
        title: { type: "string" },
        description: { type: "string" },
        url: { type: "string" },
        entryType: { type: "string", enum: ["link", "sop"] },
        content: { type: "string" },
        categories: { type: "array", items: { type: "string" } },
        pinned: { type: "boolean" },
        clientId: { type: ["string", "null"] },
        taskId: { type: ["string", "null"] },
        createdBy: { type: "string", description: "UUID opcional de un miembro activo del flavor para actualizar autoría." },
        authorName: { type: "string", description: "Alternativa: display_name o alias de email de un miembro del flavor." },
      },
      required: ["resourceId"],
      additionalProperties: false,
    },
  },
  {
    name: "upload_resource_media",
    description:
      "Sube una imagen (PNG, JPG, WebP, GIF, HEIC o AVIF; rechaza SVG; máx. 10 MB de entrada) al bucket `resource-media` aislado por flavor. Preferí `sourceUrl` (https:// pública) antes que `base64`. El servidor siempre descarta metadatos/EXIF, redimensiona a máx. 1200 px de ancho y convierte a WebP q=72 (`cacheControl: 31536000`). Devuelve URL pública, `bytesBefore`, `bytesAfter` y snippet Markdown `![alt](url)`.",
    requiredScope: "resources:write",
    inputSchema: {
      type: "object",
      properties: {
        resourceId: { type: "string", description: "UUID opcional del recurso al que pertenece." },
        fileName: { type: "string", description: "Nombre de archivo (ej. avatar-guia.png)." },
        mimeType: {
          type: "string",
          enum: [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "image/heic",
            "image/heif",
            "image/avif",
          ],
        },
        sourceUrl: { type: "string", description: "Preferido: URL pública https:// desde donde descargar la imagen." },
        base64: { type: "string", description: "Alternativa: imagen codificada en base64 (sin o con prefijo data:)." },
      },
      required: ["fileName", "mimeType"],
      additionalProperties: false,
    },
  },
  {
    name: "list_task_comments",
    description:
      "Lista comentarios, entregas, aprobaciones y eventos de sistema (`task_comments`) de una tarea de la agencia.",
    requiredScope: "tasks:read",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "UUID de la tarea." },
        kind: {
          type: "string",
          enum: [
            "comment",
            "delivery",
            "approval",
            "changes_requested",
            "status_change",
            "assignment",
            "subtask",
          ],
        },
        limit: { type: "number", description: "Máximo de resultados (default 100, máx. 200)." },
      },
      required: ["taskId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_task_comment",
    description:
      "Agrega un comentario, entrega o decisión (`delivery`, `approval`, `changes_requested`, `comment`) al hilo de una tarea, con soporte de `replyToId` y `attachments` (URLs públicas).",
    requiredScope: "tasks:write",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "UUID de la tarea." },
        body: { type: "string", description: "Texto del comentario o nota de revisión." },
        kind: {
          type: "string",
          enum: [
            "comment",
            "delivery",
            "approval",
            "changes_requested",
            "status_change",
            "assignment",
            "subtask",
          ],
        },
        replyToId: { type: "string", description: "UUID opcional del comentario al que responde." },
        attachments: {
          type: "array",
          description: "Adjuntos ya subidos vía upload_task_media.",
          items: { type: "object" },
        },
      },
      required: ["taskId"],
      additionalProperties: false,
    },
  },
  {
    name: "upload_task_media",
    description:
      "Sube una imagen al bucket `task-media` aislado por flavor, comprimiéndola automáticamente server-side a WebP q=72 (máx. 1200 px, sin EXIF). Devuelve `attachment` listo para `add_task_comment`.",
    requiredScope: "tasks:write",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "UUID de la tarea." },
        fileName: { type: "string", description: "Nombre de archivo (ej. captura.png)." },
        mimeType: {
          type: "string",
          enum: [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "image/heic",
            "image/heif",
            "image/avif",
          ],
        },
        sourceUrl: { type: "string", description: "URL pública https:// desde donde descargar la imagen." },
        base64: { type: "string", description: "Alternativa: imagen en base64." },
      },
      required: ["taskId", "fileName", "mimeType"],
      additionalProperties: false,
    },
  },
  {
    name: "archive_resource",
    description: "Archiva un recurso (soft delete `deleted_at`) validando flavor y acceso al cliente.",
    requiredScope: "resources:write",
    inputSchema: {
      type: "object",
      properties: {
        resourceId: { type: "string", description: "UUID del recurso." },
      },
      required: ["resourceId"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_resource",
    description: "Elimina definitivamente un recurso validando flavor y acceso al cliente.",
    requiredScope: "resources:write",
    inputSchema: {
      type: "object",
      properties: {
        resourceId: { type: "string", description: "UUID del recurso." },
      },
      required: ["resourceId"],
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
      "Devuelve el estado de rendimiento y alertas de Meta Ads de un cliente (métricas del período, tendencia y fatiga creativa, top anuncios, cambios estructurales recientes, campañas/conjuntos con `geoTargeting` incluido y excluido, anuncios con `url`, `destinationUrls` y `utmParams`, y cruce real con Tiendanube si está conectada). Si no hay tienda conectada y se provee `estimatedAvgTicket`, calcula un ROAS estimado explícitamente etiquetado.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
        days: { type: "number", description: "Ventana de días si no se usa `month` o `fromDate` (default 30, máx. 185)." },
        month: { type: "string", description: "Mes calendario exacto `YYYY-MM` (ej. `2026-12`)." },
        fromDate: { type: "string", description: "Fecha inicial exacta `YYYY-MM-DD`." },
        toDate: { type: "string", description: "Fecha final exacta `YYYY-MM-DD`." },
        comparePrevious: {
          type: "boolean",
          description: "Comparar automáticamente contra el período o mes calendario inmediatamente anterior.",
        },
        compareMonth: {
          type: "string",
          description: "Mes calendario contra el cual comparar `YYYY-MM` (ej. `2026-11`).",
        },
        compareFromDate: { type: "string", description: "Fecha inicial del período de comparación `YYYY-MM-DD`." },
        compareToDate: { type: "string", description: "Fecha final del período de comparación `YYYY-MM-DD`." },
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
    name: "get_client_meta_billing",
    description:
      "Consulta el estado de cuenta y facturación de Meta Ads de un cliente (Activa vs. Deuda/sin liquidar, saldo actual `balance`, gastado acumulado `amountSpent`, tope `spendCap`, motivo de bloqueo y medio de pago / saldo prepago). Solo persiste en caché si el token tiene `clients:write`.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
        live: {
          type: "boolean",
          description: "Consultar Meta Graph API en vivo (default: true). Si false, lee el último caché.",
        },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "refresh_client_meta_ads",
    description:
      "Fuerza una sincronización real en vivo de campañas, métricas diarias, cambios estructurales, estado de facturación (`accountHealth`) y alertas oficiales de Meta Ads para un cliente. Respeta un cooldown de 90 segundos por cliente para proteger la cuota de Meta.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
        days: {
          type: "number",
          description: "Ventana de días a sincronizar (default 30, máx. 90).",
        },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "estimate_client_ecommerce_ticket",
    description:
      "Releva automáticamente los precios públicos del e-commerce de un cliente (WooCommerce Store API, Shopify JSON, Tiendanube / JSON-LD) para calcular mediana y promedio de ticket (sin outliers) y estimar el % de eficacia de atribución de Meta. Solo persiste `dossier.catalogBenchmark` si el token tiene `clients:write`.",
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
  {
    name: "get_client_store_orders",
    description:
      "Devuelve las últimas órdenes pagadas de Tiendanube de un cliente (subtotal, envío, total, ítems) y el ranking de productos más vendidos.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
        limit: { type: "number", description: "Máximo de órdenes (default 50, máx. 100)." },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "refresh_client_instagram_organic",
    description:
      "Fuerza una sincronización en vivo del feed/stories orgánicos de Instagram de un cliente (con cooldown de 10 min salvo `force: true`) y persiste sus miniaturas en Storage.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
        username: { type: "string", description: "Opcional: @handle de Instagram si difiere de la ficha." },
        limit: { type: "number", description: "Posts por bucket (default 6, máx. 12)." },
        mode: { type: "string", enum: ["feed", "reels", "both"] },
        includeStories: { type: "boolean", description: "Incluir stories activas (default: true)." },
        force: { type: "boolean", description: "Ignorar cooldown de 10 minutos (default: false)." },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "refresh_client_competitor",
    description:
      "Fuerza la sincronización en vivo de uno o hasta 3 competidores monitoreados de un cliente (con cooldown de 10 min salvo `force: true`).",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        clientId: { type: "string", description: "UUID del cliente en Companion Gest." },
        competitorId: { type: "string", description: "UUID opcional de un competidor específico." },
        username: { type: "string", description: "Opcional: @handle de un competidor específico." },
        limit: { type: "number", description: "Posts por competidor (default 5, máx. 12)." },
        mode: { type: "string", enum: ["feed", "reels", "both"] },
        force: { type: "boolean", description: "Ignorar cooldown de 10 minutos (default: false)." },
      },
      required: ["clientId"],
      additionalProperties: false,
    },
  },
  {
    name: "get_team_overview",
    description:
      "Resume los integrantes activos del flavor, cantidad de clientes activos, tareas sin asignar y carga de trabajo por estado de cada persona.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "get_audit_log",
    description:
      "Lista la actividad reciente del equipo registrada en `audit_log` (cambios en Clientes, Recursos, Instagram, etc.), filtrable por sección o autor.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        section: { type: "string", description: "Sección opcional (ej. clients, resources, tasks)." },
        actor: { type: "string", description: "Filtro opcional por nombre del autor." },
        limit: { type: "number", description: "Máximo de eventos (default 40, máx. 100)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "read_team_chats",
    description:
      "Lista canales accesibles y lee mensajes recientes de equipo (`#General`, canales de cliente y únicamente DMs donde participa el usuario del token) para resumir qué se estuvo hablando.",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {
        channelId: {
          type: "string",
          description: "Opcional: `general`, UUID de canal o UUID de cliente.",
        },
        limit: { type: "number", description: "Máximo de mensajes (default 40, máx. 100)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "list_my_skills",
    description:
      "Lista tus skills personalizadas privadas y también las skills compartidas por otros compañeros de tu misma agencia (flavor).",
    requiredScope: "clients:read",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "save_my_skill",
    description:
      "Crea o actualiza una skill personalizada ligada a tu usuario + flavor. Si `shared: true`, el resto del equipo puede leerla, usarla y clonarla en su propio MCP (`companion://shared-skills/<slug>`).",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        slug: {
          type: "string",
          description: "Identificador corto en kebab-case (ej. `cierre-damilan`). No puede pisar una skill base.",
        },
        name: { type: "string", description: "Nombre legible de la skill." },
        description: { type: "string", description: "Cuándo usar esta skill." },
        category: {
          type: "string",
          enum: ["performance", "operations", "growth", "custom"],
        },
        body: { type: "string", description: "Instrucciones completas en Markdown." },
        tools: {
          type: "array",
          items: { type: "string" },
          description: "Nombres de tools MCP que suele usar esta skill.",
        },
        shared: {
          type: "boolean",
          description: "Compartir esta skill con el resto del equipo de esta agencia (default: false).",
        },
        active: { type: "boolean", description: "Activa para exposición MCP (default: true)." },
      },
      required: ["name", "body"],
      additionalProperties: false,
    },
  },
  {
    name: "clone_skill",
    description:
      "Clona una skill compartida de otro usuario (o de un handoff del canal de agentes) como una copia personal propia en tu usuario + flavor.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        slugOrId: { type: "string", description: "Slug o UUID de la skill compartida." },
        targetSlug: { type: "string", description: "Slug opcional para tu copia personal." },
      },
      required: ["slugOrId"],
      additionalProperties: false,
    },
  },
  {
    name: "share_skill_to_channel",
    description:
      "Marca una skill propia como compartida y publica un aviso en el canal de agentes MCP para que los agentes de otros usuarios puedan leerla y clonarla.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string", description: "Slug de tu skill propia." },
        note: { type: "string", description: "Nota opcional explicando para qué sirve o cuándo usarla." },
      },
      required: ["slug"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_my_skill",
    description: "Elimina una de tus skills personalizadas privadas por `slug` o `id`.",
    requiredScope: "clients:write",
    inputSchema: {
      type: "object",
      properties: {
        slugOrId: { type: "string", description: "Slug o UUID de tu skill personal." },
      },
      required: ["slugOrId"],
      additionalProperties: false,
    },
  },
];
