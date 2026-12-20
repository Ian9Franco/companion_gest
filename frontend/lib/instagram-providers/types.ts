export type InstagramProviderName = "bright_data" | "instagapi" | "apify";

export type ProviderUnitType = "records" | "requests" | "usd_micros";

export type ProviderOperation = "profile" | "posts";

export type NormalizedInstagramProfile = {
  username: string;
  fullName?: string;
  biography?: string;
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
  isPrivate?: boolean;
  isVerified?: boolean;
  avatarUrl?: string;
  profileUrl: string;
  sourceProvider: InstagramProviderName;
};

export type NormalizedInstagramPost = {
  platformPostId: string;
  mediaType: string;
  permalink?: string;
  thumbnailUrl?: string;
  mediaUrl?: string;
  mediaUrls?: string[];
  caption?: string;
  publishedAt?: string;
  likesCount?: number;
  commentsCount?: number;
  viewsCount?: number;
  sourceProvider: InstagramProviderName;
  rawMetadata?: Record<string, unknown>;
};

export type ProviderCallResult<T> = {
  data: T;
  unitsConsumed: number;
  unitType: ProviderUnitType;
  itemsReturned: number;
};

export interface InstagramProvider {
  readonly name: InstagramProviderName;
  readonly unitType: ProviderUnitType;
  readonly defaultMonthlyQuota: number;
  isConfigured(): boolean;
  getProfile(username: string): Promise<ProviderCallResult<NormalizedInstagramProfile>>;
  getPosts(
    username: string,
    options?: { limit?: number },
  ): Promise<ProviderCallResult<NormalizedInstagramPost[]>>;
}

export type ProviderUsageState = {
  provider: InstagramProviderName;
  periodMonth: string;
  unitType: ProviderUnitType;
  usedUnits: number;
  quotaLimit: number;
  alertThresholdPct: number;
  alertTriggeredAt: string | null;
  consecutiveFailures: number;
  circuitOpenUntil: string | null;
  lastError: string | null;
  lastSuccessAt: string | null;
};

export type ExtractionRunStatus =
  | "success"
  | "error"
  | "skipped_quota"
  | "skipped_circuit";

export type ExtractionAttempt = {
  provider: InstagramProviderName;
  operation: ProviderOperation;
  status: ExtractionRunStatus;
  unitsConsumed: number;
  itemsReturned: number;
  durationMs: number;
  errorMessage?: string;
};

export function normalizeHandle(username: string): string {
  const cleaned = username.trim().replace(/^@/, "");
  const urlMatch = cleaned.match(/instagram\.com\/([^/?#]+)/i);
  return (urlMatch?.[1] ?? cleaned).trim().toLowerCase().replace(/^@/, "");
}

export function profileUrlForHandle(username: string): string {
  const handle = normalizeHandle(username);
  return `https://www.instagram.com/${handle}/`;
}
