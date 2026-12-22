"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useMetaSync } from "@/components/meta/MetaSyncProvider";
import { MetaCredentialBadge } from "@/components/meta/ConnectMetaModal";
import { allowsMetaBatchSync } from "@/lib/meta/flavorSyncPolicy";
import { useAppStore } from "@/lib/store";

type ToggleProps = {
  checked: boolean;
  disabled: boolean;
  label: string;
  onChange: (value: boolean) => void;
};

function Toggle({ checked, disabled, label, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed ${
        checked
          ? "border-transparent bg-[var(--ui-accent)]"
          : "border-[var(--border-subtle)] bg-[var(--bg-muted)]"
      }`}
    >
      <span
        className={`keep-light inline-block size-3.5 rounded-full bg-white shadow-sm ring-1 ring-black/10 transition-transform ${
          checked ? "translate-x-[18px]" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

type MetaSyncSwitchesProps = {
  className?: string;
  badgeSurface?: "auto" | "light" | "dark";
};

/**
 * Admin-only switches for the active flavor. Lives in the Meta Sync popover
 * (expanded dynamic island) and writes to `meta_sync_status`.
 */
export function MetaSyncSwitches({
  className = "",
  badgeSurface = "auto",
}: MetaSyncSwitchesProps) {
  const { selectedFlavorId } = useAppStore();
  const {
    isFlavorAdmin,
    autoSyncEnabled,
    manualSyncEnabled,
    disabledByEnv,
    pausedReason,
    updateSyncSwitches,
  } = useMetaSync();
  const [saving, setSaving] = useState<"auto" | "manual" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!allowsMetaBatchSync(selectedFlavorId)) {
    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2 ${className}`}
      >
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-[var(--text-primary)]">Solo manual</p>
          <p className="text-[10px] text-[var(--text-muted)]">
            Tandas de hasta 10 · sin cron automático
          </p>
        </div>
        <MetaCredentialBadge surface={badgeSurface} />
      </div>
    );
  }

  const save = async (key: "auto" | "manual", value: boolean) => {
    if (!isFlavorAdmin) return;
    setSaving(key);
    setError(null);
    try {
      await updateSyncSwitches(
        key === "auto" ? { autoSyncEnabled: value } : { manualSyncEnabled: value },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar el switch");
    } finally {
      setSaving(null);
    }
  };

  const busy = saving !== null || disabledByEnv;

  return (
    <div
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
          {isFlavorAdmin ? "Switch del workspace" : "Estado del workspace"}
        </p>
        <div className="flex items-center gap-1.5">
          <MetaCredentialBadge surface={badgeSurface} />
          {saving && <Loader2 className="size-3 animate-spin text-[var(--text-muted)]" />}
        </div>
      </div>

      <div className="mt-1.5 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[var(--text-primary)]">Sync automático</p>
            <p className="text-[10px] text-[var(--text-muted)]">Cron diario · 13:00 ART</p>
          </div>
          {isFlavorAdmin ? (
            <Toggle
              checked={autoSyncEnabled}
              disabled={busy}
              label="Activar o desactivar el sync automático"
              onChange={(value) => void save("auto", value)}
            />
          ) : (
            <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-primary)]">
              {autoSyncEnabled ? "Activo" : "Pausado"}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[var(--text-primary)]">Refresh manual</p>
            <p className="text-[10px] text-[var(--text-muted)]">
              Botones «Siguientes», «Elegir clientes» y «Actualizar»
            </p>
          </div>
          {isFlavorAdmin ? (
            <Toggle
              checked={manualSyncEnabled}
              disabled={busy}
              label="Activar o desactivar el refresh manual"
              onChange={(value) => void save("manual", value)}
            />
          ) : (
            <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-primary)]">
              {manualSyncEnabled ? "Activo" : "Pausado"}
            </span>
          )}
        </div>
      </div>

      {disabledByEnv && (
        <p className="mt-2 text-[10px] font-semibold text-[var(--island-warn,#B45309)]">
          Bloqueado por META_SYNC_DISABLED_FLAVORS. Quitá el flavor de la variable para volver a
          habilitar el sync.
        </p>
      )}
      {!disabledByEnv && pausedReason && !manualSyncEnabled && (
        <p className="mt-2 text-[10px] text-[var(--text-muted)]">{pausedReason}</p>
      )}
      {error && <p className="mt-2 text-[10px] font-semibold text-[var(--island-warn,#B45309)]">{error}</p>}
    </div>
  );
}
