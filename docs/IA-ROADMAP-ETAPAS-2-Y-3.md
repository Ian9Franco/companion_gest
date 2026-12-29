# IA en Companion — Roadmap técnico (Etapas 2 y 3)

Documento de diseño e implementación para evolucionar la capa de IA de `companion_gest` a partir de la **Etapa 1** ya en producción.

---

## Estado actual: Etapa 1 (implementada)

La Etapa 1 resolvió el valor inmediato sin costo de API ni infraestructura adicional:

- **Motor de contexto y prompts**: [frontend/lib/ai/clientPromptBuilder.ts](../frontend/lib/ai/clientPromptBuilder.ts) arma el snapshot del cliente en Markdown (estrategia/dossier, Meta Ads + pacing + campañas activas + top 5 anuncios + cambios recientes de estructura, Tiendanube + ROAS real/MER, competidores, tareas y notas internas).
- **Presets iniciales**:
  1. `pauta_diagnostico` — Diagnóstico de pauta (ROAS, pacing, anuncios, plan de 7 días).
  2. `resumen_cliente` — Resumen listo para WhatsApp y email.
  3. `creativos_contenido` — Ideas de ángulos, hooks y formatos cruzando competidores, promos y mejores anuncios.
- **UI**: [frontend/components/clients/AnalyzeClientAiModal.tsx](../frontend/components/clients/AnalyzeClientAiModal.tsx) en el header de la ficha del cliente (`ClientDossierPage.tsx`), con copia en 1 click, apertura directa en ChatGPT / Claude / Gemini, preferencias en `localStorage` y guardado de la respuesta como nota del cliente.

> **Principio clave**: todo el trabajo de recolección y formateo de contexto de Etapa 1 se reutiliza directamente en las Etapas 2 y 3, separando *construcción de contexto* de *canal de ejecución*.

---

## Etapa 2 — IA integrada in-app con BYOK por flavor

### Objetivo
Ejecutar análisis y redacciones **adentro de Companion** sin que la plataforma pague consumo de API: cada flavor carga su propia API key (**Google AI Studio / Gemini** como opción gratuita inicial, u **OpenRouter** para elegir modelo), cifrada en Supabase y usada exclusivamente desde el servidor.

### 1. Seguridad, cifrado y aislamiento por flavor

Reutilizar exactamente el patrón de [frontend/lib/meta/credentialCrypto.ts](../frontend/lib/meta/credentialCrypto.ts):

- **Algoritmo**: `AES-256-GCM` (IV aleatorio de 12 bytes + authTag de 16 bytes + AAD ligado al flavor: `ai-credential:<flavorId>`).
- **Clave maestra en Vercel (solo server)**: `AI_CREDENTIAL_ENCRYPTION_KEY` (32 bytes en base64; opcionalmente puede usar una clave dedicada distinta a `META_TOKEN_ENCRYPTION_KEY` para rotarlas por separado).
- **Reglas estrictas**:
  - La API key descifrada **nunca** se envía al navegador ni se guarda en logs.
  - Solo `appRole === "admin"` del flavor puede cargar, rotar, probar o revocar la key.
  - Los miembros comunes del flavor pueden usar las funciones de IA si el flavor tiene una credencial activa y el switch habilitado.

### 2. Modelo de datos en Supabase (migraciones propuestas)

#### `flavor_ai_credentials`
Almacena la credencial cifrada y configuración de modelo por flavor (1 activa por proveedor o 1 primaria por flavor).

```sql
create table public.flavor_ai_credentials (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null,
  provider text not null check (provider in ('gemini', 'openrouter')),
  model_id text not null, -- ej. 'gemini-2.5-flash' o 'google/gemini-2.5-flash'
  encrypted_api_key text not null,
  key_fingerprint text not null, -- últimos 4 chars para mostrar en UI sin exponer la key
  enabled boolean not null default true,
  daily_request_limit integer not null default 100,
  last_tested_at timestamptz,
  last_error text,
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (flavor_id, provider)
);
```

- **RLS**: sin acceso directo `SELECT/INSERT/UPDATE` desde el cliente `anon/authenticated`; toda lectura/escritura pasa por Route Handlers usando `supabaseAdmin` tras validar sesión + pertenencia al flavor + rol `admin` (para gestión).

#### `client_ai_runs`
Historial auditable de ejecuciones (sirve para trazabilidad en Etapa 2 y como **memoria histórica** en Etapa 3).

```sql
create table public.client_ai_runs (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null,
  client_id text not null,
  preset text not null, -- 'pauta_diagnostico' | 'resumen_cliente' | 'creativos_contenido' | 'pdf_executive_summary'
  window_days integer not null default 7,
  provider text not null,
  model_id text not null,
  output_format text not null default 'markdown' check (output_format in ('markdown', 'json')),
  output_text text,
  output_json jsonb,
  prompt_tokens integer,
  completion_tokens integer,
  latency_ms integer,
  triggered_by text not null default 'manual' check (triggered_by in ('manual', 'cron')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index client_ai_runs_client_recent_idx
  on public.client_ai_runs (flavor_id, client_id, created_at desc);
```

### 3. Endpoints de backend (Next.js App Router)

1. **`GET / POST / DELETE /api/ai/credentials`** (solo `admin` del flavor)
   - `GET`: devuelve estado (`configured`, `provider`, `modelId`, `keyFingerprint`, `enabled`, `dailyRequestLimit`, `lastTestedAt`, `lastError`). Nunca devuelve la key.
   - `POST`: cifra la key con `sealAiCredential(key, flavorId)`, valida con una llamada mínima (`test`), y guarda en `flavor_ai_credentials`.
   - `DELETE`: revoca/elimina la credencial del flavor.

2. **`POST /api/ai/generate`** (miembros autenticados con acceso al `clientId` dentro del flavor)
   - Input: `{ clientId, preset, windowDays, sections?, extraNotes?, outputFormat?: "markdown" | "json" }`.
   - Validaciones server-side:
     - Verificar sesión + pertenencia al flavor + acceso al cliente.
     - Verificar cuota diaria del flavor (`client_ai_runs` del día < `daily_request_limit`).
     - Reconstruir o validar el contexto en servidor (o recibir el snapshot validado con tope de tamaño para evitar abuso).
   - Adaptador de proveedores (`frontend/lib/ai/providers/`):
     - `geminiAdapter.ts`: llamada directa a `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` (con `responseMimeType: "application/json"` cuando `outputFormat === "json"`).
     - `openRouterAdapter.ts`: llamada compatible OpenAI a `https://openrouter.ai/api/v1/chat/completions`.
   - Persiste el resultado en `client_ai_runs` y devuelve `{ runId, text, json, modelId, usage }`.

### 4. Los 3 casos de uso prioritarios de Etapa 2

#### Caso 2.1 — Borrador del bloque ejecutivo en `MonthlyReportModal` (Informe PDF)
- **Dónde**: dentro de `frontend/components/planner/MonthlyReportModal.tsx`.
- **Flujo**:
  - Botón **«Redactar resumen ejecutivo con IA»** sobre el campo de resumen/conclusiones del mes.
  - Usa métricas del período del PDF (Meta Ads + Tiendanube ROAS + publicaciones/tareas completadas del mes).
  - Inserta un borrador editable de 3–4 párrafos claros (sin humo) que el equipo revisa antes de exportar el PDF.
  - Si el flavor no tiene API key configurada, ofrece fallback a Etapa 1 (copiar prompt).

#### Caso 2.2 — Diagnóstico estructurado de campañas en «Marketing & Ads»
- **Dónde**: nueva card colapsable en `ClientDossierMarketingTab.tsx` (junto a métricas y alertas).
- **Contrato JSON de salida**:
  ```ts
  interface StructuredPautaDiagnosis {
    health: "ok" | "warn" | "bad";
    headline: string;
    pacingRead: string;
    roasRead: string;
    findings: string[];
    actions: {
      title: string;
      impact: "alto" | "medio" | "bajo";
      hypothesis: string;
      target?: string; // campaña o anuncio
    }[];
    alerts: string[];
  }
  ```
- **Valor agregado**:
  - Render nativo como cards con semáforo (`ok`/`warn`/`bad`), no un bloque de texto crudo.
  - Botón **«Crear tarea»** en cada item de `actions[]` que precarga el modal de nueva tarea vinculada al cliente.
  - Muestra la fecha del último diagnóstico guardado en `client_ai_runs` sin volver a gastar tokens al abrir la solapa.

#### Caso 2.3 — Resumen semanal del cliente en 1 click
- **Dónde**: accesible desde el modal «Analizar en tu IA» (botón **«Generar acá»** si el flavor tiene key, manteniendo **ChatGPT / Claude / Gemini** como alternativa) y desde la solapa Resumen.
- **Flujo**:
  - Genera versión **WhatsApp** (corta, con bullets) y versión **Email** en tabs copiables.
  - Opción de guardar el resumen en las notas del cliente o en `client_ai_runs`.

### 5. Checklist de salida de Etapa 2

- [ ] Migración SQL de `flavor_ai_credentials` y `client_ai_runs` aplicada en Supabase.
- [ ] Módulo `frontend/lib/ai/credentialCrypto.ts` (o extensión parametrizada de `credentialCrypto.ts`) con tests unitarios de seal/unseal y rechazo de AAD cruzado entre flavors.
- [ ] Pantalla en Configuración / Team (solo admin) para cargar, testear y revocar key de Gemini u OpenRouter por flavor.
- [ ] Adaptadores `gemini` y `openrouter` con manejo limpio de 429 (rate limit), 401/403 (key inválida) y timeout.
- [ ] Integración en `MonthlyReportModal`, `ClientDossierMarketingTab` y `AnalyzeClientAiModal`.
- [ ] Fallback transparente a Etapa 1 cuando el flavor no tiene key configurada.

---

## Etapa 3 — IA proactiva, memoria histórica y copiloto de agencia

Solo avanzar con Etapa 3 una vez que Etapa 2 lleve al menos 2–4 semanas de uso real y esté claro qué análisis consulta el equipo todos los días.

### 1. Radar inteligente post-sync (cron selectivo)
- **Trigger**: al finalizar `/api/cron/meta-sync` o `/api/cron/tiendanube-sync`, evaluar reglas deterministas **antes** de llamar a la IA (para no quemar cuota en clientes estables):
  - Caída de ROAS real o Meta > 25% respecto al período anterior.
  - Desvío de pacing > ±20% respecto al avance del mes.
  - Nueva alerta crítica de salud de cuenta (`hasCriticalAlert === true`).
  - Suba abrupta de CPA > 30% con gasto significativo.
- **Acción**: para los clientes que disparen umbral (con cooldown de 24–72h por cliente), generar un mini-diagnóstico automático (`triggered_by = 'cron'`) y exponerlo en:
  - Tarjeta de alertas del **Dashboard** (`/`).
  - Vista de **Pauta** (`/pauta`), marcando qué clientes requieren atención hoy.

### 2. Memoria histórica de diagnósticos y seguimiento
- Al generar un nuevo diagnóstico para un cliente, inyectar un resumen compacto de los **últimos 1–2 `client_ai_runs`** (fecha + acciones recomendadas + métricas de ese momento).
- El prompt pide explícitamente una sección **«Seguimiento vs diagnóstico anterior»**: qué recomendaciones se ejecutaron (cruzando con `client_ad_structure_changes` y tareas completadas) y qué impacto tuvieron en CPA/ROAS.

### 3. Copiloto multi-cliente (vista agencia en `/pauta`)
- Endpoint `/api/ai/agency-brief` que agrega un resumen compacto (sin volcar todos los anuncios) de los clientes activos del flavor: gasto 7d, pacing, delta ROAS/CPA, alertas y estado de Tiendanube.
- Casos de uso:
  - **Priorización del lunes**: *"¿Qué 3 clientes requieren intervención urgente esta semana y por qué?"*
  - **Balance de presupuestos**: detectar cuentas sub-ejecutadas vs aceleradas en toda la cartera.
  - **Resumen semanal de agencia** para la Bitácora (`/bitacora`).

### 4. Acciones asistidas (siempre *human-in-the-loop*)
Convertir salidas de la IA en artefactos de Companion con confirmación explícita del usuario (1 click):

- **Recomendación de pauta → Tarea en `/tasks` o `/planner`** (con título, hipótesis en descripción, prioridad y `clientId`).
- **Idea creativa → Borrador de publicación en `/planner`** (con formato, copy sugerido y fecha tentativa).
- **Resumen para cliente → Plantilla en solapa `Plantillas`** o copia directa a WhatsApp.
- **Límite duro de seguridad**: Companion **nunca** modifica campañas/presupuestos en Meta Ads ni envía mensajes externos de forma autónoma; las acciones siempre requieren confirmación humana.

### 5. Guardrails de operación y costos

- **Kill switch por flavor**: apagar IA globalmente o por cron sin borrar credenciales (`enabled = false`).
- **Circuit breaker de cuota**: si el proveedor devuelve 429 repetidos, pausar ejecuciones automáticas (`cron`) durante 12–24h y notificar en el panel admin sin afectar el resto de la app.
- **Minimización de PII**: nunca incluir teléfonos, emails personales de clientes ni tokens en los prompts enviados a proveedores externos.
- **Observabilidad mínima**: panel simple en Configuración mostrando ejecuciones del mes, tokens estimados y errores por flavor.

---

## Orden sugerido de implementación

| Fase | Entregable | Dependencias |
| :--- | :--- | :--- |
| **2A** | Migración `flavor_ai_credentials` + `client_ai_runs`, cifrado AES-256-GCM y UI admin para cargar/probar key (Gemini / OpenRouter) | Ninguna |
| **2B** | Endpoint `/api/ai/generate` + botón «Generar acá» en `AnalyzeClientAiModal` | 2A |
| **2C** | Borrador ejecutivo en `MonthlyReportModal` (PDF) | 2B |
| **2D** | Diagnóstico estructurado (JSON) en `ClientDossierMarketingTab` con botón «Crear tarea» | 2B |
| **3A** | Memoria histórica (inyectar último `client_ai_runs` en nuevos diagnósticos) | 2D |
| **3B** | Radar proactivo post-sync con umbrales deterministas y cooldown | 2D |
| **3C** | Copiloto multi-cliente en `/pauta` | 3A |
