"use client";

import { useMemo } from "react";
import { Cloud, Database, Megaphone, Radio, ShoppingBag } from "lucide-react";
import { AgentRelay, type RelayAgent } from "@/components/ui/AgentRelay";
import type { ApiRelayNodeId } from "@/lib/api/apiActivityTracker";
import { islandPanelBodyClass } from "@/lib/dynamicIsland/islandGlass";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { IslandExpandedPanel } from "./IslandExpandedPanel";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<
    typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants
  >;
};

const NODE_DISPLAY_NAMES: Record<ApiRelayNodeId, string> = {
  db: "Supabase DB",
  meta: "Meta / IG API",
  web: "Tiendanube",
  sync: "Servicios",
  auth: "Auth / Sesión",
};

const NODE_COLORS: Record<ApiRelayNodeId, string> = {
  db: "#a689ff",
  meta: "#38bdf8",
  web: "#46bfa6",
  sync: "#fc995c",
  auth: "#f59e0b",
};

export function IslandApiRelayPanel({ ui, state, contentVariants }: Props) {
  const {
    apiActivity,
    collapseIsland,
    reducedMotion,
    metaRunning,
    pendingMutations,
    metaSync,
  } = state;

  const currentMetaClient = metaSync?.displayProgress.currentClientName?.trim() || "";

  const { activeIds, recentIds, nodeLabels, nodeCounts } = useMemo(() => {
    const active = new Set<ApiRelayNodeId>();
    const recent = new Set<ApiRelayNodeId>();
    const labels: Partial<Record<ApiRelayNodeId, string>> = { ...apiActivity.nodeLabels };
    const counts: Partial<Record<ApiRelayNodeId, number>> = { ...apiActivity.nodeCounts };

    for (const id of apiActivity.activeNodes) {
      if (id !== "auth") active.add(id);
    }
    for (const id of apiActivity.recentNodes) {
      if (id !== "auth" && !active.has(id)) recent.add(id);
    }

    if (metaRunning) {
      active.add("meta");
      labels.meta = currentMetaClient
        ? `Sincronizando ${currentMetaClient}`
        : labels.meta ?? "Sincronizando métricas Meta Ads";
      counts.meta = Math.max(counts.meta ?? 0, 1);
    }

    if (pendingMutations > 0) {
      active.add("db");
      labels.db =
        labels.db ??
        `Guardando ${pendingMutations} cambio${pendingMutations === 1 ? "" : "s"} en DB`;
      counts.db = Math.max(counts.db ?? 0, pendingMutations);
    }

    // Fallback when panel is opened right after a run finishes with no linger nodes left
    if (active.size === 0 && recent.size === 0 && apiActivity.activeNode !== "auth") {
      recent.add(apiActivity.activeNode);
      labels[apiActivity.activeNode] = labels[apiActivity.activeNode] ?? apiActivity.label;
    }

    return {
      activeIds: [...active],
      recentIds: [...recent],
      nodeLabels: labels,
      nodeCounts: counts,
    };
  }, [apiActivity, currentMetaClient, metaRunning, pendingMutations]);

  const totalLiveCount = Math.max(
    apiActivity.inFlight + (metaRunning ? 1 : 0) + (pendingMutations > 0 ? 1 : 0),
    activeIds.length,
  );
  const liveActive = activeIds.length > 0 || apiActivity.authActive;
  const distinctActiveCount = activeIds.length;

  const showAuthChain =
    apiActivity.hasAuthChain || apiActivity.activeNode === "auth" || metaRunning;

  const upstream = showAuthChain
    ? {
        label: "Auth",
        detail: apiActivity.authLabel ?? "Verificando sesión",
        active: apiActivity.authActive,
        done: !apiActivity.authActive && (activeIds.length > 0 || recentIds.length > 0),
        color: NODE_COLORS.auth,
      }
    : null;

  const statusSubtitle = useMemo(() => {
    if (distinctActiveCount > 1) {
      const names = activeIds.map((id) => NODE_DISPLAY_NAMES[id]).join(" · ");
      return `${distinctActiveCount} procesos en paralelo: ${names}`;
    }
    if (distinctActiveCount === 1) {
      const id = activeIds[0]!;
      return nodeLabels[id] ?? apiActivity.label;
    }
    if (apiActivity.authActive) {
      return apiActivity.authLabel ?? "Verificando autenticación";
    }
    if (recentIds.length > 1) {
      return `${recentIds.length} procesos completados`;
    }
    if (recentIds.length === 1) {
      const id = recentIds[0]!;
      return `${nodeLabels[id] ?? apiActivity.label} · Completado`;
    }
    return `${apiActivity.label} · Listo`;
  }, [activeIds, apiActivity.authActive, apiActivity.authLabel, apiActivity.label, distinctActiveCount, nodeLabels, recentIds]);

  const agents: RelayAgent[] = useMemo(
    () => [
      {
        id: "db",
        name: "Supabase DB",
        task: nodeLabels.db,
        count: nodeCounts.db,
        color: NODE_COLORS.db,
        icon: <Database className="size-3.5" />,
      },
      {
        id: "meta",
        name: "Meta / IG API",
        task: nodeLabels.meta,
        count: nodeCounts.meta,
        color: NODE_COLORS.meta,
        icon: <Megaphone className="size-3.5" />,
      },
      {
        id: "web",
        name: "Tiendanube",
        task: nodeLabels.web,
        count: nodeCounts.web,
        color: NODE_COLORS.web,
        icon: <ShoppingBag className="size-3.5" />,
      },
      {
        id: "sync",
        name: "Servicios",
        task: nodeLabels.sync,
        count: nodeCounts.sync,
        color: NODE_COLORS.sync,
        icon: <Cloud className="size-3.5" />,
      },
    ],
    [nodeCounts, nodeLabels],
  );

  const badgeLabel = liveActive
    ? distinctActiveCount > 1 || totalLiveCount > 1
      ? `${Math.max(distinctActiveCount, totalLiveCount)} en vivo`
      : "En vivo"
    : "OK";

  return (
    <IslandExpandedPanel
      id="dynamic-island-api-relay"
      panelKey="expanded-api-relay"
      ariaLabel="Flujo en vivo de APIs y base de datos"
      ui={ui}
      title="APIs & Base de Datos"
      icon={
        <Radio
          className={`size-4 ${liveActive ? "text-sky-400 animate-pulse" : "text-emerald-400"}`}
          aria-hidden
        />
      }
      subtitle={statusSubtitle}
      onCollapse={collapseIsland}
      reducedMotion={Boolean(reducedMotion)}
      contentVariants={contentVariants}
      chromeClassName="px-5 pb-2 pt-2"
      bodyClassName={`${islandPanelBodyClass()} items-center gap-2`}
      trailing={
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap ${
            liveActive
              ? ui.tone === "night"
                ? "bg-sky-500/15 text-sky-900 ring-1 ring-sky-600/35"
                : "bg-sky-400/20 text-sky-200 ring-1 ring-sky-300/35"
              : ui.tone === "night"
                ? "bg-emerald-500/15 text-emerald-900 ring-1 ring-emerald-600/35"
                : "bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/35"
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${
              liveActive
                ? ui.tone === "night"
                  ? "bg-sky-600 animate-ping"
                  : "bg-sky-300 animate-ping"
                : ui.tone === "night"
                  ? "bg-emerald-600"
                  : "bg-emerald-300"
            }`}
          />
          {badgeLabel}
        </span>
      }
    >
      <div className="flex w-full justify-center py-0.5">
        <AgentRelay
          agents={agents}
          activeIds={activeIds}
          recentIds={recentIds}
          upstream={upstream}
          pulseKey={apiActivity.pulseKey}
          label="App"
          width={392}
          spacing={7}
          duration={700}
          showTasks
          colored
        />
      </div>

      {activeIds.length + recentIds.length > 1 ? (
        <div className="flex w-full flex-wrap items-center justify-center gap-1.5 px-1 pt-0.5">
          {[...activeIds, ...recentIds].slice(0, 4).map((id) => {
            const isAct = activeIds.includes(id);
            const count = nodeCounts[id] ?? 1;
            const detail = nodeLabels[id] ?? NODE_DISPLAY_NAMES[id];
            return (
              <span
                key={id}
                className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${ui.inset} ${
                  isAct ? ui.textPrimary : `${ui.muted} opacity-75`
                }`}
              >
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: NODE_COLORS[id] }}
                  aria-hidden
                />
                <span className="truncate max-w-[165px]">{detail}</span>
                {isAct && count > 1 ? (
                  <span className="text-[9px] font-extrabold opacity-80">×{count}</span>
                ) : null}
              </span>
            );
          })}
        </div>
      ) : null}
    </IslandExpandedPanel>
  );
}
