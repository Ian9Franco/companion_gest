"use client";

import React from "react";
import { AlertTriangle, Check, CheckCircle2, ExternalLink, Sparkles, X } from "lucide-react";
import {
  confirmSuggestionPatch,
  dismissSuggestionPatch,
  type PlannerVerification,
} from "@/lib/planner/verification";
import type { TaskItem } from "@/lib/types";

function sourceLabel(source?: PlannerVerification["source"]): string {
  if (source === "meta_ads") return "Meta Ads";
  if (source === "instagram_story") return "IG Historia";
  if (source === "instagram_feed") return "IG Feed";
  return "Externo";
}

function verificationHref(v: PlannerVerification): string | undefined {
  if (v.matchedPermalink) return v.matchedPermalink;
  if (v.source === "meta_ads" && v.matchedExternalId) {
    return `https://www.facebook.com/adsmanager/manage/ads?selected_ad_ids=${encodeURIComponent(v.matchedExternalId)}`;
  }
  return undefined;
}

/**
 * Chip compacto para la fila del Planificador:
 * - `verified`: check verde (clic abre el post de IG o Ads Manager).
 * - `suggested`: ámbar con botones de 1 clic confirmar / descartar.
 * - `missing`: aviso ámbar/rojo cuando pasó el horario programado sin detectarse.
 */
export function AgendaVerificationBadge({
  task,
  actorId,
  onPatch,
}: {
  task: TaskItem;
  actorId: string;
  onPatch: (patch: Partial<TaskItem>) => void;
}) {
  const v = task.verification;
  if (!v || v.status === "unverified" || v.status === "dismissed") return null;
  const href = verificationHref(v);
  const src = sourceLabel(v.source);

  if (v.status === "verified") {
    const label = v.autoChanged ? `Verificada auto · ${src}` : `Verificada · ${src}`;
    if (href) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title={`${label}${v.matchedLabel ? ` (${v.matchedLabel})` : ""} — clic para abrir`}
          className="hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 shrink-0"
        >
          <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
          <span>{v.autoChanged ? "Auto OK" : "Verificada"}</span>
        </a>
      );
    }
    return (
      <span
        title={label}
        className="hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 shrink-0"
      >
        <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
        <span>{v.autoChanged ? "Auto OK" : "Verificada"}</span>
      </span>
    );
  }

  if (v.status === "suggested") {
    return (
      <span
        title={`Posible coincidencia en ${src} (${v.score ?? 0}%)${v.matchedLabel ? `: ${v.matchedLabel}` : ""}`}
        onClick={(e) => e.stopPropagation()}
        className="hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-200 shrink-0"
      >
        <Sparkles className="w-2.5 h-2.5 shrink-0" />
        <span>¿{src}?</span>
        <button
          type="button"
          onClick={() => onPatch(confirmSuggestionPatch(task, actorId))}
          title="Confirmar que es esta pieza"
          className="inline-grid size-4 cursor-pointer place-items-center rounded bg-emerald-600 text-white hover:bg-emerald-700"
        >
          <Check className="w-2.5 h-2.5" />
        </button>
        <button
          type="button"
          onClick={() => onPatch(dismissSuggestionPatch(task))}
          title="No es esta pieza"
          className="inline-grid size-4 cursor-pointer place-items-center rounded bg-black/15 text-current hover:bg-black/25"
        >
          <X className="w-2.5 h-2.5" />
        </button>
      </span>
    );
  }

  // missing
  return (
    <span
      title={`Pasó el horario programado y todavía no se detectó en ${src}`}
      className="hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 shrink-0"
    >
      <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
      <span>Sin detectar</span>
    </span>
  );
}

/**
 * Tarjeta de verificación para el inspector derecho (`UpcomingInspector`).
 */
export function InspectorVerificationCard({
  task,
  actorId,
  onPatch,
}: {
  task: TaskItem;
  actorId: string;
  onPatch: (patch: Partial<TaskItem>) => void;
}) {
  const v = task.verification;
  if (!v || v.status === "unverified" || v.status === "dismissed") return null;
  const href = verificationHref(v);
  const src = sourceLabel(v.source);

  const tone =
    v.status === "verified"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
      : v.status === "suggested"
        ? "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200"
        : "border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200";

  return (
    <div className={`space-y-2 rounded-2xl border p-3 text-[11px] ${tone}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <p className="font-extrabold flex items-center gap-1.5">
            {v.status === "verified" ? (
              <CheckCircle2 className="size-3.5 shrink-0" />
            ) : v.status === "suggested" ? (
              <Sparkles className="size-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="size-3.5 shrink-0" />
            )}
            <span>
              {v.status === "verified"
                ? `Verificada en ${src}${v.autoChanged ? " (auto)" : ""}`
                : v.status === "suggested"
                  ? `Posible coincidencia en ${src} (${v.score ?? 0}%)`
                  : `Sin detectar en ${src}`}
            </span>
          </p>
          {v.matchedLabel && (
            <p className="truncate text-[10.5px] opacity-85">{v.matchedLabel}</p>
          )}
        </div>
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-current/25 px-2 py-1 text-[10px] font-bold hover:bg-current/10"
          >
            <span>Abrir</span>
            <ExternalLink className="size-3" />
          </a>
        )}
      </div>

      {v.matchedThumbnail && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={v.matchedThumbnail}
          alt={v.matchedLabel || "Vista previa detectada"}
          className="h-24 w-auto rounded-xl border border-current/15 object-cover"
        />
      )}

      {v.status === "suggested" && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onPatch(confirmSuggestionPatch(task, actorId))}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-emerald-700"
          >
            <Check className="size-3" />
            Sí, es esta pieza
          </button>
          <button
            type="button"
            onClick={() => onPatch(dismissSuggestionPatch(task))}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-current/25 px-2.5 py-1 text-[10.5px] font-bold hover:bg-current/10"
          >
            <X className="size-3" />
            No es esta
          </button>
        </div>
      )}
    </div>
  );
}
