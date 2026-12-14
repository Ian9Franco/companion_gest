"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  Coins,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  MessageSquareHeart,
  Users,
} from "lucide-react";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { APP_VERSION, useAppStore } from "@/lib/store";
import { patchLastView, readLastViews } from "@/lib/viewCache";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { AvatarEditorModal } from "@/components/ui/AvatarEditorModal";
import { CompanionLogo } from "@/components/ui/CompanionLogo";
import { SidebarMediaWidget } from "./SidebarMediaWidget";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", Icon: LayoutDashboard },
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
  const router = useRouter();
  const [expanded, setExpanded] = useState(true);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const {
    activeFlavor,
    selectedFlavorId,
    isOffline,
    isBusy,
    pendingMutations,
    tasks,
    clients,
    currentUser,
    updateOwnAvatar,
    logout,
  } = useAppStore();

  const resolveNavHref = (href: string) => {
    if (href !== "/clients") return href;
    // Si ya estamos dentro de una ficha 360°, "Clientes" vuelve al directorio en 1 clic
    if (pathname.startsWith("/clients/")) return "/clients";
    // Si venimos de otra sección y había una ficha 360° abierta, volvemos directo a esa ficha
    if (selectedFlavorId) {
      const rememberedId = readLastViews(selectedFlavorId).clients?.activeClientId;
      if (rememberedId && clients.some((c) => c.id === rememberedId)) {
        return `/clients/${rememberedId}`;
      }
    }
    return "/clients";
  };

  const handleNavClick = (href: string) => {
    // Si ya estamos dentro de una ficha 360° (/clients/[id]) y el usuario toca "Clientes",
    // volvemos explícitamente al directorio limpiando la ficha recordada.
    if (href === "/clients" && pathname.startsWith("/clients/") && selectedFlavorId) {
      patchLastView(selectedFlavorId, "clients", { activeClientId: null });
    }
  };


  // Conteo real de tareas pendientes (excluyendo completadas, descartadas, finalizadas y clientes archivados)
  const archivedClientIds = React.useMemo(
    () => new Set(clients.filter((c) => c.archivedAt).map((c) => c.id)),
    [clients]
  );
  const { myPendingCount, teamPendingCount } = React.useMemo(() => {
    const activePending = tasks.filter(
      (t) =>
        (!t.clientId || !archivedClientIds.has(t.clientId)) &&
        t.status !== "completada" &&
        t.status !== "descartada" &&
        t.status !== "finalizada"
    );
    const mine = currentUser
      ? activePending.filter((t) => t.assigneeIds.includes(currentUser.id)).length
      : activePending.length;
    return { myPendingCount: mine, teamPendingCount: activePending.length };
  }, [tasks, archivedClientIds, currentUser]);

  const navItems = activeFlavor.features.commissions
    ? [...NAV_ITEMS, { href: "/commissions", label: "Comisiones", Icon: Coins }]
    : NAV_ITEMS;

  // Prefetch proactivo de todas las secciones y la última ficha 360° para navegación instantánea
  useEffect(() => {
    const timer = window.setTimeout(() => {
      navItems.forEach((item) => {
        router.prefetch(item.href);
      });
      if (selectedFlavorId) {
        const activeClientId = readLastViews(selectedFlavorId).clients?.activeClientId;
        if (activeClientId) {
          router.prefetch(`/clients/${activeClientId}`);
        }
      }
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, selectedFlavorId, activeFlavor.features.commissions]);

  // La colorimetría por flavor y horario vive en `styles/tokens.css`
  // ([data-flavor="palo-alto" | "fanger"][data-theme="morning" | "afternoon" | "night"])
  return (
    <>
      <motion.aside
        animate={{ width: expanded ? 236 : 76 }}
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
              {activeFlavor.id === "companion" ? (
                <CompanionLogo
                  alt={activeFlavor.agencyName}
                  className="w-10 h-10 rounded-xl shadow-xs"
                />
              ) : (
                <img
                  src={activeFlavor.logoDarkBg}
                  alt={activeFlavor.agencyName}
                  className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-xs"
                />
              )}
              {expanded && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="leading-tight min-w-0"
                >
                  <span className="font-editorial text-[15px] font-bold tracking-tight block text-[var(--text-sidebar)] leading-[1.1]">
                    {activeFlavor.agencyName}
                  </span>
                  <span className="text-[9px] uppercase tracking-widest text-[var(--text-sidebar-muted)] font-semibold">
                    by {activeFlavor.baseProduct}
                  </span>
                </motion.div>
              )}
            </Link>

            <motion.button
              type="button"
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              transition={MOTION_SPRINGS.snappy}
              onClick={() => setExpanded((e) => !e)}
              title={expanded ? "Colapsar menú" : "Expandir menú"}
              className="w-7 h-7 rounded-full bg-[var(--bg-sidebar-card)] hover:bg-[var(--bg-sidebar-hover)] flex items-center justify-center text-[var(--text-sidebar-muted)] hover:text-[var(--text-sidebar)] transition-colors cursor-pointer shrink-0 z-20"
            >
              <motion.span
                animate={{ rotate: expanded ? 0 : 180 }}
                transition={MOTION_SPRINGS.snappy}
                className="inline-flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </motion.span>
            </motion.button>
          </div>

          {/* Navegación */}
          <nav className="space-y-1">
            {navItems.map(({ href, label, Icon }) => {
              const active =
                href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={resolveNavHref(href)}
                  prefetch
                  onClick={() => handleNavClick(href)}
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
                  <motion.span
                    whileHover={{ x: active ? 0 : 2 }}
                    whileTap={{ scale: 0.97 }}
                    transition={MOTION_SPRINGS.snappy}
                    className="relative z-10 flex items-center gap-3 w-full"
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                        active
                          ? "bg-[var(--text-sidebar-active)] text-[var(--bg-sidebar-active)]"
                          : "bg-[var(--bg-sidebar-card)] text-[var(--text-sidebar-muted)] group-hover:text-[var(--text-sidebar)]"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    {expanded && (
                      <span className="whitespace-nowrap font-bold">
                        {label}
                      </span>
                    )}
                  </motion.span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Pie: Música + Sync + Perfil + Versión */}
        <div className="pt-4 border-t border-black/10 space-y-2.5">
          <SidebarMediaWidget expanded={expanded} />

          <Link
            href="/tasks"
            title={
              isBusy
                ? "Modo ocupado activo — clic para ver tareas"
                : `${myPendingCount} tareas pendientes tuyas · ${teamPendingCount} del equipo`
            }
            className={`flex items-center gap-2.5 rounded-xl bg-[var(--bg-sidebar-card)] hover:bg-[var(--bg-sidebar-hover)] px-2.5 py-2 transition-colors ${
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
                  ? "bg-[#3B82F6] animate-pulse"
                  : myPendingCount > 0
                  ? "bg-[#F59E0B]"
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
                    : myPendingCount === 0
                    ? "Al día"
                    : `${myPendingCount} ${myPendingCount === 1 ? "pendiente" : "pendientes"}`}
                </p>
                <p className="text-[10px] text-[var(--text-sidebar-muted)] truncate tabular-nums">
                  {isBusy
                    ? "Avisos silenciados"
                    : teamPendingCount === 0
                    ? "Sin tareas pendientes"
                    : myPendingCount > 0
                    ? `${teamPendingCount} en total (equipo)`
                    : `0 tuyas · ${teamPendingCount} equipo`}
                </p>
              </div>
            )}
          </Link>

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
              title="Companion · Acerca del autor — Ian Pontorno"
              className="w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center ring-1 ring-black/10 hover:scale-105 transition-transform shrink-0"
            >
              <CompanionLogo
                alt="Companion · Ian Pontorno"
                className="w-8 h-8 rounded-xl"
              />
            </a>
          </div>
        </div>
      </motion.aside>

      {/* Móvil: Barra flotante inferior */}
      <nav
        aria-label="Secciones"
        className="mobile-bottom-nav lg:hidden fixed z-40 bg-[var(--bg-sidebar-island)] text-[var(--text-sidebar)] rounded-2xl px-1.5 py-1.5 flex items-center justify-between gap-0.5 overflow-x-auto shadow-[0_12px_30px_rgba(0,0,0,0.28)] bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))]"
      >
        {navItems.map(({ href, label, Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={resolveNavHref(href)}
              prefetch
              onClick={() => handleNavClick(href)}
              aria-label={label}
              title={label}
              className={`relative flex min-h-11 items-center justify-center rounded-xl py-2 text-[11px] font-semibold transition-colors ${
                active
                  ? "flex-none shrink-0 gap-1.5 px-3 text-[var(--text-sidebar-active)]"
                  : "flex-1 min-w-0 px-1 text-[var(--text-sidebar-muted)]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-nav-pill"
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute inset-0 rounded-xl bg-[var(--bg-sidebar-active)]"
                />
              )}
              <Icon className="w-4 h-4 relative z-10 shrink-0" />
              {active && (
                <span className="relative z-10 whitespace-nowrap leading-none">
                  {label}
                </span>
              )}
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
