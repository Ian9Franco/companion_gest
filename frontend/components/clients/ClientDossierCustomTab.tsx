"use client";

import React, { useState } from "react";
import { Check, Copy, Pencil, Trash2 } from "lucide-react";
import type { CustomDossierTab, CustomTabStructured } from "@/lib/types";
import { DossierTextEditor } from "./DossierTextEditor";
import { ClientCustomTabStructuredPanel } from "./ClientCustomTabStructuredPanel";

type CustomTabItem = CustomDossierTab;

interface ClientDossierCustomTabProps {
  tab: CustomTabItem;
  isEditing: boolean;
  authorName?: string;
  onUpdateContent: (content: string) => void;
  onUpdateStructured?: (structured: CustomTabStructured) => void;
  onRenameTab: (nextTitle: string) => void;
  onDeleteTab: () => void;
  onRecordDiff: (prevText: string, nextText: string) => void;
}

/**
 * Renderiza una línea en modo lectura enriquecido:
 * - Resalta estados `(activa)`, `(desactivado)`, `(pausada)` como chips de color
 * - Resalta `@menciones`
 * - Convierte URLs en enlaces clickeables
 */
function renderRichLine(line: string): React.ReactNode {
  const tokenRegex =
    /(https?:\/\/[^\s]+|@[A-Za-zÀ-ÿ0-9._-]+(?:\s[A-ZÀ-Ý][a-zà-ÿ]+)?|\((?:activa|activo|desactivado|desactivada|pausada|pausado|solo ads[^)]*)\))/gi;
  const parts = line.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noreferrer"
          className="text-sky-600 dark:text-sky-400 underline underline-offset-2 break-all hover:opacity-80"
        >
          {part}
        </a>
      );
    }
    if (part.startsWith("@")) {
      return (
        <span
          key={idx}
          className="rounded px-1.5 py-0.5 text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300"
        >
          {part}
        </span>
      );
    }
    if (/^\((activa|activo)\)$/i.test(part)) {
      return (
        <span
          key={idx}
          className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    if (/^\((desactivado|desactivada|pausada|pausado)\)$/i.test(part)) {
      return (
        <span
          key={idx}
          className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    if (/^\(solo ads/i.test(part)) {
      return (
        <span
          key={idx}
          className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Solapa personalizada estilo documento vivo (superior a una hoja plana):
 * - Modo lectura limpio con formato automático (subtítulos, bullets, checklists, @menciones, URLs y chips de estado).
 * - Modo edición con DossierTextEditor completo (Tab, Fecha, listas, pantalla amplia y diff automático).
 */
export function ClientDossierCustomTab({
  tab,
  isEditing,
  authorName,
  onUpdateContent,
  onUpdateStructured,
  onRenameTab,
  onDeleteTab,
  onRecordDiff,
}: ClientDossierCustomTabProps) {
  const [snapshot, setSnapshot] = useState<string>(tab.content);
  const [copied, setCopied] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState(tab.title);

  const handleCopy = () => {
    if (!tab.content) return;
    void navigator.clipboard?.writeText(tab.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleSaveRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (titleDraft.trim()) onRenameTab(titleDraft.trim());
    setRenaming(false);
  };

  return (
    <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
        {renaming && isEditing ? (
          <form onSubmit={handleSaveRename} className="flex items-center gap-2">
            <input
              type="text"
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              className="rounded-lg border border-[var(--accent-primary)] bg-[var(--bg-canvas)] px-2.5 py-1 text-sm font-bold text-[var(--text-primary)]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent-primary)] text-white px-2.5 py-1 text-xs font-bold cursor-pointer"
            >
              Guardar
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-2">
            <h2 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
              {tab.title}
            </h2>
            {isEditing && (
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(tab.title);
                  setRenaming(true);
                }}
                title="Renombrar solapa"
                className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          {tab.content?.trim() && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" /> Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" /> Copiar
                </>
              )}
            </button>
          )}
          {isEditing && (
            <button
              type="button"
              onClick={onDeleteTab}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            >
              <Trash2 className="w-3 h-3" /> Eliminar solapa
            </button>
          )}
        </div>
      </div>

      {(tab.structured?.enabledSections?.length || isEditing) && onUpdateStructured && (
        <ClientCustomTabStructuredPanel
          tabTitle={tab.title}
          structured={tab.structured}
          isEditing={isEditing}
          onChange={onUpdateStructured}
        />
      )}

      {isEditing ? (
        <DossierTextEditor
          label={tab.title}
          value={tab.content}
          originalValue={snapshot}
          authorName={authorName}
          minRows={16}
          placeholder={`Escribí libremente para "${tab.title}"...\nTip: podés usar ## Subtítulo, - bullets, @menciones, URLs y estados como (activa) o (desactivado).`}
          onFocus={() => setSnapshot(tab.content)}
          onChange={onUpdateContent}
          onBlur={() => {
            if (snapshot !== tab.content) {
              onRecordDiff(snapshot, tab.content);
              setSnapshot(tab.content);
            }
          }}
        />
      ) : tab.content?.trim() ? (
        <div className="space-y-1.5 text-sm text-[var(--text-primary)] leading-relaxed">
          {tab.content.split("\n").map((rawLine, idx) => {
            const trimmed = rawLine.trim();
            if (!trimmed) return <div key={idx} className="h-2" />;

            if (trimmed.startsWith("## ")) {
              return (
                <h3
                  key={idx}
                  className="font-editorial text-base font-bold text-[var(--text-primary)] pt-2"
                >
                  {trimmed.slice(3)}
                </h3>
              );
            }

            if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
              return (
                <p
                  key={idx}
                  className="font-mono text-xs font-extrabold text-[var(--accent-primary)] pt-2"
                >
                  {renderRichLine(rawLine)}
                </p>
              );
            }

            if (trimmed.startsWith("- [x] ") || trimmed.startsWith("- [ ] ")) {
              const checked = trimmed.startsWith("- [x] ");
              return (
                <div key={idx} className="flex items-start gap-2 pl-1">
                  <span
                    className={`mt-1 w-3.5 h-3.5 rounded border flex items-center justify-center text-[9px] shrink-0 ${
                      checked
                        ? "bg-emerald-500 border-emerald-500 text-white"
                        : "border-[var(--border-strong)]"
                    }`}
                  >
                    {checked ? "✓" : ""}
                  </span>
                  <span className={checked ? "line-through opacity-60" : ""}>
                    {renderRichLine(trimmed.slice(6))}
                  </span>
                </div>
              );
            }

            if (trimmed.startsWith("- ") || trimmed.startsWith("• ")) {
              return (
                <div key={idx} className="flex items-start gap-2 pl-1">
                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--text-muted)] shrink-0" />
                  <span className="flex-1">{renderRichLine(trimmed.slice(2))}</span>
                </div>
              );
            }

            return (
              <p key={idx} className="whitespace-pre-wrap">
                {renderRichLine(rawLine)}
              </p>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-[var(--text-muted)] py-6 text-center">
          Esta solapa está vacía. Tocá <strong>Editar</strong> arriba para empezar a cargar información.
        </p>
      )}
    </section>
  );
}
