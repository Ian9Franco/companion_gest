"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeftRight,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Coins,
  FolderOpen,
  Info,
  LayoutDashboard,
  LogOut,
  MessageSquareHeart,
  Users,
} from "lucide-react";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { APP_VERSION, useAppStore } from "@/lib/store";
import { getFlavorById } from "@/lib/flavors";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { AvatarEditorModal } from "@/components/ui/AvatarEditorModal";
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
 * Barra lateral flotante con scroll independiente.
 * En modo Noche invierte su paleta a marfil claro (#F2EFE9) sobre el lienzo oscuro.
 */
export function SidebarIsland() {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(true);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const {
    activeFlavor,
    allowedFlavorIds,
    switchAgency,
    isOffline,
    isBusy,
    pendingMutations,
    currentUser,
    resolvedTheme,
    updateOwnAvatar,
    logout,
  } = useAppStore();
  const [switchingAgency, setSwitchingAgency] = useState(false);

  const isNight = resolvedTheme === "night";

  const navItems = activeFlavor.features.commissions
    ? [...NAV_ITEMS, { href: "/commissions", label: "Comisiones", Icon: Coins }]
    : NAV_ITEMS;

  // La colorimetría por flavor y horario vive en `styles/tokens.css`
  // ([data-flavor="palo-alto" | "fanger"][data-theme="morning" | "afternoon" | "night"])
  return (
    <>
      <motion.aside
        animate={{ width: expanded ? 220 : 76 }}
        transition={MOTION_SPRINGS.gentle}
        className="hidden lg:flex flex-col justify-between shrink-0 lg:h-full lg:overflow-y-auto lg:overflow-x-hidden bg-[var(--bg-sidebar-island)] text-[var(--text-sidebar)] rounded-[24px] p-3.5 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.28)] select-none relative transition-colors"
      >
        <div>
          {/* Marca Flavor */}
          <div
            className={`relative flex ${
              expanded
                ? "items-center justify-between px-1.5"
                : "flex-col items-center gap-2"
            } py-2 mb-4`}
          >
            <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
              <img
                src={
                  isNight ? activeFlavor.logoLightBg : activeFlavor.logoDarkBg
                }
                alt={activeFlavor.agencyName}
                className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-xs"
              />
              {expanded && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="leading-tight whitespace-nowrap"
                >
                  <span className="font-editorial text-lg font-bold tracking-tight block text-[var(--text-sidebar)]">
                    {activeFlavor.agencyName}
                  </span>
                  <span className="text-[9px] uppercase tracking-widest text-[var(--text-sidebar-muted)] font-semibold">
                    by {activeFlavor.baseProduct}
                  </span>
                </motion.div>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              title={expanded ? "Colapsar menú" : "Expandir menú"}
              className="w-7 h-7 rounded-full bg-[var(--bg-sidebar-card)] hover:bg-[var(--bg-sidebar-hover)] flex items-center justify-center text-[var(--text-sidebar-muted)] hover:text-[var(--text-sidebar)] transition-colors cursor-pointer shrink-0 z-20"
            >
              {expanded ? (
                <ChevronLeft className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Navegación */}
          <nav className="space-y-1">
            {navItems.map(({ href, label, Icon }) => {
              const active =
                href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13.5px] font-medium transition-colors ${
                    active
                      ? "text-[var(--text-sidebar-active)]"
                      : "text-[var(--text-sidebar-muted)] hover:text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-hover)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebar-active-card"
                      transition={MOTION_SPRINGS.snappy}
                      className="absolute inset-0 rounded-xl bg-[var(--bg-sidebar-active)]"
                    />
                  )}
                  <span
                    className={`relative z-10 w-7 h-7 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                      active
                        ? "bg-[var(--text-sidebar-active)] text-[var(--bg-sidebar-active)]"
                        : "bg-[var(--bg-sidebar-card)] text-[var(--text-sidebar-muted)] group-hover:text-[var(--text-sidebar)]"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  {expanded && (
                    <span className="relative z-10 whitespace-nowrap font-bold">
                      {label}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Pie: Agencia (si multi-agencia) + Música + Sync + Perfil + Versión */}
        <div className="pt-4 border-t border-black/10 space-y-2.5">
          {allowedFlavorIds.length > 1 && (
            <div className="rounded-xl bg-[var(--bg-sidebar-card)] p-1.5 space-y-1">
              {expanded && (
                <p className="px-1.5 text-[9px] font-bold uppercase tracking-wider text-[var(--text-sidebar-muted)] flex items-center gap-1">
                  <ArrowLeftRight className="w-2.5 h-2.5" />
                  Cambiar agencia
                </p>
              )}
              <div className={expanded ? "grid grid-cols-2 gap-1" : "flex flex-col gap-1"}>
                {allowedFlavorIds.map((fid) => {
                  const fl = getFlavorById(fid);
                  const isCurrent = activeFlavor.id === fid;
                  return (
                    <button
                      key={fid}
                      type="button"
                      disabled={isCurrent || switchingAgency}
                      onClick={async () => {
                        setSwitchingAgency(true);
                        await switchAgency(fid);
                        setSwitchingAgency(false);
                      }}
                      title={`Cambiar a ${fl.agencyName}`}
                      className={`rounded-lg px-2 py-1 text-[10px] font-bold truncate transition-colors cursor-pointer disabled:cursor-default ${
                        isCurrent
                          ? "bg-[var(--bg-sidebar-active)] text-[var(--text-sidebar-active)]"
                          : "text-[var(--text-sidebar-muted)] hover:text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-hover)]"
                      }`}
                    >
                      {expanded ? fl.agencyName.split(" ")[0] : fl.agencyName.slice(0, 2).toUpperCase()}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <SidebarMediaWidget expanded={expanded} />

          <div
            className={`flex items-center gap-2.5 rounded-xl bg-[var(--bg-sidebar-card)] px-2.5 py-2 ${
              expanded ? "" : "justify-center"
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                isOffline
                  ? "bg-[#9A968E]"
                  : isBusy
                  ? "bg-[#EC4899]"
                  : pendingMutations > 0
                  ? "bg-[#F59E0B] animate-pulse"
                  : "bg-[#22C55E]"
              }`}
            />
            {expanded && (
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--text-sidebar)] truncate">
                  {isOffline
                    ? "Sin conexión"
                    : isBusy
                    ? "En llamada · Ocupado"
                    : pendingMutations > 0
                    ? "Sincronizando..."
                    : "Al día"}
                </p>
                <p className="text-[10px] text-[var(--text-sidebar-muted)] truncate tabular-nums">
                  {isBusy ? "Avisos silenciados" : `${pendingMutations} pendientes`}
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
              <button
                type="button"
                onClick={() => setAvatarModalOpen(true)}
                title="Cambiar / acomodar foto de perfil"
                className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer hover:opacity-85"
              >
                <ProfileAvatar
                  icon={currentUser.icon}
                  color={currentUser.color}
                  avatarUrl={currentUser.avatarUrl}
                  name={currentUser.name}
                  size="sm"
                />
                {expanded && (
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate text-[var(--text-sidebar)]">
                      {currentUser.name}
                    </p>
                    <p className="text-[10px] text-[var(--text-sidebar-muted)] truncate">
                      {currentUser.role}
                    </p>
                  </div>
                )}
              </button>

              {expanded && (
                <button
                  type="button"
                  onClick={logout}
                  title="Cerrar sesión"
                  className="w-7 h-7 rounded-full hover:bg-[var(--bg-sidebar-hover)] flex items-center justify-center text-[var(--text-sidebar-muted)] hover:text-[var(--text-sidebar)] cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <div
            className={`flex items-center ${
              expanded ? "justify-between px-1" : "justify-center"
            } pt-1 text-[10px] text-[var(--text-sidebar-muted)]`}
          >
            {expanded && (
              <span
                title={`${APP_VERSION} · ${activeFlavor.baseProduct}`}
                className="font-mono tracking-tight truncate min-w-0 pr-1"
              >
                {APP_VERSION}
              </span>
            )}
            <a
              href="https://ian-pontorno-portfolio.vercel.app/"
              target="_blank"
              rel="noreferrer"
              title="Acerca del autor — Ian Pontorno"
              className="w-6 h-6 rounded-full bg-[var(--bg-sidebar-card)] hover:bg-[var(--bg-sidebar-hover)] flex items-center justify-center text-[var(--text-sidebar-muted)] hover:text-[var(--text-sidebar)] transition-colors"
            >
              <Info className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </motion.aside>

      {/* Móvil: Barra flotante inferior */}
      <nav
        aria-label="Secciones"
        className="mobile-bottom-nav lg:hidden fixed z-40 bg-[var(--bg-sidebar-island)] text-[var(--text-sidebar)] rounded-2xl px-1.5 py-1.5 flex items-center justify-between gap-0.5 shadow-[0_12px_30px_rgba(0,0,0,0.28)] bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))]"
      >
        {navItems.map(({ href, label, Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              title={label}
              className={`relative flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-semibold transition-colors ${
                active
                  ? "text-[var(--text-sidebar-active)]"
                  : "text-[var(--text-sidebar-muted)]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-nav-pill"
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute inset-0 rounded-xl bg-[var(--bg-sidebar-active)]"
                />
              )}
              <Icon className="w-4 h-4 relative z-10" />
              {active && <span className="relative z-10">{label}</span>}
            </Link>
          );
        })}
      </nav>
      <AvatarEditorModal
        open={avatarModalOpen}
        initialUrl={currentUser?.avatarUrl}
        onClose={() => setAvatarModalOpen(false)}
        onSave={(compressed) => {
          updateOwnAvatar(compressed);
        }}
      />
    </>
  );
}
