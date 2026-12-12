import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getTenantContext } from "@/lib/tenant";

/**
 * PATCH /api/conversations/assign
 * Asigna o desasigna una conversación a un miembro real perteneciente al mismo tenant.
 */
export async function PATCH(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
    }

    const body = await request.json();
    const conversationId = typeof body?.conversationId === "string" ? body.conversationId.trim() : "";
    const assignedUserId =
      typeof body?.assignedUserId === "string" && body.assignedUserId.trim() && body.assignedUserId !== "unassigned"
        ? body.assignedUserId.trim()
        : null;

    if (!conversationId) {
      return NextResponse.json({ success: false, error: "conversationId es requerido" }, { status: 400 });
    }

    const admin = getSupabaseAdmin();

    // Si se asigna a un usuario, validar que sea miembro activo de ESTE tenant (prevenir asignación cross-tenant)
    if (assignedUserId) {
      const { data: member } = await admin
        .from("organization_members")
        .select("user_id")
        .eq("tenant_id", tenant.tenantId)
        .eq("user_id", assignedUserId)
        .eq("is_active", true)
        .maybeSingle();

      if (!member) {
        return NextResponse.json(
          { success: false, error: "El asesor seleccionado no pertenece a esta organización." },
          { status: 403 }
        );
      }
    }

    const { error } = await admin
      .from("conversations")
      .update({ assigned_user_id: assignedUserId })
      .eq("id", conversationId)
      .eq("tenant_id", tenant.tenantId);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, assignedUserId });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Error asignando conversación" },
      { status: 500 }
    );
  }
}
