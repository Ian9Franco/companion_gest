"use client";

import React from "react";
import { useAppStore } from "@/lib/store";
import { LoginGate } from "@/components/auth/LoginGate";
import {
  AccountPendingScreen,
  AccountRejectedScreen,
} from "@/components/auth/AccountApprovalScreens";

/** Si no hay sesión, login; si hay, deja pasar el árbol (layout servidor + slot de página). */
export function LoginOrApp({ children }: { children: React.ReactNode }) {
  const { currentUser, currentUserId, hydrated, authReady, accountApprovalGate } =
    useAppStore();

  if (!hydrated || !authReady) {
    return (
      <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center p-4">
        <span className="text-xs font-bold text-[#9A968E] tracking-wider uppercase">
          Restaurando sesión...
        </span>
      </div>
    );
  }

  if (accountApprovalGate === "pending") return <AccountPendingScreen />;
  if (accountApprovalGate === "rejected") return <AccountRejectedScreen />;

  const sessionReady = Boolean(currentUser || currentUserId);
  if (!sessionReady) return <LoginGate />;
  return <>{children}</>;
}