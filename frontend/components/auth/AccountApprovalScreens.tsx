"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Clock3, ShieldOff } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

function Shell({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={MOTION_SPRINGS.gentle}
        className="w-full max-w-md rounded-[28px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-8 shadow-2xl text-center space-y-4"
      >
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)]">
          {icon}
        </div>
        <h1 className="font-editorial text-2xl font-bold text-[var(--text-primary)]">{title}</h1>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{description}</p>
        {children}
      </motion.div>
    </div>
  );
}

export function AccountPendingScreen() {
  const { logout } = useAppStore();
  const router = useRouter();
  const handleLogout = () => {
    logout();
    router.replace("/");
  };
  return (
    <Shell
      title="Tu cuenta está pendiente de aprobación"
      description="Recibimos tu solicitud. Un administrador la revisará por email y te avisaremos cuando puedas ingresar al espacio de trabajo."
      icon={<Clock3 className="w-7 h-7" />}
    >
      <button
        type="button"
        onClick={handleLogout}
        className="mt-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        Cerrar sesión
      </button>
    </Shell>
  );
}

export function AccountRejectedScreen() {
  const { logout } = useAppStore();
  const router = useRouter();
  const handleLogout = () => {
    logout();
    router.replace("/");
  };
  return (
    <Shell
      title="Solicitud no aprobada"
      description="Tu acceso a este espacio fue rechazado. Si creés que es un error, contactá al administrador de la agencia."
      icon={<ShieldOff className="w-7 h-7" />}
    >
      <button
        type="button"
        onClick={handleLogout}
        className="mt-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        Volver al inicio
      </button>
    </Shell>
  );
}