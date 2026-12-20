"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Cloud, Folder, FileText, Paperclip, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import type { DriveLocation } from "@/lib/teamDrive";

const TeamDrive = lazy(() => import("@/components/team/TeamDrive"));

type Props = { value?: string[]; onChange: (next: string[]) => void; disabled?: boolean };
export function DriveLinks({ value = [], onChange, disabled }: Props) {
  const { activeFlavor, currentUser } = useAppStore();
  const flavor = activeFlavor.id;
  const driveOnly = value.filter((ref) => !ref.startsWith("pin:"));
  const otherRefs = value.filter((ref) => ref.startsWith("pin:"));
  const [modal, setModal] = useState<string>();
  const [resolved, setResolved] = useState<Record<string, DriveLocation>>({});
  const [ready, setReady] = useState(false);
  const signature = driveOnly.join(",");
  useEffect(() => {
    if (!signature) return;
    const controller = new AbortController();
    const groups = new Map<string, string[]>();
    for (const ref of signature.split(",")) {
      const [space, item] = ref.split("/");
      groups.set(space, [...(groups.get(space) || []), item || ""]);
    }
    async function resolve() {
      const result: Record<string, DriveLocation> = {};
      const entries = Array.from(groups.entries());
      let cursor = 0;
      const concurrency = Math.min(3, entries.length);
      const workers = Array.from({ length: concurrency }, async () => {
        while (true) {
          if (controller.signal.aborted) return;
          const idx = cursor++;
          if (idx >= entries.length) return;
          const [space, items] = entries[idx]!;
          try {
            const response = await fetch("/api/drive", {
              method: "POST",
              cache: "no-store",
              signal: controller.signal,
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "resolve", flavor, space, items }),
            });
            if (response.ok) Object.assign(result, await response.json());
          } catch {
            if (controller.signal.aborted) return;
          }
        }
      });
      await Promise.all(workers);
      if (!controller.signal.aborted) {
        setResolved(result);
        setReady(true);
      }
    }
    void resolve();
    return () => controller.abort();
  }, [flavor, signature, currentUser?.id]);

  function toggle(ref: string) {
    if (disabled) return;
    const nextDrive = driveOnly.includes(ref)
      ? driveOnly.filter((id) => id !== ref)
      : [...driveOnly, ref];
    onChange([...nextDrive, ...otherRefs]);
  }
  return (
    <section
      className="min-w-0 space-y-2 rounded-xl border border-[var(--border-subtle)] p-2 text-xs"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1.5 font-bold">
          <Cloud className="size-4" /> Drive {driveOnly.length ? "· " + driveOnly.length : ""}
        </span>
        <button
          type="button"
          disabled={disabled}
          className="ui-accent-soft inline-flex min-h-8 items-center gap-1 rounded-lg px-2 font-semibold cursor-pointer"
          onClick={() => setModal("pick")}
        >
          <Paperclip className="size-3.5" />
          Vincular
        </button>
      </div>
      {driveOnly.map((ref) => {
        const info = resolved[ref];
        const label = info
          ? [info.name, ...info.path.map((f) => f.name), info.file?.name].filter(Boolean).join(" / ")
          : ready
            ? "Sin acceso o no disponible"
            : "Consultando…";
        const Icon = info?.file ? FileText : Folder;
        return (
          <div key={ref} className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left hover:underline disabled:opacity-60"
              title={label}
              disabled={!info}
              onClick={() => setModal(ref)}
            >
              <Icon className="size-4 shrink-0" />
              <span className="truncate" dir="rtl">
                <bdi>{label}</bdi>
              </span>
            </button>
            <button
              type="button"
              disabled={disabled}
              className="rounded-lg p-2 hover:bg-[var(--ui-hover)]"
              title="Desvincular sin borrar"
              aria-label={"Desvincular " + label}
              onClick={() => toggle(ref)}
            >
              <X className="size-3.5" />
            </button>
          </div>
        );
      })}
      {value.length > 0 && (
        <p className="text-[11px] text-[var(--text-secondary)]">
          Vincular no cambia los permisos del espacio.
        </p>
      )}
      {modal &&
        createPortal(
          <Suspense
            fallback={
              <div role="status" className="fixed inset-x-0 top-2 z-[100] text-center">
                Abriendo archivos…
              </div>
            }
          >
            <TeamDrive
              key={flavor + modal}
              entry={null}
              close={() => setModal(undefined)}
              target={modal === "pick" ? undefined : modal}
              selection={modal === "pick" ? { refs: value, toggle } : undefined}
            />
          </Suspense>,
          document.body,
        )}
    </section>
  );
}
