import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getTenantContext } from "@/lib/tenant";

/**
 * GET /api/contacts/notes
 * Retorna todas las notas internas del tenant activo como mapa { contactId: content }.
 */
export async function GET(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
    }

    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("contact_notes")
      .select("contact_id, content")
      .eq("tenant_id", tenant.tenantId);

    if (error) {
      return NextResponse.json({ success: true, notes: {} });
    }

    const notes: Record<string, string> = {};
    for (const row of data || []) {
      if (row.contact_id) notes[row.contact_id] = row.content || "";
    }

    return NextResponse.json({ success: true, notes });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Error cargando notas" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/contacts/notes
 * Guarda o limpia la nota interna de un contacto en PostgreSQL (aislada por tenant).
 */
export async function PUT(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
    }

    const body = await request.json();
    const contactId = typeof body?.contactId === "string" ? body.contactId.trim() : "";
    const content = typeof body?.content === "string" ? body.content : "";

    if (!contactId) {
      return NextResponse.json({ success: false, error: "contactId es requerido" }, { status: 400 });
    }

    const admin = getSupabaseAdmin();

    // Verificar que el contacto pertenece al tenant activo
    const { data: contact } = await admin
      .from("contacts")
      .select("id")
      .eq("id", contactId)
      .eq("tenant_id", tenant.tenantId)
      .maybeSingle();

    if (!contact) {
      return NextResponse.json(
        { success: false, error: "Contacto no encontrado en esta organización" },
        { status: 404 }
      );
    }

    const { error } = await admin.from("contact_notes").upsert(
      {
        tenant_id: tenant.tenantId,
        contact_id: contactId,
        content: content.trim(),
        updated_by: tenant.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tenant_id,contact_id" }
    );

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Error guardando nota" },
      { status: 500 }
    );
  }
}
