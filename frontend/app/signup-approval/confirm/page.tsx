import { getFlavorById } from "@/lib/flavors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  validateSignupDecisionInput,
  type SignupTokenRow,
} from "@/lib/signupApproval/validation";
import { ConfirmDecisionForm } from "./ConfirmDecisionForm";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  token?: string;
  action?: string;
  flavor?: string;
}>;

export default async function ConfirmSignupApprovalPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const token = String(sp.token ?? "").trim();
  const action = String(sp.action ?? "").trim();
  const flavorParam = sp.flavor ? String(sp.flavor).trim() : null;

  const admin = getSupabaseAdminClient();
  const { data: tokenRow } =
    admin && token
      ? await admin
          .from("signup_approval_tokens")
          .select("token, user_id, used_at, expires_at, target_flavor_id")
          .eq("token", token)
          .maybeSingle()
      : { data: null };

  const validation = validateSignupDecisionInput({
    token,
    action,
    flavor: flavorParam,
    row: (tokenRow as SignupTokenRow | null) ?? null,
  });

  if (!validation.ok) {
    return (
      <main className="min-h-screen bg-[#FAF8F3] text-[#141413] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#E6E2D8] bg-white p-8 shadow-xl space-y-3 text-center">
          <h1 className="font-editorial text-2xl font-bold">No se puede confirmar</h1>
          <p className="text-sm text-[#5C5A55]">{validation.message}</p>
        </div>
      </main>
    );
  }

  const { data: profile } = admin
    ? await admin
        .from("profiles")
        .select("display_name, email, created_at")
        .eq("id", (tokenRow as SignupTokenRow).user_id)
        .maybeSingle()
    : { data: null };

  const requestedAt = profile?.created_at
    ? new Intl.DateTimeFormat("es-AR", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(String(profile.created_at)))
    : "—";

  const isApprove = validation.action === "approve";
  const flavorName =
    isApprove && validation.targetFlavorId
      ? getFlavorById(validation.targetFlavorId).agencyName
      : null;

  return (
    <main className="min-h-screen bg-[#FAF8F3] text-[#141413] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-[#E6E2D8] bg-white p-8 shadow-xl space-y-5">
        <div className="space-y-1">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#6D665C]">
            Companion · Aprobación de acceso
          </p>
          <h1 className="font-editorial text-2xl font-bold">
            {isApprove ? `Confirmar aprobación` : "Confirmar rechazo"}
          </h1>
        </div>

        <div className="rounded-2xl border border-[#E6E2D8] bg-[#FAF8F3] p-4 space-y-1.5 text-sm">
          <p>
            <span className="text-[#6D665C]">Nombre: </span>
            <strong>{String(profile?.display_name || "Usuario")}</strong>
          </p>
          <p>
            <span className="text-[#6D665C]">Email: </span>
            <strong>{String(profile?.email || "—")}</strong>
          </p>
          <p>
            <span className="text-[#6D665C]">Fecha: </span>
            <span>{requestedAt}</span>
          </p>
          <p>
            <span className="text-[#6D665C]">Acción: </span>
            <strong>
              {isApprove
                ? `Aprobar en ${flavorName ?? validation.targetFlavorId}`
                : "Rechazar solicitud"}
            </strong>
          </p>
        </div>

        <ConfirmDecisionForm
          token={token}
          action={validation.action}
          flavorId={validation.targetFlavorId}
          confirmLabel={
            isApprove
              ? `Confirmar aprobación en ${flavorName ?? validation.targetFlavorId}`
              : "Confirmar rechazo"
          }
        />
      </div>
    </main>
  );
}
