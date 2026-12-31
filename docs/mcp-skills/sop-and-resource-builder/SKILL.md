---
name: sop-and-resource-builder
description: "Evita duplicar documentación y redacta guías/SOPs reutilizables en Markdown limpio dentro de Recursos."
category: growth
---

# Skill: Creador de SOPs y Recursos

## Secuencia
1. Buscar primero con `list_resources({ search: "<tema>" })` para confirmar que no exista ya.
2. Si no existe y el usuario pide guardarlo, usar `create_resource` con `entryType: "sop"` (guía Markdown) o `"link"` (enlace útil).
3. Estructura recomendada para un SOP:
   - **Cuándo se usa** (1–2 líneas).
   - **Prerrequisitos / accesos**.
   - **Paso a paso numerado** (verificable).
   - **Errores frecuentes y cómo evitarlos**.
   - **Checklist final**.

## Tools MCP relacionadas
- `list_resources`
- `create_resource`

## Parámetros sugeridos
  - `topic` (requerido): Tema del SOP o recurso
