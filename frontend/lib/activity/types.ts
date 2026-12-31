export const ACTIVITY_CATEGORIES = [
  "auth",
  "presence",
  "task",
  "client",
  "chat",
  "sync",
  "quota",
  "page_view",
  "interaction",
] as const;

export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export type ActivityStatus = "ok" | "error";
export type ActivitySource = "server" | "client";

export interface ActivityEventPayload {
  id: string;
  occurred_at: string;
  flavor_id: string;
  user_id: string | null;
  user_display_name: string | null;
  category: ActivityCategory;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  entity_label: string | null;
  status: ActivityStatus;
  error_message: string | null;
  source: ActivitySource;
  app_env?: string;
  metadata: Record<string, unknown>;
}

export interface ActivityEventInput {
  id?: string;
  occurred_at?: string;
  flavor_id: string;
  user_id?: string | null;
  user_display_name?: string | null;
  category: ActivityCategory;
  action: string;
  entity_type?: string | null;
  entity_id?: string | null;
  entity_label?: string | null;
  status?: ActivityStatus;
  error_message?: string | null;
  source?: ActivitySource;
  metadata?: Record<string, unknown>;
}

export interface ClientActivityEventInput {
  id?: string;
  occurred_at?: string;
  category: ActivityCategory;
  action: string;
  entity_type?: string | null;
  entity_id?: string | null;
  entity_label?: string | null;
  status?: ActivityStatus;
  error_message?: string | null;
  metadata?: Record<string, unknown>;
}
