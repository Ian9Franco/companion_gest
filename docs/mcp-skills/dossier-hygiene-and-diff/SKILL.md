---
name: dossier-hygiene-and-diff
description: "Audita y actualiza campos reales del dossier generando automáticamente diffs limpios en el historial Git."
category: operations
---

# Skill: Higiene y Edición Trazable del Dossier

## Regla de oro
Para cualquier campo propio de la ficha (`brief`, `communicationStrategy`, `activePromos`, `responseProtocol`, `marketingBudget`, `nextMilestone`, `description`, `websiteUrl`), usar **siempre** `update_client_dossier_field`. El servidor lee el valor actual y genera el diff real automáticamente bajo `<Usuario> · Agente`.

## Secuencia
1. Leer siempre `get_client_dossier` antes de editar.
2. Preservar datos válidos existentes (no borrar contexto útil al actualizar una promo o hito).
3. Confirmar con el usuario antes de sobrescribir textos largos o borrar información clave.
4. Si el contenido no pertenece a un campo fijo (ej. conclusión de auditoría), usar `add_client_note`.

## Tools MCP relacionadas
- `list_clients`
- `get_client_dossier`
- `update_client_dossier_field`
- `add_client_note`

## Parámetros sugeridos
  - `clientName` (requerido): Nombre del cliente
  - `field` (opcional): Campo a revisar o actualizar
