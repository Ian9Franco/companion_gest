# Companion Gest — Servidor MCP (Fase 1)

Endpoint Streamable HTTP (JSON-RPC 2.0) para conectar **Antigravity, Cursor, Claude Code/Desktop, Grok** u otro cliente MCP a una agencia (`flavor`) de Companion Gest con trazabilidad real.

## 1. Migración SQL
Correr en Supabase SQL Editor:
```
supabase/migrations/20261231021500_agent_api_keys.sql
```

## 2. Generar tu token personal de agente
Autenticado en Companion Gest, hacé un `POST /api/mcp/keys` (o desde la UI cuando la activemos):
```json
{
  "agentLabel": "Antigravity",
  "scopes": ["clients:read", "clients:write", "tasks:read", "tasks:write", "resources:read", "resources:write"]
}
```
La respuesta devuelve un token `cgm_...` **una sola vez**. En la base solo se guarda su hash `SHA-256`.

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
| Tool | Scope | Qué hace |
| :--- | :--- | :--- |
| `list_clients` | `clients:read` | Lista clientes activos del flavor del token |
| `get_client_dossier` | `clients:read` | Lee brief, estrategia, promos, últimas notas e historial Git |
| `add_client_note` | `clients:write` | Crea nota en `client_saved_messages` como `<Usuario> · Agente (<label>)` |
| `update_client_dossier_field` | `clients:write` | Actualiza un campo del dossier y el servidor **calcula automáticamente el diff real** en `dossier.history` |
| `log_external_change` | `clients:write` | Solo para cambios ocurridos *afuera* de Companion (ej. Meta Ads Manager o web del cliente) |
| `list_tasks` | `tasks:read` | Lista tareas filtrables por cliente/estado |
| `create_task` | `tasks:write` | Crea una tarea ligada a un cliente |
| `update_task_status` | `tasks:write` | Actualiza el estado de una tarea del mismo flavor |
| `list_resources` | `resources:read` | Busca enlaces y SOPs |
| `create_resource` | `resources:write` | Crea una guía/SOP o enlace en Recursos |
| `agent_post_message` | `clients:write` | Publica chat/handoff/estado en el canal oculto de agentes |
| `agent_read_messages` | `clients:read` | Lee mensajes y handoffs del canal de agentes |
| `agent_resolve_message` | `clients:write` | Marca como resuelto un mensaje del canal de agentes |
| `get_client_instagram_organic` | `clients:read` | Lee feed orgánico, carruseles, stories, engagement y URLs de Storage |
| `get_client_competitors_feed` | `clients:read` | Lee competidores monitoreados, promedios y posts para comparar creativos |
| `get_client_meta_alerts` | `clients:read` | Métricas por `days` (hasta 185), `month`, `fromDate`/`toDate`, comparativas (`comparePrevious` / `compareMonth`), `accountHealth`, `metaOfficialAlerts`, `activeCampaigns`, `placements` y ROAS real o estimado |
| `get_client_meta_billing` | `clients:read` | Estado de cuenta y facturación Meta en vivo (`Activa` vs. `Deuda`), `balance`, `amountSpent`, `spendCap` y medio de pago / saldo prepago |
| `refresh_client_meta_ads` | `clients:write` | Fuerza sync real en vivo de campañas, métricas, estructura, facturación y alertas de Meta (con cooldown de 90s por cliente) |
| `get_client_store_orders` | `clients:read` | Últimas órdenes pagadas de Tiendanube y ranking de productos más vendidos |
| `refresh_client_instagram_organic` | `clients:write` | Fuerza resync en vivo del feed/stories IG del cliente (cooldown 10 min) |
| `refresh_client_competitor` | `clients:write` | Fuerza resync en vivo de uno o hasta 3 competidores (cooldown 10 min) |
| `get_team_overview` | `clients:read` | Carga de tareas por miembro, clientes activos y tareas sin asignar |
| `get_audit_log` | `clients:read` | Actividad reciente en `audit_log` (filtrable por sección y autor) |
| `read_team_chats` | `clients:read` | Canales accesibles y mensajes recientes (`#General`, clientes y DMs propios) |
| `estimate_client_ecommerce_ticket` | `clients:read` | Releva precios públicos del e-commerce (WooCommerce, Shopify, Tiendanube/JSON-LD), calcula mediana/promedio y % de eficacia de atribución |
| `list_my_skills` | `clients:read` | Lista tus skills propias y las compartidas por compañeros del mismo flavor |
| `save_my_skill` | `clients:write` | Crea/actualiza una skill propia (privada o `shared: true` para el equipo) |
| `clone_skill` | `clients:write` | Clona una skill compartida de otro usuario a tus skills personales |
| `share_skill_to_channel` | `clients:write` | Comparte una skill y la publica en el Canal Agentes para que otros agentes la lean y clonen |
| `delete_my_skill` | `clients:write` | Elimina una skill personal propia |

## 5. Skills incluidas por defecto (Prompts + Resources MCP)
El servidor MCP expone **14 skills base** + **tus skills personales** + **skills compartidas del equipo** automáticamente vía `prompts/list`, `prompts/get`, `resources/list` y `resources/read` (`companion://skills/<id>`, `companion://my-skills/<slug>` y `companion://shared-skills/<slug>`). También podés copiar las skills base desde [docs/mcp-skills/README.md](./mcp-skills/README.md) y correr `supabase/migrations/20261231033000_mcp_user_skills.sql` para habilitar `Skills` en la base.

## 6. Reglas recomendadas para los agentes
1. **Leer antes de editar**: llamar siempre a `list_clients` / `get_client_dossier` antes de registrar cambios o tareas.
2. **Nunca inventar métricas**: si falta un dato (Meta Ads, Tiendanube o engagement), aclararlo explícitamente. Si se calcula un ROAS estimado usando `estimatedAvgTicket`, etiquetarlo siempre como estimación.
3. **Diffs concisos en español**: para campos del dossier usá `update_client_dossier_field` (genera el diff real solo); reservá `log_external_change` únicamente para cambios hechos afuera de Companion.
4. **Aislamiento de agencia**: cada token solo opera dentro del `flavor_id` donde fue creado.
5. **Confirmar antes de cambios masivos**: crear una nota o registrar un cambio puntual es seguro; cambios masivos requieren confirmación del usuario.
