# Companion Gest — Servidor MCP

Endpoint Streamable HTTP (JSON-RPC 2.0) para conectar **Antigravity, Cursor, Claude Code/Desktop, Codex, Grok** u otro cliente MCP a una agencia (`flavor`) de Companion Gest con permisos reales por usuario, aislamiento estricto y trazabilidad completa en `audit_log`.

## 1. Migraciones SQL
Aplicar en orden desde `supabase/migrations/`:
```
supabase/migrations/20261231021500_agent_api_keys.sql
supabase/migrations/20261231033000_mcp_user_skills.sql
supabase/migrations/20261231100000_mcp_hardening_and_scopes.sql
supabase/migrations/20261231180000_resource_media_bucket.sql
supabase/migrations/20270101024500_tasks_links_comments_media.sql
```

## 2. Generar tu token personal de agente
Autenticado en Companion Gest, creá tu token desde **Agentes & Skills → Tokens** o vía `POST /api/mcp/keys`:
```json
{
  "agentLabel": "Antigravity",
  "scopes": [
    "clients:read",
    "clients:write",
    "tasks:read",
    "tasks:write",
    "planner:read",
    "planner:write",
    "resources:read",
    "resources:write"
  ]
}
```
La respuesta devuelve el token `cgm_...` **una sola vez**. En la base solo se guarda su hash `SHA-256`.

### Seguridad y permisos aplicados por el servidor
- **Membresía vigente:** en cada request se verifica que el dueño siga en `user_flavors` del `flavor_id` del token y tenga `profiles.approval_status = 'approved'`. Si no, responde `401`.
- **Acceso por cliente y canal:** replica `client_visible` / `client_assignments.scopes` / `clients.member_ids` / `client_access.my_task` y `chat_channels.member_ids`. Los admins del flavor (`user_flavors.role = 'admin'`) ven todo dentro de su flavor.
- **Read-only estricto:** `estimate_client_ecommerce_ticket` y `get_client_meta_billing` **no persisten** en la base con scope `clients:read` (solo guardan caché si el token también tiene `clients:write`).
- **SSRF:** `estimate_client_ecommerce_ticket` bloquea IPs privadas/localhost/metadata/CGNAT/IPv4-mapeadas y valida manualmente cada redirect (máx. 3 saltos).
- **Auditoría:** cada escritura del MCP queda registrada en `public.audit_log` con agente, `keyId`, `userId`, tool, entidad y diff.
- **Rate limit persistente:** `120 req / 60 s` por token respaldado por `public.mcp_rate_limits` (`429` con `Retry-After`).
- **Concurrencia en dossier:** `update_client`, `update_client_dossier_field` y `log_external_change` validan `expectedUpdatedAt` / `updated_at` y fallan si otro usuario modificó el cliente antes.

## 3. Conectar un cliente MCP
```json
{
  "mcpServers": {
    "companion-gest": {
      "url": "https://<tu-dominio>/api/mcp",
      "headers": {
        "Authorization": "Bearer cgm_<TU_TOKEN>"
      }
    }
  }
}
```

## 4. Tools disponibles

### Clientes & Dossier
| Tool | Scope | Qué hace |
| :--- | :--- | :--- |
| `list_clients` | `clients:read` | Lista clientes activos accesibles del flavor |
| `get_client_dossier` | `clients:read` | Lee brief, estrategia, promos, presets, `updatedAt`, historial y notas |
| `create_client` | `clients:write` (solo admin) | Crea cliente con `member_ids`, defaults del dossier y canal de chat |
| `update_client` | `clients:write` | Edita nombre, rubro, contactos, paleta, web, miembros (solo admin) o archivar, con diff e `expectedUpdatedAt` |
| `add_client_note` | `clients:write` | Crea nota en `client_saved_messages` como `<Usuario> · Agente (<label>)` |
| `update_client_dossier_field` | `clients:write` | Actualiza campo del dossier con diff automático y control de concurrencia |
| `log_external_change` | `clients:write` | Registra un cambio ocurrido *fuera* de Companion (ej. Meta Ads Manager / web) |

### Tareas (`item_type = 'task'`)
| Tool | Scope | Qué hace |
| :--- | :--- | :--- |
| `list_tasks` | `tasks:read` | Lista tareas/publicaciones accesibles, devuelve y filtra por `item_type` |
| `create_task` | `tasks:write` | Crea tarea con `item_type='task'` y `plan_*` derivado de `dueDate` o hoy (AR) |
| `update_task` | `tasks:write` | Edita título, descripción, prioridad, estado, `dueDate`, `assigneeIds` (`task_assignees`), `progress` 0–100 y subtareas |
| `update_task_status` | `tasks:write` | Actualiza estado de una tarea activa (ignora archivadas con `deleted_at`) |
| `archive_task` | `tasks:write` | Archiva (soft delete `deleted_at`) una tarea accesible |
| `list_task_comments` | `tasks:read` | Lista comentarios, entregas, aprobaciones, cambios pedidos y eventos de sistema (`task_comments`) |
| `add_task_comment` | `tasks:write` | Agrega comentario, entrega o decisión (`comment`, `delivery`, `approval`, `changes_requested`) con `replyToId` y `attachments` |
| `upload_task_media` | `tasks:write` | Sube imagen al bucket `task-media` optimizada server-side a WebP q=72 (máx. 1200 px, sin EXIF) |

### Planificador (`item_type = 'publication'`)
| Tool | Scope | Qué hace |
| :--- | :--- | :--- |
| `list_planner_entries` | `planner:read` | Lista publicaciones filtrables por cliente y rango `fromDate`/`toDate` (`YYYY-MM-DD`) |
| `create_planner_entry` | `planner:write` | Crea publicación en `date` (`YYYY-MM-DD`) con plataformas, estados, contadores, notas, responsables y `presetId` del dossier |
| `update_planner_entry` | `planner:write` | Edita publicación activa del Planificador |
| `archive_planner_entry` | `planner:write` | Archiva (soft delete `deleted_at`) una publicación del Planificador |

### Recursos & SOPs
| Tool | Scope | Qué hace |
| :--- | :--- | :--- |
| `list_resources` | `resources:read` | Busca enlaces y SOPs activos accesibles según `client_id` / `task_id` |
| `get_resource` | `resources:read` | Lee un recurso/SOP completo incluyendo `content` (Markdown) |
| `create_resource` | `resources:write` | Crea enlace o SOP (opcionalmente ligado a `clientId` / `taskId`) |
| `update_resource` | `resources:write` | Edita título, descripción, url, contenido, `entryType`, categorías, `pinned`, `clientId`, `taskId` |
| `upload_resource_media` | `resources:write` | Sube imagen a `resource-media` optimizada a WebP q=72 (máx. 1200 px, sin EXIF) |
| `archive_resource` | `resources:write` | Archiva (soft delete `deleted_at`) un recurso |
| `delete_resource` | `resources:write` | Elimina definitivamente un recurso accesible |

### Inteligencia, Meta, Tiendanube, Equipo & Skills
| Tool | Scope | Qué hace |
| :--- | :--- | :--- |
| `get_client_instagram_organic` | `clients:read` | Lee feed orgánico, carruseles, stories y URLs de Storage |
| `get_client_competitors_feed` | `clients:read` | Lee competidores monitoreados y promedios |
| `get_client_meta_alerts` | `clients:read` | Métricas Meta, comparativas, fatiga, alertas y ROAS real/estimado |
| `get_client_meta_billing` | `clients:read` | Estado y facturación Meta en vivo (solo persiste si tiene `clients:write`) |
| `refresh_client_meta_ads` | `clients:write` | Fuerza sync en vivo de Meta Ads (cooldown 90s) |
| `estimate_client_ecommerce_ticket` | `clients:read` | Releva precios públicos con protección SSRF (solo persiste con `clients:write`) |
| `get_client_store_orders` | `clients:read` | Últimas órdenes pagadas de Tiendanube y top productos |
| `refresh_client_instagram_organic` | `clients:write` | Resync en vivo de IG orgánico (cooldown 10 min) |
| `refresh_client_competitor` | `clients:write` | Resync en vivo de competidores (cooldown 10 min) |
| `get_team_overview` | `clients:read` | Carga de trabajo por miembro, clientes y tareas accesibles |
| `get_audit_log` | `clients:read` | Actividad reciente en `audit_log` |
| `read_team_chats` | `clients:read` | Canales accesibles (`#General`, clientes filtrados por `member_ids` y DMs propios) |
| `agent_post_message` / `agent_read_messages` / `agent_resolve_message` | `clients:write` / `read` | Canal limpio de coordinación entre agentes |
| `list_my_skills` / `save_my_skill` / `clone_skill` / `share_skill_to_channel` / `delete_my_skill` | `clients:read` / `write` | Skills personales y compartidas del equipo |

## 5. Reglas recomendadas para los agentes
1. **Leer antes de editar**: llamar siempre a `list_clients` / `get_client_dossier` antes de registrar cambios (y pasar `expectedUpdatedAt` al editar el dossier).
2. **Nunca inventar métricas**: si falta un dato, aclararlo explícitamente. Todo ROAS estimado debe etiquetarse como estimación.
3. **Meta solo lectura**: nunca intentar mutaciones en Meta Ads.
4. **Aislamiento de agencia**: cada token solo opera dentro del `flavor_id` y con los permisos del usuario dueño.
