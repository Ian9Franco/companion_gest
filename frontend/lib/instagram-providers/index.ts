import {
  DEFAULT_COMPETITOR_PRIORITY,
  InstagramProviderManager,
  type InstagramProviderManagerOptions,
} from "@/lib/instagram-providers/manager";
import { ApifyInstagramProvider } from "@/lib/instagram-providers/providers/apify";
import { BrightDataInstagramProvider } from "@/lib/instagram-providers/providers/brightData";
import { InstaGapiInstagramProvider } from "@/lib/instagram-providers/providers/instagapi";
import { createSupabaseUsageStore } from "@/lib/instagram-providers/quota";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";

export * from "@/lib/instagram-providers/types";
export * from "@/lib/instagram-providers/quota";
export * from "@/lib/instagram-providers/manager";
export * from "@/lib/instagram-providers/syncCompetitor";
export { BrightDataInstagramProvider, mapBrightDataPostRow, mapBrightDataProfileRow } from "@/lib/instagram-providers/providers/brightData";
export { InstaGapiInstagramProvider, mapInstaGapiPostRow, mapInstaGapiProfileRow } from "@/lib/instagram-providers/providers/instagapi";
export { ApifyInstagramProvider } from "@/lib/instagram-providers/providers/apify";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

/**
 * Crea el Provider Manager por defecto para inteligencia competitiva:
 * Bright Data (principal) → Apify (último fallback).
 * InstaGapi queda reservado exclusivamente para historias bajo demanda.
 */
export function createCompetitorProviderManager(
  db?: AdminDb,
  options: Omit<InstagramProviderManagerOptions, "usageStore"> = {},
): InstagramProviderManager {
  return new InstagramProviderManager(
    [
      new BrightDataInstagramProvider(),
      new ApifyInstagramProvider(),
    ],
    {
      priorityOrder: options.priorityOrder ?? DEFAULT_COMPETITOR_PRIORITY,
      usageStore: db ? createSupabaseUsageStore(db) : undefined,
      retriesPerProvider: options.retriesPerProvider ?? 1,
      retryBaseDelayMs: options.retryBaseDelayMs ?? 400,
      onQuotaAlert: options.onQuotaAlert,
    },
  );
}
