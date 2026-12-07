import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getTenantContext } from "@/lib/tenant";
import {
  bookAppointment,
  cancelAppointment,
  getAvailableSlots,
  rescheduleAppointment,
} from "@/lib/appointments";

// GET /api/appointments - Listar citas del tenant + disponibilidad real en vivo
export async function GET(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const includeSlots = searchParams.get("includeSlots") !== "false";
    const statusFilter = searchParams.get("status");
    const daysAhead = Math.min(14, Math.max(1, parseInt(searchParams.get("days") || "6", 10)));

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("tenant_appointments")
      .select("*")
      .eq("tenant_id", tenant.tenantId)
      .order("start_at", { ascending: true })
      .limit(100);

    if (statusFilter && statusFilter !== "all") {
      query = query.eq("status", statusFilter);
    }

    const { data: appointments, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let slotsData: { slots: any[]; googleSynced: boolean } = { slots: [], googleSynced: false };
    if (includeSlots) {
      const avail = await getAvailableSlots(tenant.tenantId, { daysAhead });
      slotsData = { slots: avail.slots, googleSynced: avail.googleSynced };
    }

    return NextResponse.json({
      success: true,
      appointments: appointments || [],
      availableSlots: slotsData.slots,
      googleSynced: slotsData.googleSynced,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Error consultando citas" }, { status: 500 });
  }
}

// POST /api/appointments - Crear cita manual desde el CRM (sincroniza con Google Calendar)
export async function POST(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await request.json();
    const { patientName, patientPhone, date, time, reason, isUrgent, notes } = body;

    if (!patientName?.trim() || !patientPhone?.trim() || !date || !time) {
      return NextResponse.json(
        { error: "Nombre, teléfono, fecha y hora son obligatorios." },
        { status: 400 }
      );
    }

    const result = await bookAppointment({
      tenantId: tenant.tenantId,
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      date,
      time,
      reason: reason?.trim() || "Cita / Reunión",
      isUrgent: Boolean(isUrgent),
      notes: notes?.trim(),
    });

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error,
          alternatives: result.alternatives || [],
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ success: true, appointment: result.appointment }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Error al crear cita" }, { status: 500 });
  }
}

// PATCH /api/appointments - Confirmar, completar, reprogramar o cancelar cita
export async function PATCH(request: NextRequest) {
  try {
    const tenant = await getTenantContext(request);
    if (!tenant) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await request.json();
    const { id, action, status, newDate, newTime } = body;

    if (!id) {
      return NextResponse.json({ error: "Falta el ID de la cita" }, { status: 400 });
    }

    if (action === "cancel" || status === "cancelled") {
      const res = await cancelAppointment({ tenantId: tenant.tenantId, appointmentId: id });
      if (!res.success) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      return NextResponse.json({ success: true, appointment: res.appointment });
    }

    if (action === "reschedule" && newDate && newTime) {
      const res = await rescheduleAppointment({
        tenantId: tenant.tenantId,
        appointmentId: id,
        newDate,
        newTime,
      });
      if (!res.success) {
        return NextResponse.json(
          { error: res.error, alternatives: res.alternatives || [] },
          { status: 409 }
        );
      }
      return NextResponse.json({ success: true, appointment: res.appointment });
    }

    if (status && ["scheduled", "confirmed", "completed"].includes(status)) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from("tenant_appointments")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("tenant_id", tenant.tenantId)
        .eq("id", id)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ success: true, appointment: data });
    }

    return NextResponse.json({ error: "Acción o estado inválido" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Error actualizando cita" }, { status: 500 });
  }
}
