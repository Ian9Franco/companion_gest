"use client";

import React, { useState } from "react";
import { Camera, Eye, EyeOff, Loader2 } from "lucide-react";
import {
  readPendingSignupConsent,
  writePendingSignupConsent,
} from "@/lib/activity/consent";
import {
  PROFILE_COLORS,
  ProfileAvatar,
  type ProfileIconId,
} from "@/components/ui/ProfileIcon";

const INPUT_CLASS =
  "h-11 w-full rounded-xl border border-[#d6cfc0] bg-white px-3.5 text-xs text-[#151310] placeholder:text-[#6e675d] outline-none transition-[border-color,background-color,box-shadow] hover:border-[#b8afa0] focus:border-[#151310]/60 focus:bg-white focus:ring-4 focus:ring-[#151310]/[0.08] [&:-webkit-autofill]:[-webkit-text-fill-color:#151310] [&:-webkit-autofill]:shadow-[inset_0_0_0_100px_#ffffff]";

interface LoginRegisterFormProps {
  hasSupabase: boolean;
  name: string;
  onChangeName: (v: string) => void;
  role: string;
  onChangeRole: (v: string) => void;
  email: string;
  onChangeEmail: (v: string) => void;
  password: string;
  onChangePassword: (v: string) => void;
  showPassword: boolean;
  onToggleShowPassword: () => void;
  anydeskId: string;
  onChangeAnydeskId: (v: string) => void;
  icon: ProfileIconId;
  color: string;
  onChangeColor: (c: string) => void;
  avatarUrl: string;
  onOpenAvatarEditor: () => void;
  error: string;
  notice: string;
  loading: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function LoginRegisterForm({
  hasSupabase,
  name,
  onChangeName,
  role,
  onChangeRole,
  email,
  onChangeEmail,
  password,
  onChangePassword,
  showPassword,
  onToggleShowPassword,
  anydeskId,
  onChangeAnydeskId,
  icon,
  color,
  onChangeColor,
  avatarUrl,
  onOpenAvatarEditor,
  error,
  notice,
  loading,
  onSubmit,
}: LoginRegisterFormProps) {
  const [telemetryConsent, setTelemetryConsent] = useState<boolean>(() => {
    return readPendingSignupConsent() ?? false;
  });

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="flex items-center gap-3">
        <ProfileAvatar
          icon={icon}
          color={color}
          avatarUrl={avatarUrl || undefined}
          size="md"
        />
        <button
          type="button"
          onClick={onOpenAvatarEditor}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e2dccf] bg-white/80 px-3 py-2 text-xs font-bold text-[#151310] transition-colors hover:border-[#151310]/40 hover:bg-white"
        >
          <Camera className="h-3.5 w-3.5" />
          <span>{avatarUrl ? "Cambiar / acomodar foto" : "Subir foto"}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-bold text-[#4a4640]">
            Nombre
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => onChangeName(e.target.value)}
            placeholder="Ej. Ian"
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-[#4a4640]">
            Rol / área
          </label>
          <input
            type="text"
            value={role}
            onChange={(e) => onChangeRole(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-bold text-[#4a4640]">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => onChangeEmail(e.target.value)}
            placeholder="tu@email.com"
            className={INPUT_CLASS}
          />
        </div>
        {hasSupabase ? (
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#4a4640]">
              Contraseña (mín. 8)
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => onChangePassword(e.target.value)}
                placeholder="••••••••"
                className={`${INPUT_CLASS} pr-9`}
              />
              <button
                type="button"
                onClick={onToggleShowPassword}
                aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-[#8d867b] hover:text-[#151310]"
              >
                {showPassword ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#4a4640]">
              AnyDesk ID (opcional)
            </label>
            <input
              type="text"
              value={anydeskId}
              onChange={(e) => onChangeAnydeskId(e.target.value)}
              placeholder="Ej. 842 190 311"
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
        )}
      </div>

      <div>
        <label className="mb-1.5 block text-[11px] font-bold text-[#4a4640]">
          Color personal
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {PROFILE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onChangeColor(c)}
              aria-label={`Elegir color ${c}`}
              className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-transform ${
                color === c ? "scale-110 border-[#151310]" : "border-white"
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#e2dccf] bg-white/70 p-2.5 text-[11px] leading-snug text-[#4a4640]">
        <input
          type="checkbox"
          checked={telemetryConsent}
          onChange={(e) => {
            const next = e.target.checked;
            setTelemetryConsent(next);
            writePendingSignupConsent(next);
          }}
          className="mt-0.5 rounded border-[#c9c1b2] accent-[#141413]"
        />
        <span>
          <strong>Opcional:</strong> si me dejás, Companion anota pantallas abiertas, clics en botones, tipo de dispositivo y conteo de copias para decidir qué mejorar. Nunca registro contraseñas, tokens, chats ni lo que copiás.
        </span>
      </label>

      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-600">
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/12 p-2.5 text-xs font-semibold text-emerald-800"
        >
          {notice}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#141413] text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-45"
      >
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        {loading
          ? "Enviando solicitud..."
          : hasSupabase
            ? "Solicitar acceso"
            : "Crear perfil y entrar"}
      </button>
    </form>
  );
}
