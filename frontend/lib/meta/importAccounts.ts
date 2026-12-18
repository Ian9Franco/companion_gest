import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeActId } from "@/lib/meta/graph";
import { getPaletteForIndustry } from "@/lib/types";

export const META_IMPORT_MAX_ACCOUNTS = 50;

export type MetaImportMode = "create" | "link";

export type MetaImportAccountInput = {
  accountId?: unknown;
  accountName?: unknown;
  mode?: unknown;
  clientId?: unknown;
  name?: unknown;
  industry?: unknown;
  industryCategory?: unknown;
};

export type MetaImportResult = {
  accountId: string;
  accountName: string;
  mode: MetaImportMode;
  status: "created" | "linked" | "skipped" | "error";
  clientId?: string;
  clientName?: string;
  message?: string;
};

export type MetaImportSummary = {
  createdClients: number;
  linkedAccounts: number;
  skipped: number;
  errors: number;
  results: MetaImportResult[];
};

type NormalizedImportAccount = {
  accountId: string;
  accountName: string;
  mode: MetaImportMode;
  clientId: string | null;
  name: string;
  industry: string;
  industryCategory: string;
};

type NormalizedImport = {
  account?: NormalizedImportAccount;
  error?: MetaImportResult;
};

type ClientRow = {
  id: string;
  name?: string | null;
  flavor_id?: string | null;
};

type LinkRow = {
  external_account_id: string;
  client_id: string;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeMetaImportAccount(
  raw: MetaImportAccountInput | null | undefined,
): NormalizedImport {
  const accountId = normalizeActId(text(raw?.accountId));
  const accountName = text(raw?.accountName) || accountId;
  const mode: MetaImportMode = raw?.mode === "link" ? "link" : "create";

  if (!/^act_[0-9]+$/.test(accountId)) {
    return {
      error: {
        accountId: text(raw?.accountId),
        accountName,
        mode,
        status: "error",
        message: "ID inválido. Usá el formato act_1234567890.",
      },
    };
  }

  const clientId = text(raw?.clientId) || null;
  if (mode === "link" && !clientId) {
    return {
      error: {
        accountId,
        accountName,
        mode,
        status: "error",
        message: "Elegí un cliente existente para vincular la cuenta.",
      },
    };
  }

  const industryCategory = text(raw?.industryCategory) || "Otros";
  const industry = text(raw?.industry) || industryCategory;
  const name = text(raw?.name) || accountName || accountId;

  return {
    account: {
      accountId,
      accountName,
      mode,
      clientId,
      name,
      industry,
      industryCategory,
    },
  };
}

function emptyDossier() {
  return {
    contacts: [],
    locations: [],
    responseProtocol: "",
    brief: "",
    communicationStrategy: "",
    activePromos: "",
    marketingBudget: "",
    activeCampaigns: [],
    budgetChangelog: [],
    adsTracking: [],
    webChangelog: [],
    customTabs: [],
  };
}

function isDuplicateLink(error: { code?: string } | null | undefined): boolean {
  return error?.code === "23505";
}

async function loadExistingLinks(
  db: SupabaseClient,
  flavor: string,
): Promise<Map<string, { clientId: string; clientName: string }>> {
  const { data: links, error } = await db
    .from("client_ad_account_links")
    .select("external_account_id, client_id")
    .eq("source", "meta")
    .eq("active", true)
    .eq("flavor_id", flavor);
  if (error) throw error;

  const rows = (links ?? []) as LinkRow[];
  const clientIds = [...new Set(rows.map((row) => String(row.client_id)))];
  const nameById = new Map<string, string>();
  if (clientIds.length > 0) {
    const { data: clients, error: clientErr } = await db
      .from("clients")
      .select("id, name")
      .in("id", clientIds)
      .is("deleted_at", null);
    if (clientErr) throw clientErr;
    for (const client of (clients ?? []) as ClientRow[]) {
      nameById.set(String(client.id), String(client.name || "Cliente"));
    }
  }

  const existing = new Map<string, { clientId: string; clientName: string }>();
  for (const row of rows) {
    existing.set(normalizeActId(String(row.external_account_id)), {
      clientId: String(row.client_id),
      clientName: nameById.get(String(row.client_id)) ?? "Cliente",
    });
  }
  return existing;
}

async function loadClient(
  db: SupabaseClient,
  clientId: string,
  flavor: string,
): Promise<ClientRow | null> {
  const { data, error } = await db
    .from("clients")
    .select("id, name, flavor_id")
    .eq("id", clientId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  const client = data as ClientRow | null;
  if (!client || client.flavor_id !== flavor) return null;
  return client;
}

async function insertLink(
  db: SupabaseClient,
  input: {
    clientId: string;
    flavor: string;
    uid: string;
    accountId: string;
    name: string;
  },
): Promise<{ error: { code?: string; message?: string } | null }> {
  const { error } = await db.from("client_ad_account_links").insert({
    client_id: input.clientId,
    flavor_id: input.flavor,
    source: "meta",
    external_account_id: input.accountId,
    name: input.name,
    active: true,
    created_by: input.uid,
  });
  return { error };
}

async function createClient(
  db: SupabaseClient,
  input: {
    flavor: string;
    uid: string;
    name: string;
    industry: string;
    industryCategory: string;
  },
): Promise<ClientRow> {
  const { data, error } = await db
    .from("clients")
    .insert({
      flavor_id: input.flavor,
      name: input.name,
      industry: input.industry,
      industry_category: input.industryCategory,
      palette: getPaletteForIndustry(input.industryCategory),
      next_milestone: "Próxima semana · Kickoff",
      website_url: "",
      member_ids: [input.uid],
      description: "Cuenta de agencia creada desde Meta.",
      dossier: emptyDossier(),
    })
    .select("id, name")
    .single();
  if (error) throw error;
  return data as ClientRow;
}

/**
 * Creates/link Meta ad accounts for the active flavor. Read-only against Meta:
 * this only writes Companion clients and `client_ad_account_links` rows.
 */
export async function importMetaAccounts(
  db: SupabaseClient,
  params: { flavor: string; uid: string; accounts: unknown[] },
): Promise<MetaImportSummary> {
  const summary: MetaImportSummary = {
    createdClients: 0,
    linkedAccounts: 0,
    skipped: 0,
    errors: 0,
    results: [],
  };
  const seen = new Set<string>();
  const existingLinks = await loadExistingLinks(db, params.flavor);

  for (const raw of params.accounts) {
    const normalized = normalizeMetaImportAccount(
      raw && typeof raw === "object" ? (raw as MetaImportAccountInput) : null,
    );
    if (normalized.error) {
      summary.errors += 1;
      summary.results.push(normalized.error);
      continue;
    }
    const item = normalized.account!;

    if (seen.has(item.accountId)) {
      summary.skipped += 1;
      summary.results.push({
        accountId: item.accountId,
        accountName: item.accountName,
        mode: item.mode,
        status: "skipped",
        message: "La cuenta está repetida en esta importación.",
      });
      continue;
    }
    seen.add(item.accountId);

    const existing = existingLinks.get(item.accountId);
    if (existing) {
      summary.skipped += 1;
      summary.results.push({
        accountId: item.accountId,
        accountName: item.accountName,
        mode: item.mode,
        status: "skipped",
        clientId: existing.clientId,
        clientName: existing.clientName,
        message: `Ya vinculada a ${existing.clientName}`,
      });
      continue;
    }

    if (item.mode === "link") {
      try {
        const client = await loadClient(db, item.clientId!, params.flavor);
        if (!client) {
          summary.errors += 1;
          summary.results.push({
            accountId: item.accountId,
            accountName: item.accountName,
            mode: item.mode,
            status: "error",
            message: "Cliente no encontrado en esta agencia.",
          });
          continue;
        }

        const linkName = item.accountName || String(client.name || item.accountId);
        const { error } = await insertLink(db, {
          clientId: String(client.id),
          flavor: params.flavor,
          uid: params.uid,
          accountId: item.accountId,
          name: linkName,
        });
        if (isDuplicateLink(error)) {
          summary.skipped += 1;
          summary.results.push({
            accountId: item.accountId,
            accountName: item.accountName,
            mode: item.mode,
            status: "skipped",
            clientId: String(client.id),
            clientName: String(client.name || "Cliente"),
            message: "La cuenta ya estaba vinculada.",
          });
          continue;
        }
        if (error) throw new Error(error.message || "No se pudo vincular la cuenta.");

        summary.linkedAccounts += 1;
        summary.results.push({
          accountId: item.accountId,
          accountName: item.accountName,
          mode: item.mode,
          status: "linked",
          clientId: String(client.id),
          clientName: String(client.name || "Cliente"),
        });
      } catch (e) {
        summary.errors += 1;
        summary.results.push({
          accountId: item.accountId,
          accountName: item.accountName,
          mode: item.mode,
          status: "error",
          message: e instanceof Error ? e.message : "No se pudo vincular la cuenta.",
        });
      }
      continue;
    }

    let createdClientId: string | null = null;
    try {
      const client = await createClient(db, {
        flavor: params.flavor,
        uid: params.uid,
        name: item.name,
        industry: item.industry,
        industryCategory: item.industryCategory,
      });
      createdClientId = String(client.id);
      const linkName = item.accountName || String(client.name || item.name);
      const { error } = await insertLink(db, {
        clientId: createdClientId,
        flavor: params.flavor,
        uid: params.uid,
        accountId: item.accountId,
        name: linkName,
      });

      if (isDuplicateLink(error)) {
        try {
          await db.from("clients").delete().eq("id", createdClientId);
        } catch {
          // Best-effort cleanup; the original 23505 is still a skip.
        }
        summary.skipped += 1;
        summary.results.push({
          accountId: item.accountId,
          accountName: item.accountName,
          mode: item.mode,
          status: "skipped",
          message: "La cuenta ya estaba vinculada.",
        });
        continue;
      }
      if (error) throw new Error(error.message || "No se pudo vincular la cuenta.");

      summary.createdClients += 1;
      summary.linkedAccounts += 1;
      summary.results.push({
        accountId: item.accountId,
        accountName: item.accountName,
        mode: item.mode,
        status: "created",
        clientId: createdClientId,
        clientName: String(client.name || item.name),
      });
    } catch (e) {
      if (createdClientId) {
        try {
          await db.from("clients").delete().eq("id", createdClientId);
        } catch {
          // Best-effort cleanup of the client created before the link failed.
        }
      }
      summary.errors += 1;
      summary.results.push({
        accountId: item.accountId,
        accountName: item.accountName,
        mode: item.mode,
        status: "error",
        message: e instanceof Error ? e.message : "No se pudo crear el cliente.",
      });
    }
  }

  return summary;
}
