"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CalendarPlus,
  Check,
  CheckSquare,
  Code2,
  Copy,
  Heading2,
  List,
  Maximize2,
  Minimize2,
} from "lucide-react";

interface DossierTextEditorProps {
  /** Título opcional de la sección (se muestra en el modo expandido) */
  label?: string;
  value: string;
  /** Valor original antes de editar; si difiere de `value`, muestra diff en rojo/verde tenue */
  originalValue?: string;
  onChange: (next: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  placeholder?: string;
  minRows?: number;
  /** Activa tipografía monoespaciada por defecto (ideal para changelogs y código) */
  defaultMonospace?: boolean;
  /** Nombre del usuario actual para el sello de fecha */
  authorName?: string;
  /** Estilo visual para tarjetas pastel claras */
  variant?: "default" | "pastel";
}

/**
 * Editor de texto cómodo para todas las categorías de la Ficha 360°:
 * - Preserva sangrías, saltos de línea, espacios múltiples y formato pegado (código/changelog).
 * - Soporta tecla Tab (2 espacios) y Shift+Tab (quitar sangría).
 * - Barra rápida para fecha, subtítulo, lista, checklist, modo monoespaciado, copiar y pantalla amplia.
 */
export interface DiffLine {
  kind: "same" | "added" | "removed";
  text: string;
}

/** Calcula diff línea por línea (LCS simple) para resaltar agregados en verde y borrados en rojo. */
export function computeLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const a = beforeText.split("\n");
  const b = afterText.split("\n");
  const m = a.length;
  const n = b.length;

  // Fallback rápido si el texto es muy grande (>400 líneas)
  if (m * n > 160_000) {
    const out: DiffLine[] = [];
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i += 1) {
      if (i < m && i < n && a[i] === b[i]) {
        out.push({ kind: "same", text: a[i] });
      } else {
        if (i < m) out.push({ kind: "removed", text: a[i] });
        if (i < n) out.push({ kind: "added", text: b[i] });
      }
    }
    return out;
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ kind: "same", text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ kind: "removed", text: a[i] });
      i += 1;
    } else {
      result.push({ kind: "added", text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    result.push({ kind: "removed", text: a[i] });
    i += 1;
  }
  while (j < n) {
    result.push({ kind: "added", text: b[j] });
    j += 1;
  }
  return result;
}

export function DossierTextEditor({
  label,
  value,
  originalValue,
  onChange,
  onFocus,
  onBlur,
  placeholder = "Escribí o pegá texto con su formato original...",
  minRows = 5,
  defaultMonospace = false,
  authorName = "Equipo",
  variant = "default",
}: DossierTextEditorProps) {
  const [monospace, setMonospace] = useState(defaultMonospace);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  const insertAtCursor = (snippet: string, asNewLinePrefix = false) => {
    const el = textareaRef.current;
    if (!el) {
      const sep = value && !value.endsWith("\n") ? "\n" : "";
      onChange(`${value}${sep}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const needsNewline = asNewLinePrefix && before.length > 0 && !before.endsWith("\n");
    const inserted = `${needsNewline ? "\n" : ""}${snippet}`;
    const next = `${before}${inserted}${after}`;
    onChange(next);
    const caret = start + inserted.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;

    if (e.shiftKey) {
      // Quitar 2 espacios de sangría al inicio de la línea actual
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      if (value.slice(lineStart, lineStart + 2) === "  ") {
        const next = value.slice(0, lineStart) + value.slice(lineStart + 2);
        onChange(next);
        const nextStart = Math.max(lineStart, start - 2);
        const nextEnd = Math.max(lineStart, end - 2);
        requestAnimationFrame(() => el.setSelectionRange(nextStart, nextEnd));
      }
      return;
    }

    const next = `${value.slice(0, start)}  ${value.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2));
  };

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignorar si clipboard no está disponible
    }
  };

  const insertDateStamp = () => {
    const stamp = `${new Date().toISOString().slice(0, 10)} [${authorName}] `;
    insertAtCursor(stamp, true);
  };

  const lineCount = value ? value.split("\n").length : 0;
  const hasDiff = originalValue !== undefined && value !== originalValue;
  const diffLines = React.useMemo(
    () => (hasDiff ? computeLineDiff(originalValue ?? "", value) : []),
    [hasDiff, originalValue, value]
  );
  const addedCount = diffLines.filter((d) => d.kind === "added").length;
  const removedCount = diffLines.filter((d) => d.kind === "removed").length;

  const isPastel = variant === "pastel";
  const shellClass = isPastel
    ? "keep-light rounded-2xl bg-white/90 border border-black/15 overflow-hidden focus-within:border-[#141413] transition-colors"
    : "rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] overflow-hidden focus-within:border-[var(--text-primary)] transition-colors";

  const toolbarClass = isPastel
    ? "flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-black/10 bg-black/[0.03]"
    : "flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/75";

  const toolBtnClass = isPastel
    ? "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold text-[#452E04] hover:bg-black/10 transition-colors cursor-pointer"
    : "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas-alt)] transition-colors cursor-pointer";

  const textareaClass = `w-full bg-transparent p-3.5 leading-relaxed focus:outline-none resize-y whitespace-pre-wrap break-words ${
    monospace ? "font-mono text-[12.5px] leading-[1.6]" : "text-sm"
  } ${isPastel ? "text-[#141413] placeholder:text-[#5C5A55]/70" : "text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"}`;

  const editorBody = (isModal: boolean) => (
    <div className={isModal ? "flex flex-col flex-1 min-h-0 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] overflow-hidden" : shellClass}>
      <div className={toolbarClass}>
        <div className="flex flex-wrap items-center gap-0.5">
          <button
            type="button"
            onClick={insertDateStamp}
            title="Insertar fecha y autor"
            className={toolBtnClass}
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Fecha</span>
          </button>
          <button
            type="button"
            onClick={() => insertAtCursor("## ", true)}
            title="Insertar subtítulo"
            className={toolBtnClass}
          >
            <Heading2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertAtCursor("- ", true)}
            title="Insertar viñeta"
            className={toolBtnClass}
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertAtCursor("- [ ] ", true)}
            title="Insertar checklist"
            className={toolBtnClass}
          >
            <CheckSquare className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMonospace((m) => !m)}
            title="Alternar fuente monoespaciada (código / changelog)"
            className={`${toolBtnClass} ${
              monospace
                ? isPastel
                  ? "bg-[#141413] text-white hover:bg-[#141413]"
                  : "bg-[var(--text-primary)] text-[var(--bg-surface)] hover:opacity-90"
                : ""
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Código</span>
          </button>
        </div>

        <div className="flex items-center gap-0.5">
          {value.length > 0 && (
            <button
              type="button"
              onClick={() => void handleCopy()}
              title="Copiar contenido"
              className={toolBtnClass}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Copiar</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            title={expanded ? "Volver al tamaño normal (Esc)" : "Abrir editor amplio"}
            className={toolBtnClass}
          >
            {expanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        rows={isModal ? 18 : minRows}
        value={value}
        onFocus={onFocus}
        onBlur={onBlur}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        spellCheck={!monospace}
        style={{ tabSize: 2 }}
        className={`${textareaClass} ${isModal ? "flex-1 min-h-[340px] resize-none" : ""}`}
      />

      <div
        className={`flex items-center justify-between px-3 py-1 text-[10px] font-medium border-t ${
          isPastel
            ? "border-black/10 text-[#452E04]/70"
            : "border-[var(--border-subtle)]/70 text-[var(--text-muted)]"
        }`}
      >
        <span>Tab = sangría · Formato y saltos preservados</span>
        <span className="flex items-center gap-2 font-mono tabular-nums">
          {hasDiff && (
            <>
              {addedCount > 0 && (
                <span className="rounded bg-[#22C55E]/15 px-1.5 py-0.2 font-bold text-[#16A34A]">
                  +{addedCount}
                </span>
              )}
              {removedCount > 0 && (
                <span className="rounded bg-[#EF4444]/15 px-1.5 py-0.2 font-bold text-[#EF4444]">
                  -{removedCount}
                </span>
              )}
            </>
          )}
          <span>
            {lineCount} {lineCount === 1 ? "línea" : "líneas"}
          </span>
        </span>
      </div>

      {hasDiff && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 p-2.5 space-y-1 max-h-48 overflow-y-auto">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Cambios detectados (verde = agregado · rojo = borrado)
          </p>
          <div className="font-mono text-[11.5px] leading-relaxed space-y-0.5" style={{ tabSize: 2 }}>
            {diffLines
              .filter((d) => d.kind !== "same")
              .map((line, idx) => (
                <div
                  key={`${line.kind}-${idx}`}
                  className={`whitespace-pre-wrap break-words rounded px-2 py-0.5 border-l-2 ${
                    line.kind === "added"
                      ? "bg-[#22C55E]/12 border-[#22C55E] text-[var(--text-primary)]"
                      : "bg-[#EF4444]/12 border-[#EF4444] text-[var(--text-primary)]"
                  }`}
                >
                  <span
                    className={`select-none font-extrabold mr-1.5 ${
                      line.kind === "added" ? "text-[#16A34A]" : "text-[#EF4444]"
                    }`}
                  >
                    {line.kind === "added" ? "+" : "−"}
                  </span>
                  {line.text || " "}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );

  if (expanded) {
    return (
      <>
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-4 py-6 text-center text-xs font-semibold text-[var(--text-muted)]">
          Editando en pantalla amplia...
        </div>
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setExpanded(false)}
          className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[88vh] flex flex-col gap-3 rounded-[26px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                {label || "Editor de Ficha 360°"}
              </h3>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="rounded-full bg-[var(--text-primary)] text-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-bold cursor-pointer"
              >
                Listo (Esc)
              </button>
            </div>
            {editorBody(true)}
          </div>
        </div>
      </>
    );
  }

  return editorBody(false);
}
