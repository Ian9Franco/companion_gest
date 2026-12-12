"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, UserPlus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { ACTIVE_FLAVOR } from "@/lib/flavors";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import {
  PROFILE_COLORS,
  PROFILE_ICONS,
  ProfileAvatar,
  ProfileIconId,
} from "@/components/ui/ProfileIcon";

/**
 * Pantalla de acceso conectada a Supabase Auth (cuando hay variables de entorno)
 * o modo local/demo cuando no están configuradas.
 */
export function LoginGate() {
  const { members, loginAs, loginWithEmail, registerMember } = useAppStore();
  const hasSupabase = isSupabaseConfigured();

  const [mode, setMode] = useState<"pick" | "register">(
    !hasSupabase && members.length > 0 ? "pick" : hasSupabase ? "pick" : "register"
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [anydeskId, setAnydeskId] = useState("");
  const [role, setRole] = useState("Marketing & Contenido");
  const takenIcons = members.map((m) => m.icon);
  const firstFreeIcon =
    PROFILE_ICONS.find((i) => !takenIcons.includes(i.id))?.id ?? "sparkles";
  const [icon, setIcon] = useState<ProfileIconId>(firstFreeIcon);
  const [color, setColor] = useState<string>(PROFILE_COLORS[0]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    const res = await loginWithEmail(email, password);
    setLoading(false);
    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setError("");
    setNotice("");
    setLoading(true);
    const res = await registerMember({
      name,
      email,
      password,
      role,
      icon,
      color,
      anydeskId,
    });
    setLoading(false);
    if (!res.ok && res.error) {
      setError(res.error);
    } else if (res.notice) {
      setNotice(res.notice);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={MOTION_SPRINGS.gentle}
        className="w-full max-w-lg rounded-[28px] bg-white border border-[#E6E2D8] p-6 md:p-8 shadow-[var(--shadow-float)] space-y-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={ACTIVE_FLAVOR.logoLightBg}
              alt={ACTIVE_FLAVOR.agencyName}
              className="h-11 w-auto rounded-xl object-contain"
            />
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#9A968E]">
                {ACTIVE_FLAVOR.baseProduct} · flavor
              </span>
              <h1 className="font-editorial text-2xl font-bold text-[#141413] leading-none">
                {ACTIVE_FLAVOR.agencyName}
              </h1>
            </div>
          </div>
          <span className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-1 text-[11px] font-semibold text-[#5C5A55]">
            {hasSupabase ? "Supabase Auth" : "Modo Local"}
          </span>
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
              className={`flex-1 rounded-lg py-2 text-xs font-bold cursor-pointer transition-colors ${
                mode === "pick" ? "bg-[#141413] text-white" : "text-[#5C5A55]"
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
            className={`flex-1 rounded-lg py-2 text-xs font-bold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 ${
              mode === "register" ? "bg-[#141413] text-white" : "text-[#5C5A55]"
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
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ian@paloalto.agencia"
                  className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2.5 text-xs focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2.5 text-xs focus:outline-none focus:border-[#141413]"
                />
              </div>

              {error && (
                <p className="text-xs font-semibold text-[#EF4444]">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#141413] text-white py-2.5 text-xs font-bold hover:bg-[#2A2A28] disabled:opacity-50 cursor-pointer"
              >
                {loading ? "Ingresando..." : "Ingresar"}
              </button>
            </form>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-[#5C5A55]">
                Elige tu usuario del equipo para ver tus tareas, asignaciones y notificaciones:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => loginAs(m.id)}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6E2D8] hover:border-[#141413] bg-[#FAF8F3]/60 hover:bg-[#FAF8F3] p-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProfileAvatar icon={m.icon} color={m.color} size="md" />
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
                  className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                  Rol en {ACTIVE_FLAVOR.agencyName}
                </label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#141413]"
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
                  placeholder="nombre@paloalto.agencia"
                  className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#141413]"
                />
              </div>
              {hasSupabase ? (
                <div>
                  <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                    Contraseña (mín. 6)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#141413]"
                  />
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
                    className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#141413]"
                  />
                </div>
              )}
            </div>

            {/* Selector de los 4 iconos únicos */}
            <div>
              <label className="block text-[11px] font-bold text-[#5C5A55] mb-1.5">
                Icono de perfil (único por integrante · 4 disponibles)
              </label>
              <div className="grid grid-cols-4 gap-2">
                {PROFILE_ICONS.map(({ id, label, Icon }) => {
                  const taken = takenIcons.includes(id);
                  const selected = icon === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={taken}
                      onClick={() => setIcon(id)}
                      className={`rounded-2xl py-2.5 px-2 border flex flex-col items-center gap-1 text-[11px] font-semibold transition-all ${
                        taken
                          ? "opacity-40 cursor-not-allowed bg-[#F2EFE9] border-[#E6E2D8]"
                          : selected
                          ? "border-[#141413] bg-[#FAF8F3] ring-1 ring-[#141413] cursor-pointer"
                          : "border-[#E6E2D8] bg-white hover:border-[#141413] cursor-pointer"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{taken ? "En uso" : label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#5C5A55] mb-1.5">
                Color personal (puede repetirse)
              </label>
              <div className="flex items-center gap-2">
                {PROFILE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                      color === c ? "border-[#141413] scale-110" : "border-white"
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
              disabled={loading || takenIcons.length >= 4}
              className="w-full rounded-xl bg-[#141413] text-white py-2.5 text-xs font-bold hover:bg-[#2A2A28] disabled:opacity-40 cursor-pointer"
            >
              {takenIcons.length >= 4
                ? "Los 4 iconos iniciales ya están asignados"
                : loading
                ? "Creando cuenta..."
                : "Crear perfil y entrar"}
            </button>
          </form>
        )}
      </motion.div>
    </div>
  );
}
