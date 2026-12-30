"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, UserPlus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { FLAVORS } from "@/lib/flavors";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  PROFILE_COLORS,
  ProfileAvatar,
  type ProfileIconId,
  pickRandomProfileIcon,
} from "@/components/ui/ProfileIcon";
import { AvatarEditorModal } from "@/components/ui/AvatarEditorModal";
import { CompanionLogo } from "@/components/ui/CompanionLogo";
import {
  AsciiLiquidStage,
  type AsciiLiquidStageHandle,
} from "@/components/ui/AsciiLiquidStage";
import { LoginRegisterForm } from "@/components/auth/LoginRegisterForm";

const LOGIN_SCENE_STORAGE_KEY = "companion:ascii-login-scene:v1";

const LOGIN_INPUT_CLASS =
  "keep-light h-12 w-full rounded-xl border border-[#d6cfc0] bg-white px-4 text-[14px] text-[#151310] placeholder:text-[#6e675d] outline-none transition-[border-color,background-color,box-shadow] hover:border-[#b8afa0] focus:border-[#151310]/60 focus:bg-white focus:ring-4 focus:ring-[#151310]/[0.08] disabled:cursor-not-allowed disabled:opacity-60 [&:-webkit-autofill]:[-webkit-text-fill-color:#151310] [&:-webkit-autofill]:shadow-[inset_0_0_0_100px_#ffffff]";

/**
 * Pantalla de acceso con estética ASCII Liquid Login:
 * 1) Si no hay flavor guardado en caché, permite elegir el flavor (ej. Palo Alto, Fanger).
 * 2) Al elegir, queda cacheado junto con la sesión. Al cerrar sesión permite cambiar de flavor.
 * 3) Soporta login por usuario o email (Supabase), solicitud de acceso entre flavors,
 *    registro con foto/color y selección de perfil offline.
 */
export function LoginGate() {
  const {
    selectedFlavorId,
    activeFlavor,
    hydrated,
    selectFlavor,
    clearFlavor,
    members,
    loginAs,
    loginWithEmail,
    requestFlavorAccessWithCredentials,
    registerMember,
  } = useAppStore();
  const hasSupabase = isSupabaseConfigured();
  const stageRef = useRef<AsciiLiquidStageHandle>(null);

  const [mode, setMode] = useState<"pick" | "register">(
    !hasSupabase && members.length > 0 ? "pick" : hasSupabase ? "pick" : "register",
  );
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [anydeskId, setAnydeskId] = useState("");
  const [role, setRole] = useState("Marketing & Contenido");
  const [icon, setIcon] = useState<ProfileIconId>("sparkles");
  const [color, setColor] = useState<string>(PROFILE_COLORS[0]);
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [avatarEditorOpen, setAvatarEditorOpen] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [flavorAccessOffer, setFlavorAccessOffer] = useState<string | null>(null);
  const [requestingAccess, setRequestingAccess] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIcon(pickRandomProfileIcon(members.map((member) => member.icon)));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [members]);

  if (!hydrated) {
    return (
      <div className="flex min-h-[100svh] items-center justify-center bg-[#06111c] p-4">
        <span className="font-mono text-xs font-semibold uppercase tracking-widest text-white/60">
          Cargando espacio…
        </span>
      </div>
    );
  }

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setFlavorAccessOffer(null);
    setLoading(true);
    stageRef.current?.ripple(1.5);
    const res = await loginWithEmail(identifier, password);
    setLoading(false);
    if (!res.ok) {
      if (res.canRequestFlavorAccess && res.targetFlavorId) {
        setFlavorAccessOffer(res.targetFlavorId);
      }
      if (res.error) setError(res.error);
    }
  };

  const handleRequestFlavorAccess = async () => {
    if (!flavorAccessOffer || !identifier.trim() || !password) return;
    setError("");
    setNotice("");
    setRequestingAccess(true);
    const res = await requestFlavorAccessWithCredentials(
      identifier,
      password,
      flavorAccessOffer,
    );
    setRequestingAccess(false);
    if (!res.ok) {
      if (res.error) setError(res.error);
      return;
    }
    setFlavorAccessOffer(null);
    if (res.notice) setNotice(res.notice);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setError("");
    setNotice("");
    setLoading(true);
    stageRef.current?.ripple(1.5);
    const assignedIcon = icon || pickRandomProfileIcon(members.map((m) => m.icon));
    const res = await registerMember({
      name,
      email,
      password,
      role,
      icon: assignedIcon,
      color,
      avatarUrl: avatarUrl || undefined,
      anydeskId,
    });
    setLoading(false);
    if (!res.ok && res.error) {
      setError(res.error);
    } else if (res.notice) {
      setNotice(res.notice);
    }
  };

  const lensOverlay = (
    <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-center justify-between gap-2">
      <span className="rounded-full border border-white/15 bg-[#06121f]/55 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-white/80 backdrop-blur-md">
        {selectedFlavorId ? `${activeFlavor.baseProduct} · ${activeFlavor.agencyName}` : "companion_gest"}
      </span>
      <span className="hidden rounded-full border border-white/10 bg-[#06121f]/40 px-2 py-0.5 font-mono text-[9.5px] text-white/55 backdrop-blur-sm sm:inline">
        mantené apretado en el agua
      </span>
    </div>
  );

  // Paso 1: Elegir Flavor (dentro del mismo escenario ASCII Liquid)
  if (!selectedFlavorId) {
    return (
      <AsciiLiquidStage
        ref={stageRef}
        storageKey={LOGIN_SCENE_STORAGE_KEY}
        cardAriaLabel="Selección de espacio"
        lensOverlay={lensOverlay}
        aboveControls={() => (
          <CompanionLogo
            alt="Companion"
            className="h-11 w-11 rounded-xl border border-white/25 shadow-[0_10px_28px_-10px_rgba(0,0,0,0.65)] ring-1 ring-black/15"
          />
        )}
      >
        <div className="flex flex-1 flex-col justify-center space-y-5">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6d665c]">
              companion · selección de espacio
            </p>
            <h1 className="font-editorial mt-1.5 text-[28px] font-bold leading-[1.08] tracking-[-0.02em] text-[#151310] sm:text-[34px]">
              ¿Con qué flavor vas a ingresar?
            </h1>
            <p className="mt-1.5 text-xs text-[#4a4640]">
              Tu elección queda guardada en este navegador para no volver a pedirla.
            </p>
          </div>

          <div className="space-y-2.5">
            {Object.values(FLAVORS).map((fl) => (
              <button
                key={fl.id}
                type="button"
                onClick={() => {
                  stageRef.current?.ripple(1.8);
                  selectFlavor(fl.id);
                }}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#e2dccf] bg-white/80 p-3.5 text-left transition-all hover:border-[#151310]/40 hover:bg-white hover:shadow-sm"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {fl.id === "companion" ? (
                    <CompanionLogo
                      alt={fl.agencyName}
                      className="h-10 w-10 shrink-0 rounded-xl shadow-2xs"
                    />
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={fl.logoLightBg}
                      alt={fl.agencyName}
                      className="h-9 w-auto max-w-[110px] shrink-0 rounded-lg object-contain"
                    />
                  )}
                  <div className="min-w-0">
                    <h2 className="font-editorial truncate text-base font-bold text-[#151310]">
                      {fl.agencyName}
                    </h2>
                    <p className="truncate text-[11px] text-[#4a4640]">{fl.tagline}</p>
                    <div className="mt-1.5 flex items-center gap-1">
                      {[
                        fl.colors.primary,
                        fl.colors.secondary,
                        fl.colors.olive,
                        fl.colors.dustyRose,
                      ].map((hex) => (
                        <span
                          key={hex}
                          className="h-2.5 w-2.5 rounded-full border border-black/10"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#8d867b] transition-transform group-hover:translate-x-0.5 group-hover:text-[#151310]" />
              </button>
            ))}
          </div>
        </div>
      </AsciiLiquidStage>
    );
  }

  // Paso 2: Login / Registro / Perfiles offline
  return (
    <>
      <AsciiLiquidStage
        ref={stageRef}
        storageKey={LOGIN_SCENE_STORAGE_KEY}
        cardAriaLabel={mode === "register" ? "Crear cuenta" : "Iniciar sesión"}
        lensOverlay={lensOverlay}
        aboveControls={() => (
          <CompanionLogo
            alt="Companion"
            className="h-11 w-11 rounded-xl border border-white/25 shadow-[0_10px_28px_-10px_rgba(0,0,0,0.65)] ring-1 ring-black/15"
          />
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              stageRef.current?.ripple(1.3);
              clearFlavor();
            }}
            className="group -ml-1.5 inline-flex h-8 w-fit cursor-pointer items-center gap-1.5 rounded-lg px-1.5 text-[12px] font-medium text-[#151310]/80 transition-opacity hover:text-[#151310]"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
            Cambiar flavor
          </button>

          {activeFlavor.id === "companion" ? (
            <CompanionLogo
              alt={activeFlavor.agencyName}
              className="h-8 w-8 rounded-lg shadow-2xs"
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={activeFlavor.logoLightBg}
              alt={activeFlavor.agencyName}
              className="h-8 w-auto max-w-[120px] rounded-lg object-contain"
            />
          )}
        </div>

        <div className="flex flex-1 flex-col justify-center pt-5">
          <p className="text-[13px] font-semibold leading-tight text-[#4a4640]">
            {mode === "register" ? "Crear cuenta en" : "Ingresar a"}
          </p>
          <h1 className="font-editorial mt-1 text-[30px] font-bold leading-[1.06] tracking-[-0.02em] text-[#151310] sm:text-[36px]">
            {activeFlavor.agencyName}
          </h1>

          {/* Selector de modo */}
          <div className="mt-5 flex gap-1.5 rounded-xl border border-[#e2dccf] bg-white/60 p-1">
            {(hasSupabase || members.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setMode("pick");
                  setError("");
                  setNotice("");
                }}
                style={
                  mode === "pick"
                    ? { backgroundColor: activeFlavor.colors.primary }
                    : undefined
                }
                className={`flex-1 cursor-pointer rounded-lg py-2 text-xs font-bold transition-colors ${
                  mode === "pick" ? "text-white" : "text-[#4a4640] hover:text-[#151310]"
                }`}
              >
                {hasSupabase ? "Iniciar sesión" : "Mi perfil"}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
                setNotice("");
              }}
              style={
                mode === "register"
                  ? { backgroundColor: activeFlavor.colors.primary }
                  : undefined
              }
              className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                mode === "register" ? "text-white" : "text-[#4a4640] hover:text-[#151310]"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Crear cuenta</span>
            </button>
          </div>

          <div className="mt-5">
            {mode === "pick" ? (
              hasSupabase ? (
                <form onSubmit={handleLoginSubmit} className="space-y-3">
                  <div>
                    <label className="sr-only" htmlFor="cg-login-identifier">
                      Usuario o email
                    </label>
                    <input
                      id="cg-login-identifier"
                      type="text"
                      name="username"
                      autoComplete="username"
                      required
                      disabled={loading}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Usuario o email registrado"
                      className={LOGIN_INPUT_CLASS}
                    />
                  </div>

                  <div className="relative">
                    <label className="sr-only" htmlFor="cg-login-password">
                      Contraseña
                    </label>
                    <input
                      id="cg-login-password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete="current-password"
                      required
                      disabled={loading}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Contraseña"
                      className={`${LOGIN_INPUT_CLASS} pr-12`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
                      className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-[#151310]/45 transition-colors hover:bg-[#151310]/5 hover:text-[#151310]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {error && (
                    <p role="alert" className="text-xs font-semibold text-rose-600">
                      {error}
                    </p>
                  )}

                  {flavorAccessOffer && (
                    <div className="space-y-2 rounded-xl border border-[#d6cfc0] bg-white p-3">
                      <p className="text-[11px] leading-relaxed text-[#4a4640]">
                        Podés pedir acceso a <strong>{activeFlavor.agencyName}</strong> con esta
                        misma cuenta. El administrador recibirá un email para aprobarlo.
                      </p>
                      <button
                        type="button"
                        disabled={requestingAccess}
                        onClick={() => void handleRequestFlavorAccess()}
                        style={{ backgroundColor: activeFlavor.colors.primary }}
                        className="w-full cursor-pointer rounded-lg py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {requestingAccess
                          ? "Enviando solicitud..."
                          : `Solicitar acceso a ${activeFlavor.agencyName}`}
                      </button>
                    </div>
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
                    style={{ backgroundColor: activeFlavor.colors.primary }}
                    className="mt-2 inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-[14px] font-semibold text-white transition-all hover:opacity-92 active:scale-[0.99] disabled:opacity-55"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    {loading ? "Ingresando…" : "Ingresar"}
                  </button>
                </form>
              ) : (
                <div className="grid max-h-[280px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {members.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        stageRef.current?.ripple(1.6);
                        loginAs(m.id);
                      }}
                      className="flex cursor-pointer items-center justify-between gap-2.5 rounded-2xl border border-[#e2dccf] bg-white/80 p-3 text-left transition-colors hover:border-[#151310]/40 hover:bg-white"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ProfileAvatar
                          icon={m.icon}
                          color={m.color}
                          avatarUrl={m.avatarUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#151310]">
                            {m.name}
                          </p>
                          <p className="truncate text-[11px] text-[#4a4640]">{m.role}</p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#8d867b]" />
                    </button>
                  ))}
                </div>
              )
            ) : (
              <LoginRegisterForm
                activeFlavor={activeFlavor}
                hasSupabase={hasSupabase}
                name={name}
                onChangeName={setName}
                role={role}
                onChangeRole={setRole}
                email={email}
                onChangeEmail={setEmail}
                password={password}
                onChangePassword={setPassword}
                showPassword={showPassword}
                onToggleShowPassword={() => setShowPassword((v) => !v)}
                anydeskId={anydeskId}
                onChangeAnydeskId={setAnydeskId}
                icon={icon}
                color={color}
                onChangeColor={setColor}
                avatarUrl={avatarUrl}
                onOpenAvatarEditor={() => setAvatarEditorOpen(true)}
                error={error}
                notice={notice}
                loading={loading}
                onSubmit={handleRegister}
              />
            )}
          </div>
        </div>
      </AsciiLiquidStage>

      <AvatarEditorModal
        open={avatarEditorOpen}
        initialUrl={avatarUrl || undefined}
        onClose={() => setAvatarEditorOpen(false)}
        onSave={(compressed) => setAvatarUrl(compressed)}
      />
    </>
  );
}
