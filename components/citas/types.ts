export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface DaySchedule {
  enabled: boolean;
  start: string;
  end: string;
}

export interface AppointmentItem {
  id: string;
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
}

export interface AvailableSlot {
  date: string;
  dayLabel: string;
  time: string;
  time12h: string;
  startIso: string;
  endIso: string;
}

export interface CalendarSettingsForm {
  is_enabled: boolean;
  google_calendar_id: string;
  service_account_json: string;
  hasServiceAccount: boolean;
  serviceAccountEmail: string | null;
  timezone: string;
  slot_duration_minutes: number;
  buffer_minutes: number;
  business_hours: Record<DayKey, DaySchedule>;
  specialist_name: string;
  location_address: string;
  location_maps_url: string;
  create_meet_link: boolean;
  daily_report_phone: string;
  daily_report_hour: number;
  reminder_hours_before: number;
  reminder_template_name: string;
}

export type AppointmentSegment = "upcoming" | "pending" | "completed" | "cancelled";
export type DateFilterValue = "all" | "today" | "week" | "month";
export type ViewMode = "list" | "calendar";

export const DAY_LABELS: Array<{ key: DayKey; label: string }> = [
  { key: "mon", label: "Lunes" },
  { key: "tue", label: "Martes" },
  { key: "wed", label: "Miércoles" },
  { key: "thu", label: "Jueves" },
  { key: "fri", label: "Viernes" },
  { key: "sat", label: "Sábado" },
  { key: "sun", label: "Domingo" },
];

export const DEFAULT_HOURS: Record<DayKey, DaySchedule> = {
  mon: { enabled: true, start: "09:00", end: "17:00" },
  tue: { enabled: true, start: "09:00", end: "17:00" },
  wed: { enabled: true, start: "09:00", end: "17:00" },
  thu: { enabled: true, start: "09:00", end: "17:00" },
  fri: { enabled: true, start: "09:00", end: "17:00" },
  sat: { enabled: true, start: "09:00", end: "13:00" },
  sun: { enabled: false, start: "09:00", end: "13:00" },
};

export const TIMEZONES = [
  "America/Caracas",
  "America/Bogota",
  "America/Mexico_City",
  "America/Lima",
  "America/Santiago",
  "America/Argentina/Buenos_Aires",
  "America/New_York",
  "America/Santo_Domingo",
  "Europe/Madrid",
];

export const STATUS_META: Record<
  AppointmentItem["status"],
  { label: string; dotClass: string; badgeClass: string; blockClass: string }
> = {
  confirmed: {
    label: "Confirmada",
    dotClass: "bg-emerald-500 dark:bg-[#34D399]",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 dark:text-[#34D399] border-emerald-500/25",
    blockClass:
      "bg-emerald-500/10 dark:bg-[#34D399]/15 border-emerald-500/30 dark:border-[#34D399]/35 text-emerald-950 dark:text-[#ECFDF5]",
  },
  scheduled: {
    label: "Pendiente",
    dotClass: "bg-amber-500 dark:bg-[#FBBF24]",
    badgeClass:
      "bg-amber-500/10 text-amber-700 dark:text-[#FCD34D] border-amber-500/25",
    blockClass:
      "bg-amber-500/10 dark:bg-[#232326] border-amber-500/35 text-amber-950 dark:text-[#F4F4F5]",
  },
  rescheduled: {
    label: "Reprogramada",
    dotClass: "bg-sky-500 dark:bg-[#93C5FD]",
    badgeClass:
      "bg-sky-500/10 text-sky-700 dark:text-[#93C5FD] border-sky-500/25",
    blockClass:
      "bg-sky-500/10 border-sky-500/30 text-sky-950 dark:text-[#E0F2FE]",
  },
  completed: {
    label: "Completada",
    dotClass: "bg-zinc-400",
    badgeClass:
      "bg-surface-container text-on-surface-variant border-line",
    blockClass:
      "bg-surface-container border-line text-on-surface-variant",
  },
  cancelled: {
    label: "Cancelada",
    dotClass: "bg-rose-500 dark:bg-[#F87171]",
    badgeClass:
      "bg-rose-500/10 text-rose-700 dark:text-[#FCA5A5] border-rose-500/25",
    blockClass:
      "bg-rose-500/10 border-rose-500/25 text-rose-800 dark:text-[#FCA5A5] line-through opacity-75",
  },
};

export function getInitials(name: string): string {
  const parts = (name || "CL").trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] || "CL").slice(0, 2).toUpperCase();
}

export function formatAppointmentDate(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat("es-ES", {
      timeZone: tz || "America/Caracas",
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function formatAppointmentTime(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat("es-ES", {
      timeZone: tz || "America/Caracas",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function getLocalDateKey(isoOrDate: string | Date, tz: string): string {
  try {
    const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz || "America/Caracas",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
    return d.toISOString().slice(0, 10);
  }
}
