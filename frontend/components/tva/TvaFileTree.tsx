"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  Database,
  ExternalLink,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  Layers,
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

const GITHUB_REPO_BLOB = "https://github.com/Ian9Franco/companion_gest/blob/main/";
const GITHUB_REPO_TREE = "https://github.com/Ian9Franco/companion_gest/tree/main/";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function classifyPath(filePath: string): { label: string; zone: string } {
  if (filePath.startsWith("supabase/migrations")) {
    return { label: "SQL · MIGRACIÓN", zone: "Base de Datos / Seguridad RLS" };
  }
  if (filePath.includes("/app/api/mcp") || filePath.includes("/lib/mcp")) {
    return { label: "MCP · AGENTES", zone: "Conexión segura con IAs externas" };
  }
  if (filePath.includes("/app/api/")) {
    return { label: "API · SERVIDOR", zone: "Endpoints y automatizaciones" };
  }
  if (filePath.startsWith("frontend/components/tva")) {
    return { label: "TVA · MONITOR", zone: "Visualizador de arquitectura" };
  }
  if (filePath.startsWith("frontend/components/")) {
    return { label: "UI · COMPONENTE", zone: "Interfaz visual del equipo" };
  }
  if (filePath.startsWith("frontend/lib/")) {
    return { label: "LIB · LÓGICA", zone: "Reglas de negocio y helpers" };
  }
  if (filePath.startsWith("frontend/app/")) {
    return { label: "APP · RUTA", zone: "Páginas de la aplicación" };
  }
  if (filePath.startsWith("docs/")) {
    return { label: "DOCS · GUÍA", zone: "Documentación legible" };
  }
  if (filePath.startsWith(".github/")) {
    return { label: "CI · AUTOMATIZACIÓN", zone: "Workflows de GitHub Actions" };
  }
  return { label: "RAÍZ · SISTEMA", zone: "Configuración general" };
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
    const match =
      node.path.toLowerCase().includes(query) ||
      node.summary.toLowerCase().includes(query);
    return match ? node : null;
  }
  const matchedChildren: TvaTreeNode[] = [];
  for (const child of node.children ?? []) {
    const res = filterTree(child, query);
    if (res) matchedChildren.push(res);
  }
  if (
    matchedChildren.length > 0 ||
    node.name.toLowerCase().includes(query) ||
    node.summary.toLowerCase().includes(query)
  ) {
    return { ...node, children: matchedChildren };
  }
  return null;
}

const DEFAULT_EXPANDED = new Set(["", "frontend", "supabase", "docs"]);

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

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          onSelect(node);
          if (isDir) onToggle(node.path);
        }}
        className={`group flex w-full cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[11.5px] transition-colors ${
          isSelected
            ? "border-[#ff9d3b]/80 bg-[#e8751a]/22 text-[#fff3d6] shadow-[inset_2px_0_0_#ff9d3b]"
            : "border-transparent text-[#f3d8b1] hover:border-[#e8751a]/30 hover:bg-[#e8751a]/10"
        }`}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
      >
        {isDir ? (
          <>
            <ChevronRight
              className={`size-3.5 shrink-0 text-[#ff9d3b] transition-transform duration-150 ${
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
            <span className="inline-block w-3.5 shrink-0" />
            {renderFileIcon(node.ext)}
          </>
        )}

        <span className="min-w-0 flex-1 truncate font-mono tracking-tight">
          {node.name}
        </span>

        <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-[#b68452]">
          {node.lines > 0 ? `${node.lines.toLocaleString("es-AR")} lín.` : isDir ? "" : "bin"}
        </span>

        {isDir && typeof node.fileCount === "number" ? (
          <span className="shrink-0 rounded border border-[#e8751a]/30 bg-[#140c07] px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-[#f6c471]">
            {node.fileCount}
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
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-l border-[#e8751a]/20"
            style={{ marginLeft: `${15 + depth * 14}px` }}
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
 * Navegador interactivo plano y legible del proyecto para personas técnicas y no técnicas.
 * Muestra líneas de código, características y qué hace cada pieza en Companion Gest.
 */
export function TvaFileTree() {
  const [query, setQuery] = useState("");
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set(DEFAULT_EXPANDED));
  const [selectedNode, setSelectedNode] = useState<TvaTreeNode>(TVA_ARCHIVE_TREE);

  const trimmed = query.trim().toLowerCase();
  const filteredRoot = useMemo(() => filterTree(TVA_ARCHIVE_TREE, trimmed), [trimmed]);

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
  const githubHref =
    selectedNode.kind === "dir"
      ? `${GITHUB_REPO_TREE}${selectedNode.path}`
      : `${GITHUB_REPO_BLOB}${selectedNode.path}`;

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* Panel izquierdo: árbol limpio y navegable (sin distorsión 3D) */}
      <div className="tva-bezel flex h-[540px] flex-col overflow-hidden rounded-2xl p-3">
        <div className="mb-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e8751a]/25 pb-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-[#ff9d3b]" />
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-[#ff9d3b]">
                Mapa del Código · {TVA_ARCHIVE_STATS.totalLines.toLocaleString("es-AR")} líneas
              </p>
              <p className="text-[9.5px] text-[#c99a64]">
                Explicación clara de qué hace cada archivo · sin exponer claves ni `.env`
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setExpandedPaths(new Set([""]))}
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
                placeholder="Buscar archivo o función..."
                className="w-48 rounded-lg border border-[#e8751a]/35 bg-[#0e0906] py-1 pl-6 pr-6 text-[10.5px] text-[#fce5be] placeholder:text-[#8c5a2b] focus:border-[#ff9d3b] focus:outline-none"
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

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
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

      {/* Panel derecho: dossier comprensible para cualquier persona */}
      <div className="tva-bezel flex h-[540px] flex-col justify-between gap-3 overflow-y-auto rounded-2xl p-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-[#e8751a]/25 pb-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-[#ff9d3b]">
              <Layers className="size-3.5" />
              Dossier de Nodo
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-[#ff9d3b]/45 bg-[#e8751a]/18 px-1.5 py-0.5 text-[8.5px] font-black tracking-wider text-[#f6c471]">
              <Lock className="size-2.5" />
              SEGURO
            </span>
          </div>

          <div className="space-y-1">
            <p className="text-[9.5px] uppercase tracking-widest text-[#b68452]">
              {selectedNode.kind === "dir" ? "Carpeta" : "Archivo"} · {classification.label}
            </p>
            <p className="break-all font-mono text-sm font-black text-[#fce5be]">
              {selectedNode.name}
            </p>
            <p className="break-all font-mono text-[10px] text-[#d1a26d]">
              /{selectedNode.path || "companion_gest"}
            </p>
          </div>

          <div className="rounded-xl border border-[#e8751a]/30 bg-[#140c07] p-3">
            <p className="mb-1 text-[9px] font-black uppercase tracking-widest text-[#ff9d3b]">
              ¿Qué hace en Companion Gest?
            </p>
            <p className="text-[11.5px] leading-relaxed text-[#f7e2c1]">
              {selectedNode.summary}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[#e8751a]/25 bg-[#0d0805] p-2">
              <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">Líneas</p>
              <p className="mt-0.5 text-sm font-black tabular-nums text-[#fce5be]">
                {selectedNode.lines.toLocaleString("es-AR")}
              </p>
            </div>
            <div className="rounded-xl border border-[#e8751a]/25 bg-[#0d0805] p-2">
              <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">Tamaño</p>
              <p className="mt-0.5 text-sm font-black tabular-nums text-[#fce5be]">
                {formatBytes(selectedNode.bytes)}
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
            <div className="rounded-xl border border-[#e8751a]/25 bg-[#0d0805] p-2">
              <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">Nivel</p>
              <p className="mt-0.5 text-sm font-black tabular-nums text-[#fce5be]">
                NV-{String(depthLevel).padStart(2, "0")}
              </p>
            </div>
          </div>

          {selectedNode.traits && selectedNode.traits.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-[9px] font-black uppercase tracking-widest text-[#ff9d3b]">
                Características
              </p>
              <div className="flex flex-wrap gap-1.5">
                {selectedNode.traits.map((trait) => (
                  <span
                    key={trait}
                    className="rounded-md border border-[#e8751a]/35 bg-[#1b1109] px-2 py-0.5 text-[10px] font-semibold text-[#f6c471]"
                  >
                    {trait}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <a
            href={githubHref}
            target="_blank"
            rel="noreferrer"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#ff9d3b]/55 bg-[#e8751a]/20 px-3 py-2 text-[10.5px] font-black uppercase tracking-wider text-[#fce5be] transition-colors hover:bg-[#e8751a]/35"
          >
            <span>Ver {selectedNode.kind === "dir" ? "carpeta" : "código real"} en GitHub</span>
            <ExternalLink className="size-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-t border-[#e8751a]/25 pt-3 text-center">
          <div className="rounded-lg border border-[#e8751a]/20 bg-[#0d0805] px-2 py-1.5">
            <p className="text-xs font-black tabular-nums text-[#fce5be]">
              {TVA_ARCHIVE_STATS.totalFiles}
            </p>
            <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">Archivos</p>
          </div>
          <div className="rounded-lg border border-[#e8751a]/20 bg-[#0d0805] px-2 py-1.5">
            <p className="text-xs font-black tabular-nums text-[#fce5be]">
              {TVA_ARCHIVE_STATS.totalLines.toLocaleString("es-AR")}
            </p>
            <p className="text-[8.5px] uppercase tracking-wider text-[#b68452]">Líneas</p>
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
        </div>
      </div>
    </div>
  );
}
