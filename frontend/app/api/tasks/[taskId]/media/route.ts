import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { ensure } from "@/lib/drive/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { optimizeImage } from "@/lib/media/optimizeImage";

const BUCKET = "task-media";
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/**
 * Sube una imagen al bucket `task-media` aislado por `flavor_id/`,
 * optimizándola server-side con `optimizeImage` (WebP q=72, máx. 1200px, sin EXIF).
 * Devuelve solo la URL pública y metadata liviana para guardar en `task_comments.attachments`.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const { taskId } = await context.params;
    const { flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const { data: taskRow } = await db
      .from("tasks")
      .select("id")
      .eq("id", taskId)
      .eq("flavor_id", flavor)
      .maybeSingle();
    ensure(taskRow, "Tarea no encontrada en esta agencia.", 404);

    const formData = await req.formData();
    const file = formData.get("file");
    ensure(file instanceof File, "Adjuntá un archivo de imagen en el campo 'file'.", 400);
    ensure(file.size > 0 && file.size <= MAX_UPLOAD_BYTES, "La imagen debe pesar hasta 5 MB.", 400);

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const optimized = await optimizeImage(rawBuffer, file.type);

    const baseName = file.name
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .slice(0, 48) || "imagen";
    const storagePath = `${flavor}/${taskId}/${crypto.randomUUID()}.${optimized.ext}`;

    const { error: uploadError } = await db.storage
      .from(BUCKET)
      .upload(storagePath, optimized.buffer, {
        contentType: optimized.contentType,
        cacheControl: "public, max-age=31536000, immutable",
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json({ ok: false, error: uploadError.message }, { status: 500 });
    }

    const { data: publicUrlData } = db.storage.from(BUCKET).getPublicUrl(storagePath);

    return NextResponse.json({
      ok: true,
      attachment: {
        url: publicUrlData.publicUrl,
        name: `${baseName}.${optimized.ext}`,
        mimeType: optimized.contentType,
        sizeBytes: optimized.bytesAfter,
        width: optimized.width,
        height: optimized.height,
      },
      savedBytes: Math.max(0, optimized.bytesBefore - optimized.bytesAfter),
    });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "No se pudo subir la imagen.";
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
