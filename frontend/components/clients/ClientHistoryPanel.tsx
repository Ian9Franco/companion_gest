"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Archive, CheckCircle2, FileDown, History, RefreshCw } from "lucide-react";
import {
  Client,
  ClientMonthlyArchive,
  TaskItem,
  formatServiceFrequency,
} from "@/lib/types";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  archiveClientMonthRemote,
  fetchClientArchives,
} from "@/lib/supabase/roadmapSync";
import { useAppStore } from "@/lib/store";

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

interface ClientHistoryPanelProps {
  client: Client;
  clientTasks: TaskItem[];
  onOpenPdfForPeriod: (year: number, month: number) => void;
}

/**
 * Historial ordenado por Año → Mes del trabajo de un cliente:
 * combina snapshots congelados (`client_monthly_archives`) con meses en vivo,
 * permite cerrar/congelar un mes (opcionalmente finalizando sus completadas)
 * y abrir el Informe PDF de cualquier mes histórico en 1 clic.
 */
export function ClientHistoryPanel({
  client,
  clientTasks,
  onOpenPdfForPeriod,
}: ClientHistoryPanelProps) {
  const { activeFlavor, syncNow, currentUser } = useAppStore();
  const canClose = currentUser && client.memberIds.includes(currentUser.id);
  const [archives, setArchives] = useState<ClientMonthlyArchive[]>([]);
  const [loadedId, setLoadedId] = useState<string>();
  const loading = Boolean(getSupabaseClient()) && loadedId !== client.id;
  const [closingKey, setClosingKey] = useState<string | null>(null);
  const [finalizeOnClose, setFinalizeOnClose] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void fetchClientArchives(supabase, client.id).then((rows) => {
      if (cancelled) return;
      setArchives(rows);
      setLoadedId(client.id);
    });
    return () => {
      cancelled = true;
    };
  }, [client.id]);

  const periods = useMemo(() => {
    const archiveByKey = new Map<string, ClientMonthlyArchive>();
    for (const a of archives) {
      archiveByKey.set(`${a.periodYear}-${a.periodMonth}`, a);
    }

    const keys = new Set<string>(archiveByKey.keys());
    for (const t of clientTasks) {
      if (t.status === "descartada") continue;
      if (t.itemType === "task" || t.tags?.includes("nota_interna")) continue;
      keys.add(`${t.planYear}-${t.planMonth}`);
    }

    return [...keys]
      .map((key) => {
        const [yStr, mStr] = key.split("-");
        const year = Number(yStr);
        const month = Number(mStr);
        const saved = archiveByKey.get(key);
        const live = clientTasks.filter(
          (t) =>
            t.planYear === year &&
            t.planMonth === month &&
            t.status !== "descartada" &&
            t.itemType !== "task" &&
            !t.tags?.includes("nota_interna")
        );
        const pub = saved
          ? saved.pubCount
          : live.reduce((s, t) => s + (t.pubCount ?? (t.platforms.length > 0 ? 1 : 0)), 0);
        const dis = saved
          ? saved.disCount
          : live.reduce(
              (s, t) =>
                s +
                (t.disCount ??
                  (t.contentType === "Flyer" || t.contentType === "Diseño" || t.contentType === "Carrusel"
                    ? 1
                    : 0)),
              0
            );
        const vid = saved
          ? saved.vidCount
          : live.reduce((s, t) => s + (t.vidCount ?? (t.contentType === "Video" ? 1 : 0)), 0);
        const total = saved ? saved.totalTasks : live.length;
        const completed = saved
          ? saved.completedTasks
          : live.filter((t) => t.status === "completada" || t.status === "finalizada").length;
        const services = saved
          ? saved.servicesSnapshot
          : (client.dossier.services ?? []).filter((s) => s.active);

        return {
          key,
          year,
          month,
          saved,
          pub,
          dis,
          vid,
          total,
          completed,
          services,
        };
      })
      .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month));
  }, [archives, clientTasks, client.dossier.services]);

  const handleCloseMonth = async (year: number, month: number) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const key = `${year}-${month}`;
    setClosingKey(key);
    setNotice("");
    const saved = await archiveClientMonthRemote(supabase, {
      clientId: client.id,
      year,
      month,
      finalizeCompleted: finalizeOnClose,
      flavorId: activeFlavor.id,
    });
    setClosingKey(null);
    if (!saved) {
      setNotice("No se pudo guardar el cierre mensual.");
      return;
    }
    setArchives((prev) => {
      const rest = prev.filter(
        (a) => !(a.periodYear === year && a.periodMonth === month)
      );
      return [saved, ...rest];
    });
    if (finalizeOnClose) {
      syncNow();
    }
    setNotice(
      `Cierre de ${MONTHS[month]} ${year} guardado${finalizeOnClose ? " y completadas pasadas a Finalizadas" : ""}.`
    );
  };

  return (
    <div className="rounded-[22px] ui-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-editorial text-lg font-bold text-[#141413] flex items-center gap-2">
            <History className="w-4 h-4 text-[#EC4899]" />
            Historial mensual de entregables
          </h2>
          <p className="text-xs text-[#5C5A55]">
            Cerrá un mes para congelar sus métricas y servicios en la base de datos. Las tareas completadas y finalizadas nunca se borran automáticamente; solo las descartadas se purgan a los 60 días.
          </p>
        </div>

        {canClose && <label className="inline-flex items-center gap-2 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-1.5 text-[11px] font-semibold text-[#5C5A55] cursor-pointer">
          <input
            type="checkbox"
            checked={finalizeOnClose}
            onChange={(e) => setFinalizeOnClose(e.target.checked)}
            className="rounded accent-[#141413]"
          />
          <span>Al cerrar mes, pasar completadas a Finalizadas</span>
        </label>}
      </div>

      {notice && (
        <p className="rounded-xl bg-[#DCFCE7] px-3 py-2 text-xs font-semibold text-[#14532D]">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="py-6 text-center text-xs text-[#9A968E]">Cargando historial mensual…</p>
      ) : periods.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#E6E2D8] p-6 text-center text-xs text-[#9A968E]">
          Todavía no hay meses con entregables registrados para {client.name}.
        </p>
      ) : (
        <div className="space-y-2.5">
          {periods.map((p) => {
            const isClosing = closingKey === p.key;
            const pct = p.total > 0 ? Math.round((p.completed / p.total) * 100) : 0;
            return (
              <div
                key={p.key}
                className="rounded-2xl border border-[#E6E2D8] bg-white p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-editorial text-sm font-bold text-[#141413]">
                      {MONTHS[p.month]} {p.year}
                    </span>
                    {p.saved ? (
                      <span className="keep-light inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] text-[#14532D] px-2 py-0.5 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" /> Mes cerrado
                      </span>
                    ) : (
                      <span className="keep-light inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] text-[#92400E] px-2 py-0.5 text-[10px] font-bold">
                        En vivo
                      </span>
                    )}
                    <span className="text-[11px] font-semibold text-[#5C5A55] tabular-nums">
                      {p.completed}/{p.total} completadas ({pct}%)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold tabular-nums">
                    <span className="keep-light rounded-md bg-[#DBEAFE] text-[#1E3A8A] px-2 py-0.5">
                      PUB: {p.pub}
                    </span>
                    <span className="keep-light rounded-md bg-[#FCE7F3] text-[#831843] px-2 py-0.5">
                      DIS: {p.dis}
                    </span>
                    <span className="keep-light rounded-md bg-[#FEF3C7] text-[#78350F] px-2 py-0.5">
                      VID: {p.vid}
                    </span>
                    {p.services.map((srv) => (
                      <span
                        key={srv.id}
                        className="rounded-md bg-[#FAF8F3] border border-[#E6E2D8] text-[#5C5A55] px-2 py-0.5 font-semibold"
                      >
                        {srv.type} ({formatServiceFrequency(srv)})
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {canClose && <button
                    type="button"
                    disabled={isClosing}
                    onClick={() => void handleCloseMonth(p.year, p.month)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] hover:border-[#141413] px-3 py-1.5 text-[11px] font-bold text-[#141413] cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {p.saved ? (
                      <RefreshCw className={`w-3 h-3 ${isClosing ? "animate-spin" : ""}`} />
                    ) : (
                      <Archive className="w-3 h-3" />
                    )}
                    <span>{isClosing ? "Guardando…" : p.saved ? "Actualizar cierre" : "Cerrar mes"}</span>
                  </button>}
                  <button
                    type="button"
                    onClick={() => onOpenPdfForPeriod(p.year, p.month)}
                    className="keep-light inline-flex items-center gap-1 rounded-xl bg-[#FCE694] hover:bg-[#EED06B] text-[#452E04] px-3 py-1.5 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    <FileDown className="w-3 h-3" />
                    <span>Ver PDF</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
