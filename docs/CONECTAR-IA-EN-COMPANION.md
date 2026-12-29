# Conectar IA directamente en la interfaz de Companion

Guía práctica para integrar ejecución de IA **adentro de la propia interfaz de Companion** (Estudio de Prompts IA en `GlobalAiPromptDrawer`, fichas de cliente y panel de Pauta), reutilizando todo el motor de contexto que ya funciona hoy.

> Complementa el roadmap general de [IA-ROADMAP-ETAPAS-2-Y-3.md](./IA-ROADMAP-ETAPAS-2-Y-3.md) y sigue el mismo patrón de seguridad multi-tenant y cifrado **AES-256-GCM** usado en Meta Ads y Pinterest.

---

## 1. Cómo funciona hoy (Etapa actual)

Hoy Companion arma el prompt completo en el cliente con contexto real del workspace y permite abrirlo en 1 click en **ChatGPT / Claude / Gemini**:

- **Constructor de prompts por cliente:** [`frontend/lib/ai/clientPromptBuilder.ts`](../frontend/lib/ai/clientPromptBuilder.ts)
  - Presets principales: `pauta_diagnostico` (**Diagnóstico y soluciones**), `mejoras_proactivas` (**Mejoras proactivas**), `resumen_cliente`, `creativos_contenido`.
  - Presets adicionales: `pregunta_libre`, `prep_reunion`, `informe_mensual`, `estrategia_kickoff`.
- **Constructor de prompts de cartera:** [`frontend/lib/ai/portfolioPromptBuilder.ts`](../frontend/lib/ai/portfolioPromptBuilder.ts)
- **Interfaz actual:**
  - Drawer transversal: [`frontend/components/ai/GlobalAiPromptDrawer.tsx`](../frontend/components/ai/GlobalAiPromptDrawer.tsx)
  - Cuerpo cliente: [`frontend/components/ai/AiClientStudioBody.tsx`](../frontend/components/ai/AiClientStudioBody.tsx)
  - Footer de acciones: [`frontend/components/clients/ai/AiProviderFooter.tsx`](../frontend/components/clients/ai/AiProviderFooter.tsx)
  - Guardado de respuesta como nota: [`frontend/components/clients/ai/AiSaveReplyPanel.tsx`](../frontend/components/clients/ai/AiSaveReplyPanel.tsx)

---

## 2. Qué se necesita para ejecutar IA *dentro* de Companion

La arquitectura recomendada es **BYOK (Bring Your Own Key) por flavor/tenant**, de modo que cada agencia conecte su propia API key y el costo nunca se mezcle entre workspaces.

```text
Companion UI (AiClientStudioBody)
   │  envía { clientId, preset, prompt, windowPreset, tone }
   ▼
POST /api/ai/analyze (Next.js Route Handler)
   │  1. metaFlavorMemberSession() → valida JWT + active_flavor_id + aprobado
   │  2. Carga credencial cifrada de flavor_ai_credentials (solo server)
   │  3. Verifica cuota diaria (daily_request_limit)
   │  4. Descifra API key con AES-256-GCM + AAD "ai-credential:<flavorId>"
   │  5. Llama al proveedor (Gemini / OpenAI / Anthropic / OpenRouter)
   │  6. Registra ejecución en client_ai_runs (tokens, latencia, modelo)
   ▼
Respuesta en streaming (SSE / ReadableStream) → se muestra en la UI
   └── Botón 1 click: "Guardar como nota del cliente" (reutiliza AiSaveReplyPanel)
```

---

## 3. Proveedores recomendados y dónde obtener la API Key

| Proveedor | Uso recomendado | Dónde crear la API key | Modelo sugerido |
|---|---|---|---|
| **Google Gemini** | Mejor opción inicial (tiene free tier generoso y respuesta rápida) | Google AI Studio (`aistudio.google.com/apikey`) | `gemini-2.5-flash` |
| **OpenRouter** | Permite cambiar entre Claude, GPT, Gemini y Llama con una sola key | `openrouter.ai/keys` | `google/gemini-2.5-flash` o `anthropic/claude-sonnet-4` |
| **OpenAI** | Integración directa con modelos GPT | `platform.openai.com/api-keys` | `gpt-4.1-mini` / `gpt-4.1` |
| **Anthropic (Claude)** | Excelente calidad en redacción estratégica y reportes | `console.anthropic.com/settings/keys` | `claude-sonnet-4` |

---

## 4. Variables de entorno (solo servidor)

Agregar en `frontend/.env.local` y en **Vercel → Project Settings → Environment Variables**:

```env
# Clave maestra AES-256-GCM de 32 bytes en base64 (generar una propia para IA)
# Generar con: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
AI_CREDENTIAL_ENCRYPTION_KEY=<base64-32-bytes>

# Opcional: kill switch global por flavor (igual que Meta)
AI_DISABLED_FLAVORS=
```

> **Regla de seguridad:** la clave maestra y las API keys descifradas **nunca** llevan prefijo `NEXT_PUBLIC_` y **jamás** se devuelven al navegador ni se escriben en logs.

---

## 5. Paso a paso de implementación en el repo

### Paso 1 — Migración en Supabase
Crear las tablas propuestas en [IA-ROADMAP-ETAPAS-2-Y-3.md](./IA-ROADMAP-ETAPAS-2-Y-3.md):
- `public.flavor_ai_credentials` (API key cifrada por `flavor_id` + `provider`, `model_id`, `daily_request_limit`, `enabled`).
- `public.client_ai_runs` (historial de análisis, tokens usados, latencia y salida para trazabilidad).
- Habilitar **RLS** sin políticas públicas para `anon/authenticated`; toda lectura/escritura pasa por Route Handlers con `supabaseAdmin` tras validar sesión.

### Paso 2 — Módulo de cifrado (`frontend/lib/ai/credentialCrypto.ts`)
Clonar el patrón exacto de [`frontend/lib/meta/credentialCrypto.ts`](../frontend/lib/meta/credentialCrypto.ts):
- Algoritmo: `aes-256-gcm`
- IV aleatorio: `12 bytes`
- AuthTag: `16 bytes`
- AAD ligado al tenant: `ai-credential:<flavorId>`
- Exponer `sealAiKey(key, flavorId)`, `unsealAiKey(sealed, flavorId)` y `hasAiEncryptionKey()`.

### Paso 3 — Route Handlers en `frontend/app/api/ai/`
1. `GET /api/ai/credentials` *(solo admin del flavor)*: devuelve estado, proveedor, modelo, últimos 4 caracteres (`key_fingerprint`) y uso del día. **Nunca** la key.
2. `PUT /api/ai/credentials` *(solo admin)*: valida formato, cifra con `sealAiKey` y guarda en `flavor_ai_credentials`.
3. `POST /api/ai/credentials/test` *(solo admin)*: hace una llamada mínima (`ping`) al proveedor para confirmar que la key es válida.
4. `POST /api/ai/analyze` *(cualquier miembro aprobado del flavor)*:
   - Valida sesión y pertenencia al flavor (`metaFlavorMemberSession()`).
   - Chequea `enabled === true` y que no supere `daily_request_limit`.
   - Ejecuta el prompt contra el proveedor elegido (idealmente devolviendo stream).
   - Guarda el registro en `client_ai_runs`.

### Paso 4 — Conectar la UI existente
En [`AiProviderFooter.tsx`](../frontend/components/clients/ai/AiProviderFooter.tsx) y [`AiClientStudioBody.tsx`](../frontend/components/ai/AiClientStudioBody.tsx):
- Agregar el botón primario **“Ejecutar acá”** (visible solo cuando el flavor tiene una credencial activa).
- Mantener los botones actuales de **ChatGPT / Claude / Gemini** como fallback sin costo.
- Mostrar la respuesta en un bloque Markdown dentro del mismo drawer con acciones:
  - **Copiar respuesta**
  - **Guardar como nota del cliente** (reutilizando `AiSaveReplyPanel`)
  - **Re-ejecutar con otro preset** (ej. pasar de `Diagnóstico y soluciones` → `Mejoras proactivas` o `Resumen cliente`).

### Paso 5 — Modal de configuración (solo admins)
Clonar la UX de [`ConnectMetaModal.tsx`](../frontend/components/meta/ConnectMetaModal.tsx):
- Selector de proveedor (`Gemini` / `OpenRouter` / `OpenAI` / `Claude`)
- Selector de modelo
- Input de API key (con toggle ver/ocultar)
- Botón **Probar conexión** antes de guardar
- Límite diario configurable (`daily_request_limit`)
- Accesos rápidos a la consola de cada proveedor para generar la key.

---

## 6. Checklist de seguridad y aislamiento antes de producción

- [ ] `AI_CREDENTIAL_ENCRYPTION_KEY` configurada en Vercel (32 bytes base64).
- [ ] Rutas `/api/ai/credentials*` protegidas con verificación `is_flavor_admin(p_flavor)`.
- [ ] `/api/ai/analyze` valida membresía al flavor (`user_flavors`) y `approval_status === 'approved'`.
- [ ] Rate limit / cuota diaria activa por flavor para evitar consumos accidentales.
- [ ] Ninguna API key aparece en respuestas HTTP, `localStorage`, Sentry ni logs.
- [ ] En `/tva`, el nodo de IA respeta el aislamiento multi-tenant sin exponer otros workspaces.
