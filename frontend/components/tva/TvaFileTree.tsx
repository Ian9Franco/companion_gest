"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ChevronRight,
  Database,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  Lock,
  Search,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import {
  TVA_ARCHIVE_STATS,
  TVA_ARCHIVE_TREE,
  type TvaTreeNode,
} from "@/lib/tva/tvaFileTreeData";

type DomainBadge = {
  label: string;
  zone: string;
  classification: string;
};

function classifyPath(filePath: string): DomainBadge {
  if (filePath.startsWith("supabase/migrations")) {
    return { label: "SQL · MIGRACIÓN", zone: "Base de Datos / RLS", classification: "ESTRUCTURA SELLADA" };
  }
  if (filePath.includes("/app/api/mcp") || filePath.includes("/lib/mcp")) {
    return { label: "MCP · AGENTES", zone: "Servidor MCP & RBAC", classification: "SOLO METADATA" };
  }
  if (filePath.includes("/app/api/")) {
    return { label: "API · ROUTE", zone: "Endpoint Servidor", classification: "SOLO METADATA" };
  }
  if (filePath.startsWith("frontend/components/tva")) {
    return { label: "TVA · CRT", zone: "Interfaz TVA", classification: "CLASIFICADO" };
  }
  if (filePath.startsWith("frontend/components/")) {
    return { label: "UI · COMPONENTE", zone: "Presentación React", classification: "SOLO METADATA" };
  }
  if (filePath.startsWith("frontend/lib/")) {
    return { label: "LIB · LÓGICA", zone: "Dominio & Helpers", classification: "SOLO METADATA" };
  }
  if (filePath.startsWith("frontend/app/")) {
    return { label: "APP · RUTA", zone: "Next.js App Router", classification: "SOLO METADATA" };
  }
  if (filePath.startsWith("docs/")) {
    return { label: "DOCS · ARCHIVO", zone: "Documentación", classification: "REGISTRO PÚBLICO" };
  }
  if (filePath.startsWith(".github/")) {
    return { label: "CI · WORKFLOW", zone: "Automatización", classification: "SOLO METADATA" };
  }
  return { label: "RAÍZ · SISTEMA", zone: "Configuración", classification: "SOLO METADATA" };
}

function renderFileIcon(ext?: string) {
  switch (ext) {
    case "sql":
      return <Database className="size-3.5 shrink-0 text-[#f6c471]" />;
    case "json":
    case "yaml":
    case "yml":
      return <FileJson className="size-3.5 shrink-0 text-[#ff9d3b]" />;
    case "md":
    case "txt":
      return <FileText className="size-3.5 shrink-0 text-[#d8b48a]" />;
    case "sh":
    case "mjs":
    case "js":
      return <Terminal className="size-3.5 shrink-0 text-[#fb923c]" />;
    default:
      return <FileCode2 className="size-3.5 shrink-0 text-[#ff9d3b]" />;
  }
}

function filterTree(node: TvaTreeNode, query: string): TvaTreeNode | null {
  if (!query) return node;
  if (node.kind === "file") {
    return node.path.toLowerCase().includes(query) ? node : null;
  }
  const matchedChildren: TvaTreeNode[] = [];
  for (const child of node.children ?? []) {
    const res = filterTree(child, query);
    if (res) matchedChildren.push(res);
  }
  if (matchedChildren.length > 0 || node.name.toLowerCase().includes(query)) {
    return { ...node, children: matchedChildren };
  }
  return null;
}

const DEFAULT_EXPANDED = new Set([
  "",
  "frontend",
  "frontend/app",
  "frontend/components",
  "frontend/components/tva",
  "frontend/lib",
  "supabase",
  "supabase/migrations",
  "docs",
]);

interface TreeRowProps {
  node: TvaTreeNode;
  depth: number;
  expandedPaths: Set<string>;
  selectedPath: string;
  forceExpand: boolean;
  onToggle: (path: string) => void;
  onSelect: (node: TvaTreeNode) => void;
}

function TreeRow({
  node,
  depth,
  expandedPaths,
  selectedPath,
  forceExpand,
  onToggle,
  onSelect,
}: TreeRowProps) {
  const isDir = node.kind === "dir";
  const isOpen = isDir && (forceExpand || expandedPaths.has(node.path));
  const isSelected = selectedPath === node.path;
  // Efecto de profundidad sutil (máx. 6 niveles visuales para no aplastar el texto)
  const clampedDepth = Math.min(depth, 6);
  const depthZ = clampedDepth * 5;
  const depthOpacity = Math.max(0.72, 1 - clampedDepth * 0.04);

  return (
    <div style={{ transformStyle: "preserve-3d" }}>
      <button
        type="button"
        onClick={() => {
          onSelect(node);
          if (isDir) onToggle(node.path);
        }}
        className={`group flex w-full cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] transition-all ${
          isSelected
            ? "border-[#ff9d3b]/75 bg-[#e8751a]/22 text-[#fff3d6] shadow-[0_0_16px_-6px_rgba(255,157,59,0.7)]"
            : "border-transparent text-[#f3d8b1] hover:border-[#e8751a]/35 hover:bg-[#e8751a]/12"
        }`}
        style={{
          paddingLeft: `${8 + depth * 15}px`,
          transform: `translateZ(${depthZ}px)`,
          opacity: isSelected ? 1 : depthOpacity,
        }}
      >
        {isDir ? (
          <>
            <ChevronRight
              className={`size-3 shrink-0 text-[#ff9d3b] transition-transform duration-200 ${
                isOpen ? "rotate-90" : ""
              }`}
            />
            {isOpen ? (
              <FolderOpen className="size-3.5 shrink-0 text-[#ff9d3b]" />
            ) : (
              <Folder className="size-3.5 shrink-0 text-[#c98f4d]" />
            )}
          </>
        ) : (
          <>
            <span className="inline-block w-3 shrink-0" />
            {renderFileIcon(node.ext)}
          </>
        )}

        <span className="min-w-0 flex-1 truncate font-mono tracking-tight">
          {node.name}
        </span>

        {isDir && typeof node.fileCount === "number" ? (
          <span className="shrink-0 rounded border border-[#e8751a]/25 bg-[#120b07] px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-[#d8a76e]">
            {node.fileCount}
          </span>
        ) : node.ext ? (
          <span className="shrink-0 text-[9px] uppercase tracking-wider text-[#b68452]">
            {node.ext}
          </span>
        ) : null}
      </button>

      <AnimatePresence initial={false}>
        {isOpen && node.children && node.children.length > 0 ? (
          <motion.div
            key={`dir-${node.path}`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-l border-[#e8751a]/18"
            style={{ marginLeft: `${13 + depth * 15}px` }}
          >
            {node.children.map((child) => (
              <TreeRow
                key={child.path}
                node={child}
                depth={depth + 1}
                expandedPaths={expandedPaths}
                selectedPath={selectedPath}
                forceExpand={forceExpand}
                onToggle={onToggle}
                onSelect={onSelect}
              />
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/**
 * Navegador interactivo retro-futurista TVA de la estructura local del repositorio.
 * Solo expone metadata (rutas relativas, jerarquía, conteo y clasificación) — NUNCA código fuente.
 */
export function TvaFileTree() {
  const reducedMotion = useReducedMotion();
  const [query, setQuery] = useState("");
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set(DEFAULT_EXPANDED));
  const [selectedNode, setSelectedNode] = useState<TvaTreeNode>(TVA_ARCHIVE_TREE);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const trimmed = query.trim().toLowerCase();
  const filteredRoot = useMemo(
    () => filterTree(TVA_ARCHIVE_TREE, trimmed),
    [trimmed],
  );

  const togglePath = (path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const classification = classifyPath(selectedNode.path);
  const depthLevel = selectedNode.path ? selectedNode.path.split("/").length : 0;

  return (
    <div className="tva-archive-stage relative grid gap-3 lg:grid-cols-[minmax(0,1fr)_310px]">
      {/* Panel izquierdo: árbol 3D con perspectiva retro-futurista */}
      <div
        className="tva-bezel relative flex min-h-[440px] flex-col overflow-hidden rounded-2xl p-3"
        onMouseMove={(e) => {
          if (reducedMotion) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
          const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
          setTilt({ rx: -ny * 3.2, ry: nx * 3.2 });
        }}
        onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
      >
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#e8751a]/25 pb-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-[#ff9d3b]" />
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-[#ff9d3b]">
                Archivo Estructural 3D
              </p>
              <p className="text-[9.5px] text-[#c99a64]">
                Solo rutas y jerarquía · código fuente sellado
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setExpandedPaths(new Set(["", "frontend", "supabase", "docs"]))}
              className="cursor-pointer rounded-lg border border-[#e8751a]/35 bg-[#1a110a] px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider text-[#f6c471] hover:border-[#ff9d3b]"
            >
              Compactar
            </button>
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2 size-3 text-[#b68452]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar ruta..."
                className="w-40 rounded-lg border border-[#e8751a]/35 bg-[#0e0906] py-1 pl-6 pr-6 text-[10.5px] text-[#fce5be] placeholder:text-[#8c5a2b] focus:border-[#ff9d3b] focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Limpiar filtro"
                  className="absolute right-1.5 cursor-pointer text-[#b68452] hover:text-[#ff9d3b]"
                >
                  <X className="size-3" />
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div
          className="tva-depth-viewport relative flex-1 overflow-y-auto pr-1"
          style={{ perspective: "920px" }}
        >
          <div
            className="tva-depth-plane transition-transform duration-200 ease-out"
            style={{
              transform: reducedMotion
                ? undefined
                : `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
              transformStyle: "preserve-3d",
            }}
          >
            {filteredRoot ? (
              <TreeRow
                node={filteredRoot}
                depth={0}
                expandedPaths={expandedPaths}
                selectedPath={selectedNode.path}
                forceExpand={trimmed.length >= 2}
                onToggle={togglePath}
                onSelect={setSelectedNode}
              />
            ) : (
              <div className="flex h-40 flex-col items-center justify-center gap-1.5 text-center text-[11px] text-[#b68452]">
                <Search className="size-5 opacity-60" />
                <span>Sin coincidencias para “{query}”</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Panel derecho: inspector de metadata sellada */}
      <div className="tva-bezel flex flex-col justify-between gap-3 rounded-2xl p-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-[#e8751a]/25 pb-2">
            <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[#ff9d3b]">
              Dossier de Nodo
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-[#ff9d3b]/45 bg-[#e8751a]/18 px-1.5 py-0.5 text-[8.5px] font-black tracking-wider text-[#f6c471]">
              <Lock className="size-2.5" />
              SELLADO
            </span>
          </div>

          <div className="space-y-1">
            <p className="text-[9.5px] uppercase tracking-widest text-[#b68452]">
              {selectedNode.kind === "dir" ? "Directorio" : "Archivo"}
            </p>
            <p className="break-all font-mono text-sm font-black text-[#fce5be]">
              {selectedNode.name}
            </p>
            <p className="break-all font-mono text-[10px] text-[#d1a26d]">
              /{selectedNode.path || "companion_gest"}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[#e8751a]/25 bg-[#0d0805] p-2">
              <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">Profundidad</p>
              <p className="mt-0.5 text-sm font-black tabular-nums text-[#fce5be]">
                NV-{String(depthLevel).padStart(2, "0")}
              </p>
            </div>
            <div className="rounded-xl border border-[#e8751a]/25 bg-[#0d0805] p-2">
              <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">
                {selectedNode.kind === "dir" ? "Archivos" : "Extensión"}
              </p>
              <p className="mt-0.5 text-sm font-black uppercase tabular-nums text-[#fce5be]">
                {selectedNode.kind === "dir"
                  ? selectedNode.fileCount ?? 0
                  : selectedNode.ext || "—"}
              </p>
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl border border-[#e8751a]/25 bg-[#120b07] p-2.5">
            <p className="text-[9px] font-black uppercase tracking-widest text-[#ff9d3b]">
              {classification.label}
            </p>
            <p className="text-[10.5px] text-[#f2d4a6]">{classification.zone}</p>
            <p className="text-[9px] uppercase tracking-wider text-[#b68452]">
              {classification.classification}
            </p>
          </div>

          <div className="rounded-xl border border-dashed border-[#e8751a]/35 bg-[#0a0604] p-2.5 text-[10px] leading-relaxed text-[#c99a64]">
            Por seguridad, el contenido del archivo está bloqueado en esta vista.
            Solo se indexa la topología estructural (sin código, sin `.env`, sin claves).
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-t border-[#e8751a]/25 pt-3 text-center">
          <div className="rounded-lg border border-[#e8751a]/20 bg-[#0d0805] px-2 py-1.5">
            <p className="text-xs font-black tabular-nums text-[#fce5be]">
              {TVA_ARCHIVE_STATS.totalFiles}
            </p>
            <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">Rutas</p>
          </div>
          <div className="rounded-lg border border-[#e8751a]/20 bg-[#0d0805] px-2 py-1.5">
            <p className="text-xs font-black tabular-nums text-[#fce5be]">
              {TVA_ARCHIVE_STATS.sqlMigrations}
            </p>
            <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">Migraciones</p>
          </div>
          <div className="rounded-lg border border-[#e8751a]/20 bg-[#0d0805] px-2 py-1.5">
            <p className="text-xs font-black tabular-nums text-[#fce5be]">
              {TVA_ARCHIVE_STATS.apiRoutes}
            </p>
            <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">API Routes</p>
          </div>
          <div className="rounded-lg border border-[#e8751a]/20 bg-[#0d0805] px-2 py-1.5">
            <p className="text-xs font-black tabular-nums text-[#fce5be]">
              {TVA_ARCHIVE_STATS.docsFiles}
            </p>
            <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">Docs</p>
          </div>
        </div>
      </div>
    </div>
  );
}
