# Planificador Smart: Pauta vs. Orgánico y Verificación Real

Documentación viva de la evolución del Planificador (`frontend/components/planner/` + `frontend/lib/planner/`), dividida en fases incrementales.

---

## Fase 1 — Diferenciación Orgánico vs. Anuncio + botón **"Pautar"** (Implementada)

### Problema que resuelve
Antes, toda entrada del Planificador se veía y comportaba como una publicación orgánica (`IG/IH/FB/TT/LI/YT/EM/X`, `P0 D0 V0` en rojo, `Inicio/Fin` como reunión y estado `Publicada`). Cuando se planificaba un `Anuncio` había que cargar manualmente datos que ya existían en la integración de Meta Ads.

### Arquitectura de datos (cero migraciones SQL)
Todo el metadata de pauta vive en `tasks.platform_statuses._workflow.adPlan` (codificado/decodificado por `frontend/lib/taskWorkflow.ts` y `frontend/lib/planner/adEntry.ts`), manteniendo intactas las columnas `platforms` (redes orgánicas) y las políticas RLS de `client_access`:

```ts
export interface AdPlanDetails {
  platforms?: Partial<Record<"META_ADS" | "GOOGLE_ADS" | "TIKTOK_ADS" | "LI_ADS", "pendiente" | "programado" | "publicado">>;
  budget?: string;
  endDate?: string;      // YYYY-MM-DD (opcional; vacío = continua)
  endTime?: string;      // HH:mm (opcional)
  objective?: string;
  audience?: string;
  campaignId?: string;   // externalId o id local de Meta Ads
  campaignName?: string;
  adSetId?: string;      // externalId o id local del conjunto
  adSetName?: string;
  sourceTaskId?: string; // vínculo con la publicación orgánica origen
}
```

### Diferencias entre entrada Orgánica y `Anuncio`

| Aspecto | Publicación orgánica | `Anuncio` (Pauta) |
| --- | --- | --- |
| **Plataformas** | `IG`, `IH`, `FB`, `TT`, `LI`, `YT`, `EM`, `X` | `Meta Ads`, `Google Ads`, `TikTok Ads`, `LinkedIn Ads` |
| **Estados** | `Pendiente` / `Programada` / `Publicada` / `Cancelada` | `A cargar` / `Programado` / `En pauta` / `Cancelado` |
| **Columna derecha** | `Publicación` | `Pauta` |
| **Fecha / hora** | `Día (01–31)` + `Hora de publicación` | `Día inicio` + `Fecha de fin (opc.)` + `Hora fin` + chips `Continua / +7d / +14d / Fin de mes` |
| **Contadores PUB/DIS/VID** | Activos (alerta roja si todo es 0) | Ocultos (muestra presupuesto o `Pauta`) |
| **Estilo en agenda** | Borde neutro | Acento izquierdo índigo + chip `Anuncio` (`Megaphone`) + resumen (`Campaña › Conjunto · presupuesto · Hasta dd/mm`) |

### Flujo **"Pautar"** (1 clic desde Feed / Reel / Carrusel → `Anuncio`)
Módulos: `frontend/lib/planner/promoteToAd.ts` y `frontend/components/planner/PromoteToAdModal.tsx`.

1. **Ranking inteligente de campañas (`rankMetaCampaignsForPromote`)** sobre `client.dossier.activeCampaigns` (sin llamadas extra a Meta):
   - Prioriza **activas** (con checkbox *"Ver pausadas"*).
   - Ordena por objetivo típico para impulsar contenido orgánico: **Tráfico** (`100`) → **Interacción** (`90`) → **Mensajes** (`70`) → **Ventas** (`60`) → **Leads** (`50`) → **Reconocimiento** (`30`).
   - Recuerda en `localStorage` (`companion:promote-last:<flavorId>:<clientId>`) la última dupla campaña + conjunto elegida para ese cliente.
2. **Conjuntos filtrados por campaña:** muestra solo los `adSets` de la campaña elegida con presupuesto diario, cantidad de anuncios activos (`activeAdsCount`) y `audienceLabel` (incluye provincias/exclusiones gracias al sync de `geoTargeting`).
3. **Herencia automática:** copia `objective`, `budget`, `audience`, `endDate`, `driveRefs`, `localPaths`, `notes` y `assigneeIds`.
4. **Coherencia de fechas:** si la publicación orgánica todavía no está `Publicada`, advierte y permite crear el anuncio para el **mismo día** o **día siguiente**.
5. **Vínculo bidireccional:**
   - Post orgánico: chip **`Pautado`** (clic selecciona el anuncio vinculado).
   - Anuncio: chip **`Desde post`** (clic vuelve al post original).
6. **Filtros rápidos en el Planificador (`ClientAgendaPlanner.tsx`):** `Orgánico`, `Pauta` y `A cargar` integrados al `SlidingGroup` existente.

### Tests de Fase 1
- `frontend/lib/planner/adEntry.test.ts` — etiquetas de estado, ciclo de plataformas de pauta, persistencia `_workflow.adPlan`, `endTime`, `campaignId`, `adSetId`, `sourceTaskId`.
- `frontend/lib/planner/promoteToAd.test.ts` — ranking por objetivo (Tráfico/Interacción primero), filtro pausadas, herencia completa y presets de duración across cambios de mes/año.

---

## Fase 2 — Doble Check Automático Orgánico & Pauta (Implementada)

Conecta `frontend/lib/planner/matchOrganicPost.ts` y `frontend/app/api/cron/instagram-organic/route.ts` junto con `frontend/app/api/cron/meta-sync/route.ts` para verificar automáticamente si cada publicación o anuncio realmente salió.

### Arquitectura y módulos
- **`frontend/lib/planner/verification.ts`** (+ **`verification.test.ts`**): motor puro con triple candado anti-falsos-positivos (`evaluateAdEntry`, `evaluateOrganicEntry`, `verificationPatch`, `confirmSuggestionPatch`, `dismissSuggestionPatch`, `isEligibleForAutoCheck`).
- **`frontend/lib/planner/autoVerifyRunner.ts`**: runner server-side acotado a un solo `flavor_id` + `client_id` por corrida, con lock **1-a-1** de IDs ya verificados (`claimed`) y notificaciones a suscriptores en `user_client_priorities`.
- **`frontend/lib/taskWorkflow.ts`**: persiste y lee `_workflow.verification` dentro de `tasks.platform_statuses` (**cero migraciones SQL**).
- **`frontend/app/api/cron/instagram-organic/route.ts`**: agrega `?onlyPending=1` (consulta solo clientes con entradas orgánicas vencidas sin verificar) y ejecuta `runAutoVerifyForClient(mode: "organic")`.
- **`frontend/app/api/cron/meta-sync/route.ts`**: ejecuta `runAutoVerifyForClient(mode: "meta_ads")` para cada cliente sincronizado correctamente.
- **`.github/workflows/instagram-verify.yml`**: cron dirigido 2× día (**13:00 ART** y **22:00 ART**) llamando a `?onlyPending=1&limit=30` para detectar Stories antes de que expiren a las 24 h sin gastar créditos en clientes sin pendientes. Solo imprime contadores agregados.
- **`frontend/components/planner/VerificationBadge.tsx`**: chip en cada fila de `ClientAgendaPlanner.tsx` y tarjeta con vista previa/link/botones en `UpcomingInspector.tsx` (`Auto OK` / `Verificada`, `¿IG / Meta?` con 1 clic confirmar o descartar, y `Sin detectar` pasado el horario +3 h).

### Regla de oro (Triple candado anti-falsos-positivos)
1. **Aislamiento estricto por tenant y cuenta:** cada verificación filtra por `flavor_id` + `client_id` + cuenta exacta vinculada (`external_account_id` en Meta Ads y `@username` exacto en IG).
2. **Emparejamiento 1-a-1:** un `post`, `story` o `ad` ya emparejado (`matchedExternalId`) queda bloqueado y no puede asignarse a otra entrada del mismo cliente.
3. **Fail-safe ante ambigüedad:**
   - **Meta Ads:** auto-cambia a `En pauta` solo con `externalId` exacto o `campaignId` + `adSetId` (heredados de Fase 1) + similitud de nombre/copy + `created_time` en ventana + margen de `15` pts sobre el segundo candidato (`UNIQUE_MARGIN`). Si hay dos candidatos parecidos → `suggested` con miniatura real.
   - **IG Feed / Reels / Carrusel:** fecha + formato + coincidencia fuerte de copy/título.
   - **IG Stories (expiran a las 24 h):** **nunca** auto-confirma solo por hora; solo `verified` si hay coincidencia inequívoca de texto/caption. Sin señal de identidad, queda como `suggested` guardando captura/hora antes de las 24 h.
4. **Alertas *"Sin detectar"*:** si pasaron `3 h` (`MISSING_AFTER_HOURS`) del horario programado y no apareció nada, marca `missing` y notifica.
5. **Trazabilidad:** esquema unificado `_workflow.verification` (`status`, `source`, `score`, `matchedExternalId`, `matchedPermalink`, `matchedThumbnail`, `matchedLabel`, `rejectedIds`, `checkedAt`, `verifiedAt`, `autoChanged`) con `publicationChange.by = "system:auto-check"`. Los IDs descartados se guardan en `rejectedIds` para no volver a sugerirse.

---

## Fase 3 — Señales proactivas, accesos al Campaign Manager y MCP (Implementada)

### Qué agrega
- **`frontend/lib/planner/phase3Signals.ts`** (+ **`phase3Signals.test.ts`**):
  - `buildClientCampaignManagerHref(clientId, opts?)`: link directo al **Campaign Manager** del cliente (`/clients/[id]?tab=marketing`, con `metaEntityName` / `metaEntityLevel` opcionales).
  - `evaluateAdEndDateAlert(task, campaigns, todayIso?)`: detecta anuncios con `endDate` vencida que **siguen activos en Meta Ads** (`expired_still_active`), vencidos (`expired`) o por vencer en ≤48 h (`expiring_soon`).
  - `computeBoostSuggestion(task, organicPosts)`: sugiere **`Pautar`** cuando una publicación orgánica ya verificada supera `1.3×` la mediana de engagement (`likes + 2×comentarios + 3×compartidos`) del cliente (mínimo 3 posts en caché de IG).
- **Accesos rápidos al Campaign Manager:**
  - Toolbar de `ClientAgendaPlanner.tsx` (cuando hay un cliente con Meta seleccionado).
  - Header de `PromoteToAdModal.tsx` (para revisar presupuestos/conjuntos al pautar desde una sugerencia).
  - `AdPlanInspectorSection` en `AdPlannerControls.tsx` y chips de vencimiento / sugerencia de alto rendimiento en `ClientAgendaPlanner.tsx`.
- **Lectura en MCP (`frontend/lib/mcp/plannerHandlers.ts` y `toolDefinitions.ts`):**
  - `list_planner_entries`, `create_planner_entry` y `update_planner_entry` ahora exponen `verification` (`verified` / `suggested` / `missing` + link externo) en cada fila.

### Mejora futura opcional
- **Hash perceptual / similitud visual** para auto-verificar **IG Stories** sin caption comparando el flyer adjunto (Drive) contra la captura de la historia antes de que expire a las 24 h.
