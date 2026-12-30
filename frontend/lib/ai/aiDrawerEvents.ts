import type {
  AiPortfolioPresetId,
  AiPromptPresetId,
  AiReportPeriod,
  AiTimeWindowId,
} from "./aiPromptTypes";

export const AI_DRAWER_OPEN_EVENT = "companion:open-ai-drawer";
export const AI_DRAWER_CLOSE_EVENT = "companion:close-ai-drawer";
export const AI_AGENT_OPEN_EVENT = "companion:open-ai-agent-drawer";

export interface OpenAiDrawerDetail {
  scope?: "client" | "portfolio";
  clientId?: string | null;
  preset?: AiPromptPresetId;
  portfolioPreset?: AiPortfolioPresetId;
  windowPreset?: AiTimeWindowId;
  reportPeriod?: AiReportPeriod | null;
  extraNotes?: string;
}

export interface OpenAiAgentDrawerDetail {
  clientId?: string;
  clientName?: string;
  preset?: string;
  presetLabel?: string;
  windowDays?: number;
  prompt?: string;
  credentialId?: string;
  provider?: string;
  modelId?: string;
  usageLabel?: string;
  /** Si es false (default), solo abre el chat sin disparar la consulta automáticamente. */
  autoSend?: boolean;
}

export function openAiPromptDrawer(detail: OpenAiDrawerDetail = {}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<OpenAiDrawerDetail>(AI_DRAWER_OPEN_EVENT, { detail }),
  );
}

export function closeAiPromptDrawer(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(AI_DRAWER_CLOSE_EVENT));
}

export function openAiAgentDrawer(detail: OpenAiAgentDrawerDetail = {}): void {
  if (typeof window === "undefined") return;
  closeAiPromptDrawer();
  window.dispatchEvent(
    new CustomEvent<OpenAiAgentDrawerDetail>(AI_AGENT_OPEN_EVENT, { detail }),
  );
}
