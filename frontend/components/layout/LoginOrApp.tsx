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

  if (!hydrated || !authReady) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] p-4 md:p-6">
        <div className="max-w-7xl mx-auto">
          <SectionSkeleton />
        </div>
      </div>
    );
  }

  if (accountApprovalGate === "pending") return <AccountPendingScreen />;
  if (accountApprovalGate === "rejected") return <AccountRejectedScreen />;
  if (pendingFlavorSelection) return <LoginGate />;

  const memberOfSelectedFlavor =
    !isSupabaseConfigured() ||
    Boolean(selectedFlavorId && allowedFlavorIds.includes(selectedFlavorId));
  const sessionReady = Boolean(currentUser || currentUserId) && memberOfSelectedFlavor;
  if (!sessionReady) return <LoginGate />;
  return <>{children}</>;
}