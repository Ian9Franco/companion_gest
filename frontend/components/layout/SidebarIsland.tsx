"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Info,
  LayoutDashboard,
  LogOut,
  MessageSquareHeart,
  Users,
} from "lucide-react";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { APP_VERSION, useAppStore } from "@/lib/store";
import { ACTIVE_FLAVOR } from "@/lib/flavors";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { SidebarMediaWidget } from "./SidebarMediaWidget";

const NAV_ITEMS = [
  { href: "/", label: "Hoy", Icon: LayoutDashboard },
  { href: "/planner", label: "Planificador", Icon: CalendarDays },
  { href: "/clients", label: "Clientes", Icon: Users },
  { href: "/tasks", label: "Tareas", Icon: CheckSquare },
  { href: "/resources", label: "Recursos", Icon: FolderOpen },
  { href: "/team", label: "Equipo", Icon: MessageSquareHeart },
];

/**
 * Barra lateral tipo "isla flotante oscura" (#121212) con marca del Flavor activo (Palo Alto),
 * perfil con icono único y botón de cierre/cambio de sesión.
 */
export function SidebarIsland() {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(true);
  const { isOffline, pendingMutations, currentUser, logout } = useAppStore();

  return (
    <>
      <motion.aside
        animate={{ width: expanded ? 220 : 76 }}
        transition={MOTION_SPRINGS.gentle}
        className="hidden lg:flex flex-col justify-between shrink-0 lg:h-full lg:overflow-y-auto bg-[#121212] text-[#F7F5F0] rounded-[24px] p-3.5 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.28)] select-none relative"
      >
        <div>
          {/* Marca Flavor con logo oficial y botón de colapso flotante (no tapa el logo) */}
          <div
            className={`relative flex items-center ${
              expanded ? "justify-between px-1.5" : "justify-center"
            } py-2 mb-4`}
          >
            <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
              <img
                src={ACTIVE_FLAVOR.logoDarkBg}
                alt={ACTIVE_FLAVOR.agencyName}
                className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-xs"
              />
              {expanded && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="leading-tight whitespace-nowrap"
                >
                  <span className="font-editorial text-lg font-bold tracking-tight block">
                    {ACTIVE_FLAVOR.agencyName}
                  </span>
                  <span className="text-[9px] uppercase tracking-widest text-[#9A968E] font-semibold">
                    by {ACTIVE_FLAVOR.baseProduct}
                  </span>
                </motion.div>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              title={expanded ? "Colapsar menú" : "Expandir menú"}
              className={`${
                expanded
                  ? "w-7 h-7"
                  : "absolute -right-6 top-3 w-6 h-6 border border-[#2C2C30] shadow-md"
              } rounded-full bg-[#1F1F22] hover:bg-[#2C2C30] flex items-center justify-center text-[#A9A69E] hover:text-white transition-colors cursor-pointer shrink-0 z-20`}
            >
              {expanded ? (
                <ChevronLeft className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Navegación sin puntitos ni exceso de píldoras */}
          <nav className="space-y-1">
            {NAV_ITEMS.map(({ href, label, Icon }) => {
              const active =
                href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13.5px] font-medium transition-colors ${
                    active
                      ? "text-[#121212]"
                      : "text-[#B4B0A8] hover:text-white hover:bg-[#1F1F22]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebar-active-card"
                      transition={MOTION_SPRINGS.snappy}
                      className="keep-light absolute inset-0 rounded-xl bg-[#FAF8F3]"
                    />
                  )}
                  <span
                    className={`relative z-10 w-7 h-7 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                      active
                        ? "bg-[#121212] text-[#FAF8F3]"
                        : "bg-[#1F1F22] text-[#B4B0A8] group-hover:text-white"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  {expanded && (
                    <span
                      className={`relative z-10 whitespace-nowrap font-bold ${
                        active ? "text-[#121212]" : ""
                      }`}
                    >
                      {label}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Pie: Controlador de música + Estado local + Perfil + Versión */}
        <div className="pt-4 border-t border-white/10 space-y-3">
          <SidebarMediaWidget expanded={expanded} />

          <div
            className={`flex items-center gap-2.5 rounded-xl bg-[#1C1C1F] px-2.5 py-2 ${
              expanded ? "" : "justify-center"
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                isOffline
                  ? "bg-[#9A968E]"
                  : pendingMutations > 0
                  ? "bg-[#F59E0B] animate-pulse"
                  : "bg-[#22C55E]"
              }`}
            />
            {expanded && (
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#F7F5F0] truncate">
                  {isOffline
                    ? "Modo offline"
                    : pendingMutations > 0
                    ? "Sincronizando..."
                    : "Al día"}
                </p>
                <p className="text-[10px] text-[#9A968E] truncate tabular-nums">
                  {pendingMutations} pendientes
                </p>
              </div>
            )}
          </div>

          {currentUser && (
            <div
              className={`flex items-center justify-between gap-2 px-1 ${
                expanded ? "" : "justify-center"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ProfileAvatar
                  icon={currentUser.icon}
                  color={currentUser.color}
                  name={currentUser.name}
                  size="sm"
                />
                {expanded && (
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      {currentUser.name}
                    </p>
                    <p className="text-[10px] text-[#9A968E] truncate">
                      {currentUser.role}
                    </p>
                  </div>
                )}
              </div>

              {expanded && (
                <button
                  type="button"
                  onClick={logout}
                  title="Cambiar de usuario / Cerrar sesión"
                  className="w-7 h-7 rounded-full hover:bg-[#1F1F22] flex items-center justify-center text-[#9A968E] hover:text-white cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Versión de la app + Info hacia el portfolio */}
          <div
            className={`flex items-center ${
              expanded ? "justify-between px-1" : "justify-center"
            } pt-1 text-[10px] text-[#9A968E]`}
          >
            {expanded && (
              <span className="font-mono tracking-tight">
                {APP_VERSION} · {ACTIVE_FLAVOR.baseProduct}
              </span>
            )}
            <a
              href="https://ian-pontorno-portfolio.vercel.app/"
              target="_blank"
              rel="noreferrer"
              title="Acerca del autor — Ian Pontorno"
              className="w-6 h-6 rounded-full bg-[#1C1C1F] hover:bg-[#2C2C30] flex items-center justify-center text-[#9A968E] hover:text-white transition-colors"
            >
              <Info className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </motion.aside>

      {/* Móvil: Barra flotante inferior */}
      <nav className="lg:hidden fixed bottom-3 left-3 right-3 z-40 bg-[#121212] text-[#F7F5F0] rounded-full px-2 py-1.5 flex items-center justify-around shadow-[0_12px_30px_rgba(0,0,0,0.28)]">
        {NAV_ITEMS.slice(0, 5).map(({ href, label, Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`relative flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors ${
                active ? "text-[#121212]" : "text-[#B4B0A8]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-nav-pill"
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute inset-0 rounded-full bg-[#FAF8F3]"
                />
              )}
              <Icon className="w-4 h-4 relative z-10" />
              {active && <span className="relative z-10">{label}</span>}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
