import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getTenantContext } from "@/lib/tenant";

/**
 * GET /api/onboarding/status
 * Devuelve el progreso real de configuración inicial para el tenant activo.
 */
export async function GET(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
    }

    const admin = getSupabaseAdmin();

    const [channelRes, botRes, catalogRes, calRes] = await Promise.all([
      admin
        .from("tenant_channels")
        .select("id, external_id, is_active")
        .eq("tenant_id", tenant.tenantId)
        .eq("provider", "whatsapp")
        .eq("is_active", true)
        .maybeSingle(),
      admin
        .from("tenant_bot_settings")
        .select("value")
        .eq("tenant_id", tenant.tenantId)
        .eq("key", "system_prompt_config")
        .maybeSingle(),
      admin
        .from("tenant_catalog")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenant.tenantId),
      admin
        .from("tenant_calendar_settings")
        .select("google_calendar_id, service_account_json, is_enabled")
        .eq("tenant_id", tenant.tenantId)
        .maybeSingle(),
    ]);

    const whatsappConnected = Boolean(channelRes.data?.external_id);

    const botVal = (botRes.data?.value || {}) as any;
    const assistantConfigured = Boolean(
      (Array.isArray(botVal.faqs) && botVal.faqs.length > 0) ||
        (botVal.botName && botVal.botName !== "Asistente Virtual")
    );

    const catalogCount = catalogRes.count || 0;
    const catalogReady = catalogCount > 0;

    const calendarConnected = Boolean(
      calRes.data?.google_calendar_id && calRes.data?.service_account_json
    );

    const steps = [
      {
        id: "whatsapp",
        title: "Conectar canal de WhatsApp",
        description: "Vincula el número comercial para recibir y responder mensajes.",
        href: "/configuracion",
        completed: whatsappConnected,
      },
      {
        id: "assistant",
        title: "Personalizar asistente y preguntas frecuentes",
        description: "Define el nombre del asistente, tono de respuesta y FAQs del negocio.",
        href: "/configuracion",
        completed: assistantConfigured,
      },
      {
        id: "catalog",
        title: "Cargar catálogo de productos o servicios",
        description: "Agrega precios y disponibilidad para que el asistente responda con precisión.",
        href: "/catalogo",
        completed: catalogReady,
      },
      {
        id: "calendar",
        title: "Conectar agenda con Google Calendar",
        description: "Configura tus horarios laborales y sincronización automática de citas.",
        href: "/citas",
        completed: calendarConnected,
      },
    ];

    const completedCount = steps.filter((s) => s.completed).length;

    return NextResponse.json({
      success: true,
      steps,
      completedCount,
      totalCount: steps.length,
    });
  } catch (error: any) {
    console.error("[onboarding:status] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Error consultando onboarding" },
      { status: 500 }
    );
  }
}
