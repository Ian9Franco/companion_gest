"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, Eye } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";

export function TeamWorkloadGrid() {
  const { members, tasks, clients } = useAppStore();
  const archivedClientIds = useMemo(
    () => new Set(clients.filter((c) => c.archivedAt).map((c) => c.id)),
    [clients]
  );

  const statsByMember = useMemo(() => {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
    const map = new Map<
      string,
      { inProgress: number; inReview: number; overdue: number; completed: number }
    >();
    for (const m of members) {
      map.set(m.id, { inProgress: 0, inReview: 0, overdue: 0, completed: 0 });
    }

    for (const t of tasks) {
      if (t.status === "descartada" || t.status === "finalizada") continue;
      if (t.clientId && archivedClientIds.has(t.clientId)) continue;
      const dueKey = t.dueDate?.slice(0, 10) ?? "";
      const isOverdue =
        Boolean(dueKey) && dueKey < todayKey && t.status !== "completada";

      for (const uid of t.assigneeIds ?? []) {
        const entry = map.get(uid);
        if (!entry) continue;
        if (t.status === "en_progreso") entry.inProgress += 1;
        if (t.status === "en_revision") entry.inReview += 1;
        if (isOverdue) entry.overdue += 1;
        if (t.status === "completada") {
          entry.completed += 1;
        }
      }
    }
    return map;
  }, [members, tasks, archivedClientIds]);

  if (members.length === 0) return null;

  return (
    <section className="rounded-2xl ui-panel p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Carga de trabajo por miembro
        </p>
        <Link
          href="/tasks"
          className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
        >
          Ver tablero
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {members.map((member) => {
          const st = statsByMember.get(member.id) ?? {
            inProgress: 0,
            inReview: 0,
            overdue: 0,
            completed: 0,
          };
          return (
            <div
              key={member.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 space-y-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ProfileAvatar
                  icon={member.icon}
                  color={member.color}
                  avatarUrl={member.avatarUrl}
                  size="xs"
                />
                <span className="truncate text-xs font-bold text-[var(--text-primary)]">
                  {member.name}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold tabular-nums">
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-2 py-1 text-[var(--text-secondary)]">
                  <Clock className="size-3 text-sky-500" />
                  {st.inProgress} curso
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-2 py-1 text-[var(--text-secondary)]">
                  <Eye className="size-3 text-amber-500" />
                  {st.inReview} rev.
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-2 py-1 ${
                    st.overdue > 0 ? "text-rose-500" : "text-[var(--text-muted)]"
                  }`}
                >
                  <AlertTriangle className="size-3" />
                  {st.overdue} venc.
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-2 py-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-3" />
                  {st.completed} ok
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
