import type { Client, ResourceItem, TaskItem, TeamMessage } from "@/lib/types";

export type LiveSearchResult = {
  id: string;
  group: string;
  title: string;
  href: string;
};

/**
 * Resultados en vivo del buscador global: clientes, tareas, recursos y
 * mensajes que matchean la query. Lo comparten el campo del header
 * (desktop) y el modo Buscar de la Dynamic Island (mobile).
 */
export function computeLiveSearchResults(args: {
  query: string;
  clients: Client[];
  tasks: TaskItem[];
  resources: ResourceItem[];
  messages: TeamMessage[];
}): LiveSearchResult[] {
  const { clients, tasks, resources, messages } = args;
  const q = args.query.trim().toLowerCase();
  if (!q) return [];

  const results: LiveSearchResult[] = [];

  const archivedIds = new Set(clients.filter((client) => client.archivedAt).map((client) => client.id));
  clients
    .filter(
      (c) =>
        !c.archivedAt &&
        (c.name.toLowerCase().includes(q) ||
        c.industryCategory.toLowerCase().includes(q))
    )
    .slice(0, 4)
    .forEach((c) =>
      results.push({
        id: `c-${c.id}`,
        group: "Cliente",
        title: `${c.name} · ${c.industryCategory}`,
        href: `/clients/${c.id}`,
      })
    );

  tasks
    .filter(
      (t) =>
        t.status !== "finalizada" &&
        !archivedIds.has(t.clientId) &&
        (t.title.toLowerCase().includes(q) ||
        t.contentType.toLowerCase().includes(q))
    )
    .slice(0, 4)
    .forEach((t) =>
      results.push({
        id: `t-${t.id}`,
        group: "Tarea",
        title: `${t.title} (${t.contentType})`,
        href: `/tasks?task=${encodeURIComponent(t.id)}`,
      })
    );

  resources
    .filter(
      (r) =>
        (!r.clientId || !archivedIds.has(r.clientId)) &&
        (r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q))
    )
    .slice(0, 3)
    .forEach((r) =>
      results.push({
        id: `r-${r.id}`,
        group: "Recurso",
        title: r.title,
        href: "/resources",
      })
    );

  messages
    .filter((m) => m.content.toLowerCase().includes(q))
    .slice(0, 3)
    .forEach((m) =>
      results.push({
        id: `m-${m.id}`,
        group: "Mensaje",
        title: m.content,
        href: "/team",
      })
    );

  return results;
}
