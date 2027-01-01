import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import {
  Bricolage_Grotesque,
  DM_Sans,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/layout/AppProviders";
import {
  AUTH_SESSION_SNAPSHOT_COOKIE,
  parseAuthSessionSnapshot,
} from "@/lib/auth/sessionSnapshot";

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

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: "Companion",
  description: "Gestión integral de agencia: clientes, tareas, agenda y equipo.",
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/companion.jpg",
  },
  appleWebApp: {
    capable: true,
    title: "Companion Gest",
    statusBarStyle: "default",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialAuthSnapshot = parseAuthSessionSnapshot(
    cookieStore.get(AUTH_SESSION_SNAPSHOT_COOKIE)?.value ?? null,
  );

  return (
    <html
      lang="es"
      data-theme="morning"
      className={`${bricolage.variable} ${dmSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <AppProviders initialAuthSnapshot={initialAuthSnapshot}>{children}</AppProviders>
      </body>
    </html>
  );
}
