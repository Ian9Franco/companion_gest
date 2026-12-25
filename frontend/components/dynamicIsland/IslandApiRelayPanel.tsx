"use client";

import { useMemo } from "react";
import { Cloud, Database, Megaphone, Radio, ShoppingBag } from "lucide-react";
import { AgentRelay, type RelayAgent } from "@/components/ui/AgentRelay";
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

export function IslandApiRelayPanel({ ui, state, contentVariants }: Props) {
  const { apiActivity, collapseIsland, reducedMotion, metaRunning, pendingMutations } = state;

  const effectiveNode = metaRunning
    ? "meta"
    : apiActivity.inFlight > 0
      ? apiActivity.activeNode
      : pendingMutations > 0
        ? "db"
        : apiActivity.activeNode;

  const liveActive = apiActivity.inFlight > 0 || metaRunning || pendingMutations > 0;
  const statusSubtitle = metaRunning
    ? "Sincronizando Meta Ads en vivo"
    : apiActivity.inFlight > 0
      ? `${apiActivity.label} · ${apiActivity.inFlight} en curso`
      : pendingMutations > 0
        ? `Guardando ${pendingMutations} cambio${pendingMutations === 1 ? "" : "s"} en DB`
        : `${apiActivity.label} · Completado`;

  const agents: RelayAgent[] = useMemo(
    () => [
      {
        id: "db",
        name: "Supabase DB",
        task: "Tablas · caché · estado",
        color: "#a689ff",
        icon: <Database className="size-4" />,
      },
      {
        id: "meta",
        name: "Meta / IG API",
        task: "Ads · feed · historias",
        color: "#38bdf8",
        icon: <Megaphone className="size-4" />,
      },
      {
        id: "web",
        name: "Tiendanube",
        task: "Ventas · órdenes web",
        color: "#46bfa6",
        icon: <ShoppingBag className="size-4" />,
      },
      {
        id: "sync",
        name: "Servicios",
        task: "Drive · Pinterest · push",
        color: "#fc995c",
        icon: <Cloud className="size-4" />,
      },
    ],
    [],
  );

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
      bodyClassName={`${islandPanelBodyClass()} items-center`}
      trailing={
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
            liveActive
              ? "bg-sky-400/20 text-sky-200 ring-1 ring-sky-300/35"
              : "bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/35"
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${
              liveActive ? "bg-sky-300 animate-ping" : "bg-emerald-300"
            }`}
          />
          {liveActive ? "En vivo" : "OK"}
        </span>
      }
    >
      <div className="flex w-full justify-center py-1">
        <AgentRelay
          agents={agents}
          value={effectiveNode}
          pulseKey={apiActivity.pulseKey}
          label="App"
          width={364}
          spacing={8}
          duration={680}
          showTasks
          colored
        />
      </div>
    </IslandExpandedPanel>
  );
}
