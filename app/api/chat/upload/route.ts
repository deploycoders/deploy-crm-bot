import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getTenantContext } from "@/lib/tenant";
import { validateChatMediaFile } from "@/lib/mediaUpload";

const BUCKET_NAME = "whatsapp-media";

export async function POST(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "Debes seleccionar un archivo válido." },
        { status: 400 }
      );
    }

    const validation = validateChatMediaFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });

    if (!validation.valid) {
      return NextResponse.json({ success: false, error: validation.error }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const storagePath = `${tenant.tenantId}/outbound/${Date.now()}_${validation.safeName}`;

    const admin = getSupabaseAdmin();
    const { error: uploadError } = await admin.storage
      .from(BUCKET_NAME)
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("[chat:upload] Storage error:", uploadError.message);
      return NextResponse.json(
        { success: false, error: "No se pudo subir el archivo al almacenamiento." },
        { status: 500 }
      );
    }

    const { data: pub } = admin.storage.from(BUCKET_NAME).getPublicUrl(storagePath);

    return NextResponse.json({
      success: true,
      url: pub.publicUrl,
      filename: validation.safeName,
      mediaType: validation.mediaType,
    });
  } catch (err: any) {
    console.error("[chat:upload] Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Error subiendo archivo" },
      { status: 500 }
    );
  }
}
