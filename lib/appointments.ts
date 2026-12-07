import { getSupabaseAdmin } from "@/lib/supabase";
import {
  BusyPeriod,
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  GoogleCalendarCredentials,
  parseServiceAccount,
  queryGoogleFreeBusy,
  updateGoogleCalendarEvent,
} from "@/lib/googleCalendar";

export type DayKey = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

export interface DaySchedule {
  enabled: boolean;
  start: string; // "09:00"
  end: string;   // "17:00"
}

export interface CalendarSettings {
  tenant_id: string;
  is_enabled: boolean;
  google_calendar_id: string | null;
  service_account_json: string | null;
  timezone: string;
  slot_duration_minutes: number;
  buffer_minutes: number;
  business_hours: Record<DayKey, DaySchedule>;
  specialist_name: string;
  location_address: string | null;
  location_maps_url: string | null;
  create_meet_link: boolean;
  daily_report_phone: string | null;
  daily_report_hour: number;
  last_daily_report_date: string | null;
  reminder_hours_before: number;
  reminder_template_name: string;
  updated_at?: string;
}

export interface TenantAppointment {
  id: string;
  tenant_id: string;
  contact_id: string | null;
  conversation_id: string | null;
  patient_name: string;
  patient_phone: string;
  title: string;
  reason: string | null;
  start_at: string;
  end_at: string;
  timezone: string;
  status: "scheduled" | "confirmed" | "rescheduled" | "cancelled" | "completed";
  is_urgent: boolean;
  google_event_id: string | null;
  google_event_link: string | null;
  meet_link: string | null;
  reminder_sent_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AvailableSlot {
  date: string;       // YYYY-MM-DD (local timezone)
  dayLabel: string;   // "lunes 7 dic"
  time: string;       // "09:00" (24h)
  time12h: string;    // "9:00 AM"
  startIso: string;   // ISO UTC
  endIso: string;     // ISO UTC
}

export const DEFAULT_BUSINESS_HOURS: Record<DayKey, DaySchedule> = {
  mon: { enabled: true, start: "09:00", end: "17:00" },
  tue: { enabled: true, start: "09:00", end: "17:00" },
  wed: { enabled: true, start: "09:00", end: "17:00" },
  thu: { enabled: true, start: "09:00", end: "17:00" },
  fri: { enabled: true, start: "09:00", end: "17:00" },
  sat: { enabled: true, start: "09:00", end: "13:00" },
  sun: { enabled: false, start: "09:00", end: "13:00" },
};

export function buildDefaultCalendarSettings(tenantId: string): CalendarSettings {
  return {
    tenant_id: tenantId,
    is_enabled: true,
    google_calendar_id: null,
    service_account_json: null,
    timezone: "America/Caracas",
    slot_duration_minutes: 45,
    buffer_minutes: 0,
    business_hours: DEFAULT_BUSINESS_HOURS,
    specialist_name: "Especialista",
    location_address: null,
    location_maps_url: null,
    create_meet_link: false,
    daily_report_phone: null,
    daily_report_hour: 8,
    last_daily_report_date: null,
    reminder_hours_before: 24,
    reminder_template_name: "recordatorio_cita",
  };
}

// ── Utilidades precisas de Zona Horaria (sin dependencias externas) ────────────

function getZonedParts(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) {
    parts[p.type] = p.value;
  }
  const hourNum = parseInt(parts.hour || "0", 10) % 24;
  return {
    year: parseInt(parts.year, 10),
    month: parseInt(parts.month, 10),
    day: parseInt(parts.day, 10),
    hour: hourNum,
    minute: parseInt(parts.minute, 10),
    second: parseInt(parts.second, 10),
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
    timeStr: `${String(hourNum).padStart(2, "0")}:${parts.minute}`,
    weekdayShort: (parts.weekday || "Mon").toLowerCase().slice(0, 3) as DayKey,
  };
}

/**
 * Convierte fecha local ("YYYY-MM-DD") + hora local ("HH:mm") en la zona horaria
 * indicada a un objeto Date (instante UTC exacto).
 */
export function zonedDateTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [y, m, d] = dateStr.split("-").map((n) => parseInt(n, 10));
  const [hh, mm] = timeStr.split(":").map((n) => parseInt(n, 10));
  const targetAsUtcMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);

  let guess = new Date(targetAsUtcMs);
  for (let i = 0; i < 2; i++) {
    const p = getZonedParts(guess, timeZone);
    const actualAsUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    const diffMs = targetAsUtcMs - actualAsUtcMs;
    if (diffMs === 0) break;
    guess = new Date(guess.getTime() + diffMs);
  }
  return guess;
}

export function formatTime12h(time24: string): string {
  const [hhStr, mmStr] = time24.split(":");
  const hh = parseInt(hhStr || "0", 10);
  const mm = mmStr || "00";
  const suffix = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mm} ${suffix}`;
}

export function formatLocalDateSpanish(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("es-ES", {
      timeZone,
      weekday: "long",
      day: "numeric",
      month: "short",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatLocalDateTimeSpanish(iso: string, timeZone: string): string {
  try {
    const d = new Date(iso);
    const dayStr = new Intl.DateTimeFormat("es-ES", {
      timeZone,
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(d);
    const p = getZonedParts(d, timeZone);
    return `${dayStr} a las ${formatTime12h(p.timeStr)}`;
  } catch {
    return iso;
  }
}

export function getNowInTimezone(timeZone: string) {
  return getZonedParts(new Date(), timeZone);
}

function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function getGoogleCreds(settings: CalendarSettings): GoogleCalendarCredentials | null {
  if (!settings.google_calendar_id?.trim() || !settings.service_account_json?.trim()) {
    return null;
  }
  if (!parseServiceAccount(settings.service_account_json)) {
    return null;
  }
  return {
    calendarId: settings.google_calendar_id.trim(),
    serviceAccountJson: settings.service_account_json.trim(),
  };
}

// ── Persistencia de Configuración ──────────────────────────────────────────────

export async function getCalendarSettings(tenantId: string): Promise<CalendarSettings> {
  const fallback = buildDefaultCalendarSettings(tenantId);
  if (!tenantId) return fallback;

  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("tenant_calendar_settings")
      .select("*")
      .eq("tenant_id", tenantId)
      .maybeSingle();

    if (error || !data) return fallback;

    return {
      ...fallback,
      ...data,
      business_hours: {
        ...DEFAULT_BUSINESS_HOURS,
        ...(data.business_hours || {}),
      },
    };
  } catch {
    return fallback;
  }
}

export async function saveCalendarSettings(
  tenantId: string,
  updates: Partial<CalendarSettings>
): Promise<{ success: boolean; settings?: CalendarSettings; error?: string }> {
  try {
    const current = await getCalendarSettings(tenantId);
    const merged: CalendarSettings = {
      ...current,
      ...updates,
      tenant_id: tenantId,
      business_hours: {
        ...DEFAULT_BUSINESS_HOURS,
        ...(current.business_hours || {}),
        ...(updates.business_hours || {}),
      },
      updated_at: new Date().toISOString(),
    };

    // Si en updates viene service_account_json vacío pero no explícitamente null para borrar, conservar anterior
    if (updates.service_account_json === undefined) {
      merged.service_account_json = current.service_account_json;
    }

    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("tenant_calendar_settings")
      .upsert(merged, { onConflict: "tenant_id" })
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, settings: data as CalendarSettings };
  } catch (err: any) {
    return { success: false, error: err?.message || "Error guardando configuración de agenda" };
  }
}

// ── Motor de Disponibilidad Real (Google Calendar + Supabase) ──────────────────

export async function getAvailableSlots(
  tenantId: string,
  options?: { daysAhead?: number; targetDate?: string; maxSlotsPerDay?: number }
): Promise<{
  slots: AvailableSlot[];
  googleSynced: boolean;
  settings: CalendarSettings;
}> {
  const settings = await getCalendarSettings(tenantId);
  if (!settings.is_enabled) {
    return { slots: [], googleSynced: false, settings };
  }

  const tz = settings.timezone || "America/Caracas";
  const durationMin = Math.max(10, settings.slot_duration_minutes || 45);
  const bufferMin = Math.max(0, settings.buffer_minutes || 0);
  const stepMin = durationMin + bufferMin;
  const daysAhead = options?.daysAhead ?? 5;
  const now = new Date();
  const minLeadMs = 30 * 60 * 1000; // al menos 30 min desde ahora
  const minStartTimeMs = now.getTime() + minLeadMs;

  const nowParts = getZonedParts(now, tz);
  const datesToCheck: string[] = [];

  if (options?.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(options.targetDate)) {
    datesToCheck.push(options.targetDate);
  } else {
    for (let i = 0; i < daysAhead; i++) {
      datesToCheck.push(addDaysToDateStr(nowParts.dateStr, i));
    }
  }

  const rangeStart = zonedDateTimeToUtc(datesToCheck[0], "00:00", tz);
  const rangeEnd = zonedDateTimeToUtc(datesToCheck[datesToCheck.length - 1], "23:59", tz);

  // 1. Intervalos ocupados desde Supabase (citas activas del tenant)
  const busyIntervals: Array<{ startMs: number; endMs: number }> = [];
  try {
    const admin = getSupabaseAdmin();
    const { data: existingAppts } = await admin
      .from("tenant_appointments")
      .select("start_at, end_at")
      .eq("tenant_id", tenantId)
      .in("status", ["scheduled", "confirmed", "rescheduled"])
      .lt("start_at", rangeEnd.toISOString())
      .gt("end_at", rangeStart.toISOString());

    for (const appt of existingAppts || []) {
      busyIntervals.push({
        startMs: new Date(appt.start_at).getTime(),
        endMs: new Date(appt.end_at).getTime(),
      });
    }
  } catch (err) {
    console.warn("[Appointments] Aviso consultando citas en Supabase:", err);
  }

  // 2. Intervalos ocupados desde Google Calendar (freeBusy API)
  let googleSynced = false;
  const creds = getGoogleCreds(settings);
  if (creds) {
    const fb = await queryGoogleFreeBusy(
      creds,
      rangeStart.toISOString(),
      rangeEnd.toISOString(),
      tz
    );
    if (fb.success) {
      googleSynced = true;
      for (const period of fb.busy as BusyPeriod[]) {
        busyIntervals.push({
          startMs: new Date(period.start).getTime(),
          endMs: new Date(period.end).getTime(),
        });
      }
    }
  }

  // 3. Generar huecos libres por cada día habilitado
  const slots: AvailableSlot[] = [];

  for (const dateStr of datesToCheck) {
    const noonUtc = zonedDateTimeToUtc(dateStr, "12:00", tz);
    const dayKey = getZonedParts(noonUtc, tz).weekdayShort;
    const schedule = settings.business_hours?.[dayKey];

    if (!schedule || !schedule.enabled || !schedule.start || !schedule.end) {
      continue;
    }

    const [startH, startM] = schedule.start.split(":").map((n) => parseInt(n, 10));
    const [endH, endM] = schedule.end.split(":").map((n) => parseInt(n, 10));
    const startTotalMin = startH * 60 + startM;
    const endTotalMin = endH * 60 + endM;

    const dayLabel = formatLocalDateSpanish(noonUtc, tz);
    let dayCount = 0;

    for (let cursor = startTotalMin; cursor + durationMin <= endTotalMin; cursor += stepMin) {
      const hh = String(Math.floor(cursor / 60)).padStart(2, "0");
      const mm = String(cursor % 60).padStart(2, "0");
      const timeStr = `${hh}:${mm}`;

      const slotStart = zonedDateTimeToUtc(dateStr, timeStr, tz);
      const slotStartMs = slotStart.getTime();
      const slotEndMs = slotStartMs + durationMin * 60 * 1000;

      if (slotStartMs < minStartTimeMs) continue;

      const overlaps = busyIntervals.some(
        (b) => slotStartMs < b.endMs && slotEndMs > b.startMs
      );
      if (overlaps) continue;

      slots.push({
        date: dateStr,
        dayLabel,
        time: timeStr,
        time12h: formatTime12h(timeStr),
        startIso: slotStart.toISOString(),
        endIso: new Date(slotEndMs).toISOString(),
      });

      dayCount++;
      if (options?.maxSlotsPerDay && dayCount >= options.maxSlotsPerDay) {
        break;
      }
    }
  }

  return { slots, googleSynced, settings };
}

/**
 * Busca citas futuras activas de un cliente (por teléfono) para permitir reprogramar o cancelar.
 */
export async function getClientUpcomingAppointments(
  tenantId: string,
  patientPhone: string
): Promise<TenantAppointment[]> {
  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("tenant_appointments")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("patient_phone", patientPhone)
      .in("status", ["scheduled", "confirmed", "rescheduled"])
      .gte("start_at", new Date().toISOString())
      .order("start_at", { ascending: true })
      .limit(5);

    if (error || !data) return [];
    return data as TenantAppointment[];
  } catch {
    return [];
  }
}

/**
 * Construye el bloque de Agenda & Disponibilidad Real para inyectarlo en el System Prompt de la IA.
 */
export async function formatAvailabilityForPrompt(
  tenantId: string,
  patientPhone?: string
): Promise<string> {
  const { slots, googleSynced, settings } = await getAvailableSlots(tenantId, {
    daysAhead: 6,
  });

  if (!settings.is_enabled) {
    return "";
  }

  const tz = settings.timezone || "America/Caracas";
  const nowParts = getNowInTimezone(tz);
  const nowReadable = `${formatLocalDateSpanish(new Date(), tz)} (${nowParts.dateStr}), hora actual: ${formatTime12h(nowParts.timeStr)} (${tz})`;

  // Agrupar huecos por día
  const byDay = new Map<string, { label: string; times: string[] }>();
  for (const s of slots) {
    const entry = byDay.get(s.date) || { label: s.dayLabel, times: [] };
    entry.times.push(`${s.time12h} (${s.time})`);
    byDay.set(s.date, entry);
  }

  const availabilityLines: string[] = [];
  for (const [date, info] of byDay.entries()) {
    availabilityLines.push(`- ${info.label} [${date}]: ${info.times.join(", ")}`);
  }

  // Citas existentes del cliente actual
  let existingClientBlock = "";
  if (patientPhone) {
    const upcoming = await getClientUpcomingAppointments(tenantId, patientPhone);
    if (upcoming.length > 0) {
      const lines = upcoming.map(
        (a) =>
          `- ID: ${a.id} | ${formatLocalDateTimeSpanish(a.start_at, tz)} | Motivo: ${a.reason || a.title} | Estado: ${a.status}`
      );
      existingClientBlock = `\nCITAS ACTIVAS DE ESTE CLIENTE:\n${lines.join("\n")}\n`;
    }
  }

  const locationLine = settings.location_address
    ? `Ubicación física: ${settings.location_address}${settings.location_maps_url ? ` (${settings.location_maps_url})` : ""}`
    : settings.create_meet_link
    ? "Modalidad: Reunión virtual por Google Meet (se genera enlace automático al confirmar)."
    : "Modalidad: Coordinada al confirmar.";

  return `=== AGENDA Y DISPONIBILIDAD REAL (${googleSynced ? "Sincronizada con Google Calendar" : "Agenda CRM"}) ===
Fecha y hora actual del negocio: ${nowReadable}
Especialista / Responsable: ${settings.specialist_name || "Especialista"}
Duración de cada cita/reunión: ${settings.slot_duration_minutes} minutos
${locationLine}
${existingClientBlock}
HORARIOS REALES DISPONIBLES (PRÓXIMOS DÍAS):
${availabilityLines.length > 0 ? availabilityLines.join("\n") : "(No hay espacios libres en los próximos días configurados; ofrece avisar a un asesor humano)"}

REGLAS ESTRICTAS DE AGENDA Y CITAS:
- NUNCA ofrezcas ni confirmes un día u hora que NO aparezca en "HORARIOS REALES DISPONIBLES".
- Interpreta con naturalidad cualquier formato abreviado de hora que escriba el cliente: "3pm", "3 pm", "a las 3", "3 de la tarde" significan exactamente "3:00 PM (15:00)"; "9am", "a las 9" = "9:00 AM (09:00)"; "1:30pm", "1 y media" = "1:30 PM (13:30)".
- Si el cliente acaba de preguntar por un día específico (ej. "martes 8 de diciembre" o "miércoles 9") y luego responde solo con la hora ("3pm", "9am"), mantén ese día exacto en mente. NUNCA digas que un horario está ocupado si SÍ aparece en la lista de ese día.
- Cuando el cliente pregunte qué horarios hay disponibles para un día (ej. "mañana", "lunes", "miércoles"), muéstrale TODOS los horarios libres completos de ese día (mañana y tarde) de la lista de arriba, sin recortarlos ni omitir horas.
- Si el horario que pide el cliente realmente está ocupado (NO aparece en la lista de ese día), indícale amablemente que ese horario ya está reservado y muéstrale los horarios libres disponibles de ese día.
- REGLA OBLIGATORIA PARA CADA NUEVA RESERVA (NO REUTILIZAR DATOS DE CITAS ANTERIORES):
  Para APARTAR (type="book") CUALQUIER NUEVA cita —incluso si el cliente ya tiene otra cita previa en "CITAS ACTIVAS DE ESTE CLIENTE"— NUNCA asumas automáticamente ni el nombre ni el motivo de una reserva anterior. Antes de emitir type="book", debes tener confirmados PARA ESTA NUEVA CITA:
  (1) Fecha y hora elegida de la lista,
  (2) A nombre de quién estará esta cita (si ya conoces su nombre, pregunta brevemente "¿Seguirá a tu nombre ([Nombre]) o a nombre de otra persona?"), y
  (3) El motivo o tema específico de ESTA nueva cita.
  Solo cuando el cliente haya confirmado esos 3 datos PARA ESTA NUEVA CITA, devuelve "appointmentAction": { "type": "book", "date": "YYYY-MM-DD", "time": "HH:mm", "patientName": "...", "reason": "...", "isUrgent": false } y confirma la cita en replyText.
- Si el cliente ya eligió día y hora pero falta confirmar el nombre o el motivo de esta nueva cita, responde confirmando que ese horario está disponible y pídele esos datos faltantes en 1 sola pregunta corta (NO envíes appointmentAction todavía).
- ACTUALIZAR DATOS DE UNA CITA YA AGENDADA (type="update"): Si el cliente corrige o aclara el motivo, tema o nombre de una cita que YA figura en "CITAS ACTIVAS DE ESTE CLIENTE" SIN pedir cambiar la hora (ej. "esa reservación será sobre hacer un chatbot"), usa "appointmentAction": { "type": "update", "appointmentId": "<ID exacto>", "reason": "...", "patientName": "..." }. NUNCA uses type="reschedule" si no pidió cambiar fecha u hora.
- REPROGRAMAR O CANCELAR: Si el cliente pide cambiar fecha/hora de una cita existente, usa type="reschedule" con appointmentId + nueva date y time libre. Si pide cancelar, usa type="cancel" con appointmentId.
- Si el cliente reporta dolor agudo, sangrado, traumatismo o emergencia urgente, marca isUrgent=true y prioriza el horario más próximo disponible.`;
}

/**
 * Normaliza expresiones de hora ("3pm", "3:00 PM", "9:00", "15:00:00", "1:30pm") a "HH:mm" (24h).
 */
export function normalizeTimeTo24h(rawTime: string): string | null {
  if (!rawTime) return null;
  const cleaned = rawTime.trim().toLowerCase().replace(/\./g, "");

  // Formato 12h con am/pm: "3pm", "3 pm", "3:00pm", "1:30 pm", "12am"
  const m12 = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (m12) {
    let hh = parseInt(m12[1], 10);
    const mm = parseInt(m12[2] || "0", 10);
    const period = m12[3];
    if (hh < 1 || hh > 12 || mm < 0 || mm > 59) return null;
    if (period === "pm" && hh !== 12) hh += 12;
    if (period === "am" && hh === 12) hh = 0;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }

  // Formato 24h: "9:00", "09:00", "15:00", "15:00:00"
  const m24 = cleaned.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m24) {
    const hh = parseInt(m24[1], 10);
    const mm = parseInt(m24[2], 10);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }

  return null;
}

// ── Acciones de Escritura: Apartar, Reprogramar, Cancelar ──────────────────────

export async function bookAppointment(params: {
  tenantId: string;
  contactId?: string | null;
  conversationId?: string | null;
  patientName: string;
  patientPhone: string;
  date: string;   // YYYY-MM-DD
  time: string;   // HH:mm o 3pm / 3:00 PM
  reason?: string;
  isUrgent?: boolean;
  notes?: string;
}): Promise<{
  success: boolean;
  appointment?: TenantAppointment;
  alternatives?: AvailableSlot[];
  error?: string;
}> {
  const settings = await getCalendarSettings(params.tenantId);
  const tz = settings.timezone || "America/Caracas";
  const durationMin = Math.max(10, settings.slot_duration_minutes || 45);
  const normalizedTime = normalizeTimeTo24h(params.time);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.date) || !normalizedTime) {
    return { success: false, error: "Formato de fecha u hora inválido (se espera YYYY-MM-DD y HH:mm)." };
  }

  // Revalidar disponibilidad exacta en el instante del booking (evita doble reserva)
  const { slots } = await getAvailableSlots(params.tenantId, {
    targetDate: params.date,
  });

  const matchedSlot = slots.find((s) => s.date === params.date && s.time === normalizedTime);
  if (!matchedSlot) {
    const nextAvail = await getAvailableSlots(params.tenantId, { daysAhead: 5, maxSlotsPerDay: 4 });
    return {
      success: false,
      error: "El horario solicitado ya no está disponible.",
      alternatives: nextAvail.slots.slice(0, 4),
    };
  }

  const startDate = new Date(matchedSlot.startIso);
  const endDate = new Date(startDate.getTime() + durationMin * 60 * 1000);
  const cleanReason = params.reason?.trim() || "Cita / Reunión";
  const title = `${params.isUrgent ? "[URGENTE] " : ""}${cleanReason} — ${params.patientName}`;

  // 1. Crear evento en Google Calendar si hay credenciales activas
  let googleEventId: string | null = null;
  let googleEventLink: string | null = null;
  let meetLink: string | null = null;

  const creds = getGoogleCreds(settings);
  if (creds) {
    const gRes = await createGoogleCalendarEvent(creds, {
      summary: title,
      description:
        `Cliente/Paciente: ${params.patientName}\n` +
        `WhatsApp: ${params.patientPhone}\n` +
        `Motivo: ${cleanReason}\n` +
        `Urgente: ${params.isUrgent ? "Sí" : "No"}\n` +
        (params.notes ? `Notas: ${params.notes}\n` : "") +
        `Agendado automáticamente por SalesBot CRM`,
      location: settings.location_address || undefined,
      startIso: startDate.toISOString(),
      endIso: endDate.toISOString(),
      timeZone: tz,
      createMeetLink: settings.create_meet_link,
    });

    if (gRes.success) {
      googleEventId = gRes.eventId || null;
      googleEventLink = gRes.htmlLink || null;
      meetLink = gRes.meetLink || null;
    } else {
      console.warn("[Appointments] Evento no pudo crearse en Google Calendar, se guardará en CRM:", gRes.error);
    }
  }

  // 2. Guardar espejo en Supabase (tenant_appointments)
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("tenant_appointments")
    .insert({
      tenant_id: params.tenantId,
      contact_id: params.contactId || null,
      conversation_id: params.conversationId || null,
      patient_name: params.patientName.trim(),
      patient_phone: params.patientPhone.trim(),
      title,
      reason: cleanReason,
      start_at: startDate.toISOString(),
      end_at: endDate.toISOString(),
      timezone: tz,
      status: "scheduled",
      is_urgent: Boolean(params.isUrgent),
      google_event_id: googleEventId,
      google_event_link: googleEventLink,
      meet_link: meetLink,
      notes: params.notes || null,
    })
    .select()
    .single();

  if (error) {
    // Si falló Supabase pero ya se había creado en Google, limpiar en Google
    if (creds && googleEventId) {
      await deleteGoogleCalendarEvent(creds, googleEventId).catch(() => {});
    }
    return { success: false, error: error.message };
  }

  return { success: true, appointment: data as TenantAppointment };
}

export async function updateAppointmentDetails(params: {
  tenantId: string;
  appointmentId: string;
  patientName?: string;
  reason?: string;
  notes?: string;
}): Promise<{
  success: boolean;
  appointment?: TenantAppointment;
  error?: string;
}> {
  const admin = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await admin
    .from("tenant_appointments")
    .select("*")
    .eq("tenant_id", params.tenantId)
    .eq("id", params.appointmentId)
    .single();

  if (fetchErr || !existing) {
    return { success: false, error: "Cita no encontrada." };
  }

  const nextName = params.patientName?.trim() || existing.patient_name;
  const nextReason = params.reason?.trim() || existing.reason || "Cita / Reunión";
  const nextTitle = `${existing.is_urgent ? "[URGENTE] " : ""}${nextReason} — ${nextName}`;

  const settings = await getCalendarSettings(params.tenantId);
  const creds = getGoogleCreds(settings);
  if (creds && existing.google_event_id) {
    await updateGoogleCalendarEvent(creds, existing.google_event_id, {
      startIso: existing.start_at,
      endIso: existing.end_at,
      timeZone: existing.timezone || settings.timezone || "America/Caracas",
      summary: nextTitle,
      description:
        `Cliente/Paciente: ${nextName}\n` +
        `WhatsApp: ${existing.patient_phone}\n` +
        `Motivo: ${nextReason}\n` +
        `Urgente: ${existing.is_urgent ? "Sí" : "No"}\n` +
        (params.notes || existing.notes ? `Notas: ${params.notes || existing.notes}\n` : "") +
        `Actualizado por SalesBot CRM`,
    });
  }

  const { data: updated, error: updErr } = await admin
    .from("tenant_appointments")
    .update({
      patient_name: nextName,
      reason: nextReason,
      title: nextTitle,
      notes: params.notes !== undefined ? params.notes : existing.notes,
      updated_at: new Date().toISOString(),
    })
    .eq("tenant_id", params.tenantId)
    .eq("id", params.appointmentId)
    .select()
    .single();

  if (updErr) {
    return { success: false, error: updErr.message };
  }

  return { success: true, appointment: updated as TenantAppointment };
}

export async function rescheduleAppointment(params: {
  tenantId: string;
  appointmentId: string;
  newDate: string;
  newTime: string;
  patientName?: string;
  reason?: string;
}): Promise<{
  success: boolean;
  appointment?: TenantAppointment;
  alternatives?: AvailableSlot[];
  error?: string;
}> {
  const admin = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await admin
    .from("tenant_appointments")
    .select("*")
    .eq("tenant_id", params.tenantId)
    .eq("id", params.appointmentId)
    .single();

  if (fetchErr || !existing) {
    return { success: false, error: "Cita no encontrada." };
  }

  const settings = await getCalendarSettings(params.tenantId);
  const tz = settings.timezone || "America/Caracas";
  const durationMin = Math.max(10, settings.slot_duration_minutes || 45);
  const normalizedNewTime = normalizeTimeTo24h(params.newTime);
  if (!normalizedNewTime) {
    return { success: false, error: "Formato de hora inválido para reprogramación." };
  }

  // Si la nueva fecha/hora coincide con el horario actual de la misma cita, solo actualizar detalles sin rechazar por solapamiento consigo misma
  const desiredStart = zonedDateTimeToUtc(params.newDate, normalizedNewTime, tz);
  if (Math.abs(desiredStart.getTime() - new Date(existing.start_at).getTime()) < 60 * 1000) {
    return await updateAppointmentDetails({
      tenantId: params.tenantId,
      appointmentId: params.appointmentId,
      patientName: params.patientName,
      reason: params.reason,
    });
  }

  const { slots } = await getAvailableSlots(params.tenantId, { targetDate: params.newDate });
  const matched = slots.find((s) => s.date === params.newDate && s.time === normalizedNewTime);
  if (!matched) {
    const nextAvail = await getAvailableSlots(params.tenantId, { daysAhead: 5, maxSlotsPerDay: 4 });
    return {
      success: false,
      error: "El nuevo horario solicitado no está disponible.",
      alternatives: nextAvail.slots.slice(0, 4),
    };
  }

  const startDate = new Date(matched.startIso);
  const endDate = new Date(startDate.getTime() + durationMin * 60 * 1000);
  const nextName = params.patientName?.trim() || existing.patient_name;
  const nextReason = params.reason?.trim() || existing.reason || "Cita / Reunión";
  const nextTitle = `${existing.is_urgent ? "[URGENTE] " : ""}${nextReason} — ${nextName}`;

  const creds = getGoogleCreds(settings);
  if (creds && existing.google_event_id) {
    await updateGoogleCalendarEvent(creds, existing.google_event_id, {
      startIso: startDate.toISOString(),
      endIso: endDate.toISOString(),
      timeZone: tz,
      summary: nextTitle,
    });
  }

  const { data: updated, error: updErr } = await admin
    .from("tenant_appointments")
    .update({
      patient_name: nextName,
      reason: nextReason,
      title: nextTitle,
      start_at: startDate.toISOString(),
      end_at: endDate.toISOString(),
      status: "rescheduled",
      reminder_sent_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("tenant_id", params.tenantId)
    .eq("id", params.appointmentId)
    .select()
    .single();

  if (updErr) {
    return { success: false, error: updErr.message };
  }

  return { success: true, appointment: updated as TenantAppointment };
}

export async function cancelAppointment(params: {
  tenantId: string;
  appointmentId: string;
}): Promise<{ success: boolean; appointment?: TenantAppointment; error?: string }> {
  const admin = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await admin
    .from("tenant_appointments")
    .select("*")
    .eq("tenant_id", params.tenantId)
    .eq("id", params.appointmentId)
    .single();

  if (fetchErr || !existing) {
    return { success: false, error: "Cita no encontrada." };
  }

  const settings = await getCalendarSettings(params.tenantId);
  const creds = getGoogleCreds(settings);
  if (creds && existing.google_event_id) {
    await deleteGoogleCalendarEvent(creds, existing.google_event_id);
  }

  const { data: updated, error: updErr } = await admin
    .from("tenant_appointments")
    .update({
      status: "cancelled",
      updated_at: new Date().toISOString(),
    })
    .eq("tenant_id", params.tenantId)
    .eq("id", params.appointmentId)
    .select()
    .single();

  if (updErr) {
    return { success: false, error: updErr.message };
  }

  return { success: true, appointment: updated as TenantAppointment };
}
