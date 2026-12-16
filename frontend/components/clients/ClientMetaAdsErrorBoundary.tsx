"use client";

import React from "react";
import { AlertCircle } from "lucide-react";

type Props = { children: React.ReactNode };
type State = { hasError: boolean };

/**
 * Evita que un fallo en los bloques de Meta Ads derribe toda la ficha 360° del cliente.
 */
export class ClientMetaAdsErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[Meta Ads block]", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-[24px] ui-panel p-5 space-y-2 border border-amber-200/80 bg-amber-50/50">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-amber-700" />
            Meta Ads
          </h2>
          <p className="text-xs text-[#7C6F5C] leading-relaxed">
            Sin datos de Meta Ads — este bloque no pudo mostrarse. El resto de la ficha del cliente
            sigue disponible; recargá la página o probá de nuevo más tarde.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}