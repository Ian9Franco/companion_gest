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

## 5. Reglas recomendadas para los agentes
1. **Leer antes de editar**: llamar siempre a `list_clients` / `get_client_dossier` antes de registrar cambios o tareas.
2. **Nunca inventar métricas**: si falta un dato, aclararlo explícitamente en la nota o diff.
3. **Diffs concisos en español**: cada cambio relevante se documenta con `log_client_change` indicando qué cambió (`previousText` → `newText`) en lenguaje directo.
4. **Aislamiento de agencia**: cada token solo opera dentro del `flavor_id` donde fue creado.
5. **Confirmar antes de cambios masivos**: crear una nota o registrar un cambio puntual es seguro; cambios masivos requieren confirmación del usuario.
