"use client";

import React, { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { readLastViews } from "@/lib/viewCache";
import { ENV_CONFIG } from "@/lib/supabase/config";

const FLAVOR_STORAGE_KEY = "companion_flavor_v1";
const subscribeNoop = () => () => {};

function readCachedFlavorClient(): string {
  try {
    return localStorage.getItem(FLAVOR_STORAGE_KEY) || ENV_CONFIG.activeFlavor;
  } catch {
    return ENV_CONFIG.activeFlavor;
  }
}

function readServerFlavor(): string {
  return ENV_CONFIG.activeFlavor;
}

function Bar({ className = "" }: { className?: string }) {
  return (
    <div
      className={`rounded-lg bg-[var(--border-subtle)]/70 ${className}`}
    />
  );
}

function AccentPill({ className = "" }: { className?: string }) {
  return (
    <div
      className={`rounded-xl bg-[var(--accent-primary)]/20 border border-[var(--accent-primary)]/25 ${className}`}
    />
  );
}

function CardShell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] ${className}`}
    >
      {children}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="xl:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <Bar className="h-8 w-52" />
            <Bar className="h-5 w-36 rounded-full" />
          </div>
          <Bar className="h-9 w-56 rounded-xl" />
        </div>

        {/* Chips de clientes */}
        <div className="flex flex-wrap gap-2">
          <AccentPill className="h-8 w-36 rounded-full" />
          <Bar className="h-8 w-44 rounded-full" />
          <Bar className="h-8 w-36 rounded-full" />
          <Bar className="h-8 w-32 rounded-full" />
        </div>

        {/* 4 KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <CardShell key={i} className="p-4 space-y-3 h-28">
              <div className="flex justify-between">
                <Bar className="h-3.5 w-20" />
                <Bar className="h-4 w-10 rounded-full" />
              </div>
              <Bar className="h-7 w-12" />
              <Bar className="h-2.5 w-24" />
            </CardShell>
          ))}
        </div>

        {/* Pool sin asignar */}
        <CardShell className="p-4 space-y-2.5">
          <Bar className="h-4 w-36" />
          <Bar className="h-11 w-full rounded-xl" />
        </CardShell>

        {/* Producción + Activas */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <CardShell className="p-4 space-y-3 h-64">
            <Bar className="h-4 w-40" />
            {[0, 1, 2, 3, 4].map((i) => (
              <Bar key={i} className="h-5 w-full" />
            ))}
          </CardShell>
          <CardShell className="p-4 space-y-3 h-64">
            <Bar className="h-4 w-36" />
            <Bar className="h-28 w-full rounded-2xl" />
            <Bar className="h-16 w-full rounded-2xl" />
          </CardShell>
        </div>
      </div>

      {/* Rail derecho: Mini calendario + Eventos del día */}
      <div className="xl:col-span-4 space-y-4">
        <CardShell className="p-4 space-y-3">
          <div className="flex justify-between items-center">
            <Bar className="h-5 w-28 rounded-full" />
            <Bar className="h-5 w-12" />
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 28 }).map((_, i) => (
              <Bar key={i} className="h-6 w-full rounded-md" />
            ))}
          </div>
          <AccentPill className="h-9 w-full" />
        </CardShell>
        <CardShell className="p-4 space-y-2.5">
          <Bar className="h-4 w-28" />
          {[0, 1, 2].map((i) => (
            <Bar key={i} className="h-16 w-full rounded-xl" />
          ))}
        </CardShell>
      </div>
    </div>
  );
}

function PlannerSkeleton({ mode }: { mode: "agenda" | "week" | "month" }) {
  return (
    <div className="space-y-4">
      {/* Header Planificador */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Bar className="h-8 w-36" />
          <Bar className="h-9 w-52 rounded-xl" />
        </div>
        <div className="flex items-center gap-2">
          <Bar className="h-9 w-40 rounded-xl" />
          <Bar className="h-9 w-24 rounded-xl" />
          <AccentPill className="h-9 w-28" />
        </div>
      </div>

      {/* Contadores + Modos */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Bar key={i} className="h-8 w-20 rounded-lg" />
          ))}
        </div>
        <div className="flex gap-1.5">
          <Bar className="h-9 w-28 rounded-xl" />
          <Bar className="h-9 w-36 rounded-xl" />
          <Bar className="h-9 w-32 rounded-xl" />
        </div>
      </div>

      {/* Cuerpo según vista cacheada */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className={mode === "agenda" ? "lg:col-span-12" : "lg:col-span-9"}>
          {mode === "agenda" && (
            <CardShell className="p-3 space-y-2">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className="grid grid-cols-[76px_minmax(0,1fr)_auto] items-center gap-3 py-1.5 border-b border-[var(--border-subtle)]/50 last:border-b-0"
                >
                  <Bar className="h-6 w-[76px] rounded-md" />
                  {i % 3 === 1 ? (
                    <Bar className="h-8 w-full rounded-xl" />
                  ) : (
                    <Bar className="h-3 w-4" />
                  )}
                  <div className="flex gap-2">
                    <Bar className="h-5 w-20 rounded-md" />
                    <Bar className="h-5 w-16 rounded-md" />
                  </div>
                </div>
              ))}
            </CardShell>
          )}

          {mode === "week" && (
            <CardShell className="p-4 space-y-4">
              <div className="grid grid-cols-7 gap-2.5">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="space-y-3">
                    <Bar className={`h-11 w-full rounded-xl ${i === 1 ? "opacity-90" : ""}`} />
                    <div className="h-64 rounded-2xl border border-[var(--border-subtle)]/60 p-2 space-y-2">
                      {i === 1 && <Bar className="h-28 w-full rounded-xl" />}
                      {i === 3 && <Bar className="h-20 w-full rounded-xl" />}
                    </div>
                  </div>
                ))}
              </div>
            </CardShell>
          )}

          {mode === "month" && (
            <CardShell className="p-4 space-y-2">
              <div className="grid grid-cols-7 gap-2 pb-1">
                {Array.from({ length: 7 }).map((_, i) => (
                  <Bar key={i} className="h-4 w-10 mx-auto" />
                ))}
              </div>
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: 35 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 rounded-xl border border-[var(--border-subtle)]/70 p-2 space-y-1.5"
                  >
                    <Bar className="h-4 w-6" />
                    {i % 6 === 2 && <Bar className="h-4 w-full rounded-md" />}
                  </div>
                ))}
              </div>
            </CardShell>
          )}
        </div>

        {mode !== "agenda" && (
          <div className="lg:col-span-3 space-y-3">
            <CardShell className="p-4 space-y-3">
              <Bar className="h-5 w-36" />
              <Bar className="h-16 w-full rounded-xl" />
              <Bar className="h-16 w-full rounded-xl" />
            </CardShell>
          </div>
        )}
      </div>
    </div>
  );
}

function TasksSkeleton({ mode }: { mode: "board" | "list" | "client" }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Bar className="h-8 w-56" />
        <Bar className="h-9 w-56 rounded-xl" />
      </div>
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <Bar key={i} className="h-9 w-32 rounded-xl" />
        ))}
      </div>

      {mode === "board" && (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, col) => (
            <CardShell key={col} className="p-3 space-y-2.5 bg-[var(--bg-surface)]/75">
              <div className="flex justify-between items-center">
                <Bar className="h-4 w-24" />
                <Bar className="h-5 w-7 rounded-full" />
              </div>
              {[0, 1, 2].map((card) => (
                <div
                  key={card}
                  className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 space-y-2"
                >
                  <div className="flex gap-1.5">
                    <Bar className="h-4 w-16 rounded-full" />
                    <Bar className="h-4 w-14 rounded-full" />
                  </div>
                  <Bar className="h-4 w-4/5" />
                  <Bar className="h-3 w-2/3" />
                </div>
              ))}
            </CardShell>
          ))}
        </div>
      )}

      {mode === "list" && (
        <div className="space-y-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <CardShell key={i} className="p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-1">
                <Bar className="h-5 w-20 rounded-full" />
                <Bar className="h-4 w-56" />
              </div>
              <Bar className="h-6 w-24 rounded-full" />
            </CardShell>
          ))}
        </div>
      )}

      {mode === "client" && (
        <div className="space-y-4">
          {[0, 1].map((grp) => (
            <div key={grp} className="space-y-2">
              <Bar className="h-5 w-40" />
              <div className="grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
                {[0, 1, 2].map((c) => (
                  <CardShell key={c} className="p-3.5 space-y-2">
                    <Bar className="h-4 w-24 rounded-full" />
                    <Bar className="h-4 w-4/5" />
                  </CardShell>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ClientsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Bar className="h-8 w-44" />
        <div className="flex gap-2">
          <Bar className="h-9 w-36 rounded-xl" />
          <AccentPill className="h-9 w-32" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <CardShell key={i} className="p-5 space-y-3">
            <div className="flex justify-between items-center">
              <Bar className="h-5 w-24 rounded-full" />
              <Bar className="h-6 w-16 rounded-full" />
            </div>
            <Bar className="h-6 w-48" />
            <Bar className="h-4 w-full" />
            <div className="flex gap-2 pt-2">
              <Bar className="h-7 w-24 rounded-full" />
              <Bar className="h-7 w-24 rounded-full" />
            </div>
          </CardShell>
        ))}
      </div>
    </div>
  );
}

function DossierSkeleton() {
  return (
    <div className="space-y-4">
      <CardShell className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Bar className="h-4 w-48" />
          <Bar className="h-8 w-64" />
        </div>
        <div className="flex gap-2">
          <AccentPill className="h-9 w-24 rounded-full" />
          <Bar className="h-9 w-28 rounded-full" />
        </div>
      </CardShell>
      <div className="flex gap-3 border-b border-[var(--border-subtle)] pb-2">
        {[0, 1, 2, 3].map((i) => (
          <Bar key={i} className="h-6 w-32" />
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 space-y-4">
          <CardShell className="p-5 space-y-3 h-48">
            <Bar className="h-4 w-36" />
            <div className="grid grid-cols-2 gap-2.5">
              <Bar className="h-14 w-full rounded-xl" />
              <Bar className="h-14 w-full rounded-xl" />
            </div>
          </CardShell>
          <CardShell className="p-5 space-y-2.5 h-44">
            <Bar className="h-4 w-44" />
            <Bar className="h-24 w-full rounded-xl" />
          </CardShell>
        </div>
        <div className="xl:col-span-4 space-y-4">
          <CardShell className="p-4 space-y-2.5">
            <Bar className="h-4 w-24" />
            <Bar className="h-16 w-full rounded-xl" />
          </CardShell>
          <CardShell className="p-4 space-y-2.5">
            <Bar className="h-4 w-28" />
            <Bar className="h-24 w-full rounded-xl" />
            <Bar className="h-12 w-full rounded-xl" />
          </CardShell>
        </div>
      </div>
    </div>
  );
}

function ResourcesSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Bar className="h-8 w-44" />
        <div className="flex gap-2">
          <Bar className="h-9 w-40 rounded-xl" />
          <AccentPill className="h-9 w-36" />
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <CardShell key={i} className="p-4 space-y-2">
            <Bar className="h-6 w-6 rounded-lg" />
            <Bar className="h-4 w-28" />
          </CardShell>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <CardShell key={i} className="p-5 space-y-3 h-60">
            <Bar className="h-5 w-28 rounded-full" />
            <Bar className="h-5 w-40" />
            <Bar className="h-28 w-full rounded-xl" />
          </CardShell>
        ))}
      </div>
    </div>
  );
}

function TeamSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Bar className="h-8 w-32" />
        <Bar className="h-8 w-44 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-4">
          <CardShell className="p-4 space-y-2.5">
            <Bar className="h-3.5 w-20" />
            <Bar className="h-8 w-full rounded-lg" />
            <Bar className="h-8 w-3/4 rounded-lg" />
            <Bar className="h-8 w-4/5 rounded-lg" />
          </CardShell>
          <CardShell className="p-4 space-y-2.5">
            <Bar className="h-3.5 w-44" />
            {[0, 1, 2].map((i) => (
              <Bar key={i} className="h-20 w-full rounded-xl" />
            ))}
          </CardShell>
        </div>
        <CardShell className="lg:col-span-7 p-4 flex flex-col justify-between min-h-[460px]">
          <div className="flex justify-between items-center pb-3 border-b border-[var(--border-subtle)]">
            <Bar className="h-5 w-44" />
            <Bar className="h-7 w-28 rounded-full" />
          </div>
          <div className="space-y-3 py-4">
            <Bar className="h-14 w-64 rounded-2xl" />
            <Bar className="h-12 w-52 rounded-2xl ml-auto" />
            <Bar className="h-14 w-72 rounded-2xl" />
          </div>
          <Bar className="h-11 w-full rounded-full" />
        </CardShell>
      </div>
    </div>
  );
}

function CommissionsSkeleton({ tab }: { tab: "summary" | "matrix" | "extras" }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1.5">
          <Bar className="h-8 w-64" />
          <Bar className="h-3.5 w-32" />
        </div>
        <div className="flex gap-2">
          <Bar className="h-9 w-24 rounded-xl" />
          <Bar className="h-9 w-28 rounded-xl" />
          <Bar className="h-9 w-20 rounded-xl" />
        </div>
      </div>
      <div className="flex gap-2">
        <AccentPill className="h-9 w-28" />
        <Bar className="h-9 w-32 rounded-xl" />
        <Bar className="h-9 w-32 rounded-xl" />
      </div>

      {tab === "matrix" ? (
        <CardShell className="p-4 space-y-2.5">
          {Array.from({ length: 7 }).map((_, i) => (
            <Bar key={i} className="h-9 w-full rounded-lg" />
          ))}
        </CardShell>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <CardShell className="lg:col-span-7 p-5 space-y-3">
            <Bar className="h-5 w-56" />
            {Array.from({ length: 8 }).map((_, i) => (
              <Bar key={i} className="h-7 w-full" />
            ))}
          </CardShell>
          <CardShell className="lg:col-span-5 p-5 space-y-3">
            <Bar className="h-4 w-52" />
            <div className="grid grid-cols-2 gap-2.5">
              {Array.from({ length: 8 }).map((_, i) => (
                <Bar key={i} className="h-10 w-full rounded-xl" />
              ))}
            </div>
            <AccentPill className="h-9 w-full" />
          </CardShell>
        </div>
      )}
    </div>
  );
}

/**
 * Skeleton contextual por sección, vista cacheada (`viewCache`), theme (día/tarde/noche)
 * y flavor activo (usa tokens CSS de cada tema).
 */
export function SectionSkeleton() {
  const pathname = usePathname() || "/";
  const flavorId = useSyncExternalStore(subscribeNoop, readCachedFlavorClient, readServerFlavor);
  const isClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
  const cached = isClient ? readLastViews(flavorId) : {};

  let content: React.ReactNode = <DashboardSkeleton />;

  if (pathname.startsWith("/planner")) {
    content = <PlannerSkeleton mode={cached.planner?.mode ?? "agenda"} />;
  } else if (pathname.startsWith("/tasks")) {
    content = <TasksSkeleton mode={cached.tasks?.mode ?? "board"} />;
  } else if (pathname.startsWith("/clients/")) {
    content = <DossierSkeleton />;
  } else if (pathname.startsWith("/clients")) {
    content = <ClientsSkeleton />;
  } else if (pathname.startsWith("/resources")) {
    content = <ResourcesSkeleton />;
  } else if (pathname.startsWith("/team")) {
    content = <TeamSkeleton />;
  } else if (pathname.startsWith("/commissions")) {
    content = <CommissionsSkeleton tab={cached.commissions?.tab ?? "summary"} />;
  }

  return (
    <div
      className="min-w-0 w-full animate-pulse pt-1"
      aria-busy="true"
      aria-live="polite"
    >
      {content}
    </div>
  );
}
