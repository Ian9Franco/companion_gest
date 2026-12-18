# Contrato de producto — Inteligencia, operaciones y anti-Frankenstein

Documento de referencia para el equipo y para quien implemente features en **Companion Gest**. Define *qué es* Companion, *qué no debe ser*, cómo priorizar plataformas de marketing y cómo encajar inspiración competitiva (Meta, TikTok, Pinterest, etc.) **dentro de la app**, sin depender de plugins de Cursor ni SaaS de terceros salvo necesidad demostrada.

**Última revisión:** 18 de diciembre de 2026.  
**Estado:** contrato vigente; la implementación del módulo Inteligencia v1 se hará en PRs posteriores alineados a este texto.

---

## 1. North star

Companion Gest es el **centro de operaciones** de la agencia: clientes, planificador, tareas, chat, Drive, bitácora y datos de campañas **propias** cuando hay integración API.

**No** es:

- Un reemplazo de Meta Ads Manager, TikTok Ads Manager ni Google Ads.
- Un CRM genérico ni una suite SEO/analytics.
- Una colección de botones o integraciones “porque existen en el mercado”.
- Un lugar donde el equipo deba trabajar desde el IDE (Cursor); las features útiles viven **en la web/PWA**.

**Sí** es, de forma progresiva:

Un **Marketing Intelligence & Operations Platform** en un solo producto: información, contexto por cliente y ejecución operativa **conectadas**, donde cada módulo nuevo **aumenta el valor** de los existentes (no los duplica).

---

## 2. Tres capas (no diez productos)

Todo feature nuevo debe declarar en qué capa vive. Si no encaja, no se construye.

| Capa | Propósito | Ejemplos en Companion hoy | Regla |
| --- | --- | --- | --- |
| **Operaciones (Ops)** | Producción, coordinación, entregables | Planificador, tareas, chat, bitácora, comisiones, dossier 360°, Drive | Ya maduro; extender con cuidado |
| **Performance** | Datos de **cuentas propias** vinculadas al cliente | Meta Ads: sync solo lectura (`ads_read`), métricas, estructura, historial | Un canal = un patrón técnico (credenciales por flavor, cron, RLS); **no mezclar con competencia** |
| **Inteligencia** | Investigación, referencias, competencia, inspiración | Parcial: link a Ad Library en recursos de ejemplo; **falta módulo en ficha cliente** | Enlazar herramientas gratuitas oficiales; biblioteca interna; **casi sin API al inicio** |

```text
                    ┌─────────────────────────────────┐
                    │     Cliente 360° (ancla)        │
                    └───────────────┬─────────────────┘
            ┌───────────────────────┼───────────────────────┐
            ▼                       ▼                       ▼
     ┌──────────────┐      ┌──────────────┐       ┌──────────────────┐
     │     Ops      │      │  Performance │       │  Inteligencia    │
     │ planificador │      │ Meta (API)   │       │ competidores     │
     │ tareas, chat │      │ TikTok (fut.)│       │ referencias      │
     └──────────────┘      └──────────────┘       │ Pinterest, etc.  │
                                                    └──────────────────┘
```

---

## 3. Prioridad de plataformas (Performance API)

Orden acordado para **integraciones de lectura** (mismo espíritu que Meta: credenciales por flavor, sin `ads_management` salvo decisión explícita futura):

1. **Meta** — ya implementado; seguir endureciendo y completar Inteligencia alrededor.
2. **TikTok** — siguiente canal Performance; reutilizar arquitectura Meta.
3. **LinkedIn** y **YouTube** — después; YouTube orgánico ya vive en planificador (`YT`); ads acercan a Google.
4. **Google Ads** — último; no bloquear diseño de Inteligencia, que es multi-plataforma desde el modelo de datos.

**Google Ads y Transparency Center** encajan en **Inteligencia** (enlaces contextuales) antes que en Performance API.

---

## 4. Reglas anti-Frankenstein

### 4.1 Reglas de producto (una función, un propósito)

| Regla | Aplicación |
| --- | --- |
| Una función, un propósito | No duplicar métricas de Meta en Inteligencia ni campañas de competidor en `client_campaigns`. |
| Integrar antes que replicar | Si Meta, TikTok o Google ofrecen herramienta **gratuita** de investigación, **enlazarla** con contexto (competidor + país), no clonarla en UI pesada. |
| Contexto compartido | Toda inteligencia cuelga de **`client_id`** (y `flavor_id` vía RLS como el resto del dossier). |
| Modularidad | Nuevos bloques detrás de **feature flags por flavor** (`FlavorFeatures`), igual que comisiones o chat. |

### 4.2 Una entidad, un dueño

| Dato | Tabla / módulo dueño |
| --- | --- |
| Campaña/anuncio **propio** con `external_id` / `metaSynced` | Performance → `client_campaigns` + tablas Meta |
| Seguimiento manual de presupuesto / notas ads | `client_ads_tracking` (existente) |
| Competidor, referencia guardada, nota de oportunidad | Inteligencia → tablas nuevas (ver §6) |
| Pieza de contenido orgánico | Planificador / tareas |

Mezclar competidor como fila de campaña propia = **violación del contrato**.

### 4.3 Criterio de entrada (checklist antes de cada PR de feature)

Responder por escrito en la descripción del PR:

1. ¿Qué **cliente** o **flujo operativo** mejora?
2. ¿Está en Ops, Performance o Inteligencia? ¿Duplica algo existente?
3. ¿**Tech for the sake of tech?** Si la respuesta es “queda lindo en demo”, no entra.
4. ¿**IA slop?** Generación automática, resúmenes o rankings sin uso diario demostrado → fase posterior o no.
5. ¿**Good taste engineering?** ¿Respeta [estilo visual](./ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md), simplicidad de la ficha, y el tono editorial de Companion (calidez, claridad, sin ruido)?

### 4.4 Qué integrar, qué posponer, qué evitar

**Integrar (Inteligencia v1 y enlaces)**

- [Meta Ad Library](https://www.facebook.com/ads/library) — competencia e investigación (UI gratuita).
- [Google Ads Transparency Center](https://adstransparency.google.com/) — cuando aplique al cliente (sin Performance Google aún).
- [TikTok Creative Center](https://ads.tiktok.com/business/creativecenter/) — inspiración y tendencias TikTok.
- **Pinterest** — inspiración visual (ver §5); enlaces y referencias guardadas, no scraper.
- Biblioteca interna de referencias (“swipe file”) por cliente.
- Competidores asociados a cada cliente.
- Observaciones y oportunidades (notas); disparadores opcionales a **tarea** o chat (reutilizar Ops, no nuevo sistema de alertas).

**Evaluar más adelante** (solo con uso real del swipe file manual)

- API `ads_archive` de Meta (límites geográficos; complemento, no reemplazo de Ad Library web).
- Scraping automatizado de anuncios.
- Análisis de creatividades con IA, ranking de competidores, histórico automatizado de ads ajenos.
- Plugins de pago (Ryze, AdKit, etc.) — **no** son el camino para el equipo en Companion.

**Evitar por ahora**

- Reemplazo de Ads Managers.
- CRM completo o plataforma SEO dentro de Companion.
- APIs de pago sin necesidad demostrada y presupuesto acordado.
- Tercer lugar para “ver ads” sin criterio (Meta panel + Inteligencia + Recursos sueltos).

---

## 5. Pinterest en Inteligencia

Pinterest es **fuente habitual de inspiración** (moodboards, layouts, estética). No es canal Performance en la primera ola.

**Encaje en el contrato:**

| Aspecto | Decisión |
| --- | --- |
| Capa | Solo **Inteligencia** |
| `platform` en referencias | Valor `pinterest` junto a `meta`, `tiktok`, `linkedin`, `youtube`, `other` |
| UX | Guardar **URL del pin o tablero** + nota + opcional vínculo a competidor o brief del cliente |
| Deep link | Abrir en Pinterest en nueva pestaña; no incrustar iframe pesado |
| Performance | Sin API Pinterest en v1; sin sync de métricas |
| Ops | Opcional: “Crear tarea de diseño” desde una referencia (enlace a planificador/tareas) |

Mismo patrón que Ad Library: **contexto en Companion, herramienta externa gratuita para explorar**.

---

## 6. Modelo de datos (antes de botones)

Implementación futura; el contrato fija el modelo para no rehacer UI.

### 6.1 Entidades propuestas

Todas con RLS por membership de flavor en el cliente padre, análogo a `client_campaigns` y `client_ads_tracking`.

**`client_competitors`**

| Campo | Uso |
| --- | --- |
| `id`, `client_id`, `flavor_id` | Identidad y aislamiento |
| `name` | Nombre comercial |
| `website`, `notes` | Contexto |
| `meta_page_id`, `meta_page_url` | Deep link Ad Library |
| `tiktok_handle`, `linkedin_url` | Enlaces |
| `primary_country` | ISO para búsqueda en Ad Library |
| `created_by`, timestamps | Autoría |

**`client_intel_references`** (swipe file + inspiración)

| Campo | Uso |
| --- | --- |
| `id`, `client_id`, `competitor_id` (nullable) | Ancla cliente; competidor opcional |
| `platform` | `meta`, `tiktok`, `linkedin`, `youtube`, `pinterest`, `google_transparency`, `manual`, `own_campaign` |
| `source_kind` | `ad_library`, `creative_center`, `transparency`, `pinterest`, `manual`, … |
| `external_url` | URL canónica del recurso |
| `title`, `note` | Texto libre |
| `saved_by`, `saved_at` | Autoría |
| Enlaces opcionales | `planner_item_id`, `task_id`, campaña propia Meta (solo referencia cruzada, no duplicar métricas) |

**`client_intel_observations`** (opcional en v1; puede fusionarse con `note` en referencias al inicio)

| Campo | Uso |
| --- | --- |
| `client_id`, `competitor_id?`, `body` | Bitácora de investigación |
| `opportunity_flag` | Destacar para planificación |

**Creatividades:** no tabla binaria separada al inicio; thumbnail vía URL externa o archivo en **Drive** ya integrado.

### 6.2 Feature flag

Añadir a `FlavorFeatures` (cuando exista implementación):

```ts
competitiveIntel: boolean; // panel Inteligencia en ficha 360°
```

Default por flavor: acordar con negocio (p. ej. `true` en Palo Alto y Fanger cuando esté listo).

---

## 7. Inteligencia v1 — alcance acordado (primer wedge)

Una sola superficie en UI: pestaña o sección **Inteligencia** en ficha 360° (`/clients/[id]`).

**Incluye**

- CRUD competidores del cliente.
- Botones generados: *Abrir en Meta Ad Library*, *TikTok Creative Center*, *Google Transparency* (si hay datos), *Abrir en Pinterest* (URL guardada).
- Lista de referencias + alta rápida (URL, plataforma, nota, competidor opcional).
- Estética alineada a dossier existente: tarjetas Bento, pocos campos visibles, sin dashboards nuevos en `/`.

**No incluye v1**

- Sync API TikTok/Meta para competidores.
- IA, scraping, alertas automáticas de competencia.
- Menú global nuevo; Pinterest como producto aparte.

**Éxito v1:** el equipo guarda referencias **desde el cliente** y las menciona en tareas/chat sin abrir cinco bookmarks sueltos.

---

## 8. Relación con Performance Meta (existente)

Documentado en [meta-ads-compliance-and-tokens.md](./meta-ads-compliance-and-tokens.md):

- Meta en Companion = **solo lectura** (`ads_read`), credenciales por flavor, sin mutar campañas en plataforma.
- Los creativos que muestra el panel Meta vienen del **sync de cuentas propias**, no de Ad Library.
- Inteligencia **no** copia esas filas para competidores; enlaza o guarda URLs/notas.

Cursor / MCP de marketing: útiles para desarrollo o perfiles individuales; **no** sustituyen este contrato para el equipo en producción.

---

## 9. Infraestructura y coste

Stack actual: **Vercel Hobby**, **Supabase Free**.

- Inteligencia v1 = Postgres + UI → encaja en Free si las tablas son livianas (URLs y texto, sin blobs masivos).
- Performance por canal = crons y volumen de métricas; planificar retención antes de sumar TikTok.
- No introducir SaaS de pago por defecto en el contrato.

---

## 10. Señales de salud vs Frankenstein

**Buenas**

- Referencias y competidores viven en la ficha del cliente.
- Meta Performance sigue siendo la única fuente de verdad de **métricas propias**.
- Nuevas plataformas en Inteligencia = nuevo valor en `platform`, no pantallas duplicadas.
- PRs citan este contrato y pasan el checklist §4.3.

**Malas**

- Campos JSON ad hoc en `clients` para competidores.
- Tres entradas de menú para lo mismo.
- Features que solo usan admins y Media nunca abre.
- “Módulo IA” sin flujo operativo (tarea/informe/planificador).

---

## 11. Roadmap documental → implementación

| Orden | Entregable | Tipo |
| --- | --- | --- |
| Hecho | Este contrato en `docs/` | Documentación |
| **Ahora** | **Drive go-live** (OAuth en Vercel, raíz `companion`, permisos privados, primer provisionado) | Ops + [DRIVE-GO-LIVE.md](./DRIVE-GO-LIVE.md) |
| Siguiente | Migración SQL + tipos + RLS §6 (Inteligencia) | Código |
| Siguiente | UI Inteligencia v1 + `competitiveIntel` | Código |
| Después | Performance TikTok (espejo Meta) | Código + docs |
| Después | LinkedIn / YouTube inteligencia; Google Performance al final | Código + docs |

---

## 12. Referencias cruzadas

- [Arquitectura UI y módulos](./ARQUITECTURA-UI-Y-MODULOS.md) — ficha 360° y paneles actuales.
- [Meta Ads onboarding](./meta-ads-onboarding.md) y [compliance](./meta-ads-compliance-and-tokens.md).
- [Flavors y escalabilidad](./FLAVORS-TEMAS-Y-ESCALABILIDAD.md) — feature flags por agencia.
- [Estilo artístico](./ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md) — good taste engineering en UI.
- [Auditoría y roadmap técnico](./AUDITORIA-ROADMAP.md) — prioridades P0/P1 del repo.

---

*Companion crece como sistema conectado, no como Frankenstein. Si una feature no mejora el trabajo diario en la ficha del cliente o en Ops, se pospone.*