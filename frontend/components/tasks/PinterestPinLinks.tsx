"use client";

import React, { useState } from "react";
import { ExternalLink, Loader2, Paperclip, Plus, X } from "lucide-react";
import { PinterestLogo } from "@/components/ui/PinterestLogo";

const PIN_PREFIX = "pin:";

export function isPinterestTaskRef(ref: string): boolean {
  return ref.startsWith(PIN_PREFIX);
}

type SyncedPin = {
  id: string;
  title?: string;
  imageUrl?: string;
  pinterestUrl?: string;
  boardName?: string;
};

type Props = {
  value?: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
};

function normalizePinUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (!/(pinterest\.|pin\.it)/i.test(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function shortPinLabel(url: string): string {
  try {
    const u = new URL(url);
    const idMatch = u.pathname.match(/\/pin\/(\d+)/i);
    if (idMatch?.[1]) return `Pin #${idMatch[1]}`;
    return u.hostname.replace(/^www\./, "");
  } catch {
    return "Pin de Pinterest";
  }
}

/**
 * Permite vincular Pines de Pinterest a una tarea reutilizando `task.driveRefs`
 * con prefijo `pin:<url>` (sin migraciones extra y sincronizado en tiempo real).
 */
export function PinterestPinLinks({ value = [], onChange, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [error, setError] = useState("");
  const [loadingLib, setLoadingLib] = useState(false);
  const [libraryPins, setLibraryPins] = useState<SyncedPin[]>([]);

  const pinRefs = value.filter(isPinterestTaskRef);
  const driveOnlyRefs = value.filter((r) => !isPinterestTaskRef(r));

  const addPinUrl = (url: string) => {
    if (disabled) return;
    const ref = `${PIN_PREFIX}${url}`;
    if (pinRefs.includes(ref)) {
      setOpen(false);
      return;
    }
    onChange([...driveOnlyRefs, ...pinRefs, ref]);
    setUrlInput("");
    setError("");
    setOpen(false);
  };

  const removePinRef = (ref: string) => {
    if (disabled) return;
    onChange([...driveOnlyRefs, ...pinRefs.filter((r) => r !== ref)]);
  };

  const togglePicker = () => {
    const next = !open;
    setOpen(next);
    setError("");
    if (next && libraryPins.length === 0 && !loadingLib) {
      setLoadingLib(true);
      void fetch("/api/pinterest/library", { credentials: "same-origin" })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { ok?: boolean; pins?: SyncedPin[] } | null) => {
          if (json?.ok && Array.isArray(json.pins)) {
            setLibraryPins(json.pins.slice(0, 12));
          }
        })
        .catch(() => {})
        .finally(() => setLoadingLib(false));
    }
  };

  return (
    <section
      className="min-w-0 space-y-2 rounded-xl border border-[var(--border-subtle)] p-2 text-xs"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1.5 font-bold">
          <PinterestLogo className="size-3.5 text-[#E60023]" />
          Pinterest {pinRefs.length ? `· ${pinRefs.length}` : ""}
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={togglePicker}
          className="ui-accent-soft inline-flex min-h-8 items-center gap-1 rounded-lg px-2 font-semibold cursor-pointer"
        >
          <Paperclip className="size-3.5" />
          Vincular
        </button>
      </div>

      {pinRefs.map((ref) => {
        const url = ref.slice(PIN_PREFIX.length);
        return (
          <div
            key={ref}
            className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2 py-1.5"
          >
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:underline truncate"
            >
              <PinterestLogo className="size-3 shrink-0 text-[#E60023]" />
              <span className="truncate">{shortPinLabel(url)}</span>
              <ExternalLink className="size-2.5 shrink-0 opacity-60" />
            </a>
            {!disabled && (
              <button
                type="button"
                aria-label="Quitar pin"
                onClick={() => removePinRef(ref)}
                className="p-0.5 rounded hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-500 cursor-pointer shrink-0"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
        );
      })}

      {open && (
        <div className="space-y-2 pt-1 border-t border-[var(--border-subtle)]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const normalized = normalizePinUrl(urlInput);
              if (!normalized) {
                setError("Pegá un link válido de Pinterest o pin.it.");
                return;
              }
              addPinUrl(normalized);
            }}
            className="flex gap-1.5"
          >
            <input
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                setError("");
              }}
              placeholder="https://pinterest.com/pin/..."
              className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5 text-[11px] focus:outline-none focus:border-[var(--accent-primary)]"
            />
            <button
              type="submit"
              aria-label="Agregar pin"
              className="inline-flex items-center justify-center rounded-lg bg-[#E60023] text-white px-2 py-1.5 cursor-pointer"
            >
              <Plus className="size-3.5" />
            </button>
          </form>
          {error && <p className="text-[10px] text-rose-500">{error}</p>}

          {loadingLib ? (
            <p className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
              <Loader2 className="size-3 animate-spin" /> Cargando pines guardados…
            </p>
          ) : libraryPins.length > 0 ? (
            <div className="grid grid-cols-4 gap-1">
              {libraryPins.map((p) => {
                if (!p.pinterestUrl) return null;
                return (
                  <button
                    key={p.id}
                    type="button"
                    title={p.title || p.boardName || "Vincular Pin"}
                    onClick={() => addPinUrl(p.pinterestUrl!)}
                    className="relative aspect-square rounded-md overflow-hidden border border-[var(--border-subtle)] hover:border-[#E60023] cursor-pointer"
                  >
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt={p.title ?? "Pin"} className="w-full h-full object-cover" />
                    ) : (
                      <span className="grid place-items-center w-full h-full text-[9px] text-[var(--text-muted)]">Pin</span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
