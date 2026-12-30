import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetSupabaseAdminClient,
  mockSendAdminSignupNotification,
} = vi.hoisted(() => ({
  mockGetSupabaseAdminClient: vi.fn(),
  mockSendAdminSignupNotification: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdminClient: mockGetSupabaseAdminClient,
}));

vi.mock("@/lib/signupApproval/email", () => ({
  sendAdminSignupNotification: mockSendAdminSignupNotification,
}));

import { POST } from "./route";

type FakeDbOptions = {
  profileError?: { message: string } | null;
  requestError?: { message: string } | null;
  tokenError?: { message: string } | null;
  rateLimitOk?: boolean;
};

function makeFakeAdmin(opts: FakeDbOptions = {}) {
  const deleteUser = vi.fn().mockResolvedValue({ data: {}, error: null });
  const createUser = vi.fn().mockResolvedValue({
    data: { user: { id: "user-123" } },
    error: null,
  });
  const rpc = vi.fn().mockResolvedValue({
    data:
      opts.rateLimitOk === false
        ? { ok: false, retry_after_sec: 120 }
        : { ok: true },
    error: null,
  });

  const from = vi.fn((table: string) => {
    if (table === "profiles") {
      return {
        upsert: vi.fn().mockResolvedValue({ error: opts.profileError ?? null }),
      };
    }
    if (table === "flavor_access_requests") {
      return {
        insert: vi.fn().mockResolvedValue({ error: opts.requestError ?? null }),
      };
    }
    if (table === "signup_approval_tokens") {
      return {
        insert: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: opts.tokenError ? null : { token: "tok_single_1" },
              error: opts.tokenError ?? null,
            }),
          })),
        })),
      };
    }
    throw new Error(`Unexpected table: ${table}`);
  });

  return {
    rpc,
    from,
    auth: {
      admin: {
        createUser,
        deleteUser,
      },
    },
  };
}

function makeRequest(body: Record<string, unknown>, ip = "203.0.113.10") {
  return new NextRequest("https://app.example.com/api/auth/signup", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/signup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSendAdminSignupNotification.mockResolvedValue({ ok: true });
  });

  it("rejects passwords shorter than 8 characters", async () => {
    const admin = makeFakeAdmin();
    mockGetSupabaseAdminClient.mockReturnValue(admin);

    const res = await POST(
      makeRequest({ name: "Ana", email: "ana@example.com", password: "short" }),
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.ok).toBe(false);
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it("returns 429 when persistent rate limit blocks the request", async () => {
    const admin = makeFakeAdmin({ rateLimitOk: false });
    mockGetSupabaseAdminClient.mockReturnValue(admin);

    const res = await POST(
      makeRequest({ name: "Ana", email: "ana@example.com", password: "password123" }),
    );
    const json = await res.json();

    expect(res.status).toBe(429);
    expect(json.ok).toBe(false);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it("does not succeed silently when profiles.upsert fails", async () => {
    const admin = makeFakeAdmin({ profileError: { message: "db_down" } });
    mockGetSupabaseAdminClient.mockReturnValue(admin);

    const res = await POST(
      makeRequest({ name: "Ana", email: "ana@example.com", password: "password123" }),
    );
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.ok).toBe(false);
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith("user-123");
    expect(mockSendAdminSignupNotification).not.toHaveBeenCalled();
  });

  it("does not succeed silently when flavor_access_requests.insert fails", async () => {
    const admin = makeFakeAdmin({ requestError: { message: "insert_failed" } });
    mockGetSupabaseAdminClient.mockReturnValue(admin);

    const res = await POST(
      makeRequest({ name: "Ana", email: "ana@example.com", password: "password123" }),
    );
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.ok).toBe(false);
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith("user-123");
    expect(mockSendAdminSignupNotification).not.toHaveBeenCalled();
  });

  it("does not succeed silently when signup_approval_tokens.insert fails", async () => {
    const admin = makeFakeAdmin({ tokenError: { message: "token_failed" } });
    mockGetSupabaseAdminClient.mockReturnValue(admin);

    const res = await POST(
      makeRequest({ name: "Ana", email: "ana@example.com", password: "password123" }),
    );
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.ok).toBe(false);
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith("user-123");
    expect(mockSendAdminSignupNotification).not.toHaveBeenCalled();
  });

  it("creates user, profile, request, single token and sends one admin email on success", async () => {
    const admin = makeFakeAdmin();
    mockGetSupabaseAdminClient.mockReturnValue(admin);

    const res = await POST(
      makeRequest({ name: "Ana", email: "ana@example.com", password: "password123" }),
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(admin.rpc).toHaveBeenCalledTimes(2); // IP + email persistent rate limit
    expect(mockSendAdminSignupNotification).toHaveBeenCalledTimes(1);
    expect(mockSendAdminSignupNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Ana",
        email: "ana@example.com",
        token: "tok_single_1",
      }),
    );
  });
});
