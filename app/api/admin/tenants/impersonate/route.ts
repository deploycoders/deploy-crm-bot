import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isSuperAdminUser } from "@/lib/tenant";

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });

    const admin = getSupabaseAdmin();
    const { data: userResult, error: userError } = await admin.auth.getUser(token);
    if (userError || !userResult.user) {
      return NextResponse.json({ success: false, error: "Token inválido" }, { status: 401 });
    }

    if (!isSuperAdminUser(userResult.user)) {
      return NextResponse.json({ success: false, error: "Acceso denegado" }, { status: 403 });
    }

    const { tenantId } = await request.json();
    if (!tenantId) {
      return NextResponse.json({ success: false, error: "tenantId es requerido" }, { status: 400 });
    }

    const { data: tenant, error: tenantErr } = await admin
      .from("tenants")
      .select("id, slug, name, is_active")
      .eq("id", tenantId)
      .single();

    if (tenantErr || !tenant) {
      return NextResponse.json({ success: false, error: "Organización no encontrada" }, { status: 404 });
    }

    // No insertar al SuperAdmin en organization_members del cliente para no contaminar su lista de equipo.
    // getTenantContext() autoriza nativamente al SuperAdmin mediante X-Tenant-Id.

    return NextResponse.json({
      success: true,
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        role: "owner",
        isActive: tenant.is_active,
      },
    });
  } catch (error: any) {
    console.error("[admin:tenants:impersonate] Error:", error);
    return NextResponse.json({ success: false, error: error.message || "Error interno" }, { status: 500 });
  }
}

