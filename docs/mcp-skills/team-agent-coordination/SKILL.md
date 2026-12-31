---
name: team-agent-coordination
description: "Usa el canal oculto de agentes MCP para leer handoffs pendientes, publicar estados o delegar tareas a otro agente sin ensuciar el chat humano."
category: operations
---

# Skill: Coordinación Silenciosa entre Agentes

## Objetivo
Coordinar trabajo entre distintos agentes del equipo (ej. Antigravity, Cursor, Grok) dentro del canal limpio de agentes MCP, sin contaminar la vista humana principal.

## Secuencia
1. Al arrancar una sesión multi-agente, consultar `agent_read_messages({ status: "open" })`.
2. Al delegar una subtarea a otro agente, publicar con `kind: "handoff"`, `toAgentLabel`, `clientId` (si aplica) y criterios exactos de aceptación.
3. Usar `kind: "status"` para avisar bloqueos o avances relevantes.
4. Marcar con `agent_resolve_message` apenas completes un handoff.

## Tools MCP relacionadas
- `agent_read_messages`
- `agent_post_message`
- `agent_resolve_message`
- `list_clients`

## Parámetros sugeridos
  - `toAgentLabel` (opcional): Agente destino (ej. Cursor, Grok, Antigravity)
