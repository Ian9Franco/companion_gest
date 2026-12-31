"use client";

import React, { useState } from "react";
import { Check, Copy, Download, Printer } from "lucide-react";
import {
  buildCommissionCsv,
  buildCommissionPrintHtml,
  buildCommissionSummaryText,
  slugifyFilename,
  type CommissionExportPayload,
} from "@/lib/commissions/exportCommissions";

interface CommissionsExportBarProps {
  payload: CommissionExportPayload;
}

export function CommissionsExportBar({ payload }: CommissionsExportBarProps) {
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 2400);
  };

  const handleCopy = async () => {
    try {
      const text = buildCommissionSummaryText(payload);
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showNotice("Resumen copiado");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showNotice("No se pudo copiar");
    }
  };

  const handleCsv = () => {
    const csv = buildCommissionCsv(payload);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `honorarios-${slugifyFilename(payload.memberName)}-${slugifyFilename(payload.periodLabel)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showNotice("CSV descargado");
  };

  const handlePrint = () => {
    const win = window.open("", "_blank", "noopener,noreferrer,width=900,height=720");
    if (!win) {
      showNotice("Permití ventanas emergentes para imprimir");
      return;
    }
    win.document.open();
    win.document.write(buildCommissionPrintHtml(payload));
    win.document.close();
    win.focus();
    window.setTimeout(() => win.print(), 250);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => void handleCopy()}
        title="Copiar resumen limpio para WhatsApp, mail o facturación"
        className="ui-option inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] cursor-pointer transition-colors hover:border-[var(--border-strong)]"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        <span>{copied ? "Copiado" : "Copiar"}</span>
      </button>

      <button
        type="button"
        onClick={handleCsv}
        title="Descargar liquidación en CSV (compatible con Excel y Sheets)"
        className="ui-option inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] cursor-pointer transition-colors hover:border-[var(--border-strong)]"
      >
        <Download className="h-3.5 w-3.5" />
        <span>CSV</span>
      </button>

      <button
        type="button"
        onClick={handlePrint}
        title="Abrir vista limpia para imprimir o guardar como PDF"
        className="ui-option inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] cursor-pointer transition-colors hover:border-[var(--border-strong)]"
      >
        <Printer className="h-3.5 w-3.5" />
        <span>PDF</span>
      </button>

      {notice && (
        <span className="ml-1 text-[11px] font-semibold text-[var(--text-secondary)]">
          {notice}
        </span>
      )}
    </div>
  );
}
