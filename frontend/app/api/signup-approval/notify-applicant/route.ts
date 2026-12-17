import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sendApplicantDecisionEmail } from "@/lib/signupApproval/email";

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "misconfigured" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    email?: string;
    name?: string;
    flavor_id?: string;
    decision?: "approved" | "rejected";
  };

  const decision = body.decision;
  if (!body.email || !body.flavor_id || (decision !== "approved" && decision !== "rejected")) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const { data: isAdmin, error } = await supabase.rpc("is_flavor_admin", {
    p_flavor: body.flavor_id,
  });
  if (error || !isAdmin) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  await sendApplicantDecisionEmail({
    email: String(body.email),
    name: String(body.name || "Usuario"),
    flavorId: String(body.flavor_id || ""),
    decision,
  });

  return NextResponse.json({ ok: true });
}