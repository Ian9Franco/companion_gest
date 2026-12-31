# Arquitectura de Verificación Visual y Funnel de Notificaciones

Plan incremental para verificar con precisión **IG Stories sin caption** (incluyendo casos de plantillas repetidas, versiones `v1 → v2` y publicaciones multi-día) y conectar cada evento al **funnel real de notificaciones + Web Push** de Companion.

---

## Principios de diseño
1. **Cero riesgo entre clientes:** la evaluación corre siempre dentro de un único `flavor_id` + `client_id` + cuenta exacta vinculada (`@username` o `external_account_id`).
2. **Costo mínimo primero:** `dHash` perceptual de 64 bits (gratis, determinista, `<5 ms`) resuelve el caso normal. **Gemini Flash Vision** se llama *solo* en zona gris o empate (ej. 3 flyers con la misma plantilla el mismo día).
3. **Versionado por entrada (`v1 → v2`):** `refHash` se guarda por entrada del Planificador junto con `refHashSource` (ej. `driveRefs[0]`). Si reemplazás el flyer el viernes, el hash se invalida solo para el viernes sin afectar lunes ni miércoles.
4. **Funnel unificado:** cada transición (`verified`, `suggested`, `missing`, `wrong_version`) llega a:
   - **In-app:** tabla `public.notifications` (dedupada entre suscriptores de `user_client_priorities`, `created_by` y `assignee_ids`).
   - **Web Push:** trigger SQL existente `tasks_enqueue_planner_piece_push` al actualizar `tasks.platform_statuses` → Edge Function `task-push`.

---

## Plan de desarrollo

### Etapa 4A — Fundación pura + Funnel de notificaciones (Implementada)
- **`frontend/lib/planner/visualHash.ts`:** `computeDHashFromGrayscale` (9×8 → 64 bits hex), `hammingDistanceHex`, `classifyVisualDistance` (`0..8 match`, `9..18 ambiguous`, `>18 different`) y `evaluateVisualCandidates` con margen de unicidad (`VISUAL_UNIQUE_MARGIN_BITS = 5`) para detectar empates entre flyers de la misma plantilla.
- **`frontend/lib/planner/geminiVisionTiebreak.ts`:** árbitro opcional HTTP directo a `gemini-2.5-flash` (sin browser ni SDK extra), con límite de tamaño (`2 MB`), timeout (`8 s`) y salida JSON estricta `{ matchedId, confidence, reason }`. Fail-safe: sin `GEMINI_API_KEY` o ante error devuelve `null` y deja en `suggested`.
- **`frontend/lib/planner/verificationNotifications.ts`:** centraliza los mensajes (`verified`, `suggested`, `missing`, `wrong_version`) y despacha sin duplicar destinatarios entre `user_client_priorities`, `created_by` y `assignee_ids`.
- **`frontend/lib/planner/verification.ts`:** suma `refHash`, `refHashSource`, `visualDistance` y `tiebreakUsed` dentro de `_workflow.verification` (cero migraciones SQL).
- **`frontend/lib/planner/autoVerifyRunner.ts`:** migrado al funnel `dispatchVerificationNotifications` (incluye `created_by` y `assignee_ids` en la consulta).
- **`frontend/lib/planner/visualHash.test.ts`:** cubre `dHash`, Hamming, empate de 3 flyers similares del mismo cliente, `claimed`, persistencia de `refHash` y deduplicación del funnel.

### Etapa 4B — Extracción automática de píxeles + integración en cron (Siguiente)
- **Lado cliente (Canvas API, 0 costo server):** al adjuntar/reemplazar un flyer de Drive en el Planificador, calcular su `dHash` 9×8 en el navegador y guardarlo en `verification.refHash` + `refHashSource`.
- **Lado servidor / GitHub Actions (`sharp` o decoder liviano):** en `cron/instagram-organic`, calcular el `dHash` de `story.thumbnail_url` / `media_url` y correr `evaluateVisualCandidates()`.
  - `kind: "match"` → auto-marca `verified` incluso sin caption.
  - `kind: "tiebreak_needed"` → si existe `GEMINI_API_KEY`, invoca `resolveVisualTiebreakWithGemini()`; si supera umbral de confianza y es único → `verified` con `tiebreakUsed: true`; si no → `suggested`.

### Etapa 4C — Detector de versión incorrecta (`v1` vs `v2`) (Siguiente)
- Cuando el viernes se actualizó el adjunto a `v2` (`refHashSource` nuevo), si se detecta una historia con distancia alta respecto a `v2` pero cercana al hash anterior `v1`, disparar el evento **`wrong_version`** a través de `dispatchVerificationNotifications`.
