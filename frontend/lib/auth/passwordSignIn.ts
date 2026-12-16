import { INVALID_LOGIN_MESSAGE } from "@/lib/auth/loginCredentials";

type ApiLoginOk = {
  ok: true;
  access_token: string;
  refresh_token: string;
};

type ApiLoginFail = { ok: false; error: string };

export async function signInViaLoginApi(
  identifier: string,
  password: string
): Promise<ApiLoginOk | ApiLoginFail> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    access_token?: string;
    refresh_token?: string;
  };
  if (!res.ok || !json.ok || !json.access_token || !json.refresh_token) {
    return {
      ok: false,
      error:
        typeof json.error === "string" && json.error
          ? json.error
          : INVALID_LOGIN_MESSAGE,
    };
  }
  return {
    ok: true,
    access_token: json.access_token,
    refresh_token: json.refresh_token,
  };
}