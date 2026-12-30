"use client";

import React, { useEffect, useState } from "react";
import { Eye, EyeOff, Mail, Monitor, PhoneCall, Video } from "lucide-react";
import {
  changePasswordFormErrors,
  hasChangePasswordFormErrors,
} from "@/lib/auth/changePassword";
import { TeamMember } from "@/lib/types";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";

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
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<{
    current?: string;
    newPassword?: string;
    repeat?: string;
  }>({});
  const [passwordFormError, setPasswordFormError] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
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
        <div className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5 space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A968E]">
            Cambiar contraseña
          </p>
          {(["current", "new", "repeat"] as const).map((field) => {
            const label =
              field === "current"
                ? "Contraseña actual"
                : field === "new"
                  ? "Nueva contraseña"
                  : "Repetir nueva contraseña";
            const autoComplete =
              field === "current" ? "current-password" : "new-password";
            const value =
              field === "current"
                ? currentPassword
                : field === "new"
                  ? newPassword
                  : repeatPassword;
            const setValue =
              field === "current"
                ? setCurrentPassword
                : field === "new"
                  ? setNewPassword
                  : setRepeatPassword;
            const fieldKey =
              field === "repeat" ? "repeat" : field === "new" ? "newPassword" : "current";
            const inlineError = passwordFieldErrors[fieldKey];
            return (
              <div key={field} className="space-y-1">
                <label className="text-[10px] font-semibold text-[#5C5A55]">{label}</label>
                <div className="relative">
                  <input
                    type={showPasswords ? "text" : "password"}
                    value={value}
                    onChange={(e) => {
                      setValue(e.target.value);
                      setPasswordFieldErrors((prev) => ({ ...prev, [fieldKey]: undefined }));
                      setPasswordFormError("");
                    }}
                    autoComplete={autoComplete}
                    className="w-full rounded-lg border border-[#E6E2D8] bg-white/60 px-2.5 py-1.5 pr-9 text-xs focus:outline-none focus:border-[#4A1426]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    aria-label={showPasswords ? "Ocultar contraseña" : "Ver contraseña"}
                    title={showPasswords ? "Ocultar contraseña" : "Mostrar contraseña"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9A968E] hover:text-[#141413] p-0.5 cursor-pointer"
                  >
                    {showPasswords ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                {inlineError && (
                  <p className="text-[10px] font-semibold text-[#EF4444]">{inlineError}</p>
                )}
              </div>
            );
          })}
          {passwordFormError && (
            <p className="text-[10px] font-semibold text-[#EF4444]">{passwordFormError}</p>
          )}
          <button
            type="button"
            disabled={passwordSaving}
            onClick={() => {
              const errors = changePasswordFormErrors(
                currentPassword,
                newPassword,
                repeatPassword
              );
              if (hasChangePasswordFormErrors(errors)) {
                setPasswordFieldErrors(errors);
                return;
              }
              setPasswordFieldErrors({});
              setPasswordSaving(true);
              void onChangePassword(currentPassword, newPassword).then((res) => {
                setPasswordSaving(false);
                if (res.ok) {
                  setCurrentPassword("");
                  setNewPassword("");
                  setRepeatPassword("");
                  setPasswordFormError("");
                } else if (res.error) {
                  setPasswordFormError(res.error);
                }
              });
            }}
            className="w-full rounded-lg bg-[#141413] text-white px-2.5 py-1.5 text-[10px] font-bold cursor-pointer disabled:opacity-50"
          >
            {passwordSaving ? "Guardando..." : "Cambiar contraseña"}
          </button>
          <p className="text-[10px] text-[#9A968E]">
            Mínimo 8 caracteres. Vas a seguir con la sesión iniciada.
          </p>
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
