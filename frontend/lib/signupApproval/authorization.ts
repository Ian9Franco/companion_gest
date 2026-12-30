import { isValidFlavorId, type AgencyFlavor } from "@/lib/flavors";

export type PendingApprovalRowBase = {
  kind: "signup" | "flavor_access" | "client_access";
  flavor_id: string | null;
};

/**
 * Filtra las solicitudes visibles en el panel de aprobaciones para mostrar
 * únicamente las de los flavors que administra el usuario actual.
 * Los registros nuevos sin flavor solo se muestran si el usuario administra
 * al menos un flavor.
 */
export function filterPendingRowsByManagedFlavors<T extends PendingApprovalRowBase>(
  rows: T[],
  managedFlavorIds: readonly string[],
): T[] {
  const validManaged = managedFlavorIds.filter((id) => isValidFlavorId(id));
  if (validManaged.length === 0) return [];
  const managedSet = new Set(validManaged);

  return rows.filter((row) => {
    if (row.flavor_id === null) {
      return row.kind === "signup";
    }
    return managedSet.has(row.flavor_id);
  });
}

/**
 * Devuelve únicamente los flavors configurados que administra el usuario actual,
 * para poblar el selector de asignación en registros sin flavor.
 */
export function getManagedFlavorOptions(
  managedFlavorIds: readonly string[],
  allFlavors: Record<string, AgencyFlavor>,
): AgencyFlavor[] {
  const seen = new Set<string>();
  const out: AgencyFlavor[] = [];
  for (const id of managedFlavorIds) {
    if (seen.has(id)) continue;
    const flavor = allFlavors[id];
    if (flavor) {
      seen.add(id);
      out.push(flavor);
    }
  }
  return out;
}

export type ResolvedDecisionTarget =
  | {
      ok: true;
      /** Flavor contra el que se valida `is_flavor_admin(p_flavor)` con la sesión del usuario. */
      authFlavorId: string;
      /** Flavor que se pasa a `apply_signup_approval_decision` (null al rechazar). */
      applyFlavorId: string | null;
    }
  | {
      ok: false;
      status: 400 | 403;
      error: string;
    };

/**
 * Resuelve el flavor de autorización y el flavor de aplicación para
 * `/api/signup-approval/admin-decide`, tanto para aprobar como para rechazar.
 */
export function resolveDecisionTargetFlavor(params: {
  decision: "approved" | "rejected";
  requestedFlavorId?: string | null;
  profileFlavorId?: string | null;
}): ResolvedDecisionTarget {
  const requested =
    typeof params.requestedFlavorId === "string" && params.requestedFlavorId.trim()
      ? params.requestedFlavorId.trim()
      : null;
  const profileFlavor =
    typeof params.profileFlavorId === "string" && params.profileFlavorId.trim()
      ? params.profileFlavorId.trim()
      : null;

  if (requested && !isValidFlavorId(requested)) {
    return {
      ok: false,
      status: 400,
      error: "Elegí un espacio (flavor) válido.",
    };
  }

  if (params.decision === "approved") {
    if (!requested) {
      return {
        ok: false,
        status: 400,
        error: "Elegí un espacio (flavor) válido para aprobar.",
      };
    }
    if (profileFlavor && profileFlavor !== requested) {
      return {
        ok: false,
        status: 403,
        error: "No tenés permisos de administrador para ese espacio.",
      };
    }
    return {
      ok: true,
      authFlavorId: requested,
      applyFlavorId: requested,
    };
  }

  // decision === "rejected"
  if (profileFlavor && requested && profileFlavor !== requested) {
    return {
      ok: false,
      status: 403,
      error: "No tenés permisos de administrador para ese espacio.",
    };
  }

  const authFlavorId = profileFlavor ?? requested;
  if (!authFlavorId) {
    return {
      ok: false,
      status: 403,
      error: "No tenés permisos de administrador para ese espacio.",
    };
  }

  return {
    ok: true,
    authFlavorId,
    applyFlavorId: null,
  };
}
