import React from "react";
import { LoginOrApp } from "@/components/layout/LoginOrApp";
import { DashboardChrome } from "@/components/layout/DashboardChrome";

export const dynamic = "force-dynamic";

/** Layout de sección en servidor: el segmento de página se compone aquí, no solo bajo AppShell raíz. */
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