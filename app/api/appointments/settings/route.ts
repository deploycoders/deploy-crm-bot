import { NextRequest, NextResponse } from "next/server";
import { getTenantContext, isTenantAdmin } from "@/lib/tenant";
import { getCalendarSettings, saveCalendarSettings } from "@/lib/appointments";
import { parseServiceAccount, testGoogleCalendarConnection } from "@/lib/googleCalendar";

// GET /api/appointments/settings - Leer configuración de Google Calendar y horarios del tenant
export async function GET(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const settings = await getCalendarSettings(tenant.tenantId);
    const parsedSa = settings.service_account_json
      ? parseServiceAccount(settings.service_account_json)
      : null;

    return NextResponse.json({
      success: true,
      settings: {
        ...settings,
        // Nunca exponer la llave privada completa al frontend; solo indicar estado y correo
        service_account_json: undefined,
        hasServiceAccount: Boolean(parsedSa),
        serviceAccountEmail: parsedSa?.client_email || null,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Error cargando configuración" }, { status: 500 });
  }
}

// PUT /api/appointments/settings - Guardar horarios y credenciales Google Calendar
export async function PUT(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    if (!isTenantAdmin(tenant)) {
      return NextResponse.json(
        { error: "Solo administradores pueden modificar la configuración de agenda." },
        { status: 403 }
      );
    }

    const body = await request.json();

    // Validar JSON de Service Account si se está enviando uno nuevo
    if (body.service_account_json && typeof body.service_account_json === "string" && body.service_account_json.trim()) {
      const parsed = parseServiceAccount(body.service_account_json.trim());
      if (!parsed) {
        return NextResponse.json(
          { error: "El JSON de Service Account no es válido (debe contener client_email y private_key)." },
          { status: 400 }
        );
      }
    }

    const updates: Record<string, any> = {
      is_enabled: body.is_enabled,
      google_calendar_id: body.google_calendar_id?.trim() || null,
      timezone: body.timezone || "America/Caracas",
      slot_duration_minutes: Math.max(10, Math.min(480, parseInt(body.slot_duration_minutes || "45", 10))),
      buffer_minutes: Math.max(0, Math.min(120, parseInt(body.buffer_minutes || "0", 10))),
      business_hours: body.business_hours,
      specialist_name: body.specialist_name?.trim() || "Especialista",
      location_address: body.location_address?.trim() || null,
      location_maps_url: body.location_maps_url?.trim() || null,
      create_meet_link: Boolean(body.create_meet_link),
      daily_report_phone: body.daily_report_phone?.trim() || null,
      daily_report_hour: Math.max(0, Math.min(23, parseInt(body.daily_report_hour ?? "8", 10))),
      reminder_hours_before: Math.max(1, Math.min(72, parseInt(body.reminder_hours_before ?? "24", 10))),
      reminder_template_name: body.reminder_template_name?.trim() || "recordatorio_cita",
    };

    if (typeof body.service_account_json === "string" && body.service_account_json.trim()) {
      updates.service_account_json = body.service_account_json.trim();
    } else if (body.clearServiceAccount === true) {
      updates.service_account_json = null;
    }

    const res = await saveCalendarSettings(tenant.tenantId, updates);
    if (!res.success || !res.settings) {
      return NextResponse.json({ error: res.error || "No se pudo guardar" }, { status: 500 });
    }

    const parsedSa = res.settings.service_account_json
      ? parseServiceAccount(res.settings.service_account_json)
      : null;

    return NextResponse.json({
      success: true,
      settings: {
        ...res.settings,
        service_account_json: undefined,
        hasServiceAccount: Boolean(parsedSa),
        serviceAccountEmail: parsedSa?.client_email || null,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Error guardando configuración" }, { status: 500 });
  }
}

// POST /api/appointments/settings - Probar conexión en vivo contra Google Calendar API
export async function POST(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const saved = await getCalendarSettings(tenant.tenantId);

    const calendarId = (body.google_calendar_id || saved.google_calendar_id || "").trim();
    const serviceAccountJson = (
      body.service_account_json ||
      saved.service_account_json ||
      ""
    ).trim();

    if (!calendarId || !serviceAccountJson) {
      return NextResponse.json(
        {
          success: false,
          error: "Ingresa el Google Calendar ID y el JSON de la Service Account para probar la conexión.",
        },
        { status: 400 }
      );
    }

    const testResult = await testGoogleCalendarConnection({
      calendarId,
      serviceAccountJson,
    });

    return NextResponse.json(testResult, { status: testResult.success ? 200 : 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
