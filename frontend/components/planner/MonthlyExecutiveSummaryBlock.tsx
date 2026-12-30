"use client";

import React, { useState } from "react";
import { Loader2, Sparkles, Trash2 } from "lucide-react";

interface MonthlyExecutiveSummaryBlockProps {
  clientId: string | null;
  subjectName: string;
  monthLabel: string;
  year: number;
  metricsSummary: string;
  onFallbackToDrawer: () => void;
}

/**
 * Etapa 2C: Bloque editable de resumen ejecutivo para el informe PDF mensual.
 * Redacta un borrador con IA vía `/api/ai/generate` (y si el flavor no tiene API key,
 * abre el drawer de Etapa 1 como fallback).
 */
export function MonthlyExecutiveSummaryBlock({
  clientId,
  subjectName,
  monthLabel,
  year,
  metricsSummary,
  onFallbackToDrawer,
}: MonthlyExecutiveSummaryBlockProps) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDraft = async () => {
    setLoading(true);
    setError(null);
    const prompt = `Redactá un resumen ejecutivo claro, conciso y profesional (3 párrafos cortos, sin humo ni exageraciones) para el informe mensual de "${subjectName}" correspondiente a ${monthLabel} ${year}.
Datos del período:
${metricsSummary}

Reglas: español rioplatense neutro, no inventes métricas que no estén arriba, destacá avances, aprendizajes y foco del próximo mes.`;

    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          preset: "pdf_executive_summary",
          windowDays: 30,
          outputFormat: "markdown",
          prompt,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        text?: string;
        error?: string;
      };
      if (data.code === "not_configured") {
        onFallbackToDrawer();
        return;
      }
      if (!res.ok || !data.ok || !data.text) {
        setError(data.error || "No se pudo redactar el borrador.");
        return;
      }
      setText(data.text);
    } catch {
      setError("Error de red al redactar el resumen ejecutivo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`pdf-keep-together rounded-2xl border border-[#E6E2D8] bg-[#FAF8F3] p-4 ${
        text.trim() ? "" : "print:hidden"
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#4A1426]">
          Resumen ejecutivo
        </p>
        <div className="flex items-center gap-1.5 print:hidden">
          {text.trim() ? (
            <button
              type="button"
              onClick={() => setText("")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E6E2D8] bg-white px-2 py-1 text-[10.5px] font-bold text-[#5C5A55] hover:text-rose-600"
            >
              <Trash2 className="h-3 w-3" /> Quitar
            </button>
          ) : null}
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleDraft()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6E2D8] bg-white px-2.5 py-1 text-[11px] font-bold text-[#141413] hover:bg-[#F2EFE9] disabled:opacity-55"
          >
            {loading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            {text.trim() ? "Regenerar borrador" : "Redactar resumen ejecutivo con IA"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="mb-2 text-[11px] font-semibold text-rose-600 print:hidden">{error}</p>
      ) : null}

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Escribí acá el resumen ejecutivo o generá un borrador con IA antes de exportar el PDF. Si queda vacío, no se imprime."
        rows={text.trim() ? Math.min(10, Math.max(4, text.split("\n").length + 1)) : 2}
        className="w-full resize-y rounded-xl border border-[#E6E2D8] bg-white p-2.5 text-xs leading-relaxed text-[#141413] placeholder:text-[#8E8A82] focus:border-[#4A1426]/50 focus:outline-none print:hidden"
      />

      {text.trim() ? (
        <div className="hidden whitespace-pre-wrap text-[11.5px] leading-relaxed text-[#2C2A27] print:block">
          {text}
        </div>
      ) : null}
    </div>
  );
}
