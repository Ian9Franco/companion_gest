"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Camera, Eye, EyeOff, RefreshCw, UserPlus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { FLAVORS } from "@/lib/flavors";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import {
  PROFILE_COLORS,
  ProfileAvatar,
  ProfileIconId,
  pickRandomProfileIcon,
} from "@/components/ui/ProfileIcon";
import { AvatarEditorModal } from "@/components/ui/AvatarEditorModal";
import { CompanionLogo } from "@/components/ui/CompanionLogo";

/**
 * Pantalla de acceso:
 * 1) Si no hay flavor guardado en caché, permite elegir el flavor (ej. Palo Alto).
 * 2) Al elegir, queda cacheado junto con la sesión. Al cerrar sesión permite cambiar de flavor.
 * 3) Permite elegir 4 iconos únicos o subir/encuadrar una foto comprimida en WebP.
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

  const [mode, setMode] = useState<"pick" | "register">(
    !hasSupabase && members.length > 0 ? "pick" : hasSupabase ? "pick" : "register"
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

  // Esperar hidratación de caché local/cookie para no mostrar el selector si ya hay flavor guardado
  if (!hydrated) {
    return (
      <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center p-4">
        <span className="text-xs font-bold text-[#9A968E] tracking-wider uppercase">
          Cargando espacio...
        </span>
      </div>
    );
  }

  // Paso 1: Elegir Flavor solo en la primera visita (o si se pide cambio explícito)
  if (!selectedFlavorId) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={MOTION_SPRINGS.gentle}
          className="w-full max-w-xl rounded-[28px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 md:p-8 shadow-2xl space-y-6"
        >
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
              companion · selección de espacio
            </span>
            <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[var(--text-primary)] mt-1">
              ¿Con qué flavor vas a ingresar?
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Tu elección queda guardada en este navegador para no volver a pedirla.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {Object.values(FLAVORS).map((fl) => (
              <button
                key={fl.id}
                type="button"
                onClick={() => selectFlavor(fl.id)}
                className="group text-left rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--border-strong)] p-4 transition-all cursor-pointer bg-[var(--bg-canvas)] hover:bg-[var(--bg-canvas-alt)] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  {fl.id === "companion" ? (
                    <CompanionLogo
                      alt={fl.agencyName}
                      className="h-12 w-12 rounded-xl shadow-2xs"
                    />
                  ) : (
                    <img
                      src={fl.logoLightBg}
                      alt={fl.agencyName}
                      className={`h-10 w-auto rounded-xl object-contain ${
                        fl.id === "fanger" ? "logo-invert-on-dark" : ""
                      }`}
                    />
                  )}
                  <ArrowRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
                <div>
                  <h2 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                    {fl.agencyName}
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                    {fl.tagline}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 pt-1">
                  {[
                    fl.colors.primary,
                    fl.colors.secondary,
                    fl.colors.olive,
                    fl.colors.cream,
                    fl.colors.dustyRose,
                  ].map((hex) => (
                    <span
                      key={hex}
                      title={hex}
                      className="w-4 h-4 rounded-full border border-white/20 shadow-2xs"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setFlavorAccessOffer(null);
    setLoading(true);
    const res = await loginWithEmail(identifier, password);
    setLoading(false);
    if (!res.ok) {
      if (res.canRequestFlavorAccess && res.targetFlavorId) {
        setFlavorAccessOffer(res.targetFlavorId);
      }
      if (res.error) setError(res.error);
      return;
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
      flavorAccessOffer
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
    } else {
      if (res.notice) setNotice(res.notice);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ backgroundColor: activeFlavor.colors.cream }}
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={MOTION_SPRINGS.gentle}
        className="w-full max-w-lg rounded-[28px] bg-white border border-[#E6E2D8] p-6 md:p-8 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {activeFlavor.id === "companion" ? (
              <CompanionLogo
                alt={activeFlavor.agencyName}
                className="h-12 w-12 rounded-xl shadow-xs"
              />
            ) : (
              <img
                src={activeFlavor.logoLightBg}
                alt={activeFlavor.agencyName}
                className={`h-11 w-auto max-w-[170px] rounded-xl object-contain ${
                  activeFlavor.id === "fanger" ? "logo-invert-on-dark" : ""
                }`}
              />
            )}
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#9A968E]">
                {activeFlavor.baseProduct} · flavor
              </span>
              <h1 className="font-editorial text-2xl font-bold text-[#141413] leading-none">
                {activeFlavor.agencyName}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={clearFlavor}
            title="Cambiar de flavor"
            className="inline-flex items-center gap-1 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] hover:border-[#4A1426] px-2.5 py-1.5 text-[11px] font-bold text-[#5C5A55] cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Cambiar flavor</span>
          </button>
        </div>

        {/* Selector de modo */}
        <div className="flex gap-2 rounded-xl bg-[#FAF8F3] p-1 border border-[#E6E2D8]">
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
              className={`flex-1 rounded-lg py-2 text-xs font-bold cursor-pointer transition-colors ${
                mode === "pick" ? "text-white" : "text-[#5C5A55]"
              }`}
            >
              {hasSupabase ? "Iniciar sesión" : "Ingresar con mi perfil"}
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
            className={`flex-1 rounded-lg py-2 text-xs font-bold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 ${
              mode === "register" ? "text-white" : "text-[#5C5A55]"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Crear cuenta</span>
          </button>
        </div>

        {mode === "pick" ? (
          hasSupabase ? (
            <form onSubmit={handleLoginSubmit} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                  Usuario o email
                </label>
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="companion o nombre@agencia.com"
                  className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2.5 text-xs focus:outline-none focus:border-[#4A1426]"
                />
                <p className="text-[10px] text-[#9A968E] mt-1">
                  Podés ingresar con tu email o con un usuario único (sin @).
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2.5 pr-10 text-xs focus:outline-none focus:border-[#4A1426]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
                    title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9A968E] hover:text-[#141413] p-1 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <p className="text-xs font-semibold text-[#EF4444]">{error}</p>
              )}

              {flavorAccessOffer && (
                <div className="rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] p-3 space-y-2">
                  <p className="text-[11px] text-[#5C5A55] leading-relaxed">
                    Podés pedir acceso a <strong>{activeFlavor.agencyName}</strong> con esta misma cuenta. El administrador recibirá un email para aprobarlo.
                  </p>
                  <button
                    type="button"
                    disabled={requestingAccess}
                    onClick={() => void handleRequestFlavorAccess()}
                    style={{ backgroundColor: activeFlavor.colors.primary }}
                    className="w-full rounded-lg text-white py-2 text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {requestingAccess
                      ? "Enviando solicitud..."
                      : `Solicitar acceso a ${activeFlavor.agencyName}`}
                  </button>
                </div>
              )}

              {notice && (
                <p className="text-xs font-semibold text-[#15803D] bg-[#DCFCE7] rounded-xl p-2.5">
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                style={{ backgroundColor: activeFlavor.colors.primary }}
                className="w-full rounded-xl text-white py-2.5 text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {loading ? "Ingresando..." : "Ingresar"}
              </button>
            </form>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => loginAs(m.id)}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6E2D8] hover:border-[#4A1426] bg-[#FAF8F3]/60 hover:bg-[#FAF8F3] p-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProfileAvatar
                        icon={m.icon}
                        color={m.color}
                        avatarUrl={m.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#141413] truncate">
                          {m.name}
                        </p>
                        <p className="text-[11px] text-[#5C5A55] truncate">
                          {m.role}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#9A968E] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )
        ) : (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div className="flex items-center gap-3">
              <ProfileAvatar
                icon={icon}
                color={color}
                avatarUrl={avatarUrl || undefined}
                size="lg"
              />
              <button
                type="button"
                onClick={() => setAvatarEditorOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6E2D8] hover:border-[#4A1426] bg-[#FAF8F3] px-3 py-2 text-xs font-bold text-[#141413] cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{avatarUrl ? "Cambiar / acomodar foto" : "Subir foto personalizada"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                  Nombre
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Ian"
                  className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#4A1426]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                  Rol en {activeFlavor.agencyName}
                </label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#4A1426]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                  Email (Meet, Mail y Auth)
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    activeFlavor.id === "fanger"
                      ? "nombre@fangerdesign.com.ar"
                      : "nombre@paloalto.agencia"
                  }
                  className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#4A1426]"
                />
              </div>
              {hasSupabase ? (
                <div>
                  <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                    Contraseña (mín. 6)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 pr-9 text-xs focus:outline-none focus:border-[#4A1426]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
                      title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9A968E] hover:text-[#141413] p-1 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                    AnyDesk ID (opcional)
                  </label>
                  <input
                    type="text"
                    value={anydeskId}
                    onChange={(e) => setAnydeskId(e.target.value)}
                    placeholder="Ej. 842 190 311"
                    className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#4A1426]"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#5C5A55] mb-1.5">
                Color personal (el ícono se asigna automáticamente)
              </label>
              <div className="flex items-center gap-2">
                {PROFILE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                      color === c ? "border-[#4A1426] scale-110" : "border-white"
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            {error && (
              <p className="text-xs font-semibold text-[#EF4444]">{error}</p>
            )}
            {notice && (
              <p className="text-xs font-semibold text-[#15803D] bg-[#DCFCE7] rounded-xl p-2.5">
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{ backgroundColor: activeFlavor.colors.primary }}
              className="w-full rounded-xl text-white py-2.5 text-xs font-bold hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              {loading
                ? "Enviando solicitud..."
                : hasSupabase
                  ? "Crear cuenta y solicitar acceso"
                  : "Crear perfil y entrar"}
            </button>
          </form>
        )}
      </motion.div>

      <AvatarEditorModal
        open={avatarEditorOpen}
        initialUrl={avatarUrl || undefined}
        onClose={() => setAvatarEditorOpen(false)}
        onSave={(compressed) => setAvatarUrl(compressed)}
      />
    </div>
  );
}
