"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Bookmark,
  ExternalLink,
  Heart,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Unlink,
  X,
} from "lucide-react";

import { PinterestLogo } from "@/components/ui/PinterestLogo";

type PinterestConnectionItem = {
  id: string;
  userId: string;
  isMine: boolean;
  memberName: string;
  memberAvatarUrl?: string;
  pinterestUsername: string;
  pinterestAvatarUrl?: string;
  scopes: string;
  status: string;
  lastSyncedAt: string | null;
  lastError: string | null;
};

type PinterestBoardItem = {
  id: string;
  connectionId: string;
  userId: string;
  memberName: string;
  pinterestBoardId: string;
  name: string;
  description?: string;
  coverImageUrl?: string;
  boardUrl?: string;
  ownerUsername?: string;
  pinCount?: number;
  syncedAt: string | null;
};

type PinterestPinItem = {
  id: string;
  pinterestPinId: string;
  boardId: string | null;
  boardName: string;
  userId: string;
  memberName: string;
  memberAvatarUrl?: string;
  pinterestUsername: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  destinationUrl?: string;
  pinterestUrl?: string;
  mediaType: string;
  pinCreatedAt: string | null;
  isFavorite: boolean;
};

function formatDateShort(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" });
}

const STATUS_MESSAGES: Record<string, { kind: "ok" | "error"; text: string }> = {
  connected: { kind: "ok", text: "Cuenta de Pinterest conectada. Tocá Sincronizar para traer tus tableros y Pines." },
  cancelled: { kind: "error", text: "Autorización de Pinterest cancelada." },
  invalid_state: { kind: "error", text: "No se pudo validar el estado OAuth. Intentá nuevamente." },
  expired_state: { kind: "error", text: "La sesión OAuth expiró. Intentá conectar de nuevo." },
  token_error: { kind: "error", text: "No se pudieron obtener los tokens de Pinterest." },
  db_error: { kind: "error", text: "Error guardando la conexión en Supabase." },
  server_error: { kind: "error", text: "Falta configuración del servidor." },
};

/**
 * Biblioteca visual compartida nativa de Pinterest API v5 dentro de Recursos.
 * - No usa iframe ni dependencias adicionales: grid Masonry con CSS columns.
 * - Todas las llamadas autenticadas a Pinterest ocurren exclusivamente en backend.
 */
export function PinterestLibrarySection({ oauthStatus }: { oauthStatus?: string | null }) {
  const [configured, setConfigured] = useState(false);
  const [manualTokenAvailable, setManualTokenAvailable] = useState(false);
  const [hasEncryptionKey, setHasEncryptionKey] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [missingEnv, setMissingEnv] = useState<string[]>([]);
  const [connections, setConnections] = useState<PinterestConnectionItem[]>([]);
  const [myConnection, setMyConnection] = useState<PinterestConnectionItem | null>(null);
  const [boards, setBoards] = useState<PinterestBoardItem[]>([]);
  const [pins, setPins] = useState<PinterestPinItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [connectingManual, setConnectingManual] = useState(false);
  const [tokenFormOpen, setTokenFormOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(() =>
    oauthStatus ? STATUS_MESSAGES[oauthStatus] ?? null : null,
  );

  const [search, setSearch] = useState("");
  const [memberFilter, setMemberFilter] = useState("all");
  const [boardFilter, setBoardFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedPin, setSelectedPin] = useState<PinterestPinItem | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (boardFilter !== "all") params.set("boardId", boardFilter);
      if (memberFilter !== "all") params.set("memberId", memberFilter);
      if (dateFilter !== "all") params.set("days", dateFilter);
      if (favoritesOnly) params.set("favorites", "1");
      if (search.trim()) params.set("q", search.trim());

      const [connRes, libRes] = await Promise.all([
        fetch("/api/pinterest/connections", { credentials: "same-origin" }),
        fetch(`/api/pinterest/library?${params.toString()}`, { credentials: "same-origin" }),
      ]);

      const connJson = (await connRes.json()) as {
        ok?: boolean;
        configured?: boolean;
        manualTokenAvailable?: boolean;
        hasEncryptionKey?: boolean;
        missingEnv?: string[];
        connections?: PinterestConnectionItem[];
        myConnection?: PinterestConnectionItem | null;
        error?: string;
      };
      if (connRes.ok && connJson.ok) {
        setConfigured(Boolean(connJson.configured));
        setManualTokenAvailable(Boolean(connJson.manualTokenAvailable));
        setHasEncryptionKey(Boolean(connJson.hasEncryptionKey));
        setMissingEnv(connJson.missingEnv ?? []);
        setConnections(connJson.connections ?? []);
        setMyConnection(connJson.myConnection ?? null);
        setStatusLoaded(true);
      }

      const libJson = (await libRes.json()) as {
        ok?: boolean;
        boards?: PinterestBoardItem[];
        pins?: PinterestPinItem[];
        error?: string;
      };
      if (libRes.ok && libJson.ok) {
        setBoards(libJson.boards ?? []);
        setPins(libJson.pins ?? []);
      }
    } catch {
      setFeedback({ kind: "error", text: "Error cargando la biblioteca de Pinterest." });
    } finally {
      setLoading(false);
    }
  }, [boardFilter, dateFilter, favoritesOnly, memberFilter, search]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadAll(), 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  const members = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of connections) map.set(c.userId, c.memberName);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [connections]);

  const handleConnectManualToken = async (customToken?: string) => {
    if (connectingManual) return;
    setConnectingManual(true);
    setFeedback(null);
    try {
      const payload = customToken ? { token: customToken.trim() } : {};
      const res = await fetch("/api/pinterest/connect-token", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { ok?: boolean; username?: string; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({ kind: "error", text: json.error ?? "No se pudo conectar el token de Pinterest." });
        return;
      }
      setTokenInput("");
      setTokenFormOpen(false);
      setFeedback({
        kind: "ok",
        text: `Token guardado y validado (@${json.username || "pinterest"}). Tocá Sincronizar para traer tus tableros y Pines.`,
      });
      await loadAll();
    } catch {
      setFeedback({ kind: "error", text: "Error de red al conectar token de Pinterest." });
    } finally {
      setConnectingManual(false);
    }
  };

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/pinterest/sync", {
        method: "POST",
        credentials: "same-origin",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        boardsSynced?: number;
        pinsNew?: number;
        pinsUpdated?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setFeedback({ kind: "error", text: json.error ?? "No se pudo sincronizar." });
        return;
      }
      setFeedback({
        kind: "ok",
        text: `Sincronizado: ${json.boardsSynced ?? 0} tableros, ${json.pinsNew ?? 0} pines nuevos (${json.pinsUpdated ?? 0} actualizados).`,
      });
      await loadAll();
    } catch {
      setFeedback({ kind: "error", text: "Error de red al sincronizar Pinterest." });
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (disconnecting) return;
    setDisconnecting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/pinterest/connections", {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!res.ok) {
        setFeedback({ kind: "error", text: "No se pudo desconectar tu cuenta." });
        return;
      }
      setFeedback({ kind: "ok", text: "Cuenta de Pinterest desconectada y tokens eliminados." });
      setBoardFilter("all");
      await loadAll();
    } catch {
      setFeedback({ kind: "error", text: "Error de red al desconectar." });
    } finally {
      setDisconnecting(false);
    }
  };

  const toggleFavorite = async (pinId: string) => {
    try {
      const res = await fetch("/api/pinterest/favorites", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinId }),
      });
      const json = (await res.json()) as { ok?: boolean; isFavorite?: boolean };
      if (!res.ok || !json.ok) return;
      setPins((prev) =>
        prev
          .map((p) => (p.id === pinId ? { ...p, isFavorite: Boolean(json.isFavorite) } : p))
          .filter((p) => !favoritesOnly || p.isFavorite),
      );
      setSelectedPin((prev) =>
        prev && prev.id === pinId ? { ...prev, isFavorite: Boolean(json.isFavorite) } : prev,
      );
    } catch {
      /* noop */
    }
  };

  return (
    <div className="space-y-4">
      {/* Barra de conexión y estado */}
      <div className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Biblioteca compartida de Pinterest
            </h2>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
              {connections.length} {connections.length === 1 ? "cuenta" : "cuentas"}
            </span>
          </div>
          {myConnection ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Tu cuenta: <span className="font-semibold">@{myConnection.pinterestUsername || "pinterest"}</span>
              {myConnection.lastSyncedAt
                ? ` · Última sync: ${formatDateShort(myConnection.lastSyncedAt)}`
                : " · Aún sin sincronizar"}
              {myConnection.status !== "active" ? ` · Estado: ${myConnection.status}` : ""}
            </p>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Conectá tu cuenta mediante OAuth 2.0 (solo lectura: tableros y Pines públicos).
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {myConnection ? (
            <>
              <button
                type="button"
                onClick={handleSync}
                disabled={syncing || !hasEncryptionKey}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text-primary)] px-3.5 py-1.5 text-xs font-bold text-[var(--bg-canvas)] disabled:opacity-50 cursor-pointer"
              >
                {syncing ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                Sincronizar
              </button>
              <button
                type="button"
                onClick={() => setTokenFormOpen((v) => !v)}
                disabled={!hasEncryptionKey}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 disabled:opacity-50 cursor-pointer"
              >
                <KeyRound className="size-3.5" />
                Rotar token
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={disconnecting}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-500 cursor-pointer"
              >
                <Unlink className="size-3.5" />
                Desconectar
              </button>
            </>
          ) : !statusLoaded ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-muted)]">
              <Loader2 className="size-3.5 animate-spin" />
              Cargando...
            </span>
          ) : !configured && hasEncryptionKey ? (
            <>
              {manualTokenAvailable && (
                <button
                  type="button"
                  onClick={() => void handleConnectManualToken()}
                  disabled={connectingManual}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
                >
                  <Link2 className="size-3.5" />
                  Usar token env
                </button>
              )}
              <button
                type="button"
                onClick={() => setTokenFormOpen((v) => !v)}
                disabled={connectingManual}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E60023] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <PinterestLogo className="size-3.5" />
                {tokenFormOpen ? "Cerrar" : "Conectar con token"}
              </button>
            </>
          ) : (
            <a
              href={configured ? "/api/pinterest/oauth/start" : undefined}
              aria-disabled={!configured}
              onClick={(e) => {
                if (!configured) e.preventDefault();
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ${
                configured
                  ? "bg-[#E60023] text-white hover:opacity-90 cursor-pointer"
                  : "bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed"
              }`}
            >
              <PinterestLogo className="size-3.5" />
              Conectar Pinterest
            </a>
          )}
        </div>
      </div>

      {tokenFormOpen && hasEncryptionKey && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!tokenInput.trim()) return;
            void handleConnectManualToken(tokenInput);
          }}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center"
        >
          <input
            type="password"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Pegá tu token de Pinterest (Producción limitada)..."
            autoComplete="off"
            autoFocus
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
          <button
            type="submit"
            disabled={connectingManual || tokenInput.trim().length < 16}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E60023] px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {connectingManual ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
            Guardar y validar
          </button>
          <button
            type="button"
            onClick={() => {
              setTokenFormOpen(false);
              setTokenInput("");
            }}
            className="inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
          >
            Cancelar
          </button>
        </form>
      )}

      {statusLoaded && !configured && !hasEncryptionKey && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-[var(--text-primary)] flex items-start gap-2">
          <AlertCircle className="size-4 shrink-0 text-amber-500 mt-0.5" />
          <div>
            <p className="font-semibold">Falta configurar la app de Pinterest en el servidor.</p>
            <p className="text-[var(--text-secondary)] mt-0.5">
              Variables faltantes: <code className="font-mono">{missingEnv.join(", ")}</code>
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-2.5 text-xs flex items-center justify-between gap-2 ${
            feedback.kind === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-[var(--text-primary)]"
              : "border-rose-500/30 bg-rose-500/10 text-[var(--text-primary)]"
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search className="size-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título o descripción..."
            className="w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]/60"
          />
        </div>

        <select
          aria-label="Filtrar por integrante"
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value)}
          className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
        >
          <option value="all">Todos los integrantes</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por tablero"
          value={boardFilter}
          onChange={(e) => setBoardFilter(e.target.value)}
          className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
        >
          <option value="all">Todos los tableros ({boards.length})</option>
          {boards.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} {b.pinCount != null ? `(${b.pinCount})` : ""}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por fecha"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
        >
          <option value="all">Todas las fechas</option>
          <option value="7">Últimos 7 días</option>
          <option value="30">Últimos 30 días</option>
          <option value="90">Últimos 90 días</option>
        </select>

        <button
          type="button"
          onClick={() => setFavoritesOnly((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold cursor-pointer ${
            favoritesOnly
              ? "border-rose-500/40 bg-rose-500/15 text-rose-500"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
          }`}
        >
          <Heart className={`size-3.5 ${favoritesOnly ? "fill-current" : ""}`} />
          Favoritos
        </button>
      </div>

      {/* Grid Masonry */}
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="size-4 animate-spin" /> Cargando biblioteca...
        </div>
      ) : pins.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-6 py-12 text-center space-y-1">
          <Bookmark className="size-6 mx-auto text-[var(--text-muted)]" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">No hay Pines para mostrar</p>
          <p className="text-xs text-[var(--text-muted)]">
            {myConnection
              ? "Tocá Sincronizar para traer tus tableros y Pines, o ajustá los filtros."
              : "Conectá tu cuenta de Pinterest para empezar a compartir referencias visuales."}
          </p>
        </div>
      ) : (
        <div className="columns-2 sm:columns-3 lg:columns-4 xl:columns-5 gap-3 space-y-3">
          {pins.map((pin) => (
            <div
              key={pin.id}
              onClick={() => setSelectedPin(pin)}
              className="group break-inside-avoid rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden cursor-pointer hover:border-[var(--accent-primary)]/50 transition-colors"
            >
              {pin.imageUrl ? (
                <div className="relative">
                  <img
                    src={pin.imageUrl}
                    alt={pin.title ?? pin.description ?? "Pin de Pinterest"}
                    loading="lazy"
                    className="w-full h-auto object-cover block"
                  />
                  <button
                    type="button"
                    aria-label={pin.isFavorite ? "Quitar de favoritos" : "Guardar en favoritos"}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleFavorite(pin.id);
                    }}
                    className={`absolute top-2 right-2 size-7 rounded-full grid place-items-center backdrop-blur-md transition cursor-pointer ${
                      pin.isFavorite
                        ? "bg-rose-500 text-white"
                        : "bg-black/45 text-white opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    <Heart className={`size-3.5 ${pin.isFavorite ? "fill-current" : ""}`} />
                  </button>
                </div>
              ) : (
                <div className="aspect-[4/3] grid place-items-center bg-[var(--bg-canvas)] text-[var(--text-muted)] text-xs">
                  Sin vista previa
                </div>
              )}
              <div className="p-2.5 space-y-1">
                {pin.title && (
                  <p className="text-xs font-bold text-[var(--text-primary)] line-clamp-2">{pin.title}</p>
                )}
                {!pin.title && pin.description && (
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{pin.description}</p>
                )}
                <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                  <span className="truncate font-semibold">{pin.memberName}</span>
                  {pin.boardName && <span className="truncate max-w-[55%]">{pin.boardName}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Vista ampliada de Pin */}
      <AnimatePresence>
        {selectedPin && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedPin(null)}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm p-4 grid place-items-center"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[88vh] overflow-auto rounded-[28px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]"
            >
              <div className="bg-[var(--bg-canvas)] grid place-items-center min-h-[260px]">
                {selectedPin.imageUrl ? (
                  <img
                    src={selectedPin.imageUrl}
                    alt={selectedPin.title ?? "Pin de Pinterest"}
                    className="w-full h-full max-h-[75vh] object-contain"
                  />
                ) : (
                  <span className="text-xs text-[var(--text-muted)]">Sin imagen disponible</span>
                )}
              </div>
              <div className="p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {selectedPin.boardName && (
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                        {selectedPin.boardName}
                      </p>
                    )}
                    <h3 className="text-base font-bold text-[var(--text-primary)] mt-0.5">
                      {selectedPin.title || "Pin sin título"}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPin(null)}
                    className="size-8 rounded-full grid place-items-center border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer shrink-0"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                {selectedPin.description && (
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                    {selectedPin.description}
                  </p>
                )}

                <div className="text-[11px] text-[var(--text-muted)] space-y-0.5 pt-2 border-t border-[var(--border-subtle)]">
                  <p>
                    Aportado por <strong className="text-[var(--text-primary)]">{selectedPin.memberName}</strong>
                    {selectedPin.pinterestUsername ? ` (@${selectedPin.pinterestUsername})` : ""}
                  </p>
                  {selectedPin.pinCreatedAt && <p>Creado: {formatDateShort(selectedPin.pinCreatedAt)}</p>}
                </div>

                <div className="mt-auto pt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleFavorite(selectedPin.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      selectedPin.isFavorite
                        ? "border-rose-500/40 bg-rose-500/15 text-rose-500"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                    }`}
                  >
                    <Heart className={`size-3.5 ${selectedPin.isFavorite ? "fill-current" : ""}`} />
                    {selectedPin.isFavorite ? "En favoritos" : "Favorito"}
                  </button>
                  {selectedPin.pinterestUrl && (
                    <a
                      href={selectedPin.pinterestUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#E60023] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
                    >
                      Ver en Pinterest <ExternalLink className="size-3.5" />
                    </a>
                  )}
                  {selectedPin.destinationUrl && (
                    <a
                      href={selectedPin.destinationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Abrir destino <ExternalLink className="size-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
