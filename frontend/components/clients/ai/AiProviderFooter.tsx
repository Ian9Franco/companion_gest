"use client";

import React from "react";
import { Check, Copy, ExternalLink, Star } from "lucide-react";
import { EdgeLightButton, edgeLightProps } from "@/components/ui/EdgeLight";
import type { AiProviderId, AiProviderMeta } from "@/lib/ai/clientPromptBuilder";

interface AiProviderFooterProps {
  copied: boolean;
  onCopy: () => void;
  providers: AiProviderMeta[];
  favoriteProvider: AiProviderId;
  onOpenProvider: (providerId: AiProviderId) => void;
}

export function AiProviderFooter({
  copied,
  onCopy,
  providers,
  favoriteProvider,
  onOpenProvider,
}: AiProviderFooterProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <EdgeLightButton
        type="button"
        variant="action"
        onClick={onCopy}
        className="rounded-full px-4"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5" /> Prompt copiado
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" /> Copiar prompt
          </>
        )}
      </EdgeLightButton>

      <div className="flex flex-wrap items-center gap-1.5">
        {providers.map((provider) => {
          const isFav = provider.id === favoriteProvider;
          return (
            <button
              key={provider.id}
              type="button"
              data-favorite={isFav ? "true" : "false"}
              onClick={() => onOpenProvider(provider.id)}
              {...edgeLightProps<HTMLButtonElement>()}
              className="ui-edge-light ai-provider-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer motion-safe:hover:-translate-y-0.5"
              title={
                provider.supportsQueryParam
                  ? `Abrir en ${provider.label} (y copiar al portapapeles)`
                  : `Copiar prompt y abrir ${provider.label}`
              }
            >
              {isFav && (
                <Star
                  className="w-3 h-3 fill-current"
                  style={{ color: "var(--ui-accent-ink)" }}
                />
              )}
              <span>{provider.label}</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
