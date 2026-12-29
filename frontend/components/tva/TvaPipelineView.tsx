"use client";

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Clock,
  Crosshair,
  Database,
  GitBranch,
  Lock,
  Radio,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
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
  TVA_FLAVOR_FILTERS,
  TVA_NODES,
  TVA_TRUNK_Y,
  type TvaDomainId,
  type TvaEdge,
  type TvaFlavorFilter,
  type TvaNode,
} from "@/lib/tva/tvaPipelineData";
import { MissMinutesPreloader } from "./MissMinutesPreloader";
import "./tva.css";

function nodeDimensions(node: TvaNode): { w: number; h: number } {
  if (node.size === "trunk") return { w: 174, h: 62 };
  if (node.size === "leaf") return { w: 158, h: 52 };
  return { w: 168, h: 54 };
}

/** Curva orgánica estilo ramificación de la Sagrada Línea del Tiempo de la TVA. */
function multiversePath(from: TvaNode, to: TvaNode, edge: TvaEdge): string {
  if (edge.trunk) {
    const f = nodeDimensions(from);
    const t = nodeDimensions(to);
    return `M ${from.x + f.w / 2} ${from.y} L ${to.x - t.w / 2} ${to.y}`;
  }

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  // Salida/llegada suave en dirección dominante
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
  const c1x = sx + dir * tension;
  const c1y = from.y;
  const c2x = ex - dir * tension * 0.65;
  const c2y = to.y;
  return `M ${sx} ${from.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${to.y}`;
}

export function TvaPipelineView() {
  const { activeFlavor } = useAppStore();
  const apiActivity = useApiActivity();
  const metaSync = useMetaSyncOptional();

  const [preloaderDone, setPreloaderDone] = useState(false);
  const [selectedId, setSelectedId] = useState<string>("sacred-flavor-router");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [domainFilter, setDomainFilter] = useState<TvaDomainId>("all");
  const [flavorFilter, setFlavorFilter] = useState<TvaFlavorFilter>("all");
  const [isolateBranch, setIsolateBranch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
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

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const matchingNodeIds = useMemo(() => {
    const set = new Set<string>();
    for (const node of TVA_NODES) {
      const domainOk = domainFilter === "all" || node.domain === domainFilter;
      const flavorOk =
        flavorFilter === "all" || !node.flavors || node.flavors.includes(flavorFilter);
      const searchOk =
        !normalizedSearch ||
        node.label.toLowerCase().includes(normalizedSearch) ||
        node.code.toLowerCase().includes(normalizedSearch) ||
        node.summary.toLowerCase().includes(normalizedSearch) ||
        node.items.some((item) => item.toLowerCase().includes(normalizedSearch));
      if (domainOk && flavorOk && searchOk) set.add(node.id);
    }
    return set;
  }, [domainFilter, flavorFilter, normalizedSearch]);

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

  // Nodos vivos en tiempo real según apiActivityTracker + MetaSync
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
      live.add("sacred-flavor-router");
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

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDomainFilter("all");
    setFlavorFilter("all");
    setIsolateBranch(false);
    setSearchQuery("");
  };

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
            {/* Header TVA */}
            <header className="relative z-10 flex flex-wrap items-start justify-between gap-4 border-b border-[#e8751a]/30 pb-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#e8751a] bg-[#1a1008] shadow-[0_0_24px_rgba(232,117,26,0.38)]">
                  <span className="tva-glow-text text-base font-black tracking-tighter text-[#ff9d3b]">
                    TVA
                  </span>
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
                  <p className="mt-1 text-xs text-[#b68452]">
                    Ramificación multiversal interactiva: Flavors, Encriptación AES-256-GCM, Crons, Meta/IG, Tiendanube, Drive, Pinterest, Realtime y 66 tablas DB · Flavor actual:{" "}
                    <strong className="text-[#ff9d3b] uppercase">{activeFlavor.id}</strong>{" "}
                    ({isUserTokenFlavor ? "User Token · Manual" : "System Token · Auto"})
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                    liveNodeIds.size > 0
                      ? "border-[#ff9d3b] bg-[#e8751a]/25 text-[#fce5be]"
                      : "border-[#e8751a]/35 bg-[#160f0a] text-[#b68452]"
                  }`}
                >
                  <Radio
                    className={`size-3 ${liveNodeIds.size > 0 ? "text-[#ff9d3b] animate-pulse" : "text-[#8c5a2b]"}`}
                  />
                  {liveNodeIds.size > 0
                    ? `Nexus activo · ${apiActivity.inFlight || 1} proc.`
                    : "Línea estable"}
                </span>

                <button
                  type="button"
                  onClick={() => setPreloaderDone(false)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e8751a]/45 bg-[#191009] px-2.5 py-1.5 text-[11px] font-bold text-[#ff9d3b] hover:bg-[#e8751a]/20 transition-colors"
                >
                  <Clock className="size-3.5" />
                  <span>Miss Minutes</span>
                </button>
              </div>
            </header>

            {/* Controles interactivos: Flavors + Dominios + Buscar + Aislar + Pan/Zoom */}
            <div className="relative z-10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {/* Selector de Flavor (aislamiento multiversal) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#b68452] mr-1">
                    Flavor:
                  </span>
                  {TVA_FLAVOR_FILTERS.map((flv) => {
                    const active = flavorFilter === flv.id;
                    return (
                      <button
                        key={flv.id}
                        type="button"
                        onClick={() => setFlavorFilter(flv.id)}
                        className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider transition-all ${
                          active
                            ? "border-[#fce5be] bg-[#ff9d3b]/25 text-[#fce5be] shadow-[0_0_12px_rgba(255,157,59,0.35)]"
                            : "border-[#e8751a]/25 bg-[#140e0a]/80 text-[#b68452] hover:border-[#e8751a]/60 hover:text-[#f6c471]"
                        }`}
                      >
                        {flv.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsolateBranch((v) => !v)}
                    aria-pressed={isolateBranch}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10.5px] font-bold transition-all ${
                      isolateBranch
                        ? "border-[#ff9d3b] bg-[#e8751a]/28 text-[#fce5be]"
                        : "border-[#e8751a]/30 bg-[#120c08] text-[#b68452] hover:text-[#ff9d3b]"
                    }`}
                  >
                    <Crosshair className="size-3.5" />
                    <span>{isolateBranch ? "Rama aislada" : "Aislar rama"}</span>
                  </button>

                  <label className="relative flex items-center">
                    <Search className="pointer-events-none absolute left-2.5 size-3.5 text-[#b68452]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar tabla, crypto, API…"
                      className="w-48 sm:w-56 rounded-lg border border-[#e8751a]/35 bg-[#120c08] py-1 pl-8 pr-2.5 text-xs text-[#fce5be] placeholder:text-[#8c5a2b] focus:border-[#ff9d3b] focus:outline-none"
                    />
                  </label>

                  <div className="inline-flex items-center rounded-lg border border-[#e8751a]/35 bg-[#120c08] p-0.5">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.12).toFixed(2))))}
                      aria-label="Alejar"
                      className="cursor-pointer rounded p-1 text-[#ff9d3b] hover:bg-[#e8751a]/20"
                    >
                      <ZoomOut className="size-3.5" />
                    </button>
                    <span className="px-1.5 text-[10px] font-bold text-[#f6c471] tabular-nums">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.12).toFixed(2))))}
                      aria-label="Acercar"
                      className="cursor-pointer rounded p-1 text-[#ff9d3b] hover:bg-[#e8751a]/20"
                    >
                      <ZoomIn className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={resetView}
                      aria-label="Resetear vista"
                      title="Resetear pan, zoom y filtros"
                      className="cursor-pointer rounded p-1 text-[#b68452] hover:bg-[#e8751a]/20 hover:text-[#ff9d3b]"
                    >
                      <RotateCcw className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Filtros por dominio */}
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
                          ? "border-[#ff9d3b] bg-[#e8751a]/22 text-[#fce5be]"
                          : "border-[#e8751a]/20 bg-[#140e0a]/65 text-[#9c6f41] hover:border-[#e8751a]/55 hover:text-[#f6c471]"
                      }`}
                    >
                      {dom.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Canvas Multiversal con Pan & Zoom */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="tva-bezel relative z-10 overflow-hidden rounded-2xl cursor-grab active:cursor-grabbing select-none"
              style={{ touchAction: "none" }}
            >
              <div className="pointer-events-none absolute left-3 top-2.5 z-20 flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.2em] text-[#b68452]/80">
                <span>Arrastrá para mover · Click en nodo para inspeccionar</span>
              </div>

              <div
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                  transformOrigin: "center center",
                  transition: isDragging ? "none" : "transform 160ms ease-out",
                }}
                className="w-full"
              >
                <svg
                  viewBox={`0 0 ${TVA_CANVAS_WIDTH} ${TVA_CANVAS_HEIGHT}`}
                  className="block h-auto w-full"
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

                  {/* Eje de la Sagrada Línea del Tiempo (estilo Monitor TVA de Loki) */}
                  <line
                    x1="12"
                    y1={TVA_TRUNK_Y}
                    x2={TVA_CANVAS_WIDTH - 12}
                    y2={TVA_TRUNK_Y}
                    stroke="url(#tva-trunk-line)"
                    strokeWidth="7"
                    opacity="0.22"
                    filter="url(#tva-trunk-bloom)"
                  />
                  <line
                    x1="12"
                    y1={TVA_TRUNK_Y}
                    x2={TVA_CANVAS_WIDTH - 12}
                    y2={TVA_TRUNK_Y}
                    stroke="url(#tva-trunk-line)"
                    strokeWidth="2.4"
                    opacity="0.9"
                  />

                  {/* Etiquetas de hemisferios */}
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
                    ▼ RAMAS INFERIORES · FANGER ISOLATION · AES-256-GCM · DRIVE · PINTEREST · RESEND
                  </text>

                  {/* Ramificaciones / Sinapsis */}
                  {TVA_EDGES.map((edge) => {
                    const from = nodeById.get(edge.from);
                    const to = nodeById.get(edge.to);
                    if (!from || !to) return null;

                    const d = multiversePath(from, to, edge);
                    const inLineage = Boolean(lineage?.edgeIds.has(edge.id));
                    const isLiveEdge =
                      liveNodeIds.has(edge.from) && liveNodeIds.has(edge.to);
                    const flavorOk =
                      flavorFilter === "all" ||
                      !edge.flavors ||
                      edge.flavors.includes(flavorFilter);
                    const bothMatch =
                      matchingNodeIds.has(edge.from) && matchingNodeIds.has(edge.to);

                    const faded =
                      !flavorOk ||
                      (isolateBranch && !inLineage) ||
                      (!bothMatch && (domainFilter !== "all" || Boolean(normalizedSearch)));

                    const stroke = isLiveEdge
                      ? "#fce5be"
                      : edge.trunk
                        ? "#fce5be"
                        : inLineage
                          ? "#ff9d3b"
                          : edge.nexus
                            ? "#e8751a"
                            : "#8c5a2b";

                    const opacity = isLiveEdge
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
                            isLiveEdge ? 3 : edge.trunk ? 2.8 : inLineage ? 2.2 : 1.35
                          }
                          opacity={opacity}
                          filter={
                            edge.trunk || inLineage || isLiveEdge
                              ? "url(#tva-glow-soft)"
                              : undefined
                          }
                        />
                        {(edge.trunk || inLineage || isLiveEdge) && !faded && (
                          <path
                            d={d}
                            fill="none"
                            stroke="#fff4db"
                            strokeWidth={isLiveEdge ? 2.2 : edge.trunk ? 1.8 : 1.4}
                            opacity={isLiveEdge ? 0.98 : 0.72}
                            className={
                              isLiveEdge ? "tva-edge-live" : "tva-edge-animated"
                            }
                          />
                        )}
                      </g>
                    );
                  })}

                  {/* Nodos de la Sagrada Línea y Ramas */}
                  {TVA_NODES.map((node) => {
                    const { w, h } = nodeDimensions(node);
                    const rx = node.x - w / 2;
                    const ry = node.y - h / 2;

                    const isSelected = node.id === selectedId;
                    const isHovered = node.id === hoveredId;
                    const isInLineage = Boolean(lineage?.nodeIds.has(node.id));
                    const isMatched = matchingNodeIds.has(node.id);
                    const isLive = liveNodeIds.has(node.id);

                    const dimmed =
                      !isMatched ||
                      (isolateBranch && !isInLineage) ||
                      (Boolean(hoveredId) && !isInLineage);

                    const fill = isSelected
                      ? "#2f1809"
                      : isLive
                        ? "#2b1609"
                        : node.zone === "trunk"
                          ? "#1b1008"
                          : "#110b07";

                    const stroke = isLive
                      ? "#fce5be"
                      : isSelected || isHovered
                        ? "#ff9d3b"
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
                          opacity: dimmed ? 0.16 : 1,
                          transition: "opacity 180ms ease",
                        }}
                        className={isLive ? "tva-node-live" : undefined}
                      >
                        <rect
                          x={rx}
                          y={ry}
                          width={w}
                          height={h}
                          rx={node.zone === "trunk" ? "14" : "10"}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth={
                            isSelected || isLive ? 2.4 : node.zone === "trunk" ? 1.8 : 1.25
                          }
                          filter={
                            isSelected || isLive || node.zone === "trunk"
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

                        {node.badge ? (
                          <text
                            x={rx + w - 10}
                            y={ry + 16}
                            textAnchor="end"
                            fill={isLive ? "#ff4e2a" : "#b68452"}
                            fontSize="7.4"
                            fontWeight="800"
                          >
                            {isLive ? "● LIVE" : node.badge}
                          </text>
                        ) : isLive ? (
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
                          fill="#a87643"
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

                <p className="text-xs leading-relaxed text-[#e6c494]">
                  {selectedNode.summary}
                </p>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#e8751a]/25 bg-[#0e0906] p-2.5">
                    <p className="mb-1.5 flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-widest text-[#b68452]">
                      <GitBranch className="size-3 text-[#ff9d3b]" />
                      Upstream ({selectedLineage.upstreamIds.length})
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {selectedLineage.upstreamIds.length === 0 ? (
                        <span className="text-[10.5px] text-[#8c5a2b]">Origen Sagrada Línea</span>
                      ) : (
                        selectedLineage.upstreamIds.map((uid) => {
                          const target = nodeById.get(uid);
                          if (!target) return null;
                          return (
                            <button
                              key={uid}
                              type="button"
                              onClick={() => setSelectedId(uid)}
                              className="cursor-pointer rounded border border-[#e8751a]/40 bg-[#1a1008] px-2 py-0.5 text-[10px] font-bold text-[#ff9d3b] hover:bg-[#e8751a]/25"
                            >
                              ← {target.shortLabel}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#e8751a]/25 bg-[#0e0906] p-2.5">
                    <p className="mb-1.5 flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-widest text-[#b68452]">
                      <GitBranch className="size-3 text-[#ff9d3b]" />
                      Downstream ({selectedLineage.downstreamIds.length})
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {selectedLineage.downstreamIds.length === 0 ? (
                        <span className="text-[10.5px] text-[#8c5a2b]">Persistencia final DB</span>
                      ) : (
                        selectedLineage.downstreamIds.map((did) => {
                          const target = nodeById.get(did);
                          if (!target) return null;
                          return (
                            <button
                              key={did}
                              type="button"
                              onClick={() => setSelectedId(did)}
                              className="cursor-pointer rounded border border-[#e8751a]/40 bg-[#1a1008] px-2 py-0.5 text-[10px] font-bold text-[#ff9d3b] hover:bg-[#e8751a]/25"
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
                            : "border-[#e8751a]/28 bg-[#120b07] text-[#f6c471]"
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
                    <span className="text-[9.5px] font-bold text-[#8c5a2b]">
                      TVA · INTERNO
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-xl border border-[#e8751a]/25 bg-[#0e0906] p-2">
                      <Database className="mx-auto size-3.5 text-[#ff9d3b]" />
                      <p className="mt-1 text-base font-black text-[#fce5be] tabular-nums">66</p>
                      <p className="text-[9px] uppercase tracking-wider text-[#b68452]">Tablas DB</p>
                    </div>
                    <div className="rounded-xl border border-[#e8751a]/25 bg-[#0e0906] p-2">
                      <Lock className="mx-auto size-3.5 text-[#ff9d3b]" />
                      <p className="mt-1 text-base font-black text-[#fce5be]">AES-256</p>
                      <p className="text-[9px] uppercase tracking-wider text-[#b68452]">
                        GCM · AAD
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#e8751a]/25 bg-[#0e0906] p-2">
                      <Shield className="mx-auto size-3.5 text-[#ff9d3b]" />
                      <p className="mt-1 text-base font-black text-[#fce5be] tabular-nums">3</p>
                      <p className="text-[9px] uppercase tracking-wider text-[#b68452]">Flavors</p>
                    </div>
                    <div className="rounded-xl border border-[#e8751a]/25 bg-[#0e0906] p-2">
                      <Sparkles className="mx-auto size-3.5 text-[#ff9d3b]" />
                      <p className="mt-1 text-base font-black text-[#fce5be] tabular-nums">
                        {TVA_EDGES.length}
                      </p>
                      <p className="text-[9px] uppercase tracking-wider text-[#b68452]">
                        Ramificaciones
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#e8751a]/30 bg-[#0d0805] overflow-hidden">
                    <div className="grid grid-cols-[72px_1fr_62px] border-b border-[#e8751a]/25 bg-[#e8751a]/12 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-[#ff9d3b]">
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
                            <span className="truncate text-[#e6c494]">Meta + Pinterest AES-256-GCM</span>
                            <span className="text-right font-bold text-[#b68452]">SEALED</span>
                          </div>
                          <div className="grid grid-cols-[72px_1fr_62px] items-center px-2.5 py-1.5">
                            <span className="font-bold text-[#ff9d3b]">FANGER</span>
                            <span className="truncate text-[#e6c494]">User token · Apify-only IG</span>
                            <span className="text-right font-bold text-[#b68452]">MANUAL</span>
                          </div>
                          <div className="grid grid-cols-[72px_1fr_62px] items-center px-2.5 py-1.5">
                            <span className="font-bold text-[#ff9d3b]">SYS</span>
                            <span className="truncate text-[#e6c494]">Companion & Palo Alto cron</span>
                            <span className="text-right font-bold text-[#b68452]">AUTO</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <p className="border-t border-[#e8751a]/25 pt-2 text-center text-[9.5px] font-bold tracking-[0.22em] text-[#b68452]">
                  FOR ALL TIME. ALWAYS.
                </p>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
