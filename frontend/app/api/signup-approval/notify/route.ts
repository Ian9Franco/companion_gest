import { NextRequest, NextResponse } from "next/server";
import { getSignupApprovalWebhookSecret } from "@/lib/signupApproval/config";
import {
  notifyAdminForFlavorAccess,
  notifyAdminForPendingUser,
} from "@/lib/signupApproval/notifyAdmin";
import { createClient } from "@supabase/supabase-js";
import { ENV_CONFIG } from "@/lib/supabase/config";

type NotifyBody = {
  kind?: string;
  user_id?: string;
  target_flavor_id?: string;
  token?: string;
  email?: string;
  display_name?: string;
  flavor_id?: string;
};

export async function POST(request: NextRequest) {
  const secret = getSignupApprovalWebhookSecret();
  const headerSecret = request.headers.get("x-signup-approval-secret");
  const body = (await request.json().catch(() => ({}))) as NotifyBody;

  const origin = request.nextUrl.origin;

  if (body.kind === "notify" && secret && headerSecret === secret) {
    const userId = String(body.user_id || "");
    if (!userId) {
      return NextResponse.json({ ok: false, error: "missing_user" }, { status: 400 });
    }
    const mail = await notifyAdminForPendingUser(userId, origin);
    return NextResponse.json(
      { sent: mail.ok, reason: mail.ok ? null : mail.reason },
      { status: mail.ok ? 200 : 502 }
    );
  }

  if (body.kind === "client_notify") {
    const jwt = (request.headers.get("authorization") ?? "")
      .replace(/^Bearer\s+/i, "")
      .trim();
    if (!jwt) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const adminCfg = ENV_CONFIG.supabaseUrl;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!adminCfg || !serviceKey) {
      return NextResponse.json({ error: "server_misconfigured" }, { status: 503 });
    }

    const verifier = createClient(adminCfg, serviceKey, {
      auth: { persistSession: false },
    });
    const { data: userData, error: userError } = await verifier.auth.getUser(jwt);
    const uid = userData.user?.id;
    if (userError || !uid || uid !== String(body.user_id || "")) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const mail = await notifyAdminForPendingUser(uid, origin);
    return NextResponse.json(
      { sent: mail.ok, reason: mail.ok ? null : mail.reason },
      { status: mail.ok ? 200 : 502 }
    );
  }

  if (body.kind === "flavor_access_request") {
    const jwt = (request.headers.get("authorization") ?? "")
      .replace(/^Bearer\s+/i, "")
      .trim();
    if (!jwt) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const adminCfg = ENV_CONFIG.supabaseUrl;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!adminCfg || !serviceKey) {
      return NextResponse.json({ error: "server_misconfigured" }, { status: 503 });
    }

    const verifier = createClient(adminCfg, serviceKey, {
      auth: { persistSession: false },
    });
    const { data: userData, error: userError } = await verifier.auth.getUser(jwt);
    const uid = userData.user?.id;
    const targetFlavor = String(body.target_flavor_id || "").trim();
    if (userError || !uid || !targetFlavor) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const mail = await notifyAdminForFlavorAccess(uid, targetFlavor, origin);
    return NextResponse.json(
      { sent: mail.ok, reason: mail.ok ? null : mail.reason },
      { status: mail.ok ? 200 : 502 }
    );
  }

  return NextResponse.json({ ignored: true }, { status: 400 });
}