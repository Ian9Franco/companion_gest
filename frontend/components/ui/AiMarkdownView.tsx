"use client";

import React from "react";

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[\s\S]+?\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch) {
        parts.push(
          <a
            key={key++}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-[var(--ui-accent-ink)]/50 underline-offset-2 text-[var(--ui-accent-ink)] hover:decoration-[var(--ui-accent-ink)] transition-colors"
          >
            {renderInline(linkMatch[1]!)}
          </a>,
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key++} className="font-bold text-[var(--text-primary)]">
          {renderInline(token.slice(2, -2))}
        </strong>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={key++}
          className="rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ui-accent-ink)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={key++} className="italic">
          {renderInline(token.slice(1, -1))}
        </em>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

/**
 * Renderizador Markdown liviano y seguro (sin dependencias extra) para respuestas IA.
 * Soporta encabezados (#/##/###), negritas, cursivas, código inline, listas y divisores.
 */
export function AiMarkdownView({ content, streaming = false }: { content: string; streaming?: boolean }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let ordered = false;
  let key = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const Tag = ordered ? "ol" : "ul";
    blocks.push(
      <Tag
        key={`list-${key++}`}
        className={`my-2 space-y-1.5 pl-5 text-[12.5px] leading-relaxed text-[var(--text-secondary)] ${
          ordered ? "list-decimal" : "list-disc marker:text-[var(--ui-accent-ink)]"
        }`}
      >
        {listItems.map((item, idx) => (
          <li key={idx} className="pl-0.5">
            {renderInline(item)}
          </li>
        ))}
      </Tag>,
    );
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(line)) {
      flushList();
      blocks.push(
        <hr key={`hr-${key++}`} className="my-3 border-[var(--border-subtle)]" />,
      );
      continue;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1]!.length;
      const cls =
        level === 1
          ? "mt-3 mb-1.5 text-base font-extrabold text-[var(--text-primary)]"
          : level === 2
            ? "mt-3 mb-1 text-[14px] font-extrabold text-[var(--text-primary)]"
            : "mt-2.5 mb-1 text-[13px] font-bold text-[var(--ui-accent-ink)]";
      blocks.push(
        <h3 key={`h-${key++}`} className={cls}>
          {renderInline(headingMatch[2]!)}
        </h3>,
      );
      continue;
    }

    const ulMatch = line.match(/^[-*•]\s+(.*)$/);
    if (ulMatch) {
      if (listItems.length > 0 && ordered) flushList();
      ordered = false;
      listItems.push(ulMatch[1]!);
      continue;
    }

    const olMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (olMatch) {
      if (listItems.length > 0 && !ordered) flushList();
      ordered = true;
      listItems.push(olMatch[1]!);
      continue;
    }

    flushList();
    blocks.push(
      <p key={`p-${key++}`} className="my-1.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
        {renderInline(line)}
      </p>,
    );
  }
  flushList();

  return (
    <div className="min-w-0 break-words">
      {blocks}
      {streaming ? (
        <span
          aria-hidden="true"
          className="ml-1 inline-block h-3.5 w-1.5 translate-y-0.5 rounded-full bg-[var(--ui-accent)] animate-pulse"
        />
      ) : null}
    </div>
  );
}
