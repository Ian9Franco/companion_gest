"use client";

import React from "react";
import { useAppStore } from "@/lib/store";
import { LoginGate } from "@/components/auth/LoginGate";

/** Si no hay sesión, login; si hay, deja pasar el árbol (layout servidor + slot de página). */
export function LoginOrApp({ children }: { children: React.ReactNode }) {
  const { currentUser, currentUserId } = useAppStore();
  const sessionReady = Boolean(currentUser || currentUserId);
  if (!sessionReady) return <LoginGate />;
  return <>{children}</>;
}