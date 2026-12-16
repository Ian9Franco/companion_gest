export const folderType = "application/vnd.google-apps.folder";
export const partSize = 2 * 1024 * 1024;
export const permissions = {
  view: "Solo listado",
  download: "Ver y descargar",
  edit: "Editar y organizar",
  admin: "Administrar accesos",
};
export type Permission = keyof typeof permissions;
export type Audience = "private" | "selected" | "team";
export type Space = {
  id: string;
  name: string;
  account_id: string;
  audience: Audience;
  permission: Permission;
  recipients: string[];
  mine: boolean;
};
export type Account = {
  id: string;
  email: string;
  connected: boolean;
  used: number;
  limit: number | null;
};
export type Entry = { id: string; name: string; mime: string; bytes: number; updated_at: string };
export type Overview = { accounts: Account[]; spaces: Space[]; members: { id: string; name: string }[] };
export type EventRow = { action: string; actor: string; detail: string; created_at: string };
export type Quota = { usage: string; limit?: string };

export function effectivePermission(
  space: Pick<Space, "audience" | "recipients" | "permission">,
  owner: string,
  user: string,
) {
  if (owner === user) return "admin";
  if (space.audience === "team" || (space.audience === "selected" && space.recipients.includes(user)))
    return space.permission;
  return null;
}

export function allows(role: Permission | null, required: Permission) {
  const levels = ["view", "download", "edit", "admin"];
  return !!role && levels.indexOf(role) >= levels.indexOf(required);
}

export function formatBytes(value: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.max(0, Math.min(4, Math.floor(Math.log10(value || 1) / 3)));
  return (value / 1000 ** i).toLocaleString("es-AR", { maximumFractionDigits: 2 }) + " " + units[i];
}

export type DriveLocation = {
  name: string;
  path: Pick<Entry, "id" | "name">[];
  file?: Pick<Entry, "id" | "name">;
};
