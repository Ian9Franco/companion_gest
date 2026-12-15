const DEFAULT_ADMIN_EMAIL = "pontornoian@gmail.com";
const DEFAULT_FROM = "Companion <onboarding@resend.dev>";

export function getSignupApprovalAdminEmail(): string {
  return (
    process.env.SIGNUP_APPROVAL_EMAIL?.trim() ||
    process.env.SIGNUP_ADMIN_EMAIL?.trim() ||
    DEFAULT_ADMIN_EMAIL
  );
}

export function getResendFromAddress(): string {
  return (
    process.env.RESEND_FROM?.trim() ||
    process.env.SIGNUP_APPROVAL_FROM_EMAIL?.trim() ||
    DEFAULT_FROM
  );
}

export function getSignupApprovalWebhookSecret(): string | undefined {
  return process.env.SIGNUP_APPROVAL_SECRET?.trim();
}

export function getPublicAppOrigin(fallback?: string): string {
  const vercel = process.env.VERCEL_URL?.trim();
  if (process.env.NEXT_PUBLIC_APP_URL?.trim()) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  if (vercel) {
    return `https://${vercel.replace(/\/$/, "")}`;
  }
  return (fallback ?? "http://localhost:3000").replace(/\/$/, "");
}

export function getSupabaseServiceConfig():
  | { url: string; serviceKey: string }
  | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}