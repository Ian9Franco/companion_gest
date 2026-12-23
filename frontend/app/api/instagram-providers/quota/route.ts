import { NextResponse } from "next/server";
import { ensure } from "@/lib/drive/server";
import {
  createSupabaseUsageStore,
  currentPeriodMonth,
  usagePercentage,
} from "@/lib/instagram-providers/quota";
import { ApifyInstagramProvider } from "@/lib/instagram-providers/providers/apify";
import { BrightDataInstagramProvider } from "@/lib/instagram-providers/providers/brightData";
import { InstaGapiInstagramProvider } from "@/lib/instagram-providers/providers/instagapi";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type ApifyLiveUsage = {
  available: boolean;
  usedUsd?: number;
  limitUsd?: number;
  pct?: number;
  cycleStartAt?: string;
  cycleEndAt?: string;
  error?: string;
};

async function fetchApifyLiveUsage(): Promise<ApifyLiveUsage> {
  const token =
    process.env.APIFY_API_TOKEN?.trim() || process.env.APIFY_TOKEN?.trim() || "";
  if (!token) return { available: false, error: "not_configured" };

  try {
    const [usageRes, limitsRes] = await Promise.all([
      fetch(
        `https://api.apify.com/v2/users/me/usage/monthly?token=${encodeURIComponent(token)}`,
        { cache: "no-store" },
      ),
      fetch(
        `https://api.apify.com/v2/users/me/limits?token=${encodeURIComponent(token)}`,
        { cache: "no-store" },
      ),
    ]);

    if (!usageRes.ok && !limitsRes.ok) {
      return { available: false, error: `apify_${usageRes.status}` };
    }

    const usageJson = usageRes.ok
      ? ((await usageRes.json()) as {
          data?: {
            totalUsageCreditsUsdAfterVolumeDiscount?: number;
            totalUsageCreditsUsdBeforeVolumeDiscount?: number;
            usageCycle?: { startAt?: string; endAt?: string };
          };
        })
      : null;

    const limitsJson = limitsRes.ok
      ? ((await limitsRes.json()) as {
          data?: {
            limits?: { maxMonthlyUsageUsd?: number };
            current?: { monthlyUsageUsd?: number };
          };
        })
      : null;

    const usedUsd =
      limitsJson?.data?.current?.monthlyUsageUsd ??
      usageJson?.data?.totalUsageCreditsUsdAfterVolumeDiscount ??
      usageJson?.data?.totalUsageCreditsUsdBeforeVolumeDiscount;
    const limitUsd =
      limitsJson?.data?.limits?.maxMonthlyUsageUsd ??
      Number(process.env.APIFY_MONTHLY_QUOTA_USD ?? 5);

    if (typeof usedUsd !== "number" || !Number.isFinite(usedUsd)) {
      return { available: false, error: "missing_usage_field" };
    }

    const safeLimit =
      typeof limitUsd === "number" && Number.isFinite(limitUsd) && limitUsd > 0
        ? limitUsd
        : 5;

    return {
      available: true,
      usedUsd: Math.round(usedUsd * 10000) / 10000,
      limitUsd: Math.round(safeLimit * 100) / 100,
      pct: Math.min(100, Math.round((usedUsd / safeLimit) * 10000) / 100),
      cycleStartAt: usageJson?.data?.usageCycle?.startAt,
      cycleEndAt: usageJson?.data?.usageCycle?.endAt,
    };
  } catch (e) {
    return {
      available: false,
      error: e instanceof Error ? e.message : "apify_fetch_failed",
    };
  }
}

/**
 * Devuelve en tiempo real el consumo/cuota restante de los proveedores externos:
 * - Apify: saldo real consultado directo a `api.apify.com/v2/users/me/{usage/monthly,limits}` + fallback local.
 * - InstaGapi: contador mensual exacto en `instagram_provider_usage` (30 req/mes por defecto).
 * - Bright Data: contador mensual en `instagram_provider_usage` (registros).
 */
export async function GET() {
  try {
    await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const periodMonth = currentPeriodMonth();
    const usageStore = createSupabaseUsageStore(db);

    const apifyProvider = new ApifyInstagramProvider();
    const instagapiProvider = new InstaGapiInstagramProvider();
    const brightDataProvider = new BrightDataInstagramProvider();

    const [apifyLive, apifyLocal, instagapiLocal, brightDataLocal] = await Promise.all([
      fetchApifyLiveUsage(),
      usageStore.getUsage("apify", {
        unitType: apifyProvider.unitType,
        quotaLimit: apifyProvider.defaultMonthlyQuota,
        periodMonth,
      }),
      usageStore.getUsage("instagapi", {
        unitType: instagapiProvider.unitType,
        quotaLimit: instagapiProvider.defaultMonthlyQuota,
        periodMonth,
      }),
      usageStore.getUsage("bright_data", {
        unitType: brightDataProvider.unitType,
        quotaLimit: brightDataProvider.defaultMonthlyQuota,
        periodMonth,
      }),
    ]);

    return NextResponse.json({
      ok: true,
      periodMonth,
      providers: {
        apify: {
          configured: apifyProvider.isConfigured(),
          unitType: "usd",
          live: apifyLive.available,
          usedUsd: apifyLive.available
            ? apifyLive.usedUsd!
            : Math.round((apifyLocal.usedUnits / 1_000_000) * 10000) / 10000,
          limitUsd: apifyLive.available
            ? apifyLive.limitUsd!
            : Math.round((apifyLocal.quotaLimit / 1_000_000) * 100) / 100,
          pct: apifyLive.available
            ? apifyLive.pct!
            : usagePercentage(apifyLocal.usedUnits, apifyLocal.quotaLimit),
          cycleEndAt: apifyLive.cycleEndAt ?? null,
        },
        instagapi: {
          configured: instagapiProvider.isConfigured(),
          unitType: "requests",
          live: false,
          usedUnits: instagapiLocal.usedUnits,
          quotaLimit: instagapiLocal.quotaLimit,
          remainingUnits: Math.max(0, instagapiLocal.quotaLimit - instagapiLocal.usedUnits),
          pct: usagePercentage(instagapiLocal.usedUnits, instagapiLocal.quotaLimit),
        },
        bright_data: {
          configured: brightDataProvider.isConfigured(),
          unitType: "records",
          live: false,
          usedUnits: brightDataLocal.usedUnits,
          quotaLimit: brightDataLocal.quotaLimit,
          remainingUnits: Math.max(0, brightDataLocal.quotaLimit - brightDataLocal.usedUnits),
          pct: usagePercentage(brightDataLocal.usedUnits, brightDataLocal.quotaLimit),
        },
      },
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error consultando cuotas" },
      { status: 500 },
    );
  }
}
