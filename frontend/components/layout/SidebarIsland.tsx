"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Coins,
  Cloud,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquareHeart,
  UserCog,
} from "lucide-react";
import { MOTION_EASING, MOTION_SPRINGS, useSurfaceMotion } from "@/lib/motion/presets";
import { APP_BUILD_REF, APP_VERSION, useAppStore } from "@/lib/store";
import { patchLastView, readLastViews } from "@/lib/viewCache";
import { isPlannerPublication, TASK_ASSIGNEE_QUERY } from "@/lib/taskAssignees";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { AvatarEditorModal } from "@/components/ui/AvatarEditorModal";
import { CompanionLogo } from "@/components/ui/CompanionLogo";
import { RotatingClientsIcon } from "./RotatingClientsIcon";
import { RotatingResourcesIcon } from "./RotatingResourcesIcon";
import { startCompanionTour } from "@/lib/tour/tourSteps";
import {
  getLatestWhatsNewRelease,
  getUnseenWhatsNewRelease,
  startWhatsNewTour,
} from "@/lib/tour/whatsNewUpdates";
import type { Season } from "@/lib/seasonalEvents";
import { HolidayHat, NewYearSky, SidebarSeason } from "./SidebarSeason";
import { SeasonPicker } from "./SeasonPicker";
import { SidebarMediaWidget } from "./SidebarMediaWidget";
import { SectionNavLink } from "./SectionNavLink";
import { LiquidNavbar, type LiquidNavItem, type NimbusFx } from "@/components/ui/liquid-glass-navbar";
import { useLiquidGlassTheme } from "@/lib/liquidGlassTheme";
import type { SidebarSide } from "@/lib/sidebarDock";

const NAV_ITEMS: {
  href: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  fx: NimbusFx;
}[] = [
  { href: "/", label: "Dashboard", Icon: LayoutDashboard, fx: "glow" },
  { href: "/planner", label: "Planificador", Icon: CalendarDays, fx: "pop" },
  { href: "/pauta", label: "Pauta", Icon: Megaphone, fx: "plane" },
  { href: "/clients", label: "Clientes", Icon: RotatingClientsIcon, fx: "spin" },
  { href: "/tasks", label: "Tareas", Icon: CheckSquare, fx: "drop" },
  { href: "/resources", label: "Recursos", Icon: RotatingResourcesIcon, fx: "spin" },
  { href: "/team", label: "Equipo", Icon: MessageSquareHeart, fx: "wave" },
];

/**
 * Barra lateral flotante con scroll independiente.
 * En modo Noche invierte su paleta a marfil claro (#F2EFE9) sobre el lienzo oscuro.
 */
export function SidebarIsland({
  season,
  effectsPaused,
  onPause,
  side = "left",
  onSideChange,
  onDragPreviewSide,
  onExpandedChange,
}: {
  season: Season | null;
  effectsPaused: boolean;
  onPause: (value: boolean) => void;
  side?: SidebarSide;
  onSideChange?: (next: SidebarSide) => void;
  onDragPreviewSide?: (preview: SidebarSide | null) => void;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const surfaceMotion = useSurfaceMotion();
  const { enabled: liquidGlass } = useLiquidGlassTheme();
  const [navTone, setNavTone] = useState<"light" | "dark">("light");
  const [expanded, setExpanded] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const isHoveredRef = useRef(false);
  const isDraggingRef = useRef(false);

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!onSideChange || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'a, button, input, select, textarea, label, [role="button"], [role="menuitem"], dialog',
      )
    ) {
      return;
    }

    const startX = e.clientX;
    let dragged = false;
    let preview: SidebarSide = side;

    const onMove = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - startX) > 18) {
        dragged = true;
        isDraggingRef.current = true;
      }
      if (dragged) {
        preview = ev.clientX >= window.innerWidth / 2 ? "right" : "left";
        onDragPreviewSide?.(preview);
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      onDragPreviewSide?.(null);
      if (dragged && preview !== side) {
        onSideChange(preview);
      }
      isDraggingRef.current = false;
      if (!isHoveredRef.current && !userMenuOpen) {
        setExpanded(false);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  useEffect(() => {
    onExpandedChange?.(expanded);
  }, [expanded, onExpandedChange]);

  useEffect(() => {
    if (!userMenuOpen && !isHoveredRef.current && !isDraggingRef.current) {
      setExpanded(false);
    }
  }, [userMenuOpen]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setUserMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [userMenuOpen]);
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
    // Si ya estamos dentro de una ficha 360°, tocar "Clientes" vuelve al listado.
    if (pathname.startsWith("/clients/")) return "/clients";
    // Desde otra sección, si había una ficha 360° abierta, volvemos directo a esa ficha para seguir editando.
    const savedId = selectedFlavorId
      ? readLastViews(selectedFlavorId).clients?.activeClientId
      : null;
    if (savedId && clients.some((c) => c.id === savedId)) {
      return `/clients/${savedId}`;
    }
    return "/clients";
  };

  const handleNavSectionClick = (href: string) => {
    if (href === "/clients" && pathname.startsWith("/clients/") && selectedFlavorId) {
      patchLastView(selectedFlavorId, "clients", { activeClientId: null });
    }
  };


  // Conteo real de tareas pendientes (excluyendo completadas, descartadas, finalizadas y clientes archivados)
  const archivedClientIds = React.useMemo(
    () => new Set(clients.filter((c) => c.archivedAt).map((c) => c.id)),
    [clients]
  );
  const { myPendingCount, myPlannerCount, myTaskCount, teamPendingCount } = React.useMemo(() => {
    const activePending = tasks.filter(
      (t) =>
        (!t.clientId || !archivedClientIds.has(t.clientId)) &&
        t.status !== "completada" &&
        t.status !== "descartada" &&
        t.status !== "finalizada"
    );
    const mine = currentUser
      ? activePending.filter((t) => t.assigneeIds.includes(currentUser.id))
      : activePending;
    const myPendingCount = mine.length;
    const myPlannerCount = currentUser
      ? mine.filter((t) => isPlannerPublication(t)).length
      : 0;
    const myTaskCount = myPendingCount - myPlannerCount;
    return {
      myPendingCount,
      myPlannerCount,
      myTaskCount,
      teamPendingCount: activePending.length,
    };
  }, [tasks, archivedClientIds, currentUser]);

  const pendingBadgeHref =
    myPlannerCount > 0
      ? `/planner?${TASK_ASSIGNEE_QUERY}=mine`
      : `/tasks?${TASK_ASSIGNEE_QUERY}=${
          myPendingCount > 0 ? "mine" : "team"
        }&allDates=1&type=all&pendingOnly=1&prioritize=alta`;

  const navItems = useMemo(
    () =>
      activeFlavor.features.commissions
        ? [...NAV_ITEMS, { href: "/commissions", label: "Comisiones", Icon: Coins, fx: "drop" as NimbusFx }]
        : NAV_ITEMS,
    [activeFlavor.features.commissions],
  );

  useEffect(() => {
    const syncTone = () => {
      const theme = document.documentElement.getAttribute("data-theme");
      setNavTone(theme === "night" ? "dark" : "light");
    };
    const t = window.setTimeout(syncTone, 0);
    const observer = new MutationObserver(syncTone);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => {
      window.clearTimeout(t);
      observer.disconnect();
    };
  }, []);

  const activeMobileIndex = useMemo(() => {
    const idx = navItems.findIndex(({ href }) =>
      href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`),
    );
    return idx >= 0 ? idx : 0;
  }, [navItems, pathname]);

  const liquidMobileItems: LiquidNavItem[] = useMemo(
    () =>
      navItems.map(({ href, label, Icon, fx }) => ({
        href,
        label,
        fx,
        icon: <Icon className="w-[18px] h-[18px]" />,
      })),
    [navItems],
  );

  // La colorimetría por flavor y horario vive en `styles/tokens.css`
  // ([data-flavor="palo-alto" | "fanger"][data-theme="morning" | "afternoon" | "night"])
  return (
    <>
      <SidebarFrame
        expanded={expanded}
        season={season}
        effectsPaused={effectsPaused}
        onMouseEnter={() => {
          isHoveredRef.current = true;
          setExpanded(true);
        }}
        onMouseLeave={() => {
          isHoveredRef.current = false;
          if (!isDraggingRef.current && !userMenuOpen) {
            setExpanded(false);
          }
        }}
        onPointerDown={handleSurfacePointerDown}
      >
        <div>
          {/* Marca Flavor (sin botones de colapso ni dock: expande al hover, arrastra desde espacio libre) */}
          <div
            className="relative flex items-center justify-start px-1.5 py-2 mb-4"
          >
            <Link href="/" className="flex min-w-0 items-center gap-2.5">
              <span className="relative flex shrink-0">
                {season === "doomsday-christmas" && <HolidayHat />}
                {season === "new-year" && <span className="year-badge" aria-hidden="true">2027</span>}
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
              </span>
              <motion.div
                initial={false}
                animate={{
                  opacity: expanded ? 1 : 0,
                  x: surfaceMotion.isReduced ? 0 : expanded ? 0 : -6,
                }}
                transition={
                  surfaceMotion.isReduced
                    ? surfaceMotion.panel
                    : {
                        duration: expanded ? 0.2 : 0.11,
                        delay: expanded ? 0.03 : 0,
                        ease: MOTION_EASING.editorial,
                      }
                }
                aria-hidden={!expanded}
                className="leading-tight whitespace-nowrap min-w-0 overflow-hidden"
              >
                <span className="font-editorial text-[15px] font-bold tracking-tight block text-[var(--text-sidebar)] leading-[1.1]">
                  {activeFlavor.agencyName}
                </span>
                <span className="text-[9px] uppercase tracking-widest text-[var(--text-sidebar-muted)] font-semibold">
                  by {activeFlavor.baseProduct}
                </span>
              </motion.div>
            </Link>
          </div>

          {/* Navegación */}
          <nav data-tour="navigation" className="space-y-1">
            {navItems.map(({ href, label, Icon }, navIndex) => (
              <SectionNavLink
                key={href}
                href={href}
                resolveHref={resolveNavHref}
                onSectionClick={handleNavSectionClick}
                pendingClassName=""
                className="group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13.5px] font-medium transition-colors [@media(hover:hover)]:hover:bg-[var(--bg-sidebar-hover)]"
                activeClassName="[@media(hover:hover)]:hover:!bg-transparent"
              >
                {({ active }) => (
                  <>
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-card"
                        transition={surfaceMotion.layout}
                        className="sidebar-active-pill pointer-events-none absolute inset-0 rounded-xl bg-[var(--bg-sidebar-active)]"
                      />
                    )}
                    <motion.span
                      whileHover={surfaceMotion.isReduced ? undefined : { x: active ? 0 : 2 }}
                      whileTap={surfaceMotion.whileTap}
                      transition={surfaceMotion.press}
                      className={`relative z-10 flex items-center gap-3 w-full ${
                        active
                          ? "text-[var(--text-sidebar-active)]"
                          : "text-[var(--text-sidebar-muted)] [@media(hover:hover)]:group-hover:text-[var(--text-sidebar)]"
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                          active
                            ? "sidebar-active-icon bg-[var(--text-sidebar-active)] text-[var(--bg-sidebar-active)]"
                            : "bg-[var(--bg-sidebar-card)] text-[var(--text-sidebar-muted)] [@media(hover:hover)]:group-hover:text-[var(--text-sidebar)]"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <motion.span
                        initial={false}
                        animate={{
                          opacity: expanded ? 1 : 0,
                          x: surfaceMotion.isReduced ? 0 : expanded ? 0 : -6,
                        }}
                        transition={
                          surfaceMotion.isReduced
                            ? surfaceMotion.panel
                            : {
                                duration: expanded ? 0.2 : 0.11,
                                delay: expanded ? 0.04 + navIndex * surfaceMotion.labelStagger : 0,
                                ease: [0.22, 1, 0.36, 1],
                              }
                        }
                        className="whitespace-nowrap font-bold"
                      >
                        {label}
                      </motion.span>
                    </motion.span>
                  </>
                )}
              </SectionNavLink>
            ))}
          </nav>
        </div>

        {season === "new-year" && <NewYearSky paused={effectsPaused} />}

        {/* Pie: Música + Sync + Perfil + Versión */}
        <div className="pt-4 border-t border-black/10 space-y-2.5">
          <SidebarMediaWidget expanded={expanded} />

          {(() => {
            const latest = getLatestWhatsNewRelease();
            if (!latest) return null;
            const hasUnseen = Boolean(getUnseenWhatsNewRelease(currentUser?.id));
            return (
              <button
                type="button"
                onClick={() => startWhatsNewTour()}
                title={`Ver novedades: ${latest.label}`}
                aria-label={`Ver novedades: ${latest.label}`}
                className="relative flex h-10 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-xl border border-[#ff9d3b]/40 bg-[#2a1609]/85 pl-[14px] pr-2.5 text-left text-[#fdf1dc] shadow-[0_6px_18px_-8px_rgba(255,140,40,0.45)] transition-all hover:border-[#ff9d3b]/70 hover:bg-[#3a1e0c]"
              >
                <span className="relative shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/miss_minutes/miss_minutes_logo.png"
                    alt="Miss Minutes"
                    className="size-5 rounded-full object-cover ring-1 ring-[#ff9d3b]/70"
                  />
                  {hasUnseen ? (
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-[#ff9d3b] ring-2 ring-[#2a1609] animate-pulse"
                    />
                  ) : null}
                </span>
                <motion.div
                  initial={false}
                  animate={{ opacity: expanded ? 1 : 0, x: surfaceMotion.isReduced ? 0 : expanded ? 0 : -6 }}
                  transition={surfaceMotion.isReduced ? surfaceMotion.panel : {
                    duration: expanded ? 0.2 : 0.11,
                    delay: expanded ? 0.04 : 0,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  aria-hidden={!expanded}
                  className="min-w-0 whitespace-nowrap"
                >
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#ffb35c] leading-tight truncate">
                    {hasUnseen ? "Nueva update · TVA" : "Novedades · TVA"}
                  </p>
                  <p className="text-[10px] text-[#f2d6b3]/85 truncate leading-tight">
                    {latest.label}
                  </p>
                </motion.div>
              </button>
            );
          })()}

          <Link
            href={pendingBadgeHref}
            title={
              isBusy
                ? "Modo ocupado activo — clic para ver tareas"
                : myPlannerCount > 0
                  ? `${myPlannerCount} planificación${myPlannerCount === 1 ? "" : "es"} tuya${myTaskCount > 0 ? ` · ${myTaskCount} tarea${myTaskCount === 1 ? "" : "s"}` : ""}`
                  : `${myPendingCount} tareas pendientes tuyas · ${teamPendingCount} del equipo`
            }
            className="flex h-11 items-center gap-3 overflow-hidden rounded-xl bg-[var(--bg-sidebar-card)] hover:bg-[var(--bg-sidebar-hover)] pl-[19px] pr-2.5 transition-colors"
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                isOffline
                  ? "bg-[#9A968E]"
                  : isBusy
                  ? "bg-[var(--ui-sidebar-indicator)]"
                  : pendingMutations > 0
                  ? "bg-[#3B82F6] animate-pulse"
                  : myPlannerCount > 0
                  ? "bg-[#F59E0B]"
                  : myPendingCount > 0
                    ? "bg-[#3B82F6]"
                    : "bg-[#22C55E]"
              }`}
            />
            <motion.div
              initial={false}
              animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -6 }}
              transition={{
                duration: expanded ? 0.22 : 0.12,
                delay: expanded ? 0.04 : 0,
                ease: MOTION_EASING.editorial,
              }}
              aria-hidden={!expanded}
              className="min-w-0 whitespace-nowrap"
            >
              <p className="text-[11px] font-semibold text-[var(--text-sidebar)] truncate leading-tight">
                {isOffline
                  ? "Sin conexión"
                  : isBusy
                  ? "En llamada · Ocupado"
                  : pendingMutations > 0
                  ? "Sincronizando..."
                  : myPlannerCount > 0
                    ? `${myPlannerCount} planif. pendiente${myPlannerCount === 1 ? "" : "s"}`
                    : myPendingCount === 0
                      ? "Al día"
                      : `${myPendingCount} ${myPendingCount === 1 ? "pendiente" : "pendientes"}`}
              </p>
              <p className="text-[10px] text-[var(--text-sidebar-muted)] truncate tabular-nums leading-tight mt-0.5">
                {isBusy
                  ? "Avisos silenciados"
                  : teamPendingCount === 0
                  ? "Sin tareas pendientes"
                  : myPendingCount > 0
                  ? `${teamPendingCount} en total (equipo)`
                  : `0 tuyas · ${teamPendingCount} equipo`}
              </p>
            </motion.div>
          </Link>

          {currentUser && (
            <div ref={userMenuRef} className="space-y-1.5">
              {userMenuOpen && expanded && (
                <div
                  role="menu"
                  aria-label="Menú de usuario"
                  className="rounded-xl border border-[var(--text-sidebar)]/15 bg-[var(--bg-sidebar-card)] p-1 shadow-lg space-y-0.5"
                >
                  <Link
                    href="/bitacora"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-hover)] transition-colors"
                  >
                    <ClipboardList className="w-3.5 h-3.5 shrink-0 text-[var(--text-sidebar-muted)]" />
                    <span>Bitácora</span>
                  </Link>
                  <Link
                    href="/tva"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-hover)] transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <img
                        src="/miss_minutes/miss_minutes_logo.png"
                        alt=""
                        className="w-4 h-4 shrink-0 rounded-full object-cover"
                      />
                      <span className="truncate">TVA · Pipeline</span>
                    </span>
                    <span className="rounded border border-[#e8751a]/45 bg-[#e8751a]/15 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-[#ff9d3b]">
                      TVA
                    </span>
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setAvatarModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-hover)] transition-colors cursor-pointer text-left"
                  >
                    <UserCog className="w-3.5 h-3.5 shrink-0 text-[var(--text-sidebar-muted)]" />
                    <span>Editar perfil</span>
                  </button>
                </div>
              )}
              <div className="flex h-11 items-center gap-2 overflow-hidden pl-[9px] pr-1">
                <button
                  type="button"
                  onClick={() => {
                    if (!expanded) {
                      setExpanded(true);
                      setUserMenuOpen(true);
                      return;
                    }
                    setUserMenuOpen((v) => !v);
                  }}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  title="Bitácora y perfil"
                  className="flex flex-1 items-center gap-2.5 min-w-0 text-left cursor-pointer hover:opacity-85"
                >
                  <span className="shrink-0">
                    <ProfileAvatar
                      icon={currentUser.icon}
                      color={currentUser.color}
                      avatarUrl={currentUser.avatarUrl}
                      name={currentUser.name}
                      size="sm"
                    />
                  </span>
                  <motion.div
                    initial={false}
                    animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -6 }}
                    transition={{
                      duration: expanded ? 0.22 : 0.12,
                      delay: expanded ? 0.05 : 0,
                      ease: MOTION_EASING.editorial,
                    }}
                    aria-hidden={!expanded}
                    className="min-w-0 whitespace-nowrap"
                  >
                    <p className="text-xs font-semibold truncate text-[var(--text-sidebar)] leading-tight">
                      {currentUser.name}
                    </p>
                    <p className="text-[10px] text-[var(--text-sidebar-muted)] truncate leading-tight mt-0.5">
                      {currentUser.role}
                    </p>
                  </motion.div>
                </button>

                <motion.div
                  initial={false}
                  animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -4 }}
                  transition={{
                    duration: expanded ? 0.2 : 0.1,
                    delay: expanded ? 0.06 : 0,
                    ease: MOTION_EASING.editorial,
                  }}
                  className={`flex shrink-0 items-center gap-0.5 ${expanded ? "" : "pointer-events-none"}`}
                >
                  <Link
                    href="/team?drive=settings"
                    prefetch={false}
                    tabIndex={expanded ? 0 : -1}
                    title="Almacenamiento y conexiones"
                    aria-label="Almacenamiento y conexiones"
                    className="grid size-7 shrink-0 place-items-center rounded-full text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)]"
                  >
                    <Cloud className="size-3.5" />
                  </Link>
                  <motion.button
                    type="button"
                    tabIndex={expanded ? 0 : -1}
                    onClick={logout}
                    title="Cerrar sesión"
                    aria-label="Cerrar sesión"
                    initial="rest"
                    whileHover="hover"
                    whileTap="tap"
                    variants={{
                      rest: { scale: 1 },
                      hover: { scale: 1.08 },
                      tap: { scale: 0.9 },
                    }}
                    transition={MOTION_SPRINGS.snappy}
                    className="w-7 h-7 rounded-full hover:bg-[#EF4444]/15 flex items-center justify-center text-[var(--text-sidebar-muted)] hover:text-[#F87171] cursor-pointer shrink-0 transition-colors"
                  >
                    <motion.span
                      variants={{
                        rest: { x: 0 },
                        hover: { x: 2 },
                        tap: { x: 3.5 },
                      }}
                      transition={MOTION_SPRINGS.snappy}
                      className="inline-flex items-center justify-center"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </motion.span>
                  </motion.button>
                </motion.div>
              </div>
            </div>
          )}

          {/* Pie inferior de altura fija (40px): cero salto vertical al contraer/desplegar */}
          <div className="flex h-10 items-center gap-2.5 overflow-hidden pl-[8px] pr-1 text-[10px] text-[var(--text-sidebar-muted)]">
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

            <motion.div
              initial={false}
              animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -6 }}
              transition={{
                duration: expanded ? 0.22 : 0.12,
                delay: expanded ? 0.05 : 0,
                ease: MOTION_EASING.editorial,
              }}
              aria-hidden={!expanded}
              className={`flex min-w-0 flex-1 items-center justify-between gap-1 whitespace-nowrap ${
                expanded ? "" : "pointer-events-none"
              }`}
            >
              <div className="min-w-0 flex-1 pr-1 flex flex-col leading-tight">
                <span
                  title={
                    APP_BUILD_REF
                      ? `${APP_VERSION} · ${APP_BUILD_REF} · ${activeFlavor.baseProduct}`
                      : `${APP_VERSION} · ${activeFlavor.baseProduct}`
                  }
                  className="font-mono tracking-tight truncate"
                >
                  {APP_VERSION}
                </span>
                <div className="flex items-center gap-1.5 text-[9.5px] font-semibold opacity-75">
                  <button
                    type="button"
                    tabIndex={expanded ? 0 : -1}
                    onClick={() => startCompanionTour()}
                    title="Iniciar tour guiado"
                    className="cursor-pointer hover:opacity-100 hover:underline truncate"
                  >
                    Tour
                  </button>
                  <span aria-hidden>·</span>
                  <Link
                    href="/privacy"
                    tabIndex={expanded ? 0 : -1}
                    title="Política de Privacidad"
                    className="hover:opacity-100 hover:underline truncate"
                  >
                    Privacidad
                  </Link>
                </div>
              </div>
              <SeasonPicker sidebar paused={effectsPaused} onPause={onPause} />
            </motion.div>
          </div>
        </div>
      </SidebarFrame>

      {/* Móvil: barra inferior flotante centrada con LiquidNavbar (Waterline WebGL) */}
      <div className="mobile-bottom-nav-dock lg:hidden fixed inset-x-0 z-40 flex justify-center bottom-[max(0.65rem,env(safe-area-inset-bottom))] px-[max(0.5rem,env(safe-area-inset-left))] pointer-events-none">
        <div data-tour="navigation" className="pointer-events-auto max-w-full">
          <LiquidNavbar
            items={liquidMobileItems}
            active={activeMobileIndex}
            tone={navTone}
            solid={!liquidGlass}
            compact
            onChange={(_idx, item) => {
              if (!item.href) return;
              handleNavSectionClick(item.href);
              router.push(resolveNavHref(item.href));
            }}
          />
        </div>
      </div>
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

const SIDEBAR_COLLAPSED_W = 76;
const SIDEBAR_EXPANDED_W = 236;

function SidebarFrame({
  expanded,
  season,
  effectsPaused,
  onMouseEnter,
  onMouseLeave,
  onPointerDown,
  children,
}: React.PropsWithChildren<{
  expanded: boolean;
  season: Season | null;
  effectsPaused: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
}>) {
  const surfaceMotion = useSurfaceMotion();
  const shellTransition = surfaceMotion.layout;
  const { enabled: glassEnabled } = useLiquidGlassTheme();
  const scrollBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = scrollBodyRef.current;
    if (!list) return;
    const updateScrollEdges = () => {
      const remaining = list.scrollHeight - list.clientHeight;
      list.dataset.scrollable = String(remaining > 1);
      list.dataset.scrollStart = String(list.scrollTop > 1);
      list.dataset.scrollEnd = String(remaining - list.scrollTop > 1);
    };
    updateScrollEdges();
    const ro = new ResizeObserver(updateScrollEdges);
    ro.observe(list);
    list.addEventListener("scroll", updateScrollEdges, { passive: true });
    return () => {
      ro.disconnect();
      list.removeEventListener("scroll", updateScrollEdges);
    };
  }, [expanded]);

  return (
    <motion.aside
      aria-expanded={expanded}
      data-expanded={expanded}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onPointerDown={onPointerDown}
      initial={false}
      animate={{ width: expanded ? SIDEBAR_EXPANDED_W : SIDEBAR_COLLAPSED_W }}
      transition={{ width: shellTransition }}
      className="sidebar-island-frame relative hidden shrink-0 overflow-hidden will-change-[width] bg-[var(--bg-sidebar-island)] text-[var(--text-sidebar)] rounded-[24px] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.28)] select-none cursor-grab active:cursor-grabbing lg:block lg:h-full"
    >
      {glassEnabled && (
        <div
          className="sidebar-island-glass-surface pointer-events-none absolute inset-0 rounded-[inherit]"
          aria-hidden="true"
        />
      )}
      {season && <SidebarSeason key={season} season={season} paused={effectsPaused} />}
      <div
        ref={scrollBodyRef}
        className="sidebar-island-scroll relative z-[1] flex h-full w-full flex-col justify-between overflow-y-auto overflow-x-hidden p-3.5"
      >
        {children}
      </div>
    </motion.aside>
  );
}
