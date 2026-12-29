import { describe, expect, it } from "vitest";
import {
  MAX_PROMPT_URL_LENGTH,
  buildAiProviderLaunch,
  buildClientAiPrompt,
  extractTopAds,
} from "./clientPromptBuilder";
import { buildPortfolioAiPrompt } from "./portfolioPromptBuilder";
import type { Client, TaskItem } from "@/lib/types";
import type { ClientMetaOverviewData } from "@/lib/meta/useClientMetaOverview";
import type { WebMetaRoasSummary } from "@/lib/meta/webMetaRoas";

function makeClient(overrides?: Partial<Client>): Client {
  return {
    id: "cli_1",
    name: "DaMilan",
    industry: "Indumentaria",
    industryCategory: "Indumentaria",
    palette: "rose",
    nextMilestone: "Lanzamiento cápsula invierno",
    websiteUrl: "https://damilan.com.ar",
    memberIds: ["u1"],
    description: "Tienda de indumentaria femenina con e-commerce propio.",
    dossier: {
      contacts: [],
      locations: ["CABA"],
      responseProtocol: "",
      brief: "Foco en ventas online en todo el país.",
      communicationStrategy: "Tono cercano y editorial.",
      activePromos: "3 cuotas sin interés + 15% OFF transferencia",
      marketingBudget: "$1.200.000/mes",
      services: [
        {
          id: "srv_1",
          type: "Meta Ads (IG / FB)",
          frequency: "mensual",
          active: true,
        },
      ],
      activeCampaigns: [
        {
          id: "camp_1",
          name: "Ventas · Catálogo Advantage+",
          channel: "Meta Ads",
          monthlyBudget: "$900.000",
          dailyBudget: "$30.000",
          objective: "OUTCOME_SALES",
          status: "activa",
          metaSevenDaySpend: "$210.000",
          metaSevenDayPurchases: "24",
          metaSevenDayRoas: "4.10x",
          adSets: [
            {
              id: "set_1",
              name: "Público abierto 18-45",
              status: "activo",
              ads: [
                {
                  id: "ad_1",
                  name: "Reel Unboxing Abrigos",
                  format: "Video",
                  primaryText: "Llegó la nueva cápsula de invierno con 3 cuotas sin interés.",
                  headline: "Nueva Cápsula Invierno",
                  cta: "Comprar",
                  url: "https://damilan.com.ar/invierno",
                  utmParams: "",
                  status: "activo",
                  results: {
                    period: "7d",
                    spend: "$140.000",
                    ctr: "3.9%",
                    purchases: "18",
                    costPerPurchase: "$7.777",
                    roas: "4.6x",
                  },
                },
                {
                  id: "ad_2",
                  name: "Carrusel Tapados",
                  format: "Carrusel",
                  primaryText: "Tapados en paño italiano",
                  headline: "Tapados 15% OFF",
                  cta: "Comprar",
                  url: "https://damilan.com.ar/tapados",
                  utmParams: "",
                  status: "activo",
                  results: {
                    period: "7d",
                    spend: "$70.000",
                    ctr: "2.1%",
                    purchases: "6",
                    roas: "3.2x",
                  },
                },
              ],
            },
          ],
        },
        {
          id: "camp_paused",
          name: "Tráfico viejo",
          channel: "Meta Ads",
          monthlyBudget: "$100.000",
          status: "pausada",
        },
      ],
      budgetChangelog: [],
      adsTracking: [],
      webChangelog: [],
      customTabs: [],
    },
    ...overrides,
  };
}

function makeMetaOverview(): ClientMetaOverviewData {
  return {
    loading: false,
    hasLinks: true,
    loadIssue: null,
    currency: "ARS",
    allRows: [],
    windowRows: [
      {
        metric_date: "2026-12-22",
        spend: 30000,
        currency: "ARS",
        impressions: 12000,
        reach: 9000,
        clicks: 420,
        ctr: 3.5,
        cpc: 71.4,
        results: 4,
        purchases: 4,
        messages: 0,
        leads: 0,
        frequency: 1.3,
        roas: 4.2,
        purchase_value: 126000,
      },
      {
        metric_date: "2026-12-28",
        spend: 35000,
        currency: "ARS",
        impressions: 15000,
        reach: 11000,
        clicks: 510,
        ctr: 3.4,
        cpc: 68.6,
        results: 5,
        purchases: 5,
        messages: 0,
        leads: 0,
        frequency: 1.4,
        roas: 4.5,
        purchase_value: 157500,
      },
    ],
    prevWindowRows: [],
    totals: {
      spend: 210000,
      impressions: 95000,
      reach: 62000,
      clicks: 3100,
      results: 24,
      purchases: 24,
      messages: 0,
      leads: 0,
      ctr: 3.26,
      cpc: 67.74,
      cpa: 8750,
      roas: 4.15,
      purchaseValue: 871500,
    },
    deltas: {
      spend: { current: 210000, previous: 200000, pctChange: 5 },
      results: { current: 24, previous: 20, pctChange: 20 },
      purchases: { current: 24, previous: 20, pctChange: 20 },
      messages: { current: 0, previous: 0, pctChange: null },
      leads: { current: 0, previous: 0, pctChange: null },
      cpa: { current: 8750, previous: 10000, pctChange: -12.5 },
      roas: { current: 4.15, previous: 3.8, pctChange: 9.2 },
      ctr: { current: 3.26, previous: 3.1, pctChange: 5.2 },
      clicks: { current: 3100, previous: 2900, pctChange: 6.9 },
      impressions: { current: 95000, previous: 90000, pctChange: 5.5 },
    },
    resultBreakdown: [
      {
        key: "purchases",
        label: "Compras",
        shortLabel: "Compras",
        unit: "compras",
        costLabel: "CPA",
        total: 24,
        cpa: 8750,
        pctChange: 20,
        accent: "#22C55E",
      },
    ],
    pacing: {
      budget: { amount: 1200000, currency: "ARS" },
      mtdSpend: 960000,
      spendCurrency: "ARS",
      monthElapsedPct: 90.3,
      spendPctOfBudget: 80,
      dailyRunRate: 34285,
      projectedMonthSpend: 1062857,
      status: "underspending",
      daysInMonth: 31,
      dayOfMonth: 28,
    },
    changesByDate: {},
    alertsCount: 1,
    hasCriticalAlert: false,
    worstHealth: "warn",
  };
}

function makeRoas(): WebMetaRoasSummary {
  return {
    hasMetaData: true,
    webRevenue: 1050000,
    webRevenueGross: 1120000,
    webShippingTotal: 70000,
    revenueExcludesShipping: true,
    webOrders: 30,
    avgTicket: 35000,
    metaSpend: 210000,
    metaPurchaseValue: 871500,
    metaPurchases: 24,
    realRoas: 5.0,
    salesOnlyRoas: 5.5,
    salesOnlySpend: 190000,
    metaReportedRoas: 4.15,
    attributionGapPct: -17.0,
    realCpa: 7000,
    adSpendSharePct: 20.0,
    netAfterAds: 840000,
    dailySeries: [],
    spendByObjective: [
      {
        objective: "Ventas",
        spend: 190000,
        sharePct: 90.5,
        campaignCount: 1,
        isSalesObjective: true,
      },
    ],
    spendByObjectivePeriod: "range",
    spendByObjectiveTotal: 210000,
  };
}

describe("buildClientAiPrompt", () => {
  it("builds a complete pauta_diagnostico prompt with Meta, Tiendanube, competitors and tasks", () => {
    const tasks: TaskItem[] = [
      {
        id: "t1",
        clientId: "cli_1",
        itemType: "task",
        title: "Renovar creativos de catálogo",
        description: "",
        status: "en_progreso",
        priority: "alta",
        subtasks: [],
      } as unknown as TaskItem,
      {
        id: "t2",
        clientId: "cli_1",
        itemType: "publication",
        title: "Reel cápsula invierno",
        description: "",
        status: "completada",
        priority: "media",
        subtasks: [],
      } as unknown as TaskItem,
    ];

    const prompt = buildClientAiPrompt("pauta_diagnostico", {
      client: makeClient(),
      windowDays: 7,
      meta: makeMetaOverview(),
      metaChanges: [
        {
          syncDate: "2026-12-27",
          entityLevel: "Campaña",
          entityName: "Ventas · Catálogo Advantage+",
          changeKind: "Presupuesto",
          detail: "Presupuesto diario: $25.000 → $30.000",
          actorName: "Ian",
        },
      ],
      tiendanube: {
        connected: true,
        storeName: "DaMilan Oficial",
        currency: "ARS",
        roas: makeRoas(),
      },
      competitors: [
        {
          username: "ciervonegro.ar",
          displayName: "Ciervo Negro",
          posts: [
            { caption: "Nueva colección otoño invierno", likesCount: 420 },
            { caption: "3 cuotas sin interés en toda la web", likesCount: 280 },
          ],
        },
      ],
      tasks,
      notes: [
        { body: "Faltó stock de talle M el jueves", authorName: "Ian", pinned: true },
        { body: "Cliente pidió priorizar abrigos", authorName: "Sofi", pinned: false },
      ],
      extraNotes: "Revisar si conviene escalar el presupuesto en enero.",
      referenceDate: new Date("2026-12-29T12:00:00Z"),
    });

    expect(prompt).toContain("DaMilan");
    expect(prompt).toContain("Diagnóstico ejecutivo");
    expect(prompt).toContain("Problemas detectados → Solución recomendada");
    expect(prompt).toContain("ROAS real (MER): 5.00x");
    expect(prompt).toContain("Ventas · Catálogo Advantage+");
    expect(prompt).toContain("obj: Ventas (OUTCOME_SALES)");
    expect(prompt).toContain("Conjuntos: Público abierto 18-45");
    expect(prompt).toContain("Mix de formatos creativos (2 anuncios activos): 1 Video · 1 Carrusel");
    expect(prompt).toContain("Ventas · Catálogo Advantage+ > Público abierto 18-45");
    expect(prompt).not.toContain("Tráfico viejo");
    expect(prompt).toContain("Reel Unboxing Abrigos");
    expect(prompt).toContain("Presupuesto diario: $25.000 → $30.000");
    expect(prompt).toContain("@ciervonegro.ar (Ciervo Negro)");
    expect(prompt).toContain("Renovar creativos de catálogo");
    expect(prompt).toContain("Reel cápsula invierno");
    expect(prompt).toContain("Faltó stock de talle M el jueves");
    expect(prompt).toContain("Revisar si conviene escalar el presupuesto en enero.");
  });

  it("builds creativos_contenido preset and sorts top ads by spend", () => {
    const client = makeClient();
    const topAds = extractTopAds(client, 5);
    expect(topAds.map((a) => a.ad.id)).toEqual(["ad_1", "ad_2"]);

    const prompt = buildClientAiPrompt("creativos_contenido", {
      client,
      windowDays: 30,
      competitors: [
        {
          username: "ciervonegro.ar",
          posts: [{ caption: "Drop limitado de abrigos", likesCount: 510 }],
        },
      ],
      referenceDate: new Date("2026-12-29T12:00:00Z"),
    });

    expect(prompt).toContain("ideas de creativos para pauta y contenido orgánico");
    expect(prompt).toContain("3 a 5 ángulos creativos");
    expect(prompt).toContain("Reel Unboxing Abrigos");
    expect(prompt).toContain("@ciervonegro.ar");
  });

  it("builds mejoras_proactivas preset oriented to quick wins, opportunities and A/B tests", () => {
    const prompt = buildClientAiPrompt("mejoras_proactivas", {
      client: makeClient(),
      windowDays: 30,
      meta: makeMetaOverview(),
      tiendanube: {
        connected: true,
        storeName: "DaMilan Oficial",
        currency: "ARS",
        roas: makeRoas(),
      },
      referenceDate: new Date("2026-12-20T12:00:00Z"),
    });

    expect(prompt).toContain("oportunidades concretas de mejora y crecimiento");
    expect(prompt).toContain("Quick Wins");
    expect(prompt).toContain("experimentos A/B proactivos");
    expect(prompt).toContain("Matriz de prioridad (Impacto × Esfuerzo)");
    expect(prompt).toContain("Próximos feriados / fechas (Argentina)");
  });

  it("handles resumen_cliente gracefully when Meta, Tiendanube and competitors are missing", () => {
    const client = makeClient({
      dossier: {
        ...makeClient().dossier,
        activeCampaigns: [],
        marketingBudget: "",
      },
    });

    const prompt = buildClientAiPrompt("resumen_cliente", {
      client,
      windowDays: 30,
      meta: {
        ...makeMetaOverview(),
        hasLinks: false,
        windowRows: [],
        pacing: null,
      },
      tiendanube: null,
      competitors: [],
      tasks: [],
      referenceDate: new Date("2026-12-29T12:00:00Z"),
    });

    expect(prompt).toContain("Versión WhatsApp");
    expect(prompt).toContain("sin cuenta publicitaria vinculada");
    expect(prompt).not.toContain("### Tiendanube");
    expect(prompt).not.toContain("### Competidores");
    expect(prompt).not.toContain("### Tareas");
    expect(prompt).not.toContain("NaN");
    expect(prompt).not.toContain("undefined");
  });

  it("respects disabled context sections", () => {
    const prompt = buildClientAiPrompt("pauta_diagnostico", {
      client: makeClient(),
      windowDays: 7,
      meta: makeMetaOverview(),
      tiendanube: {
        connected: true,
        storeName: "DaMilan",
        currency: "ARS",
        roas: makeRoas(),
      },
      sections: {
        meta: false,
        tiendanube: false,
        competitors: false,
        tasks: false,
      },
    });

    expect(prompt).toContain("### Cliente & Estrategia");
    expect(prompt).not.toContain("### Meta Ads");
    expect(prompt).not.toContain("### Tiendanube");
  });
});

describe("buildAiProviderLaunch", () => {
  it("passes short prompts via query string for ChatGPT and Claude", () => {
    const cg = buildAiProviderLaunch("chatgpt", "Hola mundo");
    expect(cg.passedViaUrl).toBe(true);
    expect(cg.url).toBe("https://chatgpt.com/?q=Hola%20mundo");

    const cl = buildAiProviderLaunch("claude", "Hola mundo");
    expect(cl.passedViaUrl).toBe(true);
    expect(cl.url).toBe("https://claude.ai/new?q=Hola%20mundo");
  });

  it("falls back to base URL when prompt exceeds URL limit", () => {
    const longPrompt = "A".repeat(MAX_PROMPT_URL_LENGTH + 100);
    const cg = buildAiProviderLaunch("chatgpt", longPrompt);
    expect(cg.passedViaUrl).toBe(false);
    expect(cg.url).toBe("https://chatgpt.com/");

    const cl = buildAiProviderLaunch("claude", longPrompt);
    expect(cl.passedViaUrl).toBe(false);
    expect(cl.url).toBe("https://claude.ai/new");
  });

  it("always opens Gemini base URL without query param", () => {
    const gm = buildAiProviderLaunch("gemini", "Prompt corto");
    expect(gm.passedViaUrl).toBe(false);
    expect(gm.url).toBe("https://gemini.google.com/app");
  });
});

describe("extended presets, tone, compact mode and portfolio builder", () => {
  it("supports all 4 new client presets with enriched context", () => {
    const client = makeClient({
      dossier: {
        ...makeClient().dossier,
        responseProtocol: "Responder con tono cálido en menos de 2h.",
        budgetChangelog: [
          {
            id: "b1",
            target: "Meta Ads diario",
            previousValue: "$25.000",
            newValue: "$30.000",
            changedBy: "Ian",
            changedAt: "2026-12-20T12:00:00Z",
          },
        ],
        webChangelog: [
          {
            id: "w1",
            date: "2026-12-22",
            version: "v2.1",
            summary: "Banner cuotas sin interés en hero mobile.",
            author: "Ian",
          },
        ],
      },
    });
    const refDate = new Date("2026-12-20T12:00:00Z");

    const freePrompt = buildClientAiPrompt("pregunta_libre", {
      client,
      windowPreset: 14,
      customQuestion: "¿Conviene pausar tapados y escalar abrigos?",
      tone: "whatsapp_corto",
      referenceDate: refDate,
    });
    expect(freePrompt).toContain("¿Conviene pausar tapados y escalar abrigos?");
    expect(freePrompt).toContain("últimos 14 días");
    expect(freePrompt).toContain("WhatsApp corto");
    expect(freePrompt).toContain("Protocolo de respuesta");
    expect(freePrompt).toContain("Meta Ads diario: $25.000 → $30.000");
    expect(freePrompt).toContain("Banner cuotas sin interés");

    const meetingPrompt = buildClientAiPrompt("prep_reunion", {
      client,
      windowPreset: "mtd",
      referenceDate: refDate,
    });
    expect(meetingPrompt).toContain("preparar una reunión");
    expect(meetingPrompt).toContain("Manejo de objeciones probables");
    expect(meetingPrompt).toContain("mes en curso");

    const reportPrompt = buildClientAiPrompt("informe_mensual", {
      client,
      windowPreset: "last_month",
      reportPeriod: { year: 2026, month: 10 },
      referenceDate: refDate,
    });
    expect(reportPrompt).toContain("Informe Mensual PDF");
    expect(reportPrompt).toContain("Noviembre 2026");

    const kickoffPrompt = buildClientAiPrompt("estrategia_kickoff", {
      client,
      referenceDate: refDate,
    });
    expect(kickoffPrompt).toContain("Kickoff de 30 días");
    expect(kickoffPrompt).toContain("Próximos feriados / fechas (Argentina)");
    expect(kickoffPrompt).toContain("Navidad");
  });

  it("reduces prompt length in compact mode", () => {
    const base = makeClient();
    const client = makeClient({
      dossier: {
        ...base.dossier,
        brief: "B".repeat(400),
        communicationStrategy: "E".repeat(340),
        activePromos: "P".repeat(260),
      },
    });
    const full = buildClientAiPrompt("pauta_diagnostico", {
      client,
      windowPreset: 30,
      meta: makeMetaOverview(),
      compact: false,
      referenceDate: new Date("2026-12-20T12:00:00Z"),
    });
    const compact = buildClientAiPrompt("pauta_diagnostico", {
      client,
      windowPreset: 30,
      meta: makeMetaOverview(),
      compact: true,
      referenceDate: new Date("2026-12-20T12:00:00Z"),
    });
    expect(compact.length).toBeLessThan(full.length);
  });

  it("builds portfolio prioritization and free prompts ordered by urgency", () => {
    const alertClient = makeClient({
      id: "cli_alert",
      name: "Marca Con Alerta",
      dossier: {
        ...makeClient().dossier,
        activeCampaigns: [
          {
            id: "c_alert",
            name: "Campaña Error",
            channel: "Meta Ads",
            monthlyBudget: "$500.000",
            status: "activa",
            adSets: [
              {
                id: "s1",
                name: "Set",
                status: "activo",
                ads: [
                  {
                    id: "a_err",
                    name: "Ad rechazado",
                    format: "Imagen",
                    primaryText: "",
                    headline: "",
                    cta: "",
                    url: "",
                    utmParams: "",
                    status: "DISAPPROVED" as unknown as "activo",
                  },
                ],
              },
            ],
          },
        ],
      },
    });
    const calmClient = makeClient({
      id: "cli_calm",
      name: "Marca Tranquila",
      dossier: {
        ...makeClient().dossier,
        activeCampaigns: [],
      },
    });

    const prompt = buildPortfolioAiPrompt("cartera_priorizacion", {
      agencyName: "Palo Alto",
      clients: [calmClient, alertClient],
      tasks: [],
      tone: "profundo_interno",
      referenceDate: new Date("2026-12-29T12:00:00Z"),
    });
    expect(prompt).toContain("Palo Alto");
    expect(prompt).toContain("Top 3 clientes");
    expect(prompt).toContain("⚠ 1 anuncio(s) con alerta");
    expect(prompt.indexOf("Marca Con Alerta")).toBeLessThan(
      prompt.indexOf("Marca Tranquila"),
    );

    const freePortfolio = buildPortfolioAiPrompt("cartera_libre", {
      agencyName: "Fanger Design",
      clients: [alertClient],
      tasks: [],
      customQuestion: "¿Dónde reasignamos horas esta semana?",
    });
    expect(freePortfolio).toContain("¿Dónde reasignamos horas esta semana?");
  });
});
