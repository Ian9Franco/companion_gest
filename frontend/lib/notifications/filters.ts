export type NotificationLike = {
  title: string;
  body: string;
  href: string;
  kind?: string;
  read?: boolean;
  recipientId?: string;
};

/**
 * Determina si una notificación es una mención real (@usuario o aviso de mención).
 */
export function isRealMention(n: Pick<NotificationLike, "title" | "body" | "kind">): boolean {
  const titleLower = n.title.toLowerCase();
  return n.body.includes("@") || titleLower.includes("mencion") || titleLower.includes("mención");
}

/**
 * Determina si una notificación corresponde a un mensaje plano de chat de equipo
 * o DM sin @mención ni invitación a Meet. Estas no se muestran en el Centro de
 * Notificaciones ni deben activar el beam de la Dynamic Island.
 */
export function isPlainChatMessage(n: NotificationLike): boolean {
  if (n.kind === "meet_invite") return false;
  if (isRealMention(n)) return false;
  const titleLower = n.title.toLowerCase();
  return (
    n.kind === "team_message" ||
    n.href.startsWith("/team") ||
    titleLower.includes("mensaje directo")
  );
}

/**
 * Determina si una notificación corresponde a tareas, planificador u otros avisos
 * no asociados a chat/menciones.
 */
export function isTaskOrPlannerNotif(n: NotificationLike): boolean {
  return !isRealMention(n) && !isPlainChatMessage(n);
}

/**
 * Indica si la notificación debe contabilizarse y mostrarse para el usuario actual
 * (en el Centro de Notificaciones y en el beam de la Dynamic Island).
 */
export function isVisibleUnreadNotification(
  n: NotificationLike,
  currentUserId: string | null,
): boolean {
  if (n.read) return false;
  if (currentUserId && n.recipientId !== currentUserId) return false;
  return !isPlainChatMessage(n);
}

/**
 * Comprueba de forma exacta si el `href` de una notificación apunta a un `taskId`
 * concreto (evitando falsos positivos como `task=12` sobre `task=123`).
 */
export function hrefTargetsTask(href: string | undefined | null, taskId: string): boolean {
  if (!href || !taskId) return false;
  const queryStart = href.indexOf("?");
  if (queryStart === -1) return false;
  const query = href.slice(queryStart + 1).split("#")[0];
  try {
    const params = new URLSearchParams(query);
    return params.get("task") === taskId;
  } catch {
    return false;
  }
}
