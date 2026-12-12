import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getTenantContext } from "@/lib/tenant";
import { DEFAULT_QUICK_REPLIES } from "@/lib/quickReplies";

const ALLOWED_CATEGORIES = new Set(["ventas", "soporte", "general", "pagos"]);

/**
 * GET /api/quick-replies
 * Retorna las respuestas rápidas del tenant desde PostgreSQL (o las predeterminadas si aún no tiene).
 */
export async function GET(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
    }

    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("tenant_quick_replies")
      .select("id, shortcut, title, category, text")
      .eq("tenant_id", tenant.tenantId)
      .order("created_at", { ascending: true });

    if (error || !data || data.length === 0) {
      return NextResponse.json({ success: true, replies: DEFAULT_QUICK_REPLIES, isDefault: true });
    }

    return NextResponse.json({ success: true, replies: data, isDefault: false });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Error cargando respuestas rápidas" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/quick-replies
 * Crea una respuesta rápida para el tenant activo.
 */
export async function POST(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
    }

    const body = await request.json();
    const rawShortcut = typeof body?.shortcut === "string" ? body.shortcut.trim() : "";
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const category = ALLOWED_CATEGORIES.has(body?.category) ? body.category : "general";

    if (!rawShortcut || !title || !text) {
      return NextResponse.json(
        { success: false, error: "Atajo, título y texto son obligatorios." },
        { status: 400 }
      );
    }

    const shortcut = rawShortcut.startsWith("/") ? rawShortcut : `/${rawShortcut}`;
    const admin = getSupabaseAdmin();

    const { data, error } = await admin
      .from("tenant_quick_replies")
      .insert({
        tenant_id: tenant.tenantId,
        shortcut,
        title,
        category,
        text,
      })
      .select("id, shortcut, title, category, text")
      .single();

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, reply: data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Error guardando respuesta rápida" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/quick-replies?id=...
 */
export async function DELETE(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
    }

    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ success: false, error: "id es requerido" }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    const { error } = await admin
      .from("tenant_quick_replies")
      .delete()
      .eq("id", id)
      .eq("tenant_id", tenant.tenantId);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Error eliminando respuesta rápida" },
      { status: 500 }
    );
  }
}
