"use client";

import React, { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { FluidDrawer } from "@/components/ui/FluidDrawer";
import { useAppStore } from "@/lib/store";
import {
  AI_DRAWER_CLOSE_EVENT,
  AI_DRAWER_OPEN_EVENT,
  type OpenAiDrawerDetail,
} from "@/lib/ai/aiDrawerEvents";
import type {
  AiPortfolioPresetId,
  AiPromptPresetId,
  AiReportPeriod,
  AiTimeWindowId,
} from "@/lib/ai/clientPromptBuilder";
import { AiDrawerHeader } from "./AiDrawerHeader";
import { AiClientStudioBody } from "./AiClientStudioBody";
import { AiPortfolioStudioBody } from "./AiPortfolioStudioBody";
import { McpAgentsHubPanel } from "./McpAgentsHubPanel";

function extractClientIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/clients\/([^/?#]+)/);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function GlobalAiPromptDrawer() {
  const pathname = usePathname() ?? "/";
  const { clients, tasks, clientNotes, activeFlavor } = useAppStore();

  const activeClients = useMemo(
    () =>
      clients
        .filter((c) => !c.archivedAt)
        .sort((a, b) => a.name.localeCompare(b.name, "es")),
    [clients],
  );

  const notesCountByClient = useMemo(() => {
    const map: Record<string, number> = {};
    for (const n of clientNotes) {
      map[n.clientId] = (map[n.clientId] ?? 0) + 1;
    }
    return map;
  }, [clientNotes]);

  const [open, setOpen] = useState(false);
  const [hubTab, setHubTab] = useState<"prompts" | "agents">("prompts");
  const [scope, setScope] = useState<"client" | "portfolio">("client");
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [initialPreset, setInitialPreset] = useState<AiPromptPresetId | undefined>(undefined);
  const [initialPortfolioPreset, setInitialPortfolioPreset] = useState<
    AiPortfolioPresetId | undefined
  >(undefined);
  const [initialWindowPreset, setInitialWindowPreset] = useState<
    AiTimeWindowId | undefined
  >(undefined);
  const [initialExtraNotes, setInitialExtraNotes] = useState<string>("");
  const [reportPeriod, setReportPeriod] = useState<AiReportPeriod | null>(null);
  const [requestNonce, setRequestNonce] = useState(0);

  useEffect(() => {
    const onOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<OpenAiDrawerDetail>).detail ?? {};
      const routeClientId = extractClientIdFromPath(pathname);
      const explicitClient = detail.clientId ?? null;

      let nextScope: "client" | "portfolio" = detail.scope ?? "client";
      let nextClientId: string | null = explicitClient ?? routeClientId;
      let nextPreset: AiPromptPresetId | undefined = detail.preset;
      let nextPortfolioPreset: AiPortfolioPresetId | undefined = detail.portfolioPreset;

      if (!detail.scope) {
        if (explicitClient) {
          nextScope = "client";
        } else if (routeClientId) {
          nextScope = "client";
        } else if (pathname.startsWith("/pauta")) {
          nextScope = "portfolio";
          nextPortfolioPreset = nextPortfolioPreset ?? "cartera_priorizacion";
        } else if (pathname.startsWith("/planner")) {
          nextScope = activeClients.length > 0 ? "client" : "portfolio";
          nextPreset = nextPreset ?? "creativos_contenido";
          nextClientId = nextClientId ?? selectedClientId ?? activeClients[0]?.id ?? null;
        } else {
          nextClientId = selectedClientId ?? activeClients[0]?.id ?? null;
          nextScope = nextClientId ? "client" : "portfolio";
        }
      }

      if (nextScope === "client") {
        const exists =
          nextClientId && activeClients.some((c) => c.id === nextClientId);
        nextClientId = exists ? nextClientId : activeClients[0]?.id ?? null;
        if (!nextClientId) nextScope = "portfolio";
      }

      setScope(nextScope);
      setSelectedClientId(nextClientId);
      setInitialPreset(nextPreset);
      setInitialPortfolioPreset(nextPortfolioPreset);
      setInitialWindowPreset(detail.windowPreset);
      setInitialExtraNotes(detail.extraNotes ?? "");
      setReportPeriod(detail.reportPeriod ?? null);
      setRequestNonce((n) => n + 1);
      setOpen(true);
    };

    const onCloseEvent = () => setOpen(false);
    window.addEventListener(AI_DRAWER_OPEN_EVENT, onOpen);
    window.addEventListener(AI_DRAWER_CLOSE_EVENT, onCloseEvent);
    return () => {
      window.removeEventListener(AI_DRAWER_OPEN_EVENT, onOpen);
      window.removeEventListener(AI_DRAWER_CLOSE_EVENT, onCloseEvent);
    };
  }, [activeClients, pathname, selectedClientId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const activeClient = useMemo(
    () =>
      activeClients.find((c) => c.id === selectedClientId) ??
      activeClients[0] ??
      null,
    [activeClients, selectedClientId],
  );

  const activeClientTasks = useMemo(
    () => (activeClient ? tasks.filter((t) => t.clientId === activeClient.id) : []),
    [tasks, activeClient],
  );

  return (
    <FluidDrawer
      open={open}
      onClose={() => setOpen(false)}
      ariaLabel="Centro IA"
      closeAriaLabel="Cerrar Centro IA"
      maxWidthClassName="sm:max-w-[44rem]"
      zIndexClassName="z-[95]"
      panelClassName="centro-ia-shell !p-0 border-l border-[var(--border-subtle)]"
    >
      <AiDrawerHeader
        hubTab={hubTab}
        onChangeHubTab={setHubTab}
        scope={scope}
        onChangeScope={(next) => {
          setScope(next);
          if (next === "client" && !selectedClientId && activeClients[0]) {
            setSelectedClientId(activeClients[0].id);
          }
        }}
        clients={activeClients}
        selectedClientId={activeClient?.id ?? null}
        onSelectClient={(id) => {
          setSelectedClientId(id);
          setInitialPreset(undefined);
          setInitialExtraNotes("");
          setReportPeriod(null);
          setRequestNonce((n) => n + 1);
        }}
        agencyName={activeFlavor.agencyName}
        onClose={() => setOpen(false)}
      />

      {hubTab === "agents" ? (
        <McpAgentsHubPanel flavorName={activeFlavor.agencyName} />
      ) : scope === "client" && activeClient ? (
        <AiClientStudioBody
          key={`${activeClient.id}:${requestNonce}`}
          client={activeClient}
          clientTasks={activeClientTasks}
          active={open}
          initialPreset={initialPreset}
          initialWindowPreset={initialWindowPreset}
          initialExtraNotes={initialExtraNotes}
          reportPeriod={reportPeriod}
        />
      ) : (
        <AiPortfolioStudioBody
          key={`portfolio:${requestNonce}`}
          agencyName={activeFlavor.agencyName}
          clients={activeClients}
          tasks={tasks}
          notesCountByClient={notesCountByClient}
          initialPortfolioPreset={initialPortfolioPreset}
          initialExtraNotes={initialExtraNotes}
        />
      )}
    </FluidDrawer>
  );
}
