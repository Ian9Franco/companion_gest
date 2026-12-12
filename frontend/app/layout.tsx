import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  DM_Sans,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

const bricolage = Bricolage_Grotesque({
  variable: "--font-display-custom",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const dmSans = DM_Sans({
  variable: "--font-ui",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-code",
  subsets: ["latin"],
  weight: ["500", "600"],
});

import { ACTIVE_FLAVOR } from "@/lib/flavors";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: `${ACTIVE_FLAVOR.agencyName} · ${ACTIVE_FLAVOR.baseProduct}_gest`,
  description: "Gestión integral de agencia: clientes, tareas, agenda y equipo.",
  icons: {
    icon: ACTIVE_FLAVOR.logoDarkBg,
    shortcut: ACTIVE_FLAVOR.logoDarkBg,
    apple: ACTIVE_FLAVOR.logoDarkBg,
  },
  appleWebApp: {
    capable: true,
    title: ACTIVE_FLAVOR.agencyName,
    statusBarStyle: "default",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      data-theme="morning"
      className={`${bricolage.variable} ${dmSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
