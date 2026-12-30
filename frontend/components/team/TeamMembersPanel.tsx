"use client";

import React, { useEffect, useId, useState } from "react";
import { ChevronDown, Mail, Monitor, PhoneCall, Video } from "lucide-react";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/changePassword";
import { TeamMember } from "@/lib/types";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { CollapsibleGrid } from "@/components/ui/CollapsibleGrid";
import { SlingshotField } from "@/components/ui/slingshot-field";

const STATUS_BADGE: Record<string, { label: string; color: string }> = {
  online: { label: "En línea", color: "#22C55E" },
  offline: { label: "Desconectado", color: "#9A968E" },
  focus: { label: "En foco", color: "#F59E0B" },
  meeting: { label: "En llamada", color: "var(--ui-accent-ink)" },
};

/**
 * Formatea una marca ISO de última conexión en texto amigable en español.
 * Recibe `nowMs` desde un efecto cliente para mantener compatibilidad con prerender.
 */
function formatLastSeen(iso: string | undefined, nowMs: number | null): string {
  if (!iso) return "";
  const seen = new Date(iso);
  if (Number.isNaN(seen.getTime())) return "";

  const timeStr = seen.toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (nowMs === null) {
    return `Última vez ${seen.toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "2-digit",
    })} ${timeStr}`;
  }

  const diffMin = Math.max(0, Math.floor((nowMs - seen.getTime()) / 60_000));
  if (diffMin < 1) return "Última vez recién";
  if (diffMin < 60) return `Última vez hace ${diffMin} min`;

  const now = new Date(nowMs);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;
  const seenMs = seen.getTime();

  if (seenMs >= startToday) return `Última vez hoy ${timeStr}`;
  if (seenMs >= startYesterday) return `Última vez ayer ${timeStr}`;

  const dateStr = seen.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
  });
  return `Última vez ${dateStr} ${timeStr}`;
}

interface TeamMembersPanelProps {
  agencyName: string;
  members: TeamMember[];
  currentUser: TeamMember | null;
  onSaveAnydesk: (anydeskId: string) => void;
  onSaveMeetEmail?: (meetEmail: string) => void;
  onSaveUsername?: (username: string) => Promise<{ ok: boolean; error?: string }>;
  onChangePassword?: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onStartDirectMeet?: (member: TeamMember) => void;
}

/**
 * Directorio del equipo con estado en tiempo real (En línea / En llamada / Desconectado),
 * última vez en línea, accesos rápidos a Mail, Meet y AnyDesk ID.
 */
export function TeamMembersPanel({
  agencyName,
  members,
  currentUser,
  onSaveAnydesk,
  onSaveMeetEmail,
  onSaveUsername,
  onChangePassword,
  onStartDirectMeet,
}: TeamMembersPanelProps) {
  const [myAnydesk, setMyAnydesk] = useState(currentUser?.anydeskId ?? "");
  const [myMeetEmail, setMyMeetEmail] = useState(currentUser?.meetEmail ?? "");
  const [myUsername, setMyUsername] = useState(currentUser?.username ?? "");
  const [usernameError, setUsernameError] = useState("");
  const [usernameSaving, setUsernameSaving] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordServerError, setPasswordServerError] = useState("");
  const passwordPanelId = useId();
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setMyUsername(currentUser?.username ?? ""), 0);
    return () => window.clearTimeout(t);
  }, [currentUser?.username, currentUser?.id]);

  useEffect(() => {
    const t = window.setTimeout(() => setMyMeetEmail(currentUser?.meetEmail ?? ""), 0);
    return () => window.clearTimeout(t);
  }, [currentUser?.meetEmail, currentUser?.id]);

  useEffect(() => {
    const initial = window.setTimeout(() => setNowMs(Date.now()), 0);
    const interval = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, []);

  return (
    <div className="rounded-2xl ui-panel p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A968E]">
          Equipo {agencyName} · Meet, Mail & AnyDesk
        </p>
      </div>

      {currentUser && onSaveUsername && (
        <div className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A968E] shrink-0">
              Usuario
            </span>
            <input
              type="text"
              value={myUsername}
              onChange={(e) => {
                setMyUsername(e.target.value);
                setUsernameError("");
              }}
              placeholder="ej. companion"
              autoComplete="username"
              className="flex-1 bg-transparent text-xs font-mono focus:outline-none lowercase"
            />
            <button
              type="button"
              disabled={usernameSaving}
              onClick={() => {
                setUsernameSaving(true);
                void onSaveUsername(myUsername).then((res) => {
                  setUsernameSaving(false);
                  if (!res.ok && res.error) setUsernameError(res.error);
                  else setUsernameError("");
                });
              }}
              className="rounded-lg bg-[#141413] text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer disabled:opacity-50"
            >
              {usernameSaving ? "..." : "Guardar"}
            </button>
          </div>
          <p className="text-[10px] text-[#9A968E]">
            3–30 caracteres: letras, números, punto, guión y guión bajo. Lo usás para iniciar sesión.
          </p>
          {usernameError && (
            <p className="text-[10px] font-semibold text-[#EF4444]">{usernameError}</p>
          )}
        </div>
      )}

      {currentUser && onChangePassword && (
        <div className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] overflow-hidden">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 p-2.5 text-left cursor-pointer hover:bg-white/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A1426]/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F3]"
            aria-expanded={passwordOpen}
            aria-controls={passwordPanelId}
            onClick={() => {
              setPasswordOpen((open) => {
                if (open) setPasswordServerError("");
                return !open;
              });
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && passwordOpen) {
                e.preventDefault();
                setPasswordOpen(false);
                setPasswordServerError("");
              }
            }}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A968E]">
              Cambiar contraseña
            </span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 text-[#9A968E] transition-transform duration-300 motion-reduce:transition-none ${
                passwordOpen ? "rotate-180" : ""
              }`}
              aria-hidden
            />
          </button>
          <CollapsibleGrid open={passwordOpen} innerClassName="px-2.5 pb-2.5">
            <div
              id={passwordPanelId}
              className="slingshot-shadcn-scope min-w-0 pt-1"
              role="region"
              aria-label="Cambiar contraseña"
            >
              <SlingshotField
                variant="changePassword"
                hideHeader
                minLength={MIN_PASSWORD_LENGTH}
                blocklist={[]}
                stretch={1}
                spread={0.85}
                gravity={0.9}
                externalError={passwordServerError}
                className="border-[#E6E2D8] bg-white/70 shadow-none from-white/80"
                copy={{
                  title: "Cambiar contraseña",
                  description: `Mínimo ${MIN_PASSWORD_LENGTH} caracteres. Seguís con la sesión iniciada.`,
                  password: "Nueva contraseña",
                  submit: "Cambiar contraseña",
                  checking: "Guardando…",
                  done: "Contraseña actualizada",
                  empty: `Al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
                  common: "Patrón muy común. Probá con más longitud.",
                  repeat: "Fácil de adivinar. Usá palabras distintas.",
                  short: "Corta. Faltan {words} {word} más.",
                  strong: "Lista para guardar.",
                  outCommon: "Muy débil: patrón común. Sumá longitud.",
                  outShort: "Muy débil: muy corta.",
                  missing: "Escribí la nueva contraseña.",
                  failed: "Algo falló. Intentá de nuevo.",
                  show: "Ver contraseña",
                  hide: "Ocultar contraseña",
                }}
                onSubmit={async ({ currentPassword, newPassword }) => {
                  setPasswordServerError("");
                  const res = await onChangePassword(currentPassword, newPassword);
                  if (!res.ok && res.error) setPasswordServerError(res.error);
                  return res.ok;
                }}
                onSuccess={() => {
                  setPasswordServerError("");
                  setPasswordOpen(false);
                }}
              />
            </div>
          </CollapsibleGrid>
        </div>
      )}

      {currentUser && onSaveMeetEmail && (
        <div className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A968E] shrink-0 max-w-[4.5rem] leading-tight">
              Email para Google Meet
            </span>
            <input
              type="email"
              value={myMeetEmail}
              onChange={(e) => setMyMeetEmail(e.target.value)}
              placeholder="ej. tu@gmail.com"
              autoComplete="email"
              className="flex-1 bg-transparent text-xs focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onSaveMeetEmail(myMeetEmail)}
              className="rounded-lg bg-[#141413] text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer"
            >
              Guardar
            </button>
          </div>
          <p className="text-[10px] text-[#9A968E]">
            Email para Google Meet: si lo dejás vacío, las invitaciones y avisos de Meet usan tu
            email de login ({currentUser.email || "sin email"}).
          </p>
        </div>
      )}

      {currentUser && (
        <div className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5 flex items-center gap-2">
          <Monitor className="w-3.5 h-3.5 text-[#5C5A55] shrink-0" />
          <input
            type="text"
            value={myAnydesk}
            onChange={(e) => setMyAnydesk(e.target.value)}
            placeholder="Tu AnyDesk ID..."
            className="flex-1 bg-transparent text-xs font-mono focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onSaveAnydesk(myAnydesk)}
            className="rounded-lg bg-[#141413] text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer"
          >
            Guardar ID
          </button>
        </div>
      )}

      <div className="space-y-2.5">
        {members.map((m) => {
          const st = STATUS_BADGE[m.status] ?? STATUS_BADGE.offline;
          const cleanAnydesk = (m.anydeskId ?? "").replace(/\s+/g, "");
          const lastSeenLabel =
            m.status === "offline" ? formatLastSeen(m.lastSeenAt, nowMs) : "";

          return (
            <div
              key={m.id}
              className="rounded-xl border border-[#E6E2D8] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ProfileAvatar
                    icon={m.icon}
                    color={m.color}
                    avatarUrl={m.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#141413] truncate inline-flex items-center gap-1.5">
                      <span>{m.name}</span>
                      {m.isAgent && (
                        <span className="rounded bg-[#E5DEFF] text-[#4C1D95] px-1.5 py-0.2 text-[9px] font-extrabold uppercase">
                          IA
                        </span>
                      )}
                    </p>
                    {!m.isAgent && m.email ? (
                      <p className="text-[10px] text-[#5C5A55] truncate">{m.email}</p>
                    ) : null}
                    {lastSeenLabel && (
                      <p className="text-[10px] text-[#9A968E] truncate mt-0.5">
                        {lastSeenLabel}
                      </p>
                    )}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                    m.status === "meeting"
                      ? "ui-accent-soft"
                      : "bg-[#FAF8F3] text-[#5C5A55]"
                  }`}
                >
                  {m.status === "meeting" ? (
                    <PhoneCall className="w-2.5 h-2.5 text-[var(--ui-accent-ink)]" />
                  ) : (
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: st.color }}
                    />
                  )}
                  {st.label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!m.isAgent && m.email ? (
                  <a
                    href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`[${agencyName}] `)}`}
                    title={`Enviar mail a ${m.email}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--ui-action-bg)] hover:text-[var(--ui-action-text)] hover:border-[var(--ui-action-bg)] px-2.5 py-1 text-[10px] font-bold transition-colors"
                  >
                    <Mail className="w-3 h-3" /> Enviar mail
                  </a>
                ) : (
                  <span
                    title="Este integrante no tiene correo configurado"
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] text-[var(--text-muted)] border border-[var(--border-subtle)] px-2.5 py-1 text-[10px] font-bold opacity-60 cursor-not-allowed"
                  >
                    <Mail className="w-3 h-3" /> Sin mail
                  </span>
                )}
                {onStartDirectMeet && m.id !== currentUser?.id && !m.isAgent ? (
                  <button
                    type="button"
                    onClick={() => onStartDirectMeet(m)}
                    title={`Iniciar Google Meet directo con ${m.name}`}
                    className="keep-light inline-flex items-center gap-1 rounded-lg bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#14532D] px-2.5 py-1 text-[10px] font-bold cursor-pointer transition-colors"
                  >
                    <Video className="w-3 h-3" /> Meet
                  </button>
                ) : (
                  <a
                    href="https://meet.google.com/new"
                    target="_blank"
                    rel="noreferrer"
                    title="Abrir nueva sala de Google Meet"
                    className="keep-light inline-flex items-center gap-1 rounded-lg bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#14532D] px-2.5 py-1 text-[10px] font-bold transition-colors"
                  >
                    <Video className="w-3 h-3" /> Meet
                  </a>
                )}
                {cleanAnydesk && (
                  <a
                    href={`anydesk:${cleanAnydesk}`}
                    title={`Conectar por AnyDesk (${m.anydeskId})`}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FAD4C0] text-[#7C2D12] px-2.5 py-1 text-[10px] font-bold font-mono"
                  >
                    <Monitor className="w-3 h-3" /> {m.anydeskId}
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
