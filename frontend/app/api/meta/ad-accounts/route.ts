import { NextResponse } from "next/server";
import { isMetaAdsConfigured, withMetaFlavorCredentials } from "@/lib/meta/credentials";
import { listMetaAdAccountsUnion } from "@/lib/meta/accountGraph";
import { MetaApiError } from "@/lib/meta/graph";
import { DriveError, metaAdminSession } from "@/lib/meta/serverAuth";

export async function GET() {
  try {
    const { flavor } = await metaAdminSession();
    if (!isMetaAdsConfigured(flavor)) {
      return NextResponse.json(
        {
          configured: false,
          accounts: [],
          message:
            "Faltan credenciales de Meta para esta agencia. Los administradores pueden vincular cuentas ingresando el ID act_ manualmente.",
        },
        { status: 200 },
      );
    }
    const accounts = await withMetaFlavorCredentials(flavor, listMetaAdAccountsUnion);
    return NextResponse.json({ configured: true, accounts });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    if (e instanceof MetaApiError) {
      const { formatMetaErrorMessage } = await import("@/lib/meta/tokens");
      return NextResponse.json(
        { error: formatMetaErrorMessage(e), code: e.code },
        { status: 502 },
      );
    }
    return NextResponse.json({ error: "No se pudieron listar las cuentas" }, { status: 500 });
  }
}