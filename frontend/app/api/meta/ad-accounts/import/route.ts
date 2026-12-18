import { NextRequest, NextResponse } from "next/server";
import {
  importMetaAccounts,
  META_IMPORT_MAX_ACCOUNTS,
} from "@/lib/meta/importAccounts";
import { DriveError, metaAdminSession } from "@/lib/meta/serverAuth";

type ImportBody = {
  accounts?: unknown;
};

export async function POST(request: NextRequest) {
  try {
    const { db, flavor, uid } = await metaAdminSession();
    const body = (await request.json().catch(() => ({}))) as ImportBody;
    const accounts = Array.isArray(body.accounts) ? body.accounts : [];

    if (accounts.length === 0) {
      return NextResponse.json(
        { error: "Seleccioná al menos una cuenta de Meta." },
        { status: 400 },
      );
    }
    if (accounts.length > META_IMPORT_MAX_ACCOUNTS) {
      return NextResponse.json(
        {
          error: `Podés importar hasta ${META_IMPORT_MAX_ACCOUNTS} cuentas por vez.`,
        },
        { status: 400 },
      );
    }

    const summary = await importMetaAccounts(db, { flavor, uid, accounts });
    return NextResponse.json(summary);
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { error: "No se pudieron importar las cuentas de Meta" },
      { status: 500 },
    );
  }
}
