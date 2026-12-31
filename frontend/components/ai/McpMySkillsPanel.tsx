"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Copy, Globe, Loader2, Lock, Plus, Send, Sparkles, Trash2, Users } from "lucide-react";
import { edgeLightProps } from "@/components/ui/EdgeLight";

interface UserSkillRow {
  id: string;
  slug: string;
  ownerName: string;
  name: string;
  description: string;
  category: string;
  body: string;
  tools: string[];
  shared: boolean;
  active: boolean;
  updatedAt: string;
}

export function McpMySkillsPanel() {
  const [mySkills, setMySkills] = useState<UserSkillRow[]>([]);
  const [sharedSkills, setSharedSkills] = useState<UserSkillRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [body, setBody] = useState("");
  const [shared, setShared] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSkills = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mcp/skills", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        mySkills?: UserSkillRow[];
        sharedSkills?: UserSkillRow[];
        skills?: UserSkillRow[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "No se pudieron cargar las skills.");
        return;
      }
      setMySkills(data.mySkills ?? data.skills ?? []);
      setSharedSkills(data.sharedSkills ?? []);
    } catch {
      setError("Error de red al cargar skills.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadSkills(), 0);
    return () => window.clearTimeout(timer);
  }, [loadSkills]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !body.trim() || saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/mcp/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          name: name.trim(),
          slug: slug.trim() || name.trim(),
          description: description.trim(),
          category: "custom",
          body: body.trim(),
          shared,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; skill?: UserSkillRow; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "No se pudo guardar la skill.");
        return;
      }
      setName("");
      setSlug("");
      setDescription("");
      setBody("");
      setShared(false);
      setNotice(
        shared
          ? `Skill "${data.skill?.slug}" guardada y compartida con el equipo.`
          : `Skill "${data.skill?.slug}" guardada en tu cuenta privada.`,
      );
      await loadSkills();
    } catch {
      setError("Error de red al guardar skill.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleShared = async (skill: UserSkillRow) => {
    setError(null);
    const res = await fetch("/api/mcp/skills", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: skill.id, shared: !skill.shared }),
    });
    if (res.ok) await loadSkills();
    else setError("No se pudo cambiar la visibilidad de la skill.");
  };

  const handleShareToChannel = async (skill: UserSkillRow) => {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/mcp/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "share_to_channel", slug: skill.slug }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      setError(data.error || "No se pudo publicar en el canal de agentes.");
      return;
    }
    setNotice(`"${skill.name}" publicada en el Canal Agentes para que el equipo la lea y clone.`);
    await loadSkills();
  };

  const handleClone = async (skill: UserSkillRow) => {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/mcp/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clone", sourceId: skill.id }),
    });
    const data = (await res.json()) as { ok?: boolean; skill?: UserSkillRow; error?: string };
    if (!res.ok || !data.ok) {
      setError(data.error || "No se pudo copiar la skill.");
      return;
    }
    setNotice(`Copiada "${data.skill?.name}" a tus skills personales.`);
    await loadSkills();
  };

  const handleDelete = async (id: string) => {
    setError(null);
    const res = await fetch(`/api/mcp/skills?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) await loadSkills();
    else setError("No se pudo eliminar la skill.");
  };

  const handleEdit = (skill: UserSkillRow) => {
    setName(skill.name);
    setSlug(skill.slug);
    setDescription(skill.description);
    setBody(skill.body);
    setShared(skill.shared);
    setNotice(null);
  };

  return (
    <div className="space-y-4">
      <div className="centro-ia-card flex items-start gap-2.5 rounded-2xl p-3.5 text-[11px] text-[var(--text-secondary)]">
        <div className="ui-modal-icon-badge flex size-8 shrink-0 items-center justify-center rounded-xl">
          <Sparkles className="size-3.5" />
        </div>
        <div>
          <p className="font-bold text-[var(--text-primary)]">
            Skills personales y compartibles vía MCP
          </p>
          <p className="mt-0.5 leading-relaxed">
            Guardá flujos propios para tu agente (<code className="font-mono text-[10.5px] text-[var(--ui-accent-ink)]">save_my_skill</code>).
            Si la compartís, el resto del equipo puede usarla y clonarla desde su agente o desde el Canal Agentes.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="centro-ia-card space-y-2.5 rounded-2xl p-3.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre (ej. Cierre Damilán)"
            className="centro-ia-well rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-accent)]/40"
            required
          />
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="Slug opcional (ej. cierre-damilan)"
            className="centro-ia-well rounded-xl px-3 py-2 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-accent)]/40"
          />
        </div>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Cuándo usarla (descripción breve)"
          className="centro-ia-well w-full rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-accent)]/40"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Instrucciones Markdown de tu skill (objetivo, pasos, formato, reglas)..."
          rows={4}
          className="centro-ia-well w-full resize-y rounded-xl px-3 py-2 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-accent)]/40"
          required
        />
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={shared}
              onChange={(e) => setShared(e.target.checked)}
              className="rounded border-[var(--border-subtle)] accent-[var(--ui-accent)]"
            />
            Compartir con el equipo de esta agencia
          </label>
          <button
            type="submit"
            disabled={saving || !name.trim() || !body.trim()}
            {...edgeLightProps<HTMLButtonElement>()}
            className="ui-edge-light ai-metal-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-[var(--text-primary)] disabled:opacity-50"
          >
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
              Guardar skill
            </span>
          </button>
        </div>
      </form>

      {error && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}

      <div className="space-y-2.5">
        <h3 className="flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="size-3.5" />
            Tus skills
          </span>
          <span className="rounded-full bg-[var(--ui-accent-soft)] px-2 py-0.5 font-mono text-[10px] text-[var(--ui-accent-ink)]">
            {mySkills.length}
          </span>
        </h3>
        {loading ? (
          <div className="flex items-center gap-2 py-3 text-xs text-[var(--text-muted)]">
            <Loader2 className="size-4 animate-spin" /> Cargando...
          </div>
        ) : mySkills.length === 0 ? (
          <div className="centro-ia-card rounded-2xl border-dashed py-5 text-center text-xs text-[var(--text-muted)]">
            Todavía no creaste skills personales.
          </div>
        ) : (
          mySkills.map((skill) => (
            <div
              key={skill.id}
              {...edgeLightProps<HTMLDivElement>()}
              className="ui-edge-light centro-ia-card space-y-2.5 rounded-2xl p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleEdit(skill)}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                >
                  <p className="text-xs font-extrabold text-[var(--text-primary)]">{skill.name}</p>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--ui-accent-ink)]">
                    companion://{skill.shared ? "shared-skills" : "my-skills"}/{skill.slug}
                  </p>
                  {skill.description && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                      {skill.description}
                    </p>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(skill.id)}
                  aria-label={`Eliminar skill ${skill.name}`}
                  className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleToggleShared(skill)}
                  className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[10.5px] font-bold transition-colors ${
                    skill.shared
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {skill.shared ? <Globe className="size-3" /> : <Lock className="size-3" />}
                  {skill.shared ? "Compartida" : "Privada"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareToChannel(skill)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2.5 text-[10.5px] font-bold text-[var(--text-secondary)] transition-colors hover:border-[var(--ui-accent-border)] hover:text-[var(--text-primary)]"
                >
                  <Send className="size-3" />
                  Publicar en canal
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {sharedSkills.length > 0 && (
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
          <h3 className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            <Users className="size-3.5" />
            Compartidas por el equipo ({sharedSkills.length})
          </h3>
          {sharedSkills.map((skill) => (
            <div
              key={skill.id}
              {...edgeLightProps<HTMLDivElement>()}
              className="ui-edge-light centro-ia-card flex items-start justify-between gap-2 rounded-2xl p-3.5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-[var(--text-primary)]">
                  {skill.name}
                  {skill.ownerName ? (
                    <span className="ml-1.5 rounded-full bg-[var(--ui-accent-soft)] px-2 py-0.5 text-[9.5px] font-bold text-[var(--ui-accent-ink)]">
                      {skill.ownerName}
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--ui-accent-ink)]">
                  companion://shared-skills/{skill.slug}
                </p>
                {skill.description && (
                  <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                    {skill.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handleClone(skill)}
                className="centro-ia-card inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[10.5px] font-bold text-[var(--text-primary)]"
              >
                <Copy className="size-3" />
                Copiar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
