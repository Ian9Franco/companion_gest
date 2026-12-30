"use client";

import React, { useState } from "react";
import type { ClientAd } from "@/lib/types";
import { openInstagramPhonePreview } from "@/components/clients/InstagramPhonePreview";

export function AdCreativeThumbnail({
  ad,
  clientName,
}: {
  ad: ClientAd;
  clientName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const proxySrc =
    ad.metaCreativeId && !failed
      ? `/api/meta/creative-thumbnail?id=${encodeURIComponent(ad.metaCreativeId)}`
      : null;
  const src = proxySrc || ad.creativeImageUrl || ad.creativeThumbnailUrl;
  if (!src) return null;
  const isVideoAd = ad.format === "Video";

  const handleOpenPreview = () => {
    openInstagramPhonePreview({
      items: [
        {
          id: ad.externalId || ad.id,
          kind: "post",
          media_type: isVideoAd ? "VIDEO" : "IMAGE",
          thumbnail_url: ad.creativeImageUrl || src,
          // No pasar URL JPG en media_url para anuncios de video (evita <video> trabado en 0:00).
          media_url: isVideoAd ? undefined : ad.creativeImageUrl || src,
          metaAdId: ad.externalId,
          metaCreativeId: ad.metaCreativeId,
          metaAdFormat: ad.format,
          permalink: ad.url || undefined,
          caption: [ad.headline, ad.primaryText].filter(Boolean).join("\n\n") || ad.name,
          timestamp: ad.createdTime,
        },
      ],
      activeIndex: 0,
      username: clientName || ad.name || "Meta Ads",
      profileUrl: ad.url || "",
    });
  };

  return (
    <button
      type="button"
      onClick={handleOpenPreview}
      title="Abrir vista previa del anuncio"
      className="w-14 h-14 rounded-lg overflow-hidden border border-[var(--border-subtle)] shrink-0 bg-[var(--bg-muted)] cursor-pointer transition hover:scale-[1.03] hover:ring-2 hover:ring-[var(--accent-primary)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={ad.name || "Miniatura del anuncio"}
        className="w-full h-full object-cover"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          if (proxySrc && (ad.creativeThumbnailUrl || ad.creativeImageUrl)) {
            setFailed(true);
            return;
          }
          setFailed(true);
        }}
      />
    </button>
  );
}

export function MetaNuevoBadge() {
  return (
    <span
      title="Creado en los últimos 7 días"
      className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300"
    >
      Nuevo
    </span>
  );
}
