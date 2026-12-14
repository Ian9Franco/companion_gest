"use client";

import React from "react";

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
  onToast,
}: {
  text: string;
  onToast: (message: string) => void;
}) {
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
    <p className="text-xs text-[#141413] mt-1 leading-relaxed whitespace-pre-wrap break-words">
      {splitMessage(text).map((part, index) => {
        if (part.type === "url") {
          const domain = domainOf(part.value);
          return (
            <a
              key={`${part.value}-${index}`}
              href={part.value}
              target="_blank"
              rel="noopener noreferrer"
              title={part.value}
              className="mx-0.5 inline-flex max-w-full items-center gap-1.5 align-middle rounded-full border border-[#E6E2D8] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#141413] hover:border-[#141413]"
            >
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
              className="mx-0.5 inline rounded-md bg-[#F6C8E4]/65 px-1.5 py-0.5 text-[11px] font-bold text-[#4A1533]"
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
              className="mx-0.5 inline rounded-md bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-[11px] text-[#141413] underline decoration-dotted cursor-pointer"
            >
              {part.value}
            </button>
          );
        }
        return <span key={`t-${index}`}>{part.value}</span>;
      })}
    </p>
  );
}
