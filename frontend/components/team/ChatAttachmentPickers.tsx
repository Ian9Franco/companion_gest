"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Search, Sparkles, X } from "lucide-react";

const EMOJI_CATEGORIES: Array<{
  id: string;
  label: string;
  icon: string;
  emojis: string[];
}> = [
  {
    id: "top",
    label: "Frecuentes",
    icon: "🔥",
    emojis: [
      "😂", "❤️", "🔥", "👏", "🙌", "👍", "🎉", "✨",
      "😍", "😅", "🤯", "🤝", "✅", "🚀", "💯", "👀",
      "🙏", "💪", "😎", "🥳", "🫶", "👌", "⚡", "💡",
    ],
  },
  {
    id: "faces",
    label: "Caras",
    icon: "😀",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "🥹", "🤣", "😊",
      "🙂", "😉", "😌", "🥰", "😘", "😋", "😜", "🤪",
      "🤔", "🫡", "🤨", "😐", "😏", "😬", "🫠", "😮",
      "😱", "😢", "😭", "😤", "😡", "😴", "🤓", "🧐",
    ],
  },
  {
    id: "hands",
    label: "Gestos",
    icon: "👋",
    emojis: [
      "👋", "🤚", "✋", "👌", "🤌", "✌️", "🤞", "🫰",
      "🤙", "👍", "👎", "✊", "👊", "👏", "🙌", "🫶",
      "🤝", "🙏", "💪", "🫡", "☝️", "👇", "👉", "👈",
    ],
  },
  {
    id: "agency",
    label: "Agencia",
    icon: "💻",
    emojis: [
      "💻", "🎨", "📹", "📸", "🎬", "📱", "📅", "📌",
      "📊", "📈", "🎯", "📣", "📝", "📎", "🔗", "🗂️",
      "📞", "☕", "⏰", "🔔", "🧠", "⚡", "🚀", "🏆",
    ],
  },
  {
    id: "party",
    label: "Extra",
    icon: "🎉",
    emojis: [
      "🎉", "🎊", "🎈", "✨", "🌟", "💫", "🔥", "❤️‍🔥",
      "🩷", "💛", "💚", "💙", "💜", "🖤", "🤍", "⭐",
      "🌈", "☀️", "🌙", "🍀", "🍕", "🧉", "🥂", "🎵",
    ],
  },
];

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

/** Selector rápido y liviano de emojis categorizados para el compositor de chat. */
export function EmojiPickerPopover({ onSelect, onClose }: EmojiPickerPopoverProps) {
  const [activeTab, setActiveTab] = useState(EMOJI_CATEGORIES[0].id);
  const current = useMemo(
    () => EMOJI_CATEGORIES.find((c) => c.id === activeTab) ?? EMOJI_CATEGORIES[0],
    [activeTab]
  );

  return (
    <div className="w-[290px] sm:w-[320px] rounded-2xl bg-white border border-[#E6E2D8] shadow-[var(--shadow-float)] p-2.5 space-y-2 z-40">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1">
          {EMOJI_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveTab(cat.id)}
              title={cat.label}
              className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center cursor-pointer transition-colors ${
                activeTab === cat.id
                  ? "bg-[#141413] text-white"
                  : "hover:bg-[#FAF8F3]"
              }`}
            >
              {cat.icon}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar emojis"
          className="w-6 h-6 rounded-full hover:bg-[var(--ui-hover)] flex items-center justify-center text-[#5C5A55] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-[#9A968E]">
        {current.label}
      </p>

      <div className="grid grid-cols-8 gap-1 max-h-48 overflow-y-auto pr-0.5">
        {current.emojis.map((emoji) => (
          <button
            key={`${current.id}-${emoji}`}
            type="button"
            onClick={() => onSelect(emoji)}
            className="h-8 w-8 rounded-lg text-lg hover:bg-[var(--ui-hover)] flex items-center justify-center cursor-pointer transition-transform active:scale-90"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

interface GiphyResult {
  id: string;
  title: string;
  previewUrl: string;
  url: string;
}

interface GifPickerPopoverProps {
  onSelectGif: (url: string) => void;
  onClose: () => void;
}

/** Buscador de GIFs de Giphy con trending inicial, búsqueda con debounce y pegado de URL. */
export function GifPickerPopover({ onSelectGif, onClose }: GifPickerPopoverProps) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<GiphyResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsApiKey, setNeedsApiKey] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const trimmed = query.trim();

    // Si pegaron un link directo de GIF/Giphy, no necesitamos consultar el API
    if (/^https?:\/\/.+\.gif(\?.*)?$/i.test(trimmed)) {
      const t = window.setTimeout(() => {
        if (cancelled) return;
        setItems([{ id: "direct", title: "GIF desde enlace", previewUrl: trimmed, url: trimmed }]);
        setLoading(false);
      }, 0);
      return () => {
        cancelled = true;
        window.clearTimeout(t);
      };
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/giphy?q=${encodeURIComponent(trimmed)}&limit=18`);
        const data = (await res.json()) as {
          items?: GiphyResult[];
          needsApiKey?: boolean;
        };
        if (cancelled) return;
        setItems(data.items ?? []);
        setNeedsApiKey(Boolean(data.needsApiKey));
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="w-[300px] sm:w-[360px] rounded-2xl bg-white border border-[#E6E2D8] shadow-[var(--shadow-float)] p-2.5 space-y-2.5 z-40">
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#9A968E] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar GIF en Giphy o pegar URL..."
            autoFocus
            className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-[#141413]"
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar GIFs"
          className="w-7 h-7 rounded-full hover:bg-[var(--ui-hover)] flex items-center justify-center text-[#5C5A55] cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="max-h-56 overflow-y-auto pr-0.5">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#9A968E]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Buscando en Giphy...</span>
          </div>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#9A968E]">
            Sin resultados para esa búsqueda.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            {items.map((gif) => (
              <button
                key={gif.id}
                type="button"
                onClick={() => onSelectGif(gif.url)}
                title={gif.title}
                className="group relative aspect-square overflow-hidden rounded-xl bg-[#F2EFE9] border border-[#E6E2D8] hover:border-[#141413] cursor-pointer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={gif.previewUrl}
                  alt={gif.title}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform group-hover:scale-105"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-[10px] text-[#9A968E] px-0.5">
        <span className="inline-flex items-center gap-1 font-semibold">
          <Sparkles className="w-3 h-3" />
          Powered by GIPHY
        </span>
        {needsApiKey && (
          <span title="Agregá GIPHY_API_KEY en Vercel o .env.local para búsqueda ilimitada">
            Catálogo rápido · API opcional
          </span>
        )}
      </div>
    </div>
  );
}
