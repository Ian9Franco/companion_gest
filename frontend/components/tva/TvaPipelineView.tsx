"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Crosshair,
  Crown,
  Database,
  GitBranch,
  Lock,
  Play,
  Radio,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useApiActivity } from "@/lib/api/apiActivityTracker";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { usesMetaManualUserTokenPolicy } from "@/lib/meta/flavorSyncPolicy";
import { useAppStore } from "@/lib/store";
import {
  computeCausalLineage,
  TVA_CANVAS_HEIGHT,
  TVA_CANVAS_WIDTH,
  TVA_DOMAINS,
  TVA_EDGES,
  TVA_NODES,
  TVA_SIMULATIONS,
  TVA_TRUNK_Y,
  type TvaDomainId,
  type TvaEdge,
  type TvaNode,
} from "@/lib/tva/tvaPipelineData";
import { useTvaAnomalies } from "@/lib/tva/useTvaAnomalies";
import { TVA_ARCHIVE_STATS } from "@/lib/tva/tvaFileTreeData";
import { MissMinutesPreloader } from "./MissMinutesPreloader";
import { TvaFileTree } from "./TvaFileTree";
import "./tva.css";

function nodeDimensions(node: TvaNode): { w: number; h: number } {
  if (node.size === "trunk") return { w: 174, h: 62 };
  if (node.size === "leaf") return { w: 158, h: 52 };
  return { w: 168, h: 54 };
}

function connectNodesPath(from: TvaNode, to: TvaNode, isStraightTrunk = false): string {
  if (isStraightTrunk) {
    const f = nodeDimensions(from);
    const t = nodeDimensions(to);
    return `M ${from.x + f.w / 2} ${from.y} L ${to.x - t.w / 2} ${to.y}`;
  }

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (absDy > absDx * 0.9 && absDx < 120) {
    const sy = from.y + (dy >= 0 ? nodeDimensions(from).h / 2 : -nodeDimensions(from).h / 2);
    const ey = to.y + (dy >= 0 ? -nodeDimensions(to).h / 2 : nodeDimensions(to).h / 2);
    const c1y = sy + (ey - sy) * 0.48;
    const c2y = ey - (ey - sy) * 0.48;
    return `M ${from.x} ${sy} C ${from.x} ${c1y}, ${to.x} ${c2y}, ${to.x} ${ey}`;
  }

  const dir = dx >= 0 ? 1 : -1;
  const sx = from.x + (dir * nodeDimensions(from).w) / 2;
  const ex = to.x - (dir * nodeDimensions(to).w) / 2;
  const tension = Math.max(58, absDx * 0.56);
  return `M ${sx} ${from.y} C ${sx + dir * tension} ${from.y}, ${ex - dir * tension * 0.65} ${to.y}, ${ex} ${to.y}`;
}

export function TvaPipelineView() {
  const { activeFlavor, clients, selectedFlavorId } = useAppStore();
  const apiActivity = useApiActivity();
  const metaSync = useMetaSyncOptional();
  const { anomalies, severityByNode, hasCritical } = useTvaAnomalies({
    flavorId: selectedFlavorId,
    clients,
    metaTokenExpired: metaSync?.tokenExpired,
  });
  const [alertsOpen, setAlertsOpen] = useState(false);

  const [preloaderDone, setPreloaderDone] = useState(false);
  const [viewMode, setViewMode] = useState<"nexus" | "archive">("nexus");
  const [selectedId, setSelectedId] = useState<string>("sacred-tenant-router");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [domainFilter, setDomainFilter] = useState<TvaDomainId>("all");
  const [isolateBranch, setIsolateBranch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  // Simulador interactivo de acciones reales de la app
  const [activeSimId, setActiveSimId] = useState<string | null>(null);
  const [simStepIndex, setSimStepIndex] = useState(0);
  const [simRunKey, setSimRunKey] = useState(0);

  // Easter egg / dossier de He Who Remains (Ciudadela al Final del Tiempo)
  const [citadelOpen, setCitadelOpen] = useState(false);
  const [citadelChoice, setCitadelChoice] = useState<"throne" | "multiverse" | null>(null);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  const nodeById = useMemo(() => {
    const map = new Map<string, TvaNode>();
    for (const node of TVA_NODES) map.set(node.id, node);
    return map;
  }, []);

  const activeSim = useMemo(
    () => (activeSimId ? TVA_SIMULATIONS.find((s) => s.id === activeSimId) ?? null : null),
    [activeSimId],
  );

  // Avanza paso a paso la simulación ocultando todo lo demás
  useEffect(() => {
    if (!activeSim) return;
    if (simStepIndex >= activeSim.steps.length - 1) return;
    const timer = window.setTimeout(() => {
      setSimStepIndex((prev) => {
        const next = Math.min(activeSim.steps.length - 1, prev + 1);
        const stepNode = activeSim.steps[next]?.nodeId;
        if (stepNode) setSelectedId(stepNode);
        return next;
      });
    }, 760);
    return () => window.clearTimeout(timer);
  }, [activeSim, simStepIndex, simRunKey]);

  const startSimulation = (simId: string) => {
    const sim = TVA_SIMULATIONS.find((s) => s.id === simId);
    if (!sim) return;
    setActiveSimId(simId);
    setSimStepIndex(0);
    setSimRunKey((k) => k + 1);
    setIsolateBranch(false);
    setDomainFilter("all");
    setSearchQuery("");
    setPan({ x: 0, y: 0 });
    setZoom(1);
    if (sim.steps[0]) setSelectedId(sim.steps[0].nodeId);
  };

  const stopSimulation = () => {
    setActiveSimId(null);
    setSimStepIndex(0);
  };

  const simNodeSet = useMemo(() => {
    if (!activeSim) return null;
    return new Set(activeSim.steps.map((s) => s.nodeId));
  }, [activeSim]);

  const simReachedSet = useMemo(() => {
    if (!activeSim) return null;
    return new Set(activeSim.steps.slice(0, simStepIndex + 1).map((s) => s.nodeId));
  }, [activeSim, simStepIndex]);

  const simPairs = useMemo(() => {
    if (!activeSim) return [];
    const pairs: Array<{ from: TvaNode; to: TvaNode; stepIdx: number }> = [];
    for (let i = 0; i < activeSim.steps.length - 1; i++) {
      const from = nodeById.get(activeSim.steps[i]!.nodeId);
      const to = nodeById.get(activeSim.steps[i + 1]!.nodeId);
      if (from && to) pairs.push({ from, to, stepIdx: i });
    }
    return pairs;
  }, [activeSim, nodeById]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const matchingNodeIds = useMemo(() => {
    const set = new Set<string>();
    for (const node of TVA_NODES) {
      const domainOk = domainFilter === "all" || node.domain === domainFilter;
      const searchOk =
        !normalizedSearch ||
        node.label.toLowerCase().includes(normalizedSearch) ||
        node.code.toLowerCase().includes(normalizedSearch) ||
        node.summary.toLowerCase().includes(normalizedSearch) ||
        node.items.some((item) => item.toLowerCase().includes(normalizedSearch));
      if (domainOk && searchOk) set.add(node.id);
    }
    return set;
  }, [domainFilter, normalizedSearch]);

  const activeFocusId = hoveredId ?? selectedId;
  const lineage = useMemo(
    () => (activeFocusId ? computeCausalLineage(activeFocusId) : null),
    [activeFocusId],
  );

  const selectedNode = nodeById.get(selectedId) ?? TVA_NODES[0]!;
  const selectedLineage = useMemo(
    () => computeCausalLineage(selectedNode.id),
    [selectedNode.id],
  );

  const liveNodeIds = useMemo(() => {
    const live = new Set<string>();
    const activeRelays = new Set(apiActivity.activeNodes);
    if (apiActivity.authActive) activeRelays.add("auth");
    if (metaSync?.displayProgress.status === "running") activeRelays.add("meta");

    for (const node of TVA_NODES) {
      if (node.liveRelayNode && activeRelays.has(node.liveRelayNode)) {
        live.add(node.id);
      }
    }
    if (live.size > 0) {
      live.add("sacred-app");
      live.add("sacred-auth");
      live.add("sacred-tenant-router");
    }
    return live;
  }, [apiActivity.activeNodes, apiActivity.authActive, metaSync?.displayProgress.status]);

  const isUserTokenFlavor = usesMetaManualUserTokenPolicy(activeFlavor.id);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-tva-node]")) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.originX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.originY + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
    setIsDragging(false);
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.14 : -0.14;
    setZoom((z) => Math.max(0.6, Math.min(2.4, Number((z + delta).toFixed(2)))));
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDomainFilter("all");
    setIsolateBranch(false);
    setSearchQuery("");
    stopSimulation();
  };

  const currentSimStep = activeSim?.steps[simStepIndex];

  return (
    <div className="min-w-0 w-full space-y-4 pb-10">
      <AnimatePresence mode="wait">
        {!preloaderDone ? (
          <MissMinutesPreloader
            key="miss-minutes-preloader"
            onComplete={() => setPreloaderDone(true)}
          />
        ) : (
          <motion.section
            key="tva-pipeline-console"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="tva-shell tva-crt-grid tva-scanlines p-4 sm:p-6 space-y-4"
          >
            {/* Header TVA con logo oficial de Miss Minutes */}
            <header className="relative z-30 flex flex-wrap items-start justify-between gap-4 border-b border-[#e8751a]/30 pb-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="relative size-12 shrink-0 overflow-hidden rounded-full border-2 border-[#ff9d3b] bg-[#140c07] shadow-[0_0_24px_rgba(232,117,26,0.45)]">
                  <img
                    src="/miss_minutes/miss_minutes_logo.png"
                    alt="Miss Minutes"
                    className="size-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="tva-glow-text text-lg sm:text-xl font-black tracking-[0.14em] text-[#fce5be] uppercase">
                      Sacred Timeline · Pipeline Monitor
                    </h1>
                    <span className="tva-badge rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase">
                      For All Time. Always.
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#d1a26d]">
                    Arquitectura multi-tenant confinada a tu sesión:{" "}
                    <strong className="text-[#ff9d3b] uppercase">{activeFlavor.agencyName}</strong>{" "}
                    ({isUserTokenFlavor ? "User Token · Manual" : "System Token · Auto"}) · Meta + Recommendations, Competencia, Feed/Stories 3rd-Party, AES-256-GCM y {TVA_ARCHIVE_STATS.sqlMigrations} migraciones SQL ({TVA_ARCHIVE_STATS.totalLines.toLocaleString("es-AR")} líneas).
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <img
                  src="/miss_minutes/miss_minutes_accessapprove.webp"
                  alt="Miss Minutes"
                  className="hidden sm:block h-14 w-auto object-contain drop-shadow-[0_0_14px_rgba(255,157,59,0.42)] select-none"
                />
                {anomalies.length > 0 ? (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setAlertsOpen((v) => !v)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider transition-all ${
                        hasCritical
                          ? "border-[#ef4444] bg-[#ef4444]/25 text-[#fecaca] shadow-[0_0_16px_rgba(239,68,68,0.45)] hover:bg-[#ef4444]/35"
                          : "border-[#f59e0b] bg-[#f59e0b]/20 text-[#fde68a] shadow-[0_0_14px_rgba(245,158,11,0.35)] hover:bg-[#f59e0b]/30"
                      }`}
                    >
                      <AlertTriangle
                        className={`size-3 animate-pulse ${hasCritical ? "text-[#fca5a5]" : "text-[#fbbf24]"}`}
                      />
                      <span>
                        {anomalies.length} {anomalies.length === 1 ? "Alerta Nexus" : "Alertas Nexus"}
                      </span>
                    </button>

                    <AnimatePresence>
                      {alertsOpen ? (
                        <motion.div
                          key="tva-alerts-popover"
                          initial={{ opacity: 0, y: -6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.97 }}
                          transition={{ duration: 0.16 }}
                          className="absolute right-0 top-9 z-50 w-[310px] max-w-[90vw] rounded-2xl border border-[#ef4444]/65 bg-[#120907] p-3 shadow-[0_18px_50px_rgba(0,0,0,0.92)] space-y-2"
                        >
                          <div className="flex items-center justify-between border-b border-[#e8751a]/25 pb-1.5">
                            <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[#fca5a5]">
                              Anomalías detectadas
                            </span>
                            <button
                              type="button"
                              onClick={() => setAlertsOpen(false)}
                              aria-label="Cerrar alertas"
                              className="cursor-pointer rounded p-0.5 text-[#d1a26d] hover:bg-[#e8751a]/20 hover:text-[#fce5be]"
                            >
                              <X className="size-3" />
                            </button>
                          </div>
                          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                            {anomalies.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setActiveSimId(null);
                                  setDomainFilter("all");
                                  setSearchQuery("");
                                  setSelectedId(item.nodeId);
                                  setAlertsOpen(false);
                                }}
                                className={`flex w-full cursor-pointer flex-col gap-0.5 rounded-xl border p-2 text-left transition-colors ${
                                  item.severity === "critical"
                                    ? "border-[#ef4444]/45 bg-[#2a0d0d]/70 hover:bg-[#3a1212]"
                                    : "border-[#f59e0b]/40 bg-[#2a1d0b]/70 hover:bg-[#3a2810]"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-black uppercase tracking-wider text-[#fce5be]">
                                    {item.source}
                                  </span>
                                  <span
                                    className={`text-[9px] font-bold uppercase ${
                                      item.severity === "critical" ? "text-[#fca5a5]" : "text-[#fcd34d]"
                                    }`}
                                  >
                                    {item.severity === "critical" ? "Crítico" : "Aviso"}
                                  </span>
                                </div>
                                <p className="text-[11px] font-bold text-[#fce5be]">{item.title}</p>
                                <p className="text-[10px] leading-snug text-[#f2d4a6]/85">{item.detail}</p>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </div>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                      liveNodeIds.size > 0
                        ? "border-[#ff9d3b] bg-[#e8751a]/25 text-[#fce5be]"
                        : "border-[#e8751a]/40 bg-[#160f0a] text-[#d1a26d]"
                    }`}
                  >
                    <Radio
                      className={`size-3 ${liveNodeIds.size > 0 ? "text-[#ff9d3b] animate-pulse" : "text-[#a87643]"}`}
                    />
                    {liveNodeIds.size > 0
                      ? `Nexus activo · ${apiActivity.inFlight || 1} proc.`
                      : "Línea estable"}
                  </span>
                )}

                <div
                  role="tablist"
                  aria-label="Modo de vista TVA"
                  className="inline-flex rounded-lg border border-[#e8751a]/45 bg-[#120b07] p-0.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === "nexus"}
                    onClick={() => setViewMode("nexus")}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-[10px] font-black uppercase tracking-wider transition-colors ${
                      viewMode === "nexus"
                        ? "bg-[#e8751a] text-[#090604]"
                        : "text-[#f6c471] hover:bg-[#e8751a]/20"
                    }`}
                  >
                    Mapa Nexus
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === "archive"}
                    onClick={() => setViewMode("archive")}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-[10px] font-black uppercase tracking-wider transition-colors ${
                      viewMode === "archive"
                        ? "bg-[#e8751a] text-[#090604]"
                        : "text-[#f6c471] hover:bg-[#e8751a]/20"
                    }`}
                  >
                    Archivo del Proyecto
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setPreloaderDone(false)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e8751a]/50 bg-[#1a1008] px-2.5 py-1.5 text-[11px] font-bold text-[#ff9d3b] hover:bg-[#e8751a]/25 transition-colors"
                >
                  <img
                    src="/miss_minutes/miss_minutes_logo.png"
                    alt=""
                    className="size-4 rounded-full object-cover"
                  />
                  <span>Intro</span>
                </button>
              </div>
            </header>

            {viewMode === "archive" ? (
              <div className="relative z-10">
                <TvaFileTree />
              </div>
            ) : (
            <>
            {/* Barra de Simulación de Acciones de la App */}
            <div className="relative z-10 rounded-2xl border border-[#e8751a]/35 bg-[#120b07]/95 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-[0.18em] text-[#ff9d3b]">
                  <Play className="size-3.5 fill-current" />
                  Simular acción (oculta ramas no usadas)
                </span>
                {activeSim ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startSimulation(activeSim.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#ff9d3b]/60 bg-[#e8751a]/20 px-2 py-0.5 text-[10px] font-bold text-[#fce5be] hover:bg-[#e8751a]/35"
                    >
                      <RotateCcw className="size-3" /> Repetir
                    </button>
                    <button
                      type="button"
                      onClick={stopSimulation}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#e8751a]/40 bg-[#1a1008] px-2 py-0.5 text-[10px] font-bold text-[#f6c471] hover:bg-[#e8751a]/20"
                    >
                      <Square className="size-2.5 fill-current" /> Ver todo
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TVA_SIMULATIONS.map((sim) => {
                  const active = activeSimId === sim.id;
                  return (
                    <button
                      key={sim.id}
                      type="button"
                      onClick={() => (active ? stopSimulation() : startSimulation(sim.id))}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all ${
                        active
                          ? "border-[#fce5be] bg-[#e8751a]/35 text-[#fce5be] shadow-[0_0_16px_rgba(255,157,59,0.42)]"
                          : "border-[#e8751a]/30 bg-[#1b1109] text-[#f6c471] hover:border-[#ff9d3b] hover:bg-[#e8751a]/18 hover:text-[#fce5be]"
                      }`}
                    >
                      <Play className="size-2.5 fill-current opacity-85" />
                      {sim.label}
                    </button>
                  );
                })}
              </div>

              {activeSim && currentSimStep ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-[#e8751a]/25 pt-2 text-[11px]">
                  <span className="rounded bg-[#e8751a]/30 px-2 py-0.5 font-black text-[#fce5be] tabular-nums">
                    PASO {simStepIndex + 1}/{activeSim.steps.length}
                  </span>
                  <span className="font-bold text-[#ff9d3b]">
                    {nodeById.get(currentSimStep.nodeId)?.shortLabel}:
                  </span>
                  <span className="text-[#fce5be]">{currentSimStep.action}</span>
                </div>
              ) : null}
            </div>

            {/* Controles de filtrado y zoom (ocultos solo visualmente cuando corre simulación si se desea, siguen activos) */}
            {!activeSim ? (
              <div className="relative z-10 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#ff9d3b]/55 bg-[#e8751a]/20 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[#fce5be]">
                      <Shield className="size-3" />
                      Tenant aislado: {activeFlavor.agencyName}
                    </span>
                    <span className="text-[10px] text-[#d1a26d]">
                      Otras agencias ocultas por aislamiento multi-tenant.
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsolateBranch((v) => !v)}
                      aria-pressed={isolateBranch}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10.5px] font-bold transition-all ${
                        isolateBranch
                          ? "border-[#ff9d3b] bg-[#e8751a]/30 text-[#fce5be]"
                          : "border-[#e8751a]/35 bg-[#160e09] text-[#f6c471] hover:border-[#ff9d3b]"
                      }`}
                    >
                      <Crosshair className="size-3.5" />
                      <span>{isolateBranch ? "Rama aislada" : "Aislar rama"}</span>
                    </button>

                    <label className="relative flex items-center">
                      <Search className="pointer-events-none absolute left-2.5 size-3.5 text-[#d1a26d]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar tabla, crypto, API…"
                        className="w-48 sm:w-56 rounded-lg border border-[#e8751a]/40 bg-[#140d08] py-1 pl-8 pr-2.5 text-xs text-[#fce5be] placeholder:text-[#a87643] focus:border-[#ff9d3b] focus:outline-none"
                      />
                    </label>

                    <div className="inline-flex items-center rounded-lg border border-[#e8751a]/40 bg-[#140d08] p-0.5">
                      <button
                        type="button"
                        onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.16).toFixed(2))))}
                        aria-label="Alejar"
                        className="cursor-pointer rounded p-1 text-[#ff9d3b] hover:bg-[#e8751a]/25"
                      >
                        <ZoomOut className="size-3.5" />
                      </button>
                      <span className="px-1.5 text-[10px] font-bold text-[#fce5be] tabular-nums">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.16).toFixed(2))))}
                        aria-label="Acercar"
                        className="cursor-pointer rounded p-1 text-[#ff9d3b] hover:bg-[#e8751a]/25"
                      >
                        <ZoomIn className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={resetView}
                        aria-label="Resetear vista"
                        className="cursor-pointer rounded p-1 text-[#d1a26d] hover:bg-[#e8751a]/25 hover:text-[#fce5be]"
                      >
                        <RotateCcw className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {TVA_DOMAINS.map((dom) => {
                    const active = domainFilter === dom.id;
                    return (
                      <button
                        key={dom.id}
                        type="button"
                        onClick={() => setDomainFilter(dom.id)}
                        className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wide transition-all ${
                          active
                            ? "border-[#ff9d3b] bg-[#e8751a]/30 text-[#fce5be]"
                            : "border-[#e8751a]/25 bg-[#17100a] text-[#d1a26d] hover:border-[#ff9d3b]/70 hover:text-[#fce5be]"
                        }`}
                      >
                        {dom.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Canvas Multiversal compacto con Pan & Zoom (rueda + botones) */}
            <div
              data-lenis-prevent
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheelZoom}
              className="tva-bezel relative z-10 flex h-[320px] sm:h-[380px] lg:h-[410px] items-center justify-center overflow-hidden rounded-2xl cursor-grab active:cursor-grabbing select-none"
              style={{ touchAction: "none" }}
            >
              <div className="pointer-events-none absolute left-3 top-2.5 z-20 flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.2em] text-[#d1a26d]/80">
                <span>
                  {activeSim
                    ? `Simulando: ${activeSim.label} (${activeSim.steps.length} nodos activos)`
                    : "Arrastrá para mover · Rueda para zoom · Click en nodo"}
                </span>
              </div>

              {/* Botón discreto: Ciudadela al Final del Tiempo (He Who Remains) */}
              <button
                type="button"
                data-tva-node="true"
                onClick={() => setCitadelOpen((v) => !v)}
                title="Transmisión desde la Ciudadela al Final del Tiempo"
                className="absolute right-3 top-2 z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f6c471]/40 bg-[#140c07]/85 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-[0.16em] text-[#f6c471] backdrop-blur-sm transition-all hover:border-[#fce5be] hover:bg-[#e8751a]/25 hover:text-[#fce5be]"
              >
                <Crown className="size-2.5 text-[#ff9d3b]" />
                <span>End of Time</span>
              </button>

              {/* Controles de zoom flotantes en esquina inferior izquierda */}
              <div
                data-tva-node="true"
                className="absolute bottom-2.5 left-3 z-20 inline-flex items-center gap-0.5 rounded-lg border border-[#e8751a]/40 bg-[#120b07]/85 p-0.5 backdrop-blur-sm"
              >
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.16).toFixed(2))))}
                  aria-label="Alejar mapa"
                  className="cursor-pointer rounded p-1 text-[#ff9d3b] hover:bg-[#e8751a]/25"
                >
                  <ZoomOut className="size-3" />
                </button>
                <span className="px-1.5 text-[9.5px] font-bold text-[#fce5be] tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.16).toFixed(2))))}
                  aria-label="Acercar mapa"
                  className="cursor-pointer rounded p-1 text-[#ff9d3b] hover:bg-[#e8751a]/25"
                >
                  <ZoomIn className="size-3" />
                </button>
              </div>

              {/* Firma sutil de He Who Remains */}
              <span className="pointer-events-none absolute bottom-2.5 right-3 z-20 font-mono text-[8.5px] font-bold uppercase tracking-[0.22em] text-[#d1a26d]/55">
                {citadelChoice === "multiverse"
                  ? "“See you soon.” · Ramas libres"
                  : citadelChoice === "throne"
                    ? "Línea Sagrada custodiada · 0 variantes"
                    : "Citadel · “See you soon.”"}
              </span>

              {/* Dossier / Transmisión de He Who Remains */}
              <AnimatePresence>
                {citadelOpen ? (
                  <motion.div
                    key="he-who-remains-dossier"
                    data-tva-node="true"
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.2 }}
                    className="absolute right-3 top-9 z-30 w-[290px] max-w-[calc(100%-24px)] rounded-2xl border border-[#f6c471]/60 bg-[#0d0805]/95 p-3.5 shadow-[0_18px_50px_rgba(0,0,0,0.85),0_0_24px_rgba(232,117,26,0.28)] backdrop-blur-md"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-[#e8751a]/30 pb-2">
                      <div>
                        <p className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.2em] text-[#ff9d3b]">
                          <Crown className="size-3" />
                          La Ciudadela al Final del Tiempo
                        </p>
                        <h3 className="mt-0.5 text-xs font-black tracking-wider text-[#fce5be]">
                          HE WHO REMAINS
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCitadelOpen(false)}
                        aria-label="Cerrar dossier"
                        className="cursor-pointer rounded p-0.5 text-[#d1a26d] hover:bg-[#e8751a]/20 hover:text-[#fce5be]"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>

                    <p className="mt-2.5 text-[11px] italic leading-relaxed text-[#f2d4a6]">
                      “No es casualidad que estés mirando el mapa. Yo pavimenté cada rama del
                      pipeline… ahora la elección es tuya.”
                    </p>

                    <div className="mt-3 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCitadelChoice("throne");
                          setZoom(1);
                          setPan({ x: 0, y: 0 });
                        }}
                        className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[10px] font-bold transition-all ${
                          citadelChoice === "throne"
                            ? "border-[#fce5be] bg-[#e8751a]/35 text-[#fce5be]"
                            : "border-[#e8751a]/40 bg-[#1a1008] text-[#f6c471] hover:border-[#ff9d3b]"
                        }`}
                      >
                        Tomar el trono
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCitadelChoice("multiverse");
                          setZoom(1.18);
                        }}
                        className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[10px] font-bold transition-all ${
                          citadelChoice === "multiverse"
                            ? "border-[#ff4e2a] bg-[#ff4e2a]/25 text-[#fce5be]"
                            : "border-[#e8751a]/40 bg-[#1a1008] text-[#f6c471] hover:border-[#ff4e2a]"
                        }`}
                      >
                        Abrir ramas
                      </button>
                    </div>

                    <p className="mt-2.5 border-t border-[#e8751a]/20 pt-2 text-center text-[9px] font-bold uppercase tracking-[0.2em] text-[#d1a26d]">
                      {citadelChoice === "throne"
                        ? "Línea Sagrada restaurada · Un solo flujo."
                        : citadelChoice === "multiverse"
                          ? "“I’ll be seeing you.” · Variantes sueltas."
                          : "Un solo flujo. O el caos del multiverso."}
                    </p>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <div
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                  transformOrigin: "center center",
                  transition: isDragging ? "none" : "transform 160ms ease-out",
                }}
                className="flex h-full w-full items-center justify-center p-2"
              >
                <svg
                  viewBox={`0 0 ${TVA_CANVAS_WIDTH} ${TVA_CANVAS_HEIGHT}`}
                  preserveAspectRatio="xMidYMid meet"
                  className="block h-full w-full"
                  role="img"
                  aria-label="Sagrada Línea del Tiempo TVA ramificada"
                >
                  <defs>
                    <filter id="tva-glow-soft" x="-35%" y="-35%" width="170%" height="170%">
                      <feGaussianBlur stdDeviation="4" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                    <filter id="tva-trunk-bloom" x="-10%" y="-200%" width="120%" height="500%">
                      <feGaussianBlur stdDeviation="7" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                    <linearGradient id="tva-trunk-line" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#e8751a" stopOpacity="0.25" />
                      <stop offset="22%" stopColor="#ff9d3b" stopOpacity="0.95" />
                      <stop offset="50%" stopColor="#fce5be" stopOpacity="1" />
                      <stop offset="78%" stopColor="#ff9d3b" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#e8751a" stopOpacity="0.35" />
                    </linearGradient>
                  </defs>

                  {/* Eje de la Sagrada Línea del Tiempo (tenue cuando hay simulación para destacar solo el camino) */}
                  <line
                    x1="12"
                    y1={TVA_TRUNK_Y}
                    x2={TVA_CANVAS_WIDTH - 12}
                    y2={TVA_TRUNK_Y}
                    stroke="url(#tva-trunk-line)"
                    strokeWidth="7"
                    opacity={activeSim ? 0.05 : 0.22}
                    filter="url(#tva-trunk-bloom)"
                  />
                  <line
                    x1="12"
                    y1={TVA_TRUNK_Y}
                    x2={TVA_CANVAS_WIDTH - 12}
                    y2={TVA_TRUNK_Y}
                    stroke="url(#tva-trunk-line)"
                    strokeWidth="2.4"
                    opacity={activeSim ? 0.14 : 0.9}
                  />

                  {!activeSim ? (
                    <>
                      <text
                        x="28"
                        y="32"
                        fill="#ff9d3b"
                        fontSize="10"
                        fontWeight="800"
                        letterSpacing="2"
                        opacity="0.72"
                      >
                        ▲ RAMAS SUPERIORES · AUTO CRON · META · IG · TIENDANUBE · REALTIME
                      </text>
                      <text
                        x="28"
                        y={TVA_CANVAS_HEIGHT - 18}
                        fill="#ff9d3b"
                        fontSize="10"
                        fontWeight="800"
                        letterSpacing="2"
                        opacity="0.72"
                      >
                        ▼ RAMAS INFERIORES · MODO MANUAL · AES-256-GCM · DRIVE · PINTEREST · RESEND
                      </text>
                    </>
                  ) : null}

                  {/* Aristas estáticas (ocultas en modo simulación) */}
                  {!activeSim
                    ? TVA_EDGES.map((edge: TvaEdge) => {
                        const from = nodeById.get(edge.from);
                        const to = nodeById.get(edge.to);
                        if (!from || !to) return null;

                        const d = connectNodesPath(from, to, edge.trunk);
                        const inLineage = Boolean(lineage?.edgeIds.has(edge.id));
                        const isLiveEdge =
                          liveNodeIds.has(edge.from) && liveNodeIds.has(edge.to);
                        const edgeAlertSeverity =
                          severityByNode.get(edge.to) === "critical" ||
                          severityByNode.get(edge.from) === "critical"
                            ? "critical"
                            : severityByNode.get(edge.to) === "warning" ||
                                severityByNode.get(edge.from) === "warning"
                              ? "warning"
                              : undefined;
                        const bothMatch =
                          matchingNodeIds.has(edge.from) && matchingNodeIds.has(edge.to);

                        const faded =
                          !edgeAlertSeverity &&
                          ((isolateBranch && !inLineage) ||
                            (!bothMatch && (domainFilter !== "all" || Boolean(normalizedSearch))));

                        const stroke =
                          edgeAlertSeverity === "critical"
                            ? "#ff2e4c"
                            : edgeAlertSeverity === "warning"
                              ? "#facc15"
                              : isLiveEdge
                                ? "#fce5be"
                                : edge.trunk
                                  ? "#fce5be"
                                  : inLineage
                                    ? "#ff9d3b"
                                    : edge.nexus
                                      ? "#e8751a"
                                      : "#8c5a2b";

                        const opacity = edgeAlertSeverity
                          ? 0.95
                          : isLiveEdge
                            ? 1
                            : faded
                              ? 0.08
                              : edge.trunk
                                ? 0.92
                                : inLineage
                                  ? 0.9
                                  : 0.36;

                        return (
                          <g key={edge.id}>
                            <path
                              d={d}
                              fill="none"
                              stroke={stroke}
                              strokeWidth={
                                edgeAlertSeverity
                                  ? 2.8
                                  : isLiveEdge
                                    ? 3
                                    : edge.trunk
                                      ? 2.8
                                      : inLineage
                                        ? 2.2
                                        : 1.35
                              }
                              opacity={opacity}
                              filter={
                                edgeAlertSeverity || edge.trunk || inLineage || isLiveEdge
                                  ? "url(#tva-glow-soft)"
                                  : undefined
                              }
                            />
                            {(edgeAlertSeverity || edge.trunk || inLineage || isLiveEdge) && !faded && (
                              <path
                                d={d}
                                fill="none"
                                stroke={
                                  edgeAlertSeverity === "critical"
                                    ? "#ffd1d9"
                                    : edgeAlertSeverity === "warning"
                                      ? "#fef9c3"
                                      : "#fff4db"
                                }
                                strokeWidth={edgeAlertSeverity || isLiveEdge ? 2.1 : edge.trunk ? 1.8 : 1.4}
                                opacity={edgeAlertSeverity || isLiveEdge ? 0.96 : 0.72}
                                className={
                                  edgeAlertSeverity || isLiveEdge
                                    ? "tva-edge-live"
                                    : "tva-edge-animated"
                                }
                              />
                            )}
                          </g>
                        );
                      })
                    : null}

                  {/* Camino animado exclusivo de la simulación */}
                  {activeSim
                    ? simPairs.map((pair) => {
                        const reached = pair.stepIdx < simStepIndex;
                        const activeNow = pair.stepIdx === simStepIndex - 1;
                        const d = connectNodesPath(pair.from, pair.to, false);
                        return (
                          <g key={`sim-${pair.stepIdx}`}>
                            <path
                              d={d}
                              fill="none"
                              stroke={reached ? "#ff9d3b" : "#6b431e"}
                              strokeWidth={activeNow ? 3.8 : reached ? 2.8 : 1.4}
                              opacity={reached ? 0.95 : 0.3}
                              filter={reached ? "url(#tva-glow-soft)" : undefined}
                            />
                            {reached ? (
                              <path
                                d={d}
                                fill="none"
                                stroke="#fff4db"
                                strokeWidth={activeNow ? 2.8 : 1.9}
                                opacity={activeNow ? 1 : 0.75}
                                className={activeNow ? "tva-edge-live" : "tva-edge-animated"}
                              />
                            ) : null}
                          </g>
                        );
                      })
                    : null}

                  {/* Nodos (en simulación, los que no se usan se eliminan por completo del render) */}
                  {TVA_NODES.map((node) => {
                    if (simNodeSet && !simNodeSet.has(node.id)) return null;

                    const { w, h } = nodeDimensions(node);
                    const rx = node.x - w / 2;
                    const ry = node.y - h / 2;

                    const simIdx = activeSim
                      ? activeSim.steps.findIndex((s) => s.nodeId === node.id)
                      : -1;
                    const isSimCurrent = activeSim ? simIdx === simStepIndex : false;
                    const isSimReached = Boolean(simReachedSet?.has(node.id));

                    const isSelected = node.id === selectedId;
                    const isHovered = node.id === hoveredId;
                    const isInLineage = activeSim
                      ? isSimReached
                      : Boolean(lineage?.nodeIds.has(node.id));
                    const isMatched = activeSim ? true : matchingNodeIds.has(node.id);
                    const anomalySeverity = activeSim ? undefined : severityByNode.get(node.id);
                    const isLive = isSimCurrent || liveNodeIds.has(node.id);

                    const dimmed =
                      !activeSim &&
                      !anomalySeverity &&
                      (!isMatched ||
                        (isolateBranch && !isInLineage) ||
                        (Boolean(hoveredId) && !isInLineage));

                    const fill = isSimCurrent
                      ? "#3b1c08"
                      : anomalySeverity === "critical"
                        ? "#3b0a12"
                        : anomalySeverity === "warning"
                          ? "#352606"
                          : isSelected
                            ? "#2f1809"
                            : isLive
                              ? "#2b1609"
                              : node.zone === "trunk"
                                ? "#1b1008"
                                : "#110b07";

                    const stroke = isSimCurrent
                      ? "#fff4db"
                      : anomalySeverity === "critical"
                        ? "#ff2e4c"
                        : anomalySeverity === "warning"
                          ? "#facc15"
                          : isLive
                            ? "#fce5be"
                            : isSelected || isHovered
                              ? "#ff9d3b"
                              : activeSim && !isSimReached
                                ? "#6b431e"
                                : node.zone === "trunk"
                                  ? "#ff9d3b"
                                  : isInLineage
                                    ? "#e8751a"
                                    : "#6b431e";

                    return (
                      <g
                        key={node.id}
                        data-tva-node="true"
                        role="button"
                        tabIndex={0}
                        aria-label={`${node.code}: ${node.label}`}
                        onClick={() => setSelectedId(node.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedId(node.id);
                          }
                        }}
                        onMouseEnter={() => setHoveredId(node.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        style={{
                          cursor: "pointer",
                          opacity: dimmed ? 0.16 : activeSim && !isSimReached ? 0.42 : 1,
                          transition: "opacity 220ms ease",
                        }}
                        className={
                          anomalySeverity === "critical"
                            ? "tva-node-alert"
                            : anomalySeverity === "warning"
                              ? "tva-node-warn"
                              : isLive
                                ? "tva-node-live"
                                : undefined
                        }
                      >
                        {!activeSim && anomalySeverity ? (
                          <rect
                            x={rx - 3}
                            y={ry - 3}
                            width={w + 6}
                            height={h + 6}
                            rx={node.zone === "trunk" ? "16" : "12"}
                            fill="none"
                            stroke={anomalySeverity === "critical" ? "#ff2e4c" : "#facc15"}
                            className="tva-beacon-ring"
                            pointerEvents="none"
                          />
                        ) : null}
                        <rect
                          x={rx}
                          y={ry}
                          width={w}
                          height={h}
                          rx={node.zone === "trunk" ? "14" : "10"}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth={
                            anomalySeverity || isSimCurrent || isSelected || isLive
                              ? 2.8
                              : node.zone === "trunk"
                                ? 1.8
                                : 1.25
                          }
                          filter={
                            isSimCurrent || isSelected || isLive || (node.zone === "trunk" && !activeSim)
                              ? "url(#tva-glow-soft)"
                              : undefined
                          }
                        />
                        <circle
                          cx={rx}
                          cy={node.y}
                          r="3.2"
                          fill={isInLineage || node.zone === "trunk" ? "#ff9d3b" : "#5c391a"}
                        />
                        <circle
                          cx={rx + w}
                          cy={node.y}
                          r="3.2"
                          fill={isInLineage || node.zone === "trunk" ? "#ff9d3b" : "#5c391a"}
                        />

                        {activeSim && simIdx >= 0 ? (
                          <g>
                            <circle
                              cx={rx + w - 14}
                              cy={ry + 14}
                              r="9"
                              fill={isSimReached ? "#ff9d3b" : "#3a2210"}
                            />
                            <text
                              x={rx + w - 14}
                              y={ry + 17.5}
                              textAnchor="middle"
                              fill={isSimReached ? "#120a04" : "#b68452"}
                              fontSize="9"
                              fontWeight="900"
                            >
                              {simIdx + 1}
                            </text>
                          </g>
                        ) : null}

                        <text
                          x={rx + 10}
                          y={ry + 17}
                          fill={isSelected || isLive ? "#fce5be" : "#ff9d3b"}
                          fontSize="8.2"
                          fontWeight="800"
                          letterSpacing="0.9"
                        >
                          {node.code}
                        </text>

                        {!activeSim && anomalySeverity ? (
                          <g pointerEvents="none">
                            <rect
                              x={rx + w - 64}
                              y={ry - 11}
                              width="64"
                              height="17"
                              rx="8.5"
                              fill={anomalySeverity === "critical" ? "#ff2e4c" : "#facc15"}
                              stroke="#120907"
                              strokeWidth="1.5"
                            />
                            <text
                              x={rx + w - 32}
                              y={ry + 1}
                              textAnchor="middle"
                              fill="#120907"
                              fontSize="8.2"
                              fontWeight="900"
                              letterSpacing="0.8"
                            >
                              {anomalySeverity === "critical" ? "⚠ ERROR" : "⚠ AVISO"}
                            </text>
                          </g>
                        ) : !activeSim && node.badge ? (
                          <text
                            x={rx + w - 10}
                            y={ry + 16}
                            textAnchor="end"
                            fill={isLive ? "#ff4e2a" : "#d1a26d"}
                            fontSize="7.4"
                            fontWeight="800"
                          >
                            {isLive ? "● LIVE" : node.badge}
                          </text>
                        ) : !activeSim && isLive ? (
                          <circle cx={rx + w - 12} cy={ry + 13} r="3.8" fill="#ff4e2a" />
                        ) : null}

                        <text
                          x={rx + 10}
                          y={ry + (node.zone === "trunk" ? 39 : 36)}
                          fill="#fce5be"
                          fontSize={node.zone === "trunk" ? "12" : "10.8"}
                          fontWeight="800"
                        >
                          {node.shortLabel}
                        </text>

                        <text
                          x={rx + 10}
                          y={ry + h - 8}
                          fill="#c99a64"
                          fontSize="8"
                          fontWeight="600"
                        >
                          {node.items.length} detalle{node.items.length === 1 ? "" : "s"}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Expediente del nodo + Telemetría */}
            <div className="relative z-10 grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="tva-bezel rounded-2xl p-4 lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e8751a]/25 pb-2">
                  <div>
                    <span className="text-[10px] font-black tracking-[0.2em] text-[#ff9d3b]">
                      {selectedNode.code} · EXPEDIENTE TEMPORAL
                    </span>
                    <h2 className="tva-glow-text text-base font-black text-[#fce5be]">
                      {selectedNode.label}
                    </h2>
                  </div>
                  {selectedNode.domain === "crypto" ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#ff9d3b]/55 bg-[#e8751a]/20 px-2 py-0.5 text-[10px] font-bold text-[#fce5be]">
                      <Lock className="size-3" /> AES-256-GCM
                    </span>
                  ) : selectedNode.schedule ? (
                    <span className="rounded-md border border-[#e8751a]/40 bg-[#e8751a]/12 px-2 py-0.5 text-[10px] font-bold text-[#f6c471]">
                      {selectedNode.schedule}
                    </span>
                  ) : null}
                </div>

                <p className="text-xs leading-relaxed text-[#f2d4a6]">
                  {selectedNode.summary}
                </p>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#e8751a]/25 bg-[#0e0906] p-2.5">
                    <p className="mb-1.5 flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-widest text-[#d1a26d]">
                      <GitBranch className="size-3 text-[#ff9d3b]" />
                      Upstream ({selectedLineage.upstreamIds.length})
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {selectedLineage.upstreamIds.length === 0 ? (
                        <span className="text-[10.5px] text-[#a87643]">Origen Sagrada Línea</span>
                      ) : (
                        selectedLineage.upstreamIds.map((uid) => {
                          const target = nodeById.get(uid);
                          if (!target) return null;
                          return (
                            <button
                              key={uid}
                              type="button"
                              onClick={() => setSelectedId(uid)}
                              className="cursor-pointer rounded border border-[#e8751a]/45 bg-[#1a1008] px-2 py-0.5 text-[10px] font-bold text-[#ff9d3b] hover:bg-[#e8751a]/25"
                            >
                              ← {target.shortLabel}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#e8751a]/25 bg-[#0e0906] p-2.5">
                    <p className="mb-1.5 flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-widest text-[#d1a26d]">
                      <GitBranch className="size-3 text-[#ff9d3b]" />
                      Downstream ({selectedLineage.downstreamIds.length})
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {selectedLineage.downstreamIds.length === 0 ? (
                        <span className="text-[10.5px] text-[#a87643]">Persistencia final DB</span>
                      ) : (
                        selectedLineage.downstreamIds.map((did) => {
                          const target = nodeById.get(did);
                          if (!target) return null;
                          return (
                            <button
                              key={did}
                              type="button"
                              onClick={() => setSelectedId(did)}
                              className="cursor-pointer rounded border border-[#e8751a]/45 bg-[#1a1008] px-2 py-0.5 text-[10px] font-bold text-[#ff9d3b] hover:bg-[#e8751a]/25"
                            >
                              {target.shortLabel} →
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {selectedNode.items.map((item) => {
                    const hi =
                      Boolean(normalizedSearch) &&
                      item.toLowerCase().includes(normalizedSearch);
                    return (
                      <span
                        key={item}
                        className={`rounded-md border px-2 py-1 text-[10.5px] font-semibold ${
                          hi
                            ? "border-[#fce5be] bg-[#e8751a]/35 text-[#fce5be]"
                            : "border-[#e8751a]/32 bg-[#140d08] text-[#f6c471]"
                        }`}
                      >
                        {item}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="tva-bezel rounded-2xl p-4 lg:col-span-5 flex flex-col justify-between gap-3">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between border-b border-[#e8751a]/25 pb-2">
                    <span className="flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-[0.18em] text-[#ff9d3b]">
                      <Activity className="size-3.5" />
                      Telemetría Nexus
                    </span>
                    <span className="text-[9.5px] font-bold text-[#c99a64]">
                      TVA · INTERNO
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-xl border border-[#e8751a]/30 bg-[#0e0906] p-2">
                      <Database className="mx-auto size-3.5 text-[#ff9d3b]" />
                      <p className="mt-1 text-base font-black text-[#fce5be] tabular-nums">
                        {TVA_ARCHIVE_STATS.sqlMigrations}
                      </p>
                      <p className="text-[9px] uppercase tracking-wider text-[#d1a26d]">Migraciones</p>
                    </div>
                    <div className="rounded-xl border border-[#e8751a]/30 bg-[#0e0906] p-2">
                      <Lock className="mx-auto size-3.5 text-[#ff9d3b]" />
                      <p className="mt-1 text-base font-black text-[#fce5be]">AES-256</p>
                      <p className="text-[9px] uppercase tracking-wider text-[#d1a26d]">
                        GCM · AAD
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#e8751a]/30 bg-[#0e0906] p-2">
                      <Shield className="mx-auto size-3.5 text-[#ff9d3b]" />
                      <p className="mt-1 text-base font-black text-[#fce5be]">RLS</p>
                      <p className="text-[9px] uppercase tracking-wider text-[#d1a26d]">Multi-Tenant</p>
                    </div>
                    <div className="rounded-xl border border-[#e8751a]/30 bg-[#0e0906] p-2">
                      <Sparkles className="mx-auto size-3.5 text-[#ff9d3b]" />
                      <p className="mt-1 text-base font-black text-[#fce5be] tabular-nums">
                        {TVA_SIMULATIONS.length}
                      </p>
                      <p className="text-[9px] uppercase tracking-wider text-[#d1a26d]">
                        Simulaciones
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#e8751a]/30 bg-[#0d0805] overflow-hidden">
                    <div className="grid grid-cols-[72px_1fr_62px] border-b border-[#e8751a]/25 bg-[#e8751a]/14 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-[#ff9d3b]">
                      <span>RAMA</span>
                      <span>ESTADO</span>
                      <span className="text-right">MODO</span>
                    </div>
                    <div className="divide-y divide-[#e8751a]/15 text-[10px]">
                      {apiActivity.processes.length > 0 ? (
                        apiActivity.processes.slice(0, 3).map((proc, idx) => (
                          <div
                            key={`${proc.node}-${idx}`}
                            className="grid grid-cols-[72px_1fr_62px] items-center px-2.5 py-1.5"
                          >
                            <span className="font-black uppercase text-[#ff9d3b]">{proc.node}</span>
                            <span className="truncate pr-2 text-[#fce5be]">{proc.label}</span>
                            <span className="text-right font-bold text-[#ff4e2a]">
                              {proc.active ? "LIVE" : "OK"}
                            </span>
                          </div>
                        ))
                      ) : (
                        <>
                          <div className="grid grid-cols-[72px_1fr_62px] items-center px-2.5 py-1.5">
                            <span className="font-bold text-[#ff9d3b]">CRYPTO</span>
                            <span className="truncate text-[#f2d4a6]">Meta + Pinterest AES-256-GCM</span>
                            <span className="text-right font-bold text-[#d1a26d]">SEALED</span>
                          </div>
                          <div className="grid grid-cols-[72px_1fr_62px] items-center px-2.5 py-1.5">
                            <span className="font-bold text-[#ff9d3b]">TENANT</span>
                            <span className="truncate text-[#f2d4a6]">
                              {activeFlavor.agencyName} · aislado por RLS
                            </span>
                            <span className="text-right font-bold text-[#d1a26d]">
                              {isUserTokenFlavor ? "MANUAL" : "AUTO"}
                            </span>
                          </div>
                          <div className="grid grid-cols-[72px_1fr_62px] items-center px-2.5 py-1.5">
                            <span className="font-bold text-[#ff9d3b]">META</span>
                            <span className="truncate text-[#f2d4a6]">Insights + Recommendations + Health</span>
                            <span className="text-right font-bold text-[#d1a26d]">SYNC</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#e8751a]/25 pt-2 text-center space-y-0.5">
                  <p className="text-[9.5px] font-bold tracking-[0.22em] text-[#d1a26d]">
                    FOR ALL TIME. ALWAYS.
                  </p>
                  <p className="text-[8.5px] italic tracking-[0.14em] text-[#a87643]">
                    “See you soon.” — He Who Remains · End of Time
                  </p>
                </div>
              </div>
            </div>
            </>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
