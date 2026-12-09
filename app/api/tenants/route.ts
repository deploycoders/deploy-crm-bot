import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isSuperAdminUser } from "@/lib/tenant";

/**
 * GET /api/tenants
 * Retorna las organizaciones del usuario autenticado.
 * - SuperAdmin recibe todas las organizaciones para soporte y cambio rápido.
 * - Clientes reciben únicamente las organizaciones donde tienen membresía activa,
 *   con `isActive` reflejando el estado real de suspensión de la empresa.
 */
export async function GET(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!token) {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
    }

    const admin = getSupabaseAdmin();
    const { data: userResult, error: userError } = await admin.auth.getUser(token);
    if (userError || !userResult.user) {
      return NextResponse.json({ success: false, error: "Token inválido" }, { status: 401 });
    }

    const user = userResult.user;

    if (isSuperAdminUser(user)) {
      const { data: allTenants, error: tErr } = await admin
        .from("tenants")
        .select("id, slug, name, is_active, created_at")
        .order("created_at", { ascending: true });

      if (tErr) {
        return NextResponse.json({ success: false, error: tErr.message }, { status: 500 });
      }

      const tenants = (allTenants || []).map((t: any) => ({
        id: t.id,
        slug: t.slug,
        name: t.name,
        role: "owner" as const,
        isActive: t.is_active !== false,
      }));

      return NextResponse.json({ success: true, tenants, isSuperAdmin: true });
    }

    const { data: members, error } = await admin
      .from("organization_members")
      .select("tenant_id, role, is_active, tenants(id, slug, name, is_active)")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const tenants = (members || [])
      .filter((m: any) => m.tenants)
      .map((m: any) => ({
        id: m.tenants.id,
        slug: m.tenants.slug,
        name: m.tenants.name,
        role: m.role,
        isActive: Boolean(m.is_active && m.tenants.is_active !== false),
      }));

    return NextResponse.json({ success: true, tenants, isSuperAdmin: false });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || "Error interno" }, { status: 500 });
  }
}

/**
 * POST /api/tenants
 * Crea una nueva organización (solo SuperAdmin).
 */
export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!token) {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
    }

    const admin = getSupabaseAdmin();
    const { data: userResult, error: userError } = await admin.auth.getUser(token);
    if (userError || !userResult.user) {
      return NextResponse.json({ success: false, error: "Token inválido" }, { status: 401 });
    }

    if (!isSuperAdminUser(userResult.user)) {
      return NextResponse.json(
        { success: false, error: "Solo el administrador SaaS puede crear nuevas organizaciones." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { name, slug } = body;

    if (!name || typeof name !== "string") {
      return NextResponse.json({ success: false, error: "El nombre es obligatorio" }, { status: 400 });
    }

    const generatedSlug = (slug || name)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    const finalSlug = generatedSlug || `org-${Date.now().toString(36)}`;

    const { data: tenant, error: tenantErr } = await admin
      .from("tenants")
      .insert({
        name: name.trim(),
        slug: finalSlug,
        is_active: true,
      })
      .select()
      .single();

    if (tenantErr) {
      if (tenantErr.code === "23505") {
        return NextResponse.json(
          { success: false, error: "Ya existe una organización con ese identificador slug." },
          { status: 409 }
        );
      }
      return NextResponse.json({ success: false, error: tenantErr.message }, { status: 500 });
    }

    // Inicializar configuración aislada del asistente para esta nueva organización
    await admin.from("tenant_bot_settings").upsert(
      {
        tenant_id: tenant.id,
        key: "system_prompt_config",
        value: {
          botName: "Asistente Virtual",
          companyName: tenant.name,
          tone: "Profesional, amable, conciso y directo para WhatsApp.",
          customRules: "- Atiende con cortesía y solicita los datos necesarios antes de confirmar.",
          handoffAlertPhone: "",
          followupTemplateName: "seguimiento_comercial",
          faqs: [],
          updatedAt: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tenant_id,key" }
    );

    return NextResponse.json({
      success: true,
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        role: "owner",
        isActive: true,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || "Error interno" }, { status: 500 });
  }
}
