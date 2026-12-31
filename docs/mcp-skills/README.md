# Companion Gest — Biblioteca de Skills para Agentes MCP

Estas **14 skills** se exponen **automáticamente por defecto** desde `/api/mcp` en tres lugares estándar del protocolo MCP:
- `initialize.instructions` (reglas base + índice de skills)
- `prompts/list` y `prompts/get` (invocables directo desde Cursor, Claude Code/Desktop, Antigravity, etc.)
- `resources/list` y `resources/read` (`companion://skills/<id>` en Markdown)

Además, cada carpeta de este directorio tiene su `SKILL.md` portable por si querés copiarlas a `.agents/skills/`, Cursor Rules o instrucciones de proyecto.

## Catálogo

### Performance & Growth
| Skill | Uso principal |
| :--- | :--- |
| `client-audit-360` | Auditoría completa: dossier, tareas, Meta Ads, IG orgánico, competencia y ROAS |
| `meta-alerts-triage` | Priorizar alertas críticas, fatiga creativa, gasto 0 y errores de sync |
| `roas-ecommerce-estimator` | ROAS real (Tiendanube) o estimado (precios públicos + % eficacia por canales) |
| `creative-vs-competitors` | Benchmark creativo de feed y carruseles vs. competidores monitoreados |
| `content-calendar-generator` | Planificación mensual de Reels, carruseles y estáticos con estacionalidad local |

### Operaciones & Trazabilidad
| Skill | Uso principal |
| :--- | :--- |
| `client-whatsapp-report` | Cierre ejecutivo listo para WhatsApp + Email + próximos pasos |
| `dossier-hygiene-and-diff` | Edición trazable del dossier con diff real automático |
| `external-change-logger` | Registro de cambios externos (Meta Ads Manager, Tiendanube, Web, DNS) |
| `tasks-planning-and-handoff` | Detección de cuellos de botella y desglose de tareas accionables |
| `team-agent-coordination` | Handoffs y coordinación silenciosa en el canal oculto de agentes MCP |

### Estrategia & Cartera
| Skill | Uso principal |
| :--- | :--- |
| `sop-and-resource-builder` | Buscar antes de duplicar y crear SOPs/guías Markdown reutilizables |
| `onboarding-new-client` | Auditoría de accesos y datos faltantes al sumar un cliente nuevo |
| `campaign-brief-and-hooks` | Ángulos, hooks 0–3s, copies y CTAs listos para testeo A/B |
| `weekly-agency-pulse` | Semáforo semanal de cartera y ranking de prioridades |

## Fuente única de verdad
El catálogo canónico vive en `frontend/lib/mcp/skills/` y `frontend/lib/mcp/agentSkills.ts`.
Cada cambio de skill se verifica con `vitest` (`agentSkills.test.ts`), garantizando que ninguna skill referencie nombres de tools inexistentes.
