export type TvaZoneId = "trunk" | "upper" | "lower";

export type TvaDomainId =
  | "all"
  | "security"
  | "crypto"
  | "flavors"
  | "crons"
  | "meta"
  | "tiendanube"
  | "drive"
  | "pinterest"
  | "realtime"
  | "services"
  | "database";

export type TvaFlavorFilter = "all" | "companion" | "palo-alto" | "fanger";

export interface TvaNode {
  id: string;
  code: string;
  label: string;
  shortLabel: string;
  zone: TvaZoneId;
  domain: Exclude<TvaDomainId, "all">;
  /** Coordenadas en el canvas multiversal (1420 x 860) */
  x: number;
  y: number;
  /** Tamaño visual: los nodos de la Sagrada Línea son más grandes */
  size?: "trunk" | "branch" | "leaf";
  /** Flavors donde aplica este nodo (vacío/omitido = todos) */
  flavors?: Array<"companion" | "palo-alto" | "fanger">;
  summary: string;
  schedule?: string;
  badge?: string;
  items: string[];
  liveRelayNode?: "db" | "meta" | "web" | "sync" | "auth";
}

export interface TvaEdge {
  id: string;
  from: string;
  to: string;
  /** Es parte de la Sagrada Línea del Tiempo central */
  trunk?: boolean;
  /** Es una bifurcación crítica / Nexus */
  nexus?: boolean;
  label?: string;
  flavors?: Array<"companion" | "palo-alto" | "fanger">;
}

export const TVA_CANVAS_WIDTH = 1420;
export const TVA_CANVAS_HEIGHT = 860;
export const TVA_TRUNK_Y = 430;

export const TVA_DOMAINS: Array<{ id: TvaDomainId; label: string }> = [
  { id: "all", label: "Todo el Multiverso" },
  { id: "flavors", label: "Flavors" },
  { id: "crypto", label: "Encriptación" },
  { id: "security", label: "Auth & Policy" },
  { id: "crons", label: "Crons" },
  { id: "meta", label: "Meta & IG" },
  { id: "tiendanube", label: "Tiendanube" },
  { id: "drive", label: "Drive" },
  { id: "pinterest", label: "Pinterest" },
  { id: "realtime", label: "Realtime & Queue" },
  { id: "services", label: "Resend & Push" },
  { id: "database", label: "Tablas DB" },
];

export const TVA_FLAVOR_FILTERS: Array<{ id: TvaFlavorFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "companion", label: "Companion" },
  { id: "palo-alto", label: "Palo Alto" },
  { id: "fanger", label: "Fanger" },
];

export const TVA_NODES: TvaNode[] = [
  // =========================================================================
  // TRONCO CENTRAL · SAGRADA LÍNEA DEL TIEMPO (y = 430)
  // =========================================================================
  {
    id: "sacred-app",
    code: "SLT-00",
    label: "Companion UI (Next.js 16)",
    shortLabel: "Companion App",
    zone: "trunk",
    domain: "realtime",
    size: "trunk",
    x: 112,
    y: TVA_TRUNK_Y,
    badge: "ORIGEN",
    summary:
      "Entrada única de la Sagrada Línea del Tiempo: React 19, Zustand Store, Dynamic Island (apiActivityTracker) y MetaSyncProvider.",
    schedule: "Tiempo real · Cliente",
    items: [
      "Next.js 16.5 App Router + React 19",
      "Zustand Store + caché local",
      "Dynamic Island · apiActivityTracker",
      "MetaSyncProvider (locks, cooldown, selector token)",
    ],
  },
  {
    id: "sacred-auth",
    code: "SLT-01",
    label: "Supabase Auth & RLS Guard",
    shortLabel: "Auth & RLS",
    zone: "trunk",
    domain: "security",
    size: "trunk",
    x: 342,
    y: TVA_TRUNK_Y,
    badge: "JWT · RPC",
    liveRelayNode: "auth",
    summary:
      "Valida sesión SSR/JWT, membresía en user_flavors, approval_status === 'approved' y permisos de administrador por flavor.",
    items: [
      "/api/auth/login",
      "metaFlavorMemberSession()",
      "metaAdminSession()",
      "RPC is_flavor_admin(p_flavor)",
      "profiles.approval_status === 'approved'",
    ],
  },
  {
    id: "sacred-flavor-router",
    code: "SLT-02",
    label: "División de Flavors (Multi-Tenant)",
    shortLabel: "Flavor Router",
    zone: "trunk",
    domain: "flavors",
    size: "trunk",
    x: 584,
    y: TVA_TRUNK_Y,
    badge: "AISLAMIENTO",
    summary:
      "Enruta marca blanca, paleta, features, tokens, políticas de sync y datos estrictamente por `active_flavor_id` para impedir fugas entre agencias.",
    items: [
      "lib/flavors.ts (FLAVORS: companion, palo-alto, fanger)",
      "active_flavor_id + user_flavors RLS",
      "Aislamiento de credenciales por flavor_id",
      "Feature flags: commissions, perPlatformStatus, teamChat",
    ],
  },
  {
    id: "sacred-policy",
    code: "SLT-03",
    label: "Sync Policy · Locks · Circuit Breaker",
    shortLabel: "Policy & Locks",
    zone: "trunk",
    domain: "security",
    size: "trunk",
    x: 842,
    y: TVA_TRUNK_Y,
    badge: "GUARD",
    summary:
      "Coordina locks atómicos en equipo, aplica cooldown de 90s, bloquea rate-limits de Meta (códigos 4/17/32/613/8000x) y diferencia reglas por flavor/rol.",
    items: [
      "flavorSyncPolicy.ts (fanger vs System Token)",
      "metaSyncCooldown.ts (90s client · 1×día AR non-admin fanger)",
      "Lock atómico en meta_sync_status (/api/meta/sync-lock)",
      "circuitBreaker.ts (auto-pausa por rate limit)",
    ],
  },
  {
    id: "sacred-crypto",
    code: "SLT-04",
    label: "Núcleo Criptográfico AES-256-GCM",
    shortLabel: "AES-256-GCM",
    zone: "trunk",
    domain: "crypto",
    size: "trunk",
    x: 1084,
    y: TVA_TRUNK_Y,
    badge: "CIFRADO",
    summary:
      "Protección de secretos en reposo con AES-256-GCM, IV aleatorio de 12 bytes, AuthTag de 16 bytes y AAD contextual por agencia.",
    items: [
      "Algoritmo: aes-256-gcm (key 32 bytes base64)",
      "IV: 12 bytes aleatorios · AuthTag: 16 bytes",
      "AAD Meta: meta-credential:<flavorId>",
      "AAD Pinterest: pinterest:<aadContext>",
      "Claves solo server-side (nunca expuestas al cliente)",
    ],
  },
  {
    id: "sacred-db",
    code: "SLT-05",
    label: "Supabase PostgreSQL (66 Tablas)",
    shortLabel: "Supabase DB",
    zone: "trunk",
    domain: "database",
    size: "trunk",
    x: 1310,
    y: TVA_TRUNK_Y,
    badge: "66 TABLAS",
    liveRelayNode: "db",
    summary:
      "Persistencia central multi-tenant con Row Level Security (RLS), Realtime WebSockets y migraciones versionadas.",
    items: [
      "flavors · profiles · user_flavors · audit_log",
      "agency_profile_invitations · flavor_access_requests",
      "signup_approval_tokens · flavor_categories",
      "workspace_snapshots",
    ],
  },

  // =========================================================================
  // RAMAS SUPERIORES (y < 430): AUTO CRON · META · IG · TIENDANUBE · REALTIME
  // =========================================================================
  {
    id: "branch-realtime",
    code: "NEX-RT-01",
    label: "Realtime & Cola Optimista",
    shortLabel: "Realtime & Queue",
    zone: "upper",
    domain: "realtime",
    size: "branch",
    x: 240,
    y: 230,
    liveRelayNode: "db",
    summary:
      "Suscripciones WebSocket de Supabase Realtime y cola optimista offline de Zustand con cursores incrementales.",
    items: [
      "Canal meta-sync:<flavorId>",
      "Chat y tareas en tiempo real",
      "Tablas: sync_changes · sync_cursors · sync_receipts",
    ],
  },
  {
    id: "branch-flavor-sys",
    code: "FLV-SYS-01",
    label: "Flavors System Token (Companion & Palo Alto)",
    shortLabel: "Companion · Palo Alto",
    zone: "upper",
    domain: "flavors",
    size: "branch",
    flavors: ["companion", "palo-alto"],
    x: 492,
    y: 248,
    badge: "SYSTEM TOKEN",
    summary:
      "Agencias con System User token: sync automático diario/por horas vía cron, sin tandas manuales de 10; refresh manual cliente por cliente con cooldown de 90s.",
    items: [
      "companion (base editorial azul)",
      "palo-alto (bordó ciruela · oliva · crema)",
      "allowsMetaBatchSync() === true",
      "allowsMetaManualBatch10() === false",
    ],
  },
  {
    id: "branch-gh-cron",
    code: "CRN-GH-01",
    label: "GitHub Actions · Meta Sync",
    shortLabel: "GH Cron (13:00)",
    zone: "upper",
    domain: "crons",
    size: "branch",
    flavors: ["companion", "palo-alto"],
    x: 492,
    y: 102,
    badge: "0 16 * * *",
    schedule: "Diario 13:00 ART + workflow_dispatch",
    summary:
      "Descubre flavors activos (excluye Fanger), valida CRON_SECRET y ejecuta hasta 5 tandas con pausa de 60s.",
    items: [
      ".github/workflows/meta-sync.yml",
      "/api/cron/meta-sync?listFlavors=1",
      "/api/cron/instagram-organic",
      "/api/cron/tiendanube-sync",
    ],
  },
  {
    id: "branch-meta-api",
    code: "API-MT-01",
    label: "Pipeline Meta Ads",
    shortLabel: "/api/meta/*",
    zone: "upper",
    domain: "meta",
    size: "branch",
    x: 766,
    y: 185,
    liveRelayNode: "meta",
    summary:
      "Sincronización de métricas diarias, estructura de campañas/adsets/ads, previews, thumbnails y credenciales multi-token.",
    items: [
      "/api/meta/sync · /api/meta/sync-lock · /api/meta/sync-status",
      "/api/meta/credentials · /api/meta/credentials/test",
      "/api/meta/ad-accounts · /api/meta/ad-accounts/import",
      "/api/meta/linked-clients · /api/meta/ad-preview · /api/meta/creative-thumbnail",
    ],
  },
  {
    id: "branch-meta-graph",
    code: "EXT-MT-01",
    label: "Meta Graph API (ads_read)",
    shortLabel: "Meta Graph",
    zone: "upper",
    domain: "meta",
    size: "leaf",
    x: 1030,
    y: 88,
    liveRelayNode: "meta",
    summary:
      "Marketing API vXX: insights diarios, diff de estructura y monitoreo del header X-Business-Use-Case-Usage.",
    items: [
      "graph.facebook.com",
      "Account & Entity Daily Insights",
      "Prioridad de token + fallback por portafolio",
      "Detección de expiración (código 190)",
    ],
  },
  {
    id: "branch-ig-apify",
    code: "EXT-IG-01",
    label: "Instagram Orgánico & Apify",
    shortLabel: "IG · Apify",
    zone: "upper",
    domain: "meta",
    size: "branch",
    x: 1030,
    y: 200,
    liveRelayNode: "meta",
    summary:
      "Feed orgánico, historias y competidores. En Fanger corre aislado vía Apify sin tocar Meta Graph.",
    items: [
      "/api/clients/[clientId]/instagram-organic",
      "/api/clients/[clientId]/instagram-stories",
      "/api/clients/instagram-organic/sync-all",
      "/api/clients/[clientId]/competitors/[competitorId]/stories",
      "/api/instagram-providers/quota",
    ],
  },
  {
    id: "branch-tiendanube",
    code: "API-TN-01",
    label: "Tiendanube OAuth & ROAS Web",
    shortLabel: "Tiendanube",
    zone: "upper",
    domain: "tiendanube",
    size: "branch",
    x: 786,
    y: 298,
    liveRelayNode: "web",
    summary:
      "OAuth de tienda por cliente, ingesta de órdenes y cruce con gasto en Meta para calcular ROAS web real.",
    items: [
      "/api/tiendanube/oauth/start · /callback",
      "/api/clients/[clientId]/tiendanube/metrics",
      "client_store_links · client_tiendanube_metrics_daily · client_tiendanube_orders",
    ],
  },
  {
    id: "leaf-db-meta",
    code: "DB-MT-09",
    label: "Tablas Meta Ads (9)",
    shortLabel: "DB Meta (9)",
    zone: "upper",
    domain: "database",
    size: "leaf",
    x: 1295,
    y: 120,
    liveRelayNode: "meta",
    summary: "Persistencia de credenciales, locks, cuentas, métricas y cambios estructurales de Meta.",
    items: [
      "flavor_meta_credentials",
      "flavor_meta_credential_tests",
      "meta_sync_status",
      "client_ad_account_links",
      "client_ad_metrics_daily",
      "client_ad_entity_metrics_daily",
      "client_ad_structure_changes",
      "client_campaigns",
      "client_ads_tracking",
    ],
  },
  {
    id: "leaf-db-ig-tn",
    code: "DB-IG-TN",
    label: "Tablas IG (5) & Tiendanube (3)",
    shortLabel: "DB IG · TN (8)",
    zone: "upper",
    domain: "database",
    size: "leaf",
    x: 1295,
    y: 248,
    liveRelayNode: "web",
    summary: "Caché orgánica de Instagram, competidores, cuotas de extracción y órdenes/métricas de Tiendanube.",
    items: [
      "client_instagram_organic_cache",
      "client_competitors",
      "competitor_posts",
      "instagram_extraction_runs",
      "instagram_provider_usage",
      "client_store_links",
      "client_tiendanube_metrics_daily",
      "client_tiendanube_orders",
    ],
  },

  // =========================================================================
  // RAMAS INFERIORES (y > 430): FANGER · CRYPTO · PINTEREST · DRIVE · RESEND · DB
  // =========================================================================
  {
    id: "branch-flavor-fanger",
    code: "FLV-FNG-01",
    label: "Flavor Fanger (User Token · Manual)",
    shortLabel: "Fanger Design",
    zone: "lower",
    domain: "flavors",
    size: "branch",
    flavors: ["fanger"],
    x: 492,
    y: 608,
    badge: "USER TOKEN",
    summary:
      "Aislado de crons automáticos. Tandas de 10 y repetir pasadas solo para admins; usuarios normales solo manual 1×día (AR) por cliente. IG orgánico exclusivo vía Apify.",
    items: [
      "allowsMetaBatchSync('fanger') === false",
      "allowsMetaManualBatch10('fanger') === true",
      "Selector de token persistido (multi user-token por portafolio)",
      "Módulo comisiones (features.commissions)",
    ],
  },
  {
    id: "branch-crypto-meta",
    code: "CRP-MT-01",
    label: "Bóveda Meta (credentialCrypto.ts)",
    shortLabel: "Crypto Meta",
    zone: "lower",
    domain: "crypto",
    size: "branch",
    x: 940,
    y: 590,
    badge: "SHA-256",
    summary:
      "Sella/desella tokens Meta con `META_TOKEN_ENCRYPTION_KEY`, AAD `meta-credential:<flavorId>` y genera huella SHA-256 no reversible para auditoría.",
    items: [
      "sealMetaToken(token, flavorId)",
      "unsealMetaToken(sealed, flavorId)",
      "fingerprintMetaToken() → SHA-256 hex",
      "prioritizeCredentialTokens() + allowlist act_*",
    ],
  },
  {
    id: "branch-crypto-pin",
    code: "CRP-PN-01",
    label: "Bóveda Pinterest (pinterest/crypto.ts)",
    shortLabel: "Crypto Pinterest",
    zone: "lower",
    domain: "crypto",
    size: "branch",
    x: 1084,
    y: 695,
    badge: "AAD OAUTH",
    summary:
      "Cifra tokens de Pinterest y cookies de state OAuth con `PINTEREST_TOKEN_ENCRYPTION_KEY` y AAD `pinterest:<ctx>`.",
    items: [
      "sealPinterestSecret(secret, aadContext)",
      "unsealPinterestSecret(sealed, aadContext)",
      "Protección de state OAuth contra CSRF",
    ],
  },
  {
    id: "branch-drive",
    code: "API-DR-01",
    label: "Google Drive API v3",
    shortLabel: "Google Drive",
    zone: "lower",
    domain: "drive",
    size: "branch",
    x: 722,
    y: 608,
    liveRelayNode: "sync",
    summary:
      "Exploración de carpetas, espacios compartidos, altas/bajas y log de actividad por cliente.",
    items: [
      "/api/drive (GET, POST, PATCH, DELETE)",
      "drive_accounts · drive_spaces · drive_entries",
      "drive_allocations · drive_activity",
    ],
  },
  {
    id: "branch-pinterest",
    code: "API-PN-01",
    label: "Pinterest API v5",
    shortLabel: "Pinterest v5",
    zone: "lower",
    domain: "pinterest",
    size: "branch",
    x: 722,
    y: 742,
    liveRelayNode: "sync",
    summary:
      "OAuth v5, vinculación de token manual, sincronización de tableros/pines y favoritos internos.",
    items: [
      "/api/pinterest/oauth/start · /callback",
      "/api/pinterest/connect-token · /connections",
      "/api/pinterest/sync · /library · /favorites",
    ],
  },
  {
    id: "branch-services",
    code: "API-SV-01",
    label: "Resend · Web Push · Clima · Giphy",
    shortLabel: "Resend & Push",
    zone: "lower",
    domain: "services",
    size: "branch",
    x: 242,
    y: 625,
    liveRelayNode: "sync",
    summary:
      "Flujo de aprobación de cuentas por email con Resend, notificaciones Web Push VAPID, clima de Buenos Aires, Giphy y utilidades locales.",
    items: [
      "/api/signup-approval/notify · /notify-applicant · /decision",
      "/api/weather/buenos-aires · /api/giphy",
      "/api/open-path · /api/media-control · /api/dashboard/showcase",
      "Resend SDK · push_subscriptions · push_dispatches",
    ],
  },
  {
    id: "leaf-db-clients",
    code: "DB-CL-14",
    label: "Tablas Clientes & Dossier (14)",
    shortLabel: "DB Clientes (14)",
    zone: "lower",
    domain: "database",
    size: "leaf",
    x: 1295,
    y: 575,
    liveRelayNode: "db",
    summary: "Directorio de clientes, asignaciones, pestañas personalizadas, changelogs de presupuesto/web y archivos mensuales.",
    items: [
      "clients",
      "client_assignments",
      "client_access_requests",
      "client_contacts",
      "client_locations",
      "client_custom_tabs",
      "client_dossier_history",
      "client_monthly_archives",
      "client_budget_changelog",
      "client_web_changelog",
      "client_saved_messages",
      "client_deletions",
      "user_client_priorities",
      "commission_extras",
    ],
  },
  {
    id: "leaf-db-team-cloud",
    code: "DB-EQ-CL",
    label: "Equipo (12) · Drive (5) · Pinterest (4) · Push (5)",
    shortLabel: "DB Equipo/Cloud (26)",
    zone: "lower",
    domain: "database",
    size: "leaf",
    x: 1295,
    y: 720,
    liveRelayNode: "sync",
    summary: "Tareas, chat interno, recursos, archivos de Drive, tableros de Pinterest, motor sync offline y Web Push.",
    items: [
      "tasks · task_assignees · task_subtasks · task_comments · task_reads",
      "chat_channels · channel_reads · team_messages · chat_media_legacy_messages",
      "notifications · resources · resource_comments",
      "drive_accounts · drive_spaces · drive_entries · drive_allocations · drive_activity",
      "pinterest_connections · pinterest_boards · pinterest_pins · pinterest_favorites",
      "sync_changes · sync_cursors · sync_receipts · push_subscriptions · push_dispatches",
    ],
  },
];

export const TVA_EDGES: TvaEdge[] = [
  // === SAGRADA LÍNEA DEL TIEMPO (Tronco central) ===
  { id: "t1", from: "sacred-app", to: "sacred-auth", trunk: true, label: "JWT / SSR" },
  { id: "t2", from: "sacred-auth", to: "sacred-flavor-router", trunk: true, label: "active_flavor_id" },
  { id: "t3", from: "sacred-flavor-router", to: "sacred-policy", trunk: true, label: "flavor policy" },
  { id: "t4", from: "sacred-policy", to: "sacred-crypto", trunk: true, label: "sealed tokens" },
  { id: "t5", from: "sacred-crypto", to: "sacred-db", trunk: true, label: "RLS persist" },

  // === RAMAS SUPERIORES ===
  { id: "u1", from: "sacred-app", to: "branch-realtime", nexus: true, label: "WS + Queue" },
  { id: "u2", from: "branch-realtime", to: "sacred-db", label: "sync_cursors" },
  {
    id: "u3",
    from: "sacred-flavor-router",
    to: "branch-flavor-sys",
    nexus: true,
    label: "Auto flavors",
    flavors: ["companion", "palo-alto"],
  },
  {
    id: "u4",
    from: "branch-flavor-sys",
    to: "branch-gh-cron",
    nexus: true,
    label: "13:00 ART",
    flavors: ["companion", "palo-alto"],
  },
  {
    id: "u5",
    from: "branch-gh-cron",
    to: "branch-meta-api",
    label: "CRON_SECRET",
    flavors: ["companion", "palo-alto"],
  },
  { id: "u6", from: "sacred-policy", to: "branch-meta-api", nexus: true, label: "Lock + 90s" },
  { id: "u7", from: "branch-meta-api", to: "branch-meta-graph", nexus: true, label: "ads_read" },
  { id: "u8", from: "branch-meta-api", to: "branch-ig-apify", label: "IG & Comp" },
  { id: "u9", from: "branch-meta-graph", to: "leaf-db-meta", label: "Upsert diario" },
  { id: "u10", from: "branch-ig-apify", to: "leaf-db-ig-tn", label: "Cache + Runs" },
  { id: "u11", from: "sacred-flavor-router", to: "branch-tiendanube", label: "Store OAuth" },
  { id: "u12", from: "branch-tiendanube", to: "leaf-db-ig-tn", label: "Órdenes & ROAS" },
  { id: "u13", from: "leaf-db-meta", to: "sacred-db" },
  { id: "u14", from: "leaf-db-ig-tn", to: "sacred-db" },

  // === RAMAS INFERIORES ===
  {
    id: "l1",
    from: "sacred-flavor-router",
    to: "branch-flavor-fanger",
    nexus: true,
    label: "Fanger aislado",
    flavors: ["fanger"],
  },
  {
    id: "l2",
    from: "branch-flavor-fanger",
    to: "branch-meta-api",
    label: "Batch10 admin / 1×día",
    flavors: ["fanger"],
  },
  {
    id: "l3",
    from: "branch-flavor-fanger",
    to: "branch-ig-apify",
    label: "Solo Apify",
    flavors: ["fanger"],
  },
  { id: "l4", from: "sacred-crypto", to: "branch-crypto-meta", nexus: true, label: "AAD flavor" },
  { id: "l5", from: "branch-crypto-meta", to: "branch-meta-api", label: "Unseal" },
  { id: "l6", from: "sacred-crypto", to: "branch-crypto-pin", nexus: true, label: "AAD oauth" },
  { id: "l7", from: "branch-crypto-pin", to: "branch-pinterest", label: "OAuth state" },
  { id: "l8", from: "sacred-flavor-router", to: "branch-drive", label: "Drive v3" },
  { id: "l9", from: "sacred-flavor-router", to: "branch-pinterest", label: "Boards v5" },
  { id: "l10", from: "sacred-auth", to: "branch-services", label: "Signup / Push" },
  { id: "l11", from: "sacred-db", to: "leaf-db-clients", label: "Dossier" },
  { id: "l12", from: "branch-drive", to: "leaf-db-team-cloud", label: "Entries" },
  { id: "l13", from: "branch-pinterest", to: "leaf-db-team-cloud", label: "Pins" },
  { id: "l14", from: "branch-services", to: "leaf-db-team-cloud", label: "Push VAPID" },
];

/**
 * Traza la rama causal completa (ancestros + descendientes) de un nodo.
 */
export function computeCausalLineage(nodeId: string): {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
  upstreamIds: string[];
  downstreamIds: string[];
} {
  const nodeIds = new Set<string>([nodeId]);
  const edgeIds = new Set<string>();
  const directUp = new Set<string>();
  const directDown = new Set<string>();

  for (const edge of TVA_EDGES) {
    if (edge.to === nodeId) directUp.add(edge.from);
    if (edge.from === nodeId) directDown.add(edge.to);
  }

  const upQueue = [nodeId];
  const visitedUp = new Set<string>([nodeId]);
  while (upQueue.length > 0) {
    const cur = upQueue.shift()!;
    for (const edge of TVA_EDGES) {
      if (edge.to === cur) {
        edgeIds.add(edge.id);
        if (!visitedUp.has(edge.from)) {
          visitedUp.add(edge.from);
          nodeIds.add(edge.from);
          upQueue.push(edge.from);
        }
      }
    }
  }

  const downQueue = [nodeId];
  const visitedDown = new Set<string>([nodeId]);
  while (downQueue.length > 0) {
    const cur = downQueue.shift()!;
    for (const edge of TVA_EDGES) {
      if (edge.from === cur) {
        edgeIds.add(edge.id);
        if (!visitedDown.has(edge.to)) {
          visitedDown.add(edge.to);
          nodeIds.add(edge.to);
          downQueue.push(edge.to);
        }
      }
    }
  }

  return {
    nodeIds,
    edgeIds,
    upstreamIds: [...directUp],
    downstreamIds: [...directDown],
  };
}
