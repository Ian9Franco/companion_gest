"use client";

import React from "react";
import { useAppStore } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { LoginGate } from "@/components/auth/LoginGate";
import { SectionSkeleton } from "@/components/layout/SectionSkeleton";
import {
  AccountPendingScreen,
  AccountRejectedScreen,
} from "@/components/auth/AccountApprovalScreens";
import { resolveLoginOrAppView } from "@/lib/auth/loginOrAppGate";

/** Si no hay sesión, login; si hay, deja pasar el árbol (layout servidor + slot de página). */
export function LoginOrApp({ children }: { children: React.ReactNode }) {
  const {
    currentUser,
    currentUserId,
    hydrated,
    authReady,
    accountApprovalGate,
    allowedFlavorIds,
    selectedFlavorId,
    pendingFlavorSelection,
  } = useAppStore();

  const view = resolveLoginOrAppView({
    hydrated,
    authReady,
    currentUserId,
    hasCurrentUser: Boolean(currentUser),
    allowedFlavorIds,
    selectedFlavorId,
    pendingFlavorSelection: Boolean(pendingFlavorSelection),
    accountApprovalGate,
    supabaseConfigured: isSupabaseConfigured(),
  });

  if (view === "skeleton") {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] p-4 md:p-6">
        <div className="max-w-7xl mx-auto">
          <SectionSkeleton />
        </div>
      </div>
    );
  }

  if (view === "pending") return <AccountPendingScreen />;
  if (view === "rejected") return <AccountRejectedScreen />;
  if (view === "login") return <LoginGate />;
  return <>{children}</>;
}
