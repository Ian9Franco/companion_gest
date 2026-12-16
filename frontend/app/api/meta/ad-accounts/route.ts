import { NextResponse } from "next/server";
import { isMetaAdsConfigured } from "@/lib/meta/config";
import { listMetaAdAccounts, MetaApiError } from "@/lib/meta/graph";
import { DriveError, metaAdminSession } from "@/lib/meta/serverAuth";

export async function GET() {
  try {
    await metaAdminSession();
    if (!isMetaAdsConfigured()) {
      return NextResponse.json(
        {
          configured: false,
          accounts: [],
          message:
            "Falta META_SYSTEM_USER_TOKEN en Vercel. Los administradores pueden vincular cuentas ingresando el ID act_ manualmente.",
        },
        { status: 200 },
      );
    }
    const accounts = await listMetaAdAccounts();
    return NextResponse.json({ configured: true, accounts });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    if (e instanceof MetaApiError) {
      return NextResponse.json({ error: e.message, code: e.code }, { status: 502 });
    }
    return NextResponse.json({ error: "No se pudieron listar las cuentas" }, { status: 500 });
  }
}