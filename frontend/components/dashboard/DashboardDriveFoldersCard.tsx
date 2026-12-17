"use client";

import React, { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Cloud,
  Folder,
  FolderOpen,
  HardDrive,
  Loader2,
  Lock,
  Users,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import type { Overview, Space } from "@/lib/teamDrive";
import type { TaskItem } from "@/lib/types";
import { EdgeLightButton } from "@/components/ui/EdgeLight";
import { trackButtonEdge } from "@/lib/trackButtonEdge";

const TeamDrive = lazy(() => import("@/components/team/TeamDrive"));

const AUDIENCE_LABEL: Record<Space["audience"], { label: string; Icon: typeof Users }> = {
  team: { label: "Todo el equipo", Icon: Users },
  selected: { label: "Compartido", Icon: Users },
  private: { label: "Privado", Icon: Lock },
};

const FOLDER_ACCENTS = ["#3B82F6", "#8B5CF6", "#10B981", "#F59E0B", "#EC4899", "#06B6D4"];

function readCachedSpaces(key: string): Space[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; spaces: Space[] };
    if (Date.now() - parsed.ts > 5 * 60 * 1000) return null;
    return parsed.spaces;
  } catch {
    return null;
  }
}

function writeCachedSpaces(key: string, spaces: Space[]): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), spaces }));
  } catch {
    // Ignore storage quota
  }
}

export function DashboardDriveFoldersCard({ tasks }: { tasks: TaskItem[] }) {
  const { activeFlavor, currentUser } = useAppStore();
  const flavor = activeFlavor.id;
  const cacheKey = `companion_drive_overview:${currentUser?.id ?? "anon"}:${flavor}`;

  const [spaces, setSpaces] = useState<Space[]>(() => readCachedSpaces(cacheKey) ?? []);
  const [loading, setLoading] = useState<boolean>(() => readCachedSpaces(cacheKey) === null);
  const [unavailable, setUnavailable] = useState(false);
  const [driveModalTarget, setDriveModalTarget] = useState<string | null>(null);

  useEffect(() => {
    const cached = readCachedSpaces(cacheKey);
    if (cached) {
      setSpaces(cached);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setUnavailable(false);

    fetch("/api/drive", {
      method: "POST",
      cache: "no-store",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "overview", flavor }),
    })
      .then(async (res) => {
        if (!res.ok) {
          setUnavailable(true);
          setSpaces([]);
          return;
        }
        const data = (await res.json()) as Overview;
        const list = data.spaces ?? [];
        setSpaces(list);
        writeCachedSpaces(cacheKey, list);
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnavailable(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [cacheKey, flavor]);

  // Count how many active tasks reference each Drive space
  const taskCountBySpace = useMemo(() => {
    const map = new Map<string, number>();
    for (const task of tasks) {
      for (const ref of task.driveRefs ?? []) {
        const spaceId = ref.split("/")[0];
        if (!spaceId) continue;
        map.set(spaceId, (map.get(spaceId) ?? 0) + 1);
      }
    }
    return map;
  }, [tasks]);

  const totalLinkedRefs = useMemo(
    () => tasks.reduce((acc, t) => acc + (t.driveRefs?.length ?? 0), 0),
    [tasks],
  );

  return (
    <section className="rounded-[26px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="grid size-9 shrink-0 place-items-center rounded-2xl bg-[var(--bg-muted)] border border-[var(--border-subtle)]">
            <Cloud className="w-4 h-4 text-[#3B82F6]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                Carpetas de Drive ({spaces.length})
              </h3>
              {totalLinkedRefs > 0 && (
                <span className="rounded-full bg-[var(--bg-muted)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                  {totalLinkedRefs} vinculadas en tareas
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              Espacios compartidos de Google Drive para entregables, recursos y carpetas de clientes.
            </p>
          </div>
        </div>

        <EdgeLightButton
          type="button"
          variant="surface"
          size="sm"
          onClick={() => setDriveModalTarget("")}
        >
          <HardDrive className="w-3.5 h-3.5" />
          <span>Abrir Drive</span>
        </EdgeLightButton>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          Cargando carpetas de Drive…
        </div>
      ) : spaces.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              {unavailable
                ? "Google Drive listo para conectar"
                : "Todavía no hay carpetas de Drive creadas en este espacio"}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Conectá una cuenta o creá carpetas compartidas para acceder rápido desde el Dashboard.
            </p>
          </div>
          <EdgeLightButton
            type="button"
            variant="action"
            size="sm"
            onClick={() => setDriveModalTarget("__connect__")}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Gestionar espacios</span>
          </EdgeLightButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {spaces.slice(0, 8).map((sp, idx) => {
            const accent = FOLDER_ACCENTS[idx % FOLDER_ACCENTS.length];
            const aud = AUDIENCE_LABEL[sp.audience] ?? AUDIENCE_LABEL.team;
            const AudIcon = aud.Icon;
            const linkedTasks = taskCountBySpace.get(sp.id) ?? 0;

            return (
              <button
                key={sp.id}
                type="button"
                onPointerMove={trackButtonEdge}
                onClick={() => setDriveModalTarget(sp.id)}
                className="ui-edge-light ui-row-control ui-selectable-surface group relative text-left rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/45 p-4 flex flex-col justify-between gap-3.5 cursor-pointer motion-safe:transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5 overflow-hidden"
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div
                    className="grid size-10 shrink-0 place-items-center rounded-2xl border border-black/5"
                    style={{
                      backgroundColor: `${accent}1A`,
                      color: accent,
                    }}
                  >
                    <Folder className="w-5 h-5 fill-current/20" />
                  </div>

                  <span className="grid size-7 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] group-hover:bg-[var(--text-primary)] group-hover:text-[var(--bg-surface)] transition-colors">
                    <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>

                <div className="space-y-1 min-w-0 w-full">
                  <p className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                    {sp.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <AudIcon className="w-3 h-3" />
                      {aud.label}
                    </span>
                    {linkedTasks > 0 && (
                      <span className="rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.2 text-[10px] font-bold text-[var(--text-secondary)]">
                        {linkedTasks} {linkedTasks === 1 ? "tarea" : "tareas"}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {driveModalTarget !== null &&
        typeof document !== "undefined" &&
        createPortal(
          <Suspense
            fallback={
              <div
                role="status"
                className="fixed inset-x-0 top-3 z-[100] flex justify-center pointer-events-none"
              >
                <span className="rounded-full bg-[#141413] text-white px-4 py-1.5 text-xs font-bold shadow-lg">
                  Abriendo Drive…
                </span>
              </div>
            }
          >
            <TeamDrive
              close={() => setDriveModalTarget(null)}
              entry={driveModalTarget === "__connect__" ? "settings" : null}
              target={
                driveModalTarget && driveModalTarget !== "__connect__"
                  ? driveModalTarget
                  : undefined
              }
            />
          </Suspense>,
          document.body,
        )}
    </section>
  );
}
