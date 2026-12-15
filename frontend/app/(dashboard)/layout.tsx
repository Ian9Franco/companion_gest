import React from "react";
import { LoginOrApp } from "@/components/layout/LoginOrApp";
import { DashboardChrome } from "@/components/layout/DashboardChrome";

/** Layout de sección: chrome en cliente; datos de la app viven en el store, sin forzar RSC dinámico en cada clic. */
export default function DashboardSectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <LoginOrApp>
      <DashboardChrome>{children}</DashboardChrome>
    </LoginOrApp>
  );
}