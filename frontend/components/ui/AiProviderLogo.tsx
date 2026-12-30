"use client";

import React from "react";

interface AiProviderLogoProps {
  provider: string | null | undefined;
  className?: string;
}

/**
 * Logo SVG oficial simplificado del proveedor de IA activo (Gemini / OpenRouter).
 */
export function AiProviderLogo({ provider, className = "size-4" }: AiProviderLogoProps) {
  if (provider === "openrouter") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
        <path
          d="M12 3a9 9 0 1 0 9 9"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M12 7.5 19.5 12 12 16.5V7.5Z"
          fill="currentColor"
          opacity="0.9"
        />
      </svg>
    );
  }

  // Gemini star logo (gradient)
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <defs>
        <linearGradient id="cg-gemini-grad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="52%" stopColor="#9B72CB" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path
        d="M12 1.8c.4 5.2 4.9 9.7 10.2 10.2-5.3.5-9.8 5-10.2 10.2-.4-5.2-4.9-9.7-10.2-10.2C7.1 11.5 11.6 7 12 1.8Z"
        fill="url(#cg-gemini-grad)"
      />
    </svg>
  );
}
