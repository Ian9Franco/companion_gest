import { NextRequest, NextResponse } from "next/server";
import {
  enforceAndRecordCredentialTestLimit,
  validateMetaTokenAgainstGraph,
  validateMetaTokenFormat,
} from "@/lib/meta/credentialService";
import { DriveError, metaAdminSession } from "@/lib/meta/serverAuth";

export async function POST(request: NextRequest) {
  try {
    const { db, flavor } = await metaAdminSession();
    const body = (await request.json().catch(() => ({}))) as { token?: unknown };
    const token = validateMetaTokenFormat(body.token);

    await enforceAndRecordCredentialTestLimit(db, flavor);
    const { accounts, scopes } = await validateMetaTokenAgainstGraph(db, flavor, token);

    return NextResponse.json({
      ok: true,
      accounts,
      accountsCount: accounts.length,
      scopes,
      tokenLast4: token.slice(-4),
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { error: "No se pudo probar la conexión con Meta." },
      { status: 500 },
    );
  }
}
