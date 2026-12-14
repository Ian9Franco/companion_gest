"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import { isEmojiOnly, parseChatMedia } from "@/lib/chatMedia";

type Part =
  | { type: "text"; value: string }
  | { type: "url"; value: string }
  | { type: "path"; value: string }
  | { type: "mention"; value: string };

const TOKEN =
  /https?:\/\/[^\s<>"']+|smb:\/\/[^\s<>"']+|file:\/\/[^\s<>"']+|\\\\[^\s<>"']+|[A-Za-z]:\\[^\s<>"']+|\/(?:[\w.@~+-]+\/)+[\w.@~+-]+|(?:^|(?<=\s))@[A-Za-zÀ-ÿ0-9._-]+/g;

export function splitMessage(text: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ type: "text", value: text.slice(last, index) });
    const value = match[0];
    if (/^https?:\/\//i.test(value)) parts.push({ type: "url", value });
    else if (value.startsWith("@")) parts.push({ type: "mention", value });
    else parts.push({ type: "path", value });
    last = index + value.length;
  }
  if (last < text.length) parts.push({ type: "text", value: text.slice(last) });
  return parts.length > 0 ? parts : [{ type: "text", value: text }];
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function toOpenableUrl(path: string): string | null {
  if (/^smb:\/\//i.test(path) || /^file:\/\//i.test(path)) return path;
  if (path.startsWith("\\\\")) {
    const rest = path.replace(/^\\\\/, "").replace(/\\/g, "/");
    return `file:///${rest}`;
  }
  const windows = path.match(/^([A-Za-z]):\\(.*)$/);
  if (windows) {
    return `file:///${windows[1].toUpperCase()}:/${windows[2].replace(/\\/g, "/")}`;
  }
  if (path.startsWith("/")) return `file://${path}`;
  return null;
}

export function ChatMessageBody({
  text,
  isOwn = false,
  onToast,
}: {
  text: string;
  isOwn?: boolean;
  onToast: (message: string) => void;
}) {
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const { media, text: cleanText } = parseChatMedia(text);
  const bigEmoji = media.length === 0 && isEmojiOnly(cleanText);

  useEffect(() => {
    if (!lightboxUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxUrl(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxUrl]);

  const openPath = async (path: string) => {
    let opened = false;
    try {
      const res = await fetch("/api/open-path", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetPath: path }),
      });
      const data = (await res.json()) as { ok?: boolean };
      opened = Boolean(data.ok);
    } catch {
      opened = false;
    }
    if (!opened) {
      const url = toOpenableUrl(path);
      if (url) {
        const popup = window.open(url, "_blank", "noopener,noreferrer");
        opened = Boolean(popup);
      }
    }
    try {
      await navigator.clipboard.writeText(path);
      onToast(
        opened
          ? "Ruta abierta y copiada al portapapeles."
          : "Ruta copiada. El navegador no abre rutas locales desde https."
      );
    } catch {
      onToast(
        opened
          ? "Se abrió la ruta."
          : "El navegador bloqueó el archivo local y no se pudo copiar la ruta."
      );
    }
  };

  return (
    <div className="space-y-1.5">
      {media.length > 0 && (
        <div className={`grid gap-1.5 ${media.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
          {media.map((item, idx) => (
            <button
              key={`${item.url.slice(0, 48)}-${idx}`}
              type="button"
              onClick={() => setLightboxUrl(item.url)}
              className="group/media relative block overflow-hidden rounded-2xl bg-black/10 cursor-pointer text-left"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.url}
                alt={item.kind === "gif" ? "GIF compartido" : "Imagen adjunta"}
                loading="lazy"
                className="max-h-[260px] max-w-[260px] sm:max-w-[300px] w-full object-cover rounded-2xl transition-transform group-hover/media:scale-[1.02]"
              />
              {item.kind === "gif" && (
                <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-white uppercase">
                  GIF
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {cleanText && (
        <p
          className={
            bigEmoji
              ? "text-4xl leading-snug tracking-wide select-text"
              : "text-[13px] leading-relaxed whitespace-pre-wrap break-words"
          }
        >
          {bigEmoji
            ? cleanText
            : splitMessage(cleanText).map((part, index) => {
                if (part.type === "url") {
                  const domain = domainOf(part.value);
                  return (
                    <a
                      key={`${part.value}-${index}`}
                      href={part.value}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={part.value}
                      className={`keep-light mx-0.5 inline-flex max-w-full items-center gap-1.5 align-middle rounded-full px-2 py-0.5 text-[11px] font-semibold transition-opacity hover:opacity-90 ${
                        isOwn
                          ? "bg-white/95 text-[#141413] border border-black/10"
                          : "bg-white text-[#141413] border border-[#E6E2D8]"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`}
                        alt=""
                        width={14}
                        height={14}
                        className="rounded-sm"
                      />
                      <span className="truncate">{domain}</span>
                    </a>
                  );
                }
                if (part.type === "mention") {
                  return (
                    <span
                      key={`m-${part.value}-${index}`}
                      className={`mx-0.5 inline rounded-md px-1.5 py-0.5 text-[11px] font-extrabold ${
                        isOwn
                          ? "bg-black/20 text-current underline decoration-current/40"
                          : "bg-[#F6C8E4]/75 text-[#4A1533]"
                      }`}
                    >
                      {part.value}
                    </span>
                  );
                }
                if (part.type === "path") {
                  return (
                    <button
                      key={`${part.value}-${index}`}
                      type="button"
                      onClick={() => void openPath(part.value)}
                      title="Abrir o copiar la ruta"
                      className={`mx-0.5 inline rounded-md px-1.5 py-0.5 font-mono text-[11px] underline decoration-dotted cursor-pointer ${
                        isOwn ? "bg-black/20 text-current" : "bg-black/5 text-current"
                      }`}
                    >
                      {part.value}
                    </button>
                  );
                }
                return <span key={`t-${index}`}>{part.value}</span>;
              })}
        </p>
      )}

      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-[92vw] max-h-[88vh] flex flex-col items-center gap-2"
          >
            <div className="flex items-center gap-2 self-end">
              {/^https?:\/\//i.test(lightboxUrl) && (
                <a
                  href={lightboxUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 text-white px-3 py-1.5 text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir original</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setLightboxUrl(null)}
                aria-label="Cerrar vista previa"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxUrl}
              alt="Vista previa de adjunto"
              className="max-w-[90vw] max-h-[78vh] rounded-2xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
