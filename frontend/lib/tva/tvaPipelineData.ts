export type TvaZoneId = "trunk" | "upper" | "lower";

export type TvaDomainId =
  | "all"
  | "security"
  | "crypto"
  | "tenant"
  | "crons"
  | "meta"
  | "competitors"
  | "tiendanube"
  | "drive"
  | "pinterest"
  | "realtime"
  | "services"
  | "database";

export interface TvaNode {
  id: string;
  code: string;
  label: string;
  shortLabel: string;
  zone: TvaZoneId;
  domain: Exclude<TvaDomainId, "all">;
  x: number;
  y: number;
  size?: "trunk" | "branch" | "leaf";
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
  trunk?: boolean;
  nexus?: boolean;
  label?: string;
}

export const TVA_CANVAS_WIDTH = 1420;
export const TVA_CANVAS_HEIGHT = 860;
export const TVA_TRUNK_Y = 430;

export const TVA_DOMAINS: Array<{ id: TvaDomainId; label: string }> = [
  { id: "all", label: "Todo el Multiverso" },
  { id: "tenant", label: "Multi-Tenant" },
  { id: "crypto", label: "Encriptación" },
  { id: "security", label: "Auth & Policy" },
  { id: "crons", label: "Crons" },
  { id: "meta", label: "Meta & IG" },
  { id: "competitors", label: "Competencia & 3rd-Party" },
  { id: "tiendanube", label: "Tiendanube" },
  { id: "drive", label: "Drive" },
  { id: "pinterest", label: "Pinterest" },
  { id: "realtime", label: "Realtime & Queue" },
  { id: "services", label: "Resend & Push" },
  { id: "database", label: "Tablas DB" },
];

export const TVA_NODES: TvaNode[] = [
  // =========================================================================
  // TRONCO CENTRAL · SAGRADA LÍNEA DEL TIEMPO (y = 430)
  // =========================================================================
  {
    id: "sacred-app",
    code: "SLT-00",
    label: "App Principal (Next.js 16)",
    shortLabel: "App UI",
    zone: "trunk",
    domain: "realtime",
    size: "trunk",
    x: 112,
    y: TVA_TRUNK_Y,
    badge: "ORIGEN",
    summary:
      "Entrada única de la plataforma: React 19, Zustand Store, Dynamic Island (apiActivityTracker) y MetaSyncProvider.",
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
    label: "Login, Auth & RLS Guard",
    shortLabel: "Auth & RLS",
    zone: "trunk",
    domain: "security",
    size: "trunk",
    x: 342,
    y: TVA_TRUNK_Y,
    badge: "JWT · RPC",
    liveRelayNode: "auth",
    summary:
      "Al iniciar sesión valida JWT SSR, membresía en user_flavors, approval_status === 'approved' y permisos de administrador (RPC is_flavor_admin).",
    items: [
      "/api/auth/login",
      "metaFlavorMemberSession()",
      "metaAdminSession()",
      "RPC is_flavor_admin(p_flavor)",
      "profiles.approval_status === 'approved'",
    ],
  },
  {
    id: "sacred-tenant-router",
    code: "SLT-02",
    label: "Aislamiento Multi-Tenant al Login",
    shortLabel: "Tenant Router",
    zone: "trunk",
    domain: "tenant",
    size: "trunk",
    x: 584,
    y: TVA_TRUNK_Y,
    badge: "MULTI-TENANT",
    summary:
      "Arquitectura multi-tenant: al loguearse, cada sesión queda estrictamente confinada a su `active_flavor_id`. Nunca expone datos, tokens ni clientes de otros workspaces.",
    items: [
      "Contexto único por active_flavor_id",
      "Aislamiento estricto en DB con Row Level Security (RLS)",
      "Marca blanca, paleta, servicios y feature flags propios",
      "Credenciales y cachés separados por tenant",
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
      "Coordina locks atómicos por equipo, aplica cooldown de 90s, bloquea rate-limits de Meta (códigos 4/17/32/613/8000x) y aplica las reglas de rol del tenant.",
    items: [
      "System Token: cron automático · repeat cliente c/cooldown 90s",
      "User Token: batch10 y repetir solo admin · 1×día AR no-admin",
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
      "Protección de secretos en reposo con AES-256-GCM, IV aleatorio de 12 bytes, AuthTag de 16 bytes y AAD contextual por tenant.",
    items: [
      "Algoritmo: aes-256-gcm (key 32 bytes base64)",
      "IV: 12 bytes aleatorios · AuthTag: 16 bytes",
      "AAD Meta: meta-credential:<tenantId>",
      "AAD Pinterest: pinterest:<aadContext>",
      "Claves solo server-side (nunca expuestas al cliente)",
    ],
  },
  {
    id: "sacred-db",
    code: "SLT-05",
    label: "Supabase PostgreSQL (82 Migraciones)",
    shortLabel: "Supabase DB",
    zone: "trunk",
    domain: "database",
    size: "trunk",
    x: 1310,
    y: TVA_TRUNK_Y,
    badge: "82 SQL · RLS",
    liveRelayNode: "db",
    summary:
      "Persistencia central multi-tenant con Row Level Security (RLS), Realtime WebSockets, bucket resource-media (WebP) y 82 migraciones versionadas.",
    items: [
      "flavors · profiles · user_flavors · audit_log",
      "mcp_agent_keys · rate_limits · resource-media",
      "agency_profile_invitations · flavor_access_requests",
      "signup_approval_tokens · flavor_categories",
      "workspace_snapshots · visual_verification",
    ],
  },

  // =========================================================================
  // RAMAS SUPERIORES (y < 430): AUTO CRON · META ADS · IG · COMPETENCIA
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
      "Canal meta-sync:<tenantId>",
      "Chat y tareas en tiempo real",
      "Tablas: sync_changes · sync_cursors · sync_receipts",
    ],
  },
  {
    id: "branch-tenant-auto",
    code: "TNT-AUTO-01",
    label: "Política Automática (System User Token)",
    shortLabel: "Modo Auto (Cron)",
    zone: "upper",
    domain: "tenant",
    size: "branch",
    x: 492,
    y: 248,
    badge: "SYSTEM TOKEN",
    summary:
      "Cuando el tenant usa System User token: sincronización automática programada sin tandas manuales de 10; refresh manual cliente por cliente con cooldown de 90s.",
    items: [
      "allowsMetaBatchSync() === true",
      "allowsMetaManualBatch10() === false",
      "Refresh manual por cliente c/cooldown 90s",
    ],
  },
  {
    id: "branch-gh-cron",
    code: "CRN-GH-01",
    label: "GitHub Actions · Crons Programados",
    shortLabel: "GH Cron (13:00)",
    zone: "upper",
    domain: "crons",
    size: "branch",
    x: 492,
    y: 102,
    badge: "0 16 * * *",
    schedule: "Diario 13:00 ART + workflow_dispatch",
    summary:
      "Workflow automático que descubre los tenants habilitados con auto-sync, valida CRON_SECRET y ejecuta hasta 5 tandas con pausa de 60s.",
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
    label: "Pipeline Meta Ads & Alertas",
    shortLabel: "/api/meta/*",
    zone: "upper",
    domain: "meta",
    size: "branch",
    x: 766,
    y: 185,
    liveRelayNode: "meta",
    summary:
      "Sincronización de métricas diarias, estructura de campañas/adsets/ads, recomendaciones oficiales de Meta AI, salud de cuenta, previews, thumbnails y credenciales multi-token.",
    items: [
      "/api/meta/sync · /api/meta/sync-lock · /api/meta/sync-status",
      "/api/meta/credentials · /api/meta/credentials/test",
      "/api/meta/ad-accounts · /api/meta/ad-accounts/import",
      "/api/meta/linked-clients · /api/meta/ad-preview · /api/meta/creative-thumbnail",
      "Alertas: account_health + fatigue + mass_deactivation + recommendations",
    ],
  },
  {
    id: "branch-meta-graph",
    code: "EXT-MT-01",
    label: "Meta Graph API (Insights + Recommendations)",
    shortLabel: "Meta Graph",
    zone: "upper",
    domain: "meta",
    size: "leaf",
    x: 1030,
    y: 88,
    liveRelayNode: "meta",
    summary:
      "Marketing API: insights diarios, diff estructural, ubicaciones, actividades recientes y edge /{ad_account_id}/recommendations para alertas oficiales.",
    items: [
      "GET /act_*/insights (cuenta, entidad, placements)",
      "GET /act_*/recommendations → meta_alerts",
      "GET /act_*/activities (cambios recientes)",
      "Prioridad de token + fallback por portafolio comercial",
      "Detección de expiración (código 190) y rate limit headers",
    ],
  },
  {
    id: "branch-ig-apify",
    code: "EXT-IG-01",
    label: "Feed, Stories & Competencia (APIs 3rd-Party)",
    shortLabel: "IG · 3rd-Party",
    zone: "upper",
    domain: "competitors",
    size: "branch",
    x: 1030,
    y: 200,
    liveRelayNode: "meta",
    summary:
      "Motor multi-proveedor para ver feed orgánico, historias propias y posts/stories de la competencia usando APIs de terceros (Apify y fallback), con proxy de media y control de cuota.",
    items: [
      "/api/clients/[clientId]/instagram-organic",
      "/api/clients/[clientId]/instagram-stories",
      "/api/clients/instagram-organic/sync-all",
      "/api/clients/[clientId]/competitors (CRUD)",
      "/api/clients/[clientId]/competitors/[competitorId]/stories",
      "/api/instagram-organic/media (proxy de imágenes/video)",
      "/api/instagram-providers/quota (cuota diaria por proveedor)",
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
    label: "Tablas Meta Ads & Alertas (9)",
    shortLabel: "DB Meta (9)",
    zone: "upper",
    domain: "database",
    size: "leaf",
    x: 1295,
    y: 120,
    liveRelayNode: "meta",
    summary:
      "Persistencia de credenciales, locks, cuentas, métricas diarias, salud de cuenta, meta_alerts (incluye recommendations) y cambios estructurales.",
    items: [
      "flavor_meta_credentials",
      "flavor_meta_credential_tests",
      "meta_sync_status",
      "client_ad_account_links (account_health, meta_alerts, placement_insights)",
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
    label: "Tablas IG, Competencia (5) & Tiendanube (3)",
    shortLabel: "DB IG · Comp · TN",
    zone: "upper",
    domain: "competitors",
    size: "leaf",
    x: 1295,
    y: 248,
    liveRelayNode: "web",
    summary:
      "Caché orgánica de Instagram, competidores monitoreados, posts/stories, corridas y cuotas de APIs 3rd-party, más órdenes de Tiendanube.",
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
  // RAMAS INFERIORES (y > 430): MODO MANUAL · CRYPTO · PINTEREST · DRIVE · DB
  // =========================================================================
  {
    id: "branch-tenant-manual",
    code: "TNT-MAN-01",
    label: "Política Manual (User Token)",
    shortLabel: "Modo Manual",
    zone: "lower",
    domain: "tenant",
    size: "branch",
    x: 492,
    y: 608,
    badge: "USER TOKEN",
    summary:
      "Cuando un tenant opera con User Token sin cron automático: tandas de 10 y repetir pasadas solo para admins; usuarios normales solo manual 1×día (AR) por cliente, con selector de token persistido.",
    items: [
      "Admin: tandas de 10 + repetir pasadas + cooldown 90s",
      "No-admin: selección manual · 1 refresh/día (AR) por cliente",
      "Selector de token guardado en localStorage",
      "Fallback entre user tokens del mismo portafolio comercial",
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
      "Sella/desella tokens Meta con `META_TOKEN_ENCRYPTION_KEY`, AAD `meta-credential:<tenantId>` y genera huella SHA-256 no reversible para auditoría.",
    items: [
      "sealMetaToken(token, tenantId)",
      "unsealMetaToken(sealed, tenantId)",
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
    summary:
      "Directorio de clientes, asignaciones, pestañas personalizadas, changelogs de presupuesto/web y archivos mensuales.",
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
    summary:
      "Tareas, chat interno, recursos, archivos de Drive, tableros de Pinterest, motor sync offline y Web Push.",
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
  { id: "t2", from: "sacred-auth", to: "sacred-tenant-router", trunk: true, label: "active_flavor_id" },
  { id: "t3", from: "sacred-tenant-router", to: "sacred-policy", trunk: true, label: "tenant policy" },
  { id: "t4", from: "sacred-policy", to: "sacred-crypto", trunk: true, label: "sealed tokens" },
  { id: "t5", from: "sacred-crypto", to: "sacred-db", trunk: true, label: "RLS persist" },

  // === RAMAS SUPERIORES ===
  { id: "u1", from: "sacred-app", to: "branch-realtime", nexus: true, label: "WS + Queue" },
  { id: "u2", from: "branch-realtime", to: "sacred-db", label: "sync_cursors" },
  { id: "u3", from: "sacred-tenant-router", to: "branch-tenant-auto", nexus: true, label: "Auto cron" },
  { id: "u4", from: "branch-tenant-auto", to: "branch-gh-cron", nexus: true, label: "13:00 ART" },
  { id: "u5", from: "branch-gh-cron", to: "branch-meta-api", label: "CRON_SECRET" },
  { id: "u6", from: "sacred-policy", to: "branch-meta-api", nexus: true, label: "Lock + 90s" },
  { id: "u7", from: "branch-meta-api", to: "branch-meta-graph", nexus: true, label: "Insights + Recs" },
  { id: "u8", from: "branch-meta-api", to: "branch-ig-apify", label: "IG & Comp" },
  { id: "u9", from: "branch-meta-graph", to: "leaf-db-meta", label: "Upsert + Alertas" },
  { id: "u10", from: "branch-ig-apify", to: "leaf-db-ig-tn", label: "Cache + Comp" },
  { id: "u11", from: "sacred-tenant-router", to: "branch-tiendanube", label: "Store OAuth" },
  { id: "u12", from: "branch-tiendanube", to: "leaf-db-ig-tn", label: "Órdenes & ROAS" },
  { id: "u13", from: "leaf-db-meta", to: "sacred-db" },
  { id: "u14", from: "leaf-db-ig-tn", to: "sacred-db" },

  // === RAMAS INFERIORES ===
  { id: "l1", from: "sacred-tenant-router", to: "branch-tenant-manual", nexus: true, label: "Manual isolated" },
  { id: "l2", from: "branch-tenant-manual", to: "branch-meta-api", label: "Batch10 / 1×día" },
  { id: "l3", from: "branch-tenant-manual", to: "branch-ig-apify", label: "3rd-Party IG" },
  { id: "l4", from: "sacred-crypto", to: "branch-crypto-meta", nexus: true, label: "AAD tenant" },
  { id: "l5", from: "branch-crypto-meta", to: "branch-meta-api", label: "Unseal" },
  { id: "l6", from: "sacred-crypto", to: "branch-crypto-pin", nexus: true, label: "AAD oauth" },
  { id: "l7", from: "branch-crypto-pin", to: "branch-pinterest", label: "OAuth state" },
  { id: "l8", from: "sacred-tenant-router", to: "branch-drive", label: "Drive v3" },
  { id: "l9", from: "sacred-tenant-router", to: "branch-pinterest", label: "Boards v5" },
  { id: "l10", from: "sacred-auth", to: "branch-services", label: "Signup / Push" },
  { id: "l11", from: "sacred-db", to: "leaf-db-clients", label: "Dossier" },
  { id: "l12", from: "branch-drive", to: "leaf-db-team-cloud", label: "Entries" },
  { id: "l13", from: "branch-pinterest", to: "leaf-db-team-cloud", label: "Pins" },
  { id: "l14", from: "branch-services", to: "leaf-db-team-cloud", label: "Push VAPID" },
];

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

export interface TvaSimulationStep {
  nodeId: string;
  action: string;
}

export interface TvaSimulation {
  id: string;
  label: string;
  description: string;
  steps: TvaSimulationStep[];
}

export const TVA_SIMULATIONS: TvaSimulation[] = [
  {
    id: "fetch-meta-ads",
    label: "Traer Ads + Recommendations",
    description: "Sync de métricas, salud de cuenta y recomendaciones oficiales de Meta AI.",
    steps: [
      { nodeId: "sacred-app", action: "Usuario dispara sync manual o tanda admin" },
      { nodeId: "sacred-auth", action: "Valida JWT, membresía y RPC is_flavor_admin" },
      { nodeId: "sacred-tenant-router", action: "Aísla datos por tenant activo al login" },
      { nodeId: "sacred-policy", action: "Lock atómico + cooldown 90s / límite diario" },
      { nodeId: "sacred-crypto", action: "Núcleo AES-256-GCM lee clave del servidor" },
      { nodeId: "branch-crypto-meta", action: "Descifra token con AAD meta-credential:<tenant>" },
      { nodeId: "branch-meta-api", action: "POST /api/meta/sync con preferredCredentialId" },
      { nodeId: "branch-meta-graph", action: "Lee insights + GET /act_*/recommendations" },
      { nodeId: "leaf-db-meta", action: "Guarda métricas diarias y meta_alerts" },
    ],
  },
  {
    id: "fetch-ig-feed",
    label: "Feed & Stories (3rd-Party)",
    description: "Extracción de feed orgánico, stories y competencia vía Apify / proveedores externos.",
    steps: [
      { nodeId: "sacred-app", action: "Cliente solicita ver/refrescar feed o stories" },
      { nodeId: "sacred-auth", action: "Verifica sesión y membresía del tenant" },
      { nodeId: "sacred-tenant-router", action: "Determina proveedores habilitados del tenant" },
      { nodeId: "branch-ig-apify", action: "Llama Apify / 3rd-Party + controla cuota diaria" },
      { nodeId: "leaf-db-ig-tn", action: "Persiste caché orgánica, competitor_posts y runs" },
    ],
  },
  {
    id: "track-competitor",
    label: "Monitorear Competencia",
    description: "Alta y lectura de stories/posts de competidores con APIs 3rd-party.",
    steps: [
      { nodeId: "sacred-app", action: "Abre panel de competencia del cliente" },
      { nodeId: "sacred-auth", action: "Valida permisos sobre el cliente del tenant" },
      { nodeId: "branch-ig-apify", action: "Consulta /competitors/[id]/stories vía proveedor" },
      { nodeId: "leaf-db-ig-tn", action: "Actualiza client_competitors y competitor_posts" },
      { nodeId: "sacred-db", action: "Aislado por RLS dentro del tenant actual" },
    ],
  },
  {
    id: "create-task",
    label: "Subir Tarea",
    description: "Mutación optimista local, validación RLS y broadcast en Realtime.",
    steps: [
      { nodeId: "sacred-app", action: "Zustand agrega la tarea al instante (optimista)" },
      { nodeId: "branch-realtime", action: "Encola delta en sync_changes / sync_cursors" },
      { nodeId: "sacred-auth", action: "Valida JWT y política RLS del tenant" },
      { nodeId: "sacred-db", action: "Persiste en tabla tasks + task_assignees" },
      { nodeId: "leaf-db-team-cloud", action: "Notifica equipo y dispara canal Realtime" },
    ],
  },
  {
    id: "sync-tiendanube",
    label: "Sync Tiendanube",
    description: "Sincronización de órdenes web para calcular el ROAS real cruzado con Meta.",
    steps: [
      { nodeId: "sacred-app", action: "Dispara refresco de métricas web del cliente" },
      { nodeId: "sacred-auth", action: "Valida sesión y permisos sobre el cliente" },
      { nodeId: "sacred-tenant-router", action: "Aísla tienda vinculada por tenant" },
      { nodeId: "branch-tiendanube", action: "Consulta órdenes vía OAuth Tiendanube" },
      { nodeId: "leaf-db-ig-tn", action: "Upsert en client_tiendanube_orders y metrics" },
      { nodeId: "sacred-db", action: "Disponible para cruce con gasto Meta Ads" },
    ],
  },
  {
    id: "upload-drive",
    label: "Subir a Drive",
    description: "Gestión de entregables en Google Drive v3 con auditoría de actividad.",
    steps: [
      { nodeId: "sacred-app", action: "Usuario sube archivo o crea carpeta del cliente" },
      { nodeId: "sacred-auth", action: "Valida sesión Google Drive y membresía" },
      { nodeId: "sacred-tenant-router", action: "Ubica espacio compartido del tenant" },
      { nodeId: "branch-drive", action: "POST /api/drive → Google Drive API v3" },
      { nodeId: "leaf-db-team-cloud", action: "Actualiza drive_entries y drive_activity" },
    ],
  },
  {
    id: "sync-pinterest",
    label: "Sync Pinterest",
    description: "Descifrado AES-256-GCM del state OAuth/token y sync de tableros/pines.",
    steps: [
      { nodeId: "sacred-app", action: "Solicita sincronizar tableros de referencia" },
      { nodeId: "sacred-auth", action: "Valida sesión del usuario" },
      { nodeId: "sacred-crypto", action: "Carga PINTEREST_TOKEN_ENCRYPTION_KEY" },
      { nodeId: "branch-crypto-pin", action: "Descifra token con AAD pinterest:<ctx>" },
      { nodeId: "branch-pinterest", action: "POST /api/pinterest/sync → API v5" },
      { nodeId: "leaf-db-team-cloud", action: "Persiste boards, pins y favoritos" },
    ],
  },
  {
    id: "cron-auto",
    label: "Cron 13:00 ART",
    description: "Corrida diaria automática de GitHub Actions para tenants con System User token.",
    steps: [
      { nodeId: "branch-tenant-auto", action: "Solo tenants con System User token" },
      { nodeId: "branch-gh-cron", action: "GitHub Actions dispara meta-sync.yml (0 16 * * *)" },
      { nodeId: "branch-meta-api", action: "Loop de hasta 5 tandas con pausa de 60s" },
      { nodeId: "branch-meta-graph", action: "Lee insights + recommendations por cuenta" },
      { nodeId: "leaf-db-meta", action: "Upsert diario y registro en meta_sync_status" },
      { nodeId: "sacred-db", action: "Publica progreso por Realtime al equipo" },
    ],
  },
  {
    id: "approve-user",
    label: "Aprobar Cuenta",
    description: "Flujo de alta con correo transaccional Resend y aviso Push VAPID.",
    steps: [
      { nodeId: "sacred-app", action: "Admin aprueba solicitud de ingreso" },
      { nodeId: "sacred-auth", action: "Verifica rol admin y token de aprobación" },
      { nodeId: "branch-services", action: "Envía email con Resend SDK (/signup-approval)" },
      { nodeId: "sacred-db", action: "Actualiza profiles.approval_status = 'approved'" },
      { nodeId: "leaf-db-team-cloud", action: "Registra push_dispatches VAPID" },
    ],
  },
  {
    id: "mcp-agent-call",
    label: "Agente MCP (RBAC)",
    description: "Autenticación Bearer con expiración, verificación de membresía, rate-limit y auditoría.",
    steps: [
      { nodeId: "sacred-auth", action: "authenticateMcpToken: valida hash, expiración y aprobación" },
      { nodeId: "sacred-tenant-router", action: "Confina la tool al flavor_id del token" },
      { nodeId: "sacred-policy", action: "Aplica RBAC por cliente + rate-limit persistente" },
      { nodeId: "sacred-db", action: "Ejecuta lectura/escritura y registra diff en audit_log" },
    ],
  },
  {
    id: "upload-resource-webp",
    label: "Subir Imagen WebP",
    description: "Optimización automática en servidor con sharp (1200px, q=72, sin EXIF).",
    steps: [
      { nodeId: "sacred-app", action: "Frontend o MCP envía base64 o sourceUrl" },
      { nodeId: "sacred-auth", action: "Valida scope resources:write y acceso al cliente" },
      { nodeId: "sacred-policy", action: "Rechaza SVG y limita entrada a 40M píxeles" },
      { nodeId: "sacred-db", action: "Sube .webp inmutable a resource-media + audita bytes" },
    ],
  },
];
