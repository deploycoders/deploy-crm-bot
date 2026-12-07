"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { tenantRequestHeaders } from "@/lib/tenantClient";
import {
  AlertTriangle,
  Calendar,
  CalendarCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  Video,
  X,
  XCircle,
} from "lucide-react";

type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

interface DaySchedule {
  enabled: boolean;
  start: string;
  end: string;
}

interface AppointmentItem {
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

interface AvailableSlot {
  date: string;
  dayLabel: string;
  time: string;
  time12h: string;
  startIso: string;
  endIso: string;
}

interface CalendarSettingsForm {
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

const DAY_LABELS: Array<{ key: DayKey; label: string }> = [
  { key: "mon", label: "Lunes" },
  { key: "tue", label: "Martes" },
  { key: "wed", label: "Miércoles" },
  { key: "thu", label: "Jueves" },
  { key: "fri", label: "Viernes" },
  { key: "sat", label: "Sábado" },
  { key: "sun", label: "Domingo" },
];

const DEFAULT_HOURS: Record<DayKey, DaySchedule> = {
  mon: { enabled: true, start: "09:00", end: "17:00" },
  tue: { enabled: true, start: "09:00", end: "17:00" },
  wed: { enabled: true, start: "09:00", end: "17:00" },
  thu: { enabled: true, start: "09:00", end: "17:00" },
  fri: { enabled: true, start: "09:00", end: "17:00" },
  sat: { enabled: true, start: "09:00", end: "13:00" },
  sun: { enabled: false, start: "09:00", end: "13:00" },
};

const TIMEZONES = [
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

export default function CitasPage() {
  const { activeTenant } = useAuth();
  const [activeTab, setActiveTab] = useState<"agenda" | "disponibilidad" | "config">("agenda");
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [googleSynced, setGoogleSynced] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("upcoming");

  // Settings state
  const [settings, setSettings] = useState<CalendarSettingsForm>({
    is_enabled: true,
    google_calendar_id: "",
    service_account_json: "",
    hasServiceAccount: false,
    serviceAccountEmail: null,
    timezone: "America/Caracas",
    slot_duration_minutes: 45,
    buffer_minutes: 0,
    business_hours: DEFAULT_HOURS,
    specialist_name: "Especialista",
    location_address: "",
    location_maps_url: "",
    create_meet_link: false,
    daily_report_phone: "",
    daily_report_hour: 8,
    reminder_hours_before: 24,
    reminder_template_name: "recordatorio_cita",
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [testingConn, setTestingConn] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // Modal nueva cita manual
  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newReason, setNewReason] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [newUrgent, setNewUrgent] = useState(false);
  const [creatingAppt, setCreatingAppt] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Refresco silencioso (solo citas y huecos libres, sin parpadeo ni pisar el formulario de configuración)
  const refreshAppointmentsSilently = useCallback(async () => {
    if (!activeTenant?.id) return;
    try {
      const headers = await tenantRequestHeaders(activeTenant.id);
      const apptRes = await fetch("/api/appointments?days=7", {
        headers,
        cache: "no-store",
      });
      const apptData = await apptRes.json().catch(() => ({}));
      if (apptRes.ok && apptData.success) {
        setAppointments(apptData.appointments || []);
        setSlots(apptData.availableSlots || []);
        setGoogleSynced(Boolean(apptData.googleSynced));
      }
    } catch {
      // Ignorar errores transitorios de red en refresco silencioso
    }
  }, [activeTenant?.id]);

  const loadAll = async () => {
    if (!activeTenant?.id) return;
    setLoading(true);
    try {
      const headers = await tenantRequestHeaders(activeTenant.id);
      const [apptRes, setRes] = await Promise.all([
        fetch("/api/appointments?days=7", { headers, cache: "no-store" }),
        fetch("/api/appointments/settings", { headers, cache: "no-store" }),
      ]);

      const apptData = await apptRes.json().catch(() => ({}));
      if (apptRes.ok && apptData.success) {
        setAppointments(apptData.appointments || []);
        setSlots(apptData.availableSlots || []);
        setGoogleSynced(Boolean(apptData.googleSynced));
      }

      const setData = await setRes.json().catch(() => ({}));
      if (setRes.ok && setData.success && setData.settings) {
        const s = setData.settings;
        setSettings({
          is_enabled: s.is_enabled ?? true,
          google_calendar_id: s.google_calendar_id || "",
          service_account_json: "",
          hasServiceAccount: Boolean(s.hasServiceAccount),
          serviceAccountEmail: s.serviceAccountEmail || null,
          timezone: s.timezone || "America/Caracas",
          slot_duration_minutes: s.slot_duration_minutes || 45,
          buffer_minutes: s.buffer_minutes || 0,
          business_hours: { ...DEFAULT_HOURS, ...(s.business_hours || {}) },
          specialist_name: s.specialist_name || "Especialista",
          location_address: s.location_address || "",
          location_maps_url: s.location_maps_url || "",
          create_meet_link: Boolean(s.create_meet_link),
          daily_report_phone: s.daily_report_phone || "",
          daily_report_hour: s.daily_report_hour ?? 8,
          reminder_hours_before: s.reminder_hours_before ?? 24,
          reminder_template_name: s.reminder_template_name || "recordatorio_cita",
        });
      }
    } catch (err) {
      console.error("Error cargando agenda:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [activeTenant?.id]);

  // Actualización asíncrona en tiempo real (Supabase Realtime + refresco automático en segundo plano)
  useEffect(() => {
    if (!activeTenant?.id) return;

    // 1. Suscripción instantánea a cambios en tenant_appointments
    const channel = supabase
      .channel(`citas-realtime-${activeTenant.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tenant_appointments",
          filter: `tenant_id=eq.${activeTenant.id}`,
        },
        () => {
          refreshAppointmentsSilently();
        }
      )
      .subscribe();

    // 2. Respaldo silencioso cada 8s (también refleja eventos creados directo en Google Calendar)
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshAppointmentsSilently();
      }
    }, 8000);

    // 3. Refrescar al volver a enfocar la pestaña
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        refreshAppointmentsSilently();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      supabase.removeChannel(channel);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [activeTenant?.id, refreshAppointmentsSilently]);

  // Agrupar huecos libres por día
  const slotsByDay = useMemo(() => {
    const map = new Map<string, { dayLabel: string; items: AvailableSlot[] }>();
    for (const s of slots) {
      const entry = map.get(s.date) || { dayLabel: s.dayLabel, items: [] };
      entry.items.push(s);
      map.set(s.date, entry);
    }
    return Array.from(map.entries());
  }, [slots]);

  const filteredAppointments = useMemo(() => {
    const nowMs = Date.now();
    return appointments.filter((a) => {
      if (statusFilter === "upcoming") {
        return ["scheduled", "confirmed", "rescheduled"].includes(a.status) && new Date(a.end_at).getTime() >= nowMs;
      }
      if (statusFilter === "all") return true;
      return a.status === statusFilter;
    });
  }, [appointments, statusFilter]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsError(null);
    setSettingsSaved(false);
    try {
      const headers = await tenantRequestHeaders(activeTenant?.id);
      const res = await fetch("/api/appointments/settings", {
        method: "PUT",
        headers,
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsError(data.error || "No se pudo guardar la configuración");
      } else {
        setSettingsSaved(true);
        setSettings((prev) => ({
          ...prev,
          service_account_json: "",
          hasServiceAccount: Boolean(data.settings?.hasServiceAccount),
          serviceAccountEmail: data.settings?.serviceAccountEmail || null,
        }));
        setTimeout(() => setSettingsSaved(false), 3000);
        await loadAll();
      }
    } catch (err: any) {
      setSettingsError(err?.message || "Error de conexión");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestGoogle = async () => {
    setTestingConn(true);
    setTestResult(null);
    try {
      const headers = await tenantRequestHeaders(activeTenant?.id);
      const res = await fetch("/api/appointments/settings", {
        method: "POST",
        headers,
        body: JSON.stringify({
          google_calendar_id: settings.google_calendar_id,
          service_account_json: settings.service_account_json || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTestResult({
          ok: true,
          msg: `Conectado a "${data.summary}" (Zona: ${data.timeZone || settings.timezone})`,
        });
      } else {
        setTestResult({ ok: false, msg: data.error || "No se pudo conectar con Google Calendar" });
      }
    } catch (err: any) {
      setTestResult({ ok: false, msg: err?.message || "Error de red probando conexión" });
    } finally {
      setTestingConn(false);
    }
  };

  const handleUpdateStatus = async (id: string, status: string) => {
    try {
      const headers = await tenantRequestHeaders(activeTenant?.id);
      const res = await fetch("/api/appointments", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        await refreshAppointmentsSilently();
      }
    } catch (err) {
      console.error("Error actualizando cita:", err);
    }
  };

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim() || !newDate || !newTime) return;
    setCreatingAppt(true);
    setCreateError(null);
    try {
      const headers = await tenantRequestHeaders(activeTenant?.id);
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers,
        body: JSON.stringify({
          patientName: newName.trim(),
          patientPhone: newPhone.trim(),
          reason: newReason.trim() || "Cita / Reunión",
          date: newDate,
          time: newTime,
          isUrgent: newUrgent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || "El horario seleccionado no está disponible.");
      } else {
        setShowNewModal(false);
        setNewName("");
        setNewPhone("");
        setNewReason("");
        setNewUrgent(false);
        await refreshAppointmentsSilently();
      }
    } catch (err: any) {
      setCreateError(err?.message || "Error al agendar");
    } finally {
      setCreatingAppt(false);
    }
  };

  const openBookFromSlot = (slot: AvailableSlot) => {
    setNewDate(slot.date);
    setNewTime(slot.time);
    setCreateError(null);
    setShowNewModal(true);
  };

  const formatApptTime = (iso: string, tz: string) => {
    try {
      return new Intl.DateTimeFormat("es-ES", {
        timeZone: tz || "America/Caracas",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div className="min-h-screen bg-[#030914] text-white p-4 md:p-8 pb-24 md:pb-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-surface-container-high/40 pb-5">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="p-2 rounded-xl bg-primary/15 text-primary border border-primary/30">
                <Calendar className="w-5 h-5" />
              </span>
              <h1 className="text-xl md:text-2xl font-bold tracking-tight">
                Agenda de Citas & Google Calendar
              </h1>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                  googleSynced
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                }`}
              >
                {googleSynced ? "● Google Calendar Sincronizado" : "○ Solo Agenda CRM"}
              </span>
            </div>
            <p className="text-xs md:text-sm text-slate-400 mt-1">
              El bot consulta disponibilidad real en vivo, propone horarios libres y aparta, reprograma o cancela citas automáticamente.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadAll}
              disabled={loading}
              className="p-2.5 rounded-xl border border-surface-container-high bg-surface-container-low hover:bg-surface-container text-slate-300 transition"
              title="Actualizar disponibilidad y citas"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={() => {
                if (slots[0]) {
                  setNewDate(slots[0].date);
                  setNewTime(slots[0].time);
                }
                setCreateError(null);
                setShowNewModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-[#003824] hover:bg-emerald-300 font-bold text-xs transition shadow-lg shadow-primary/20"
            >
              <Plus className="w-4 h-4" />
              <span>Agendar Cita</span>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-surface-container-high/40 pb-3 overflow-x-auto">
          <button
            onClick={() => setActiveTab("agenda")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              activeTab === "agenda"
                ? "bg-primary text-[#003824]"
                : "bg-[#081524] text-slate-300 border border-surface-container-high/60 hover:text-white"
            }`}
          >
            <CalendarCheck className="w-4 h-4" />
            <span>Citas Agendadas ({appointments.filter((a) => a.status !== "cancelled").length})</span>
          </button>

          <button
            onClick={() => setActiveTab("disponibilidad")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              activeTab === "disponibilidad"
                ? "bg-primary text-[#003824]"
                : "bg-[#081524] text-slate-300 border border-surface-container-high/60 hover:text-white"
            }`}
          >
            <CalendarClock className="w-4 h-4" />
            <span>Disponibilidad en Vivo ({slots.length} libres)</span>
          </button>

          <button
            onClick={() => setActiveTab("config")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              activeTab === "config"
                ? "bg-primary text-[#003824]"
                : "bg-[#081524] text-slate-300 border border-surface-container-high/60 hover:text-white"
            }`}
          >
            <Settings2 className="w-4 h-4" />
            <span>Google Calendar & Horarios</span>
          </button>
        </div>

        {/* TAB 1: CITAS AGENDADAS */}
        {activeTab === "agenda" && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: "upcoming", label: "Próximas" },
                { id: "confirmed", label: "Confirmadas" },
                { id: "completed", label: "Completadas" },
                { id: "cancelled", label: "Canceladas" },
                { id: "all", label: "Todas" },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    statusFilter === f.id
                      ? "bg-primary/20 text-primary border border-primary/40"
                      : "bg-[#081524] text-slate-400 border border-surface-container-high/50 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="py-16 text-center text-xs text-slate-500">Cargando citas...</div>
            ) : filteredAppointments.length === 0 ? (
              <div className="py-16 text-center rounded-2xl border border-dashed border-surface-container-high/60 bg-[#081524]/50">
                <Calendar className="w-10 h-10 mx-auto text-slate-600 mb-2" />
                <p className="text-sm font-semibold text-slate-300">No hay citas en esta vista</p>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Cuando tus clientes escriban por WhatsApp pidiendo una cita o reunión, el bot revisará tus horarios disponibles y las agendará aquí automáticamente.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredAppointments.map((appt) => (
                  <div
                    key={appt.id}
                    className={`rounded-2xl border p-4 bg-[#081524] flex flex-col justify-between gap-3 ${
                      appt.is_urgent
                        ? "border-rose-500/50 shadow-[0_0_20px_rgba(244,63,94,0.12)]"
                        : "border-surface-container-high/70"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                              appt.status === "confirmed"
                                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                                : appt.status === "cancelled"
                                ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                                : appt.status === "completed"
                                ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                                : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                            }`}
                          >
                            {appt.status === "scheduled"
                              ? "Agendada"
                              : appt.status === "confirmed"
                              ? "Confirmada"
                              : appt.status === "rescheduled"
                              ? "Reprogramada"
                              : appt.status === "completed"
                              ? "Atendida"
                              : "Cancelada"}
                          </span>

                          {appt.is_urgent && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> URGENTE
                            </span>
                          )}
                        </div>

                        {appt.google_event_link && (
                          <a
                            href={appt.google_event_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-primary hover:underline flex items-center gap-1 shrink-0"
                            title="Ver evento en Google Calendar"
                          >
                            <span>GCal</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-white">{appt.patient_name}</h3>
                        <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <Phone className="w-3 h-3 text-slate-500" />
                          <span>{appt.patient_phone}</span>
                        </p>
                      </div>

                      <div className="rounded-xl bg-black/30 border border-surface-container-high/50 p-2.5 space-y-1">
                        <p className="text-xs font-semibold text-primary flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatApptTime(appt.start_at, appt.timezone)}</span>
                        </p>
                        <p className="text-xs text-slate-300">{appt.reason || appt.title}</p>
                        {appt.meet_link && (
                          <a
                            href={appt.meet_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline pt-1"
                          >
                            <Video className="w-3 h-3" />
                            <span>Unirse a Google Meet</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {appt.status !== "cancelled" && appt.status !== "completed" && (
                      <div className="flex items-center gap-1.5 pt-2 border-t border-surface-container-high/40">
                        {appt.status !== "confirmed" && (
                          <button
                            onClick={() => handleUpdateStatus(appt.id, "confirmed")}
                            className="flex-1 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold transition"
                          >
                            Confirmar
                          </button>
                        )}
                        <button
                          onClick={() => handleUpdateStatus(appt.id, "completed")}
                          className="flex-1 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 text-[11px] font-bold transition"
                        >
                          Atendida
                        </button>
                        <button
                          onClick={() => {
                            if (confirm("¿Cancelar esta cita y liberar el horario en Google Calendar?")) {
                              handleUpdateStatus(appt.id, "cancelled");
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[11px] font-bold transition"
                          title="Cancelar cita"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: DISPONIBILIDAD EN VIVO */}
        {activeTab === "disponibilidad" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-xs text-slate-300 flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-primary shrink-0" />
              <span>
                Estos son exactamente los horarios libres que el bot ofrece por WhatsApp ahora mismo (cruzando tus horarios laborales, citas del CRM{googleSynced ? " y eventos ocupados de tu Google Calendar" : ""}). Haz clic en cualquier horario para agendar manualmente.
              </span>
            </div>

            {slotsByDay.length === 0 ? (
              <div className="py-16 text-center rounded-2xl border border-dashed border-surface-container-high/60 bg-[#081524]/50 text-xs text-slate-400">
                No hay horarios libres en los próximos 7 días. Revisa tus días y horas laborales en la pestaña &quot;Google Calendar &amp; Horarios&quot;.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {slotsByDay.map(([dateStr, group]) => (
                  <div
                    key={dateStr}
                    className="rounded-2xl border border-surface-container-high/70 bg-[#081524] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-surface-container-high/40 pb-2">
                      <h3 className="text-sm font-bold text-white capitalize">{group.dayLabel}</h3>
                      <span className="text-[11px] font-mono text-slate-400">{dateStr}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {group.items.map((slot) => (
                        <button
                          key={slot.startIso}
                          onClick={() => openBookFromSlot(slot)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/10 hover:bg-primary hover:text-[#003824] text-emerald-300 border border-emerald-500/30 transition"
                        >
                          {slot.time12h}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CONFIGURACIÓN GOOGLE CALENDAR Y HORARIOS */}
        {activeTab === "config" && (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            {/* Bloque Google Calendar */}
            <section className="rounded-2xl border border-surface-container-high/70 bg-[#081524] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-surface-container-high/40 pb-3">
                <div>
                  <h2 className="text-base font-bold text-white">Conexión a Google Calendar API</h2>
                  <p className="text-xs text-slate-400">
                    Conecta una Service Account de Google Cloud y comparte tu calendario con su correo (`client_email`) con permiso &quot;Hacer cambios en eventos&quot;.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.is_enabled}
                    onChange={(e) => setSettings({ ...settings, is_enabled: e.target.checked })}
                    className="rounded accent-emerald-400"
                  />
                  <span>Agendamiento activo en el bot</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Google Calendar ID
                  </label>
                  <input
                    type="text"
                    value={settings.google_calendar_id}
                    onChange={(e) => setSettings({ ...settings, google_calendar_id: e.target.value })}
                    placeholder="tu-correo@gmail.com o id@group.calendar.google.com"
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Zona Horaria del Negocio
                  </label>
                  <select
                    value={settings.timezone}
                    onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3.5 py-2 text-xs text-white outline-none focus:border-primary"
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300">
                      JSON de Service Account (Google Cloud)
                    </label>
                    {settings.hasServiceAccount && (
                      <span className="text-[11px] font-mono text-emerald-400">
                        ✓ Guardada ({settings.serviceAccountEmail})
                      </span>
                    )}
                  </div>
                  <textarea
                    value={settings.service_account_json}
                    onChange={(e) => setSettings({ ...settings, service_account_json: e.target.value })}
                    rows={4}
                    placeholder={
                      settings.hasServiceAccount
                        ? "Ya hay una Service Account guardada. Pega un nuevo JSON solo si deseas reemplazarla..."
                        : '{"type":"service_account","client_email":"bot@proyecto.iam.gserviceaccount.com","private_key":"-----BEGIN PRIVATE KEY-----..."}'
                    }
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3.5 py-2 text-xs font-mono text-white placeholder:text-slate-500 outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleTestGoogle}
                  disabled={testingConn}
                  className="px-4 py-2 rounded-xl border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold transition disabled:opacity-50"
                >
                  {testingConn ? "Probando conexión..." : "Probar Conexión Google Calendar"}
                </button>

                {testResult && (
                  <span
                    className={`text-xs font-medium ${
                      testResult.ok ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {testResult.ok ? "✅ " : "❌ "}
                    {testResult.msg}
                  </span>
                )}
              </div>
            </section>

            {/* Bloque Horarios, Duración y Ubicación */}
            <section className="rounded-2xl border border-surface-container-high/70 bg-[#081524] p-5 space-y-4">
              <h2 className="text-base font-bold text-white border-b border-surface-container-high/40 pb-3">
                Horarios Laborales, Ubicación y Reportes
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Especialista / Responsable</label>
                  <input
                    type="text"
                    value={settings.specialist_name}
                    onChange={(e) => setSettings({ ...settings, specialist_name: e.target.value })}
                    placeholder="Ej: Dra. María Gómez / Equipo Comercial"
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3.5 py-2 text-xs text-white outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Duración de cada cita (min)</label>
                  <input
                    type="number"
                    min={10}
                    max={480}
                    value={settings.slot_duration_minutes}
                    onChange={(e) =>
                      setSettings({ ...settings, slot_duration_minutes: parseInt(e.target.value || "45", 10) })
                    }
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3.5 py-2 text-xs text-white outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Descanso entre citas (min)</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={settings.buffer_minutes}
                    onChange={(e) =>
                      setSettings({ ...settings, buffer_minutes: parseInt(e.target.value || "0", 10) })
                    }
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3.5 py-2 text-xs text-white outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-primary" /> Dirección Física (Opcional)
                  </label>
                  <input
                    type="text"
                    value={settings.location_address}
                    onChange={(e) => setSettings({ ...settings, location_address: e.target.value })}
                    placeholder="Ej: Av. Principal, Torre Ejecutiva, Piso 4"
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3.5 py-2 text-xs text-white outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Link de Google Maps (Opcional)</label>
                  <input
                    type="url"
                    value={settings.location_maps_url}
                    onChange={(e) => setSettings({ ...settings, location_maps_url: e.target.value })}
                    placeholder="https://maps.google.com/..."
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3.5 py-2 text-xs text-white outline-none focus:border-primary"
                  />
                </div>

                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.create_meet_link}
                      onChange={(e) => setSettings({ ...settings, create_meet_link: e.target.checked })}
                      className="rounded accent-emerald-400"
                    />
                    <span>Generar link de Google Meet automáticamente</span>
                  </label>
                </div>
              </div>

              {/* Horario por día */}
              <div className="pt-2 space-y-2">
                <p className="text-xs font-bold text-slate-300">Horarios de Atención por Día</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {DAY_LABELS.map(({ key, label }) => {
                    const day = settings.business_hours[key] || { enabled: false, start: "09:00", end: "17:00" };
                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-surface-container-high/60 bg-[#030914] p-2.5 space-y-2"
                      >
                        <label className="flex items-center justify-between text-xs font-semibold text-white cursor-pointer">
                          <span>{label}</span>
                          <input
                            type="checkbox"
                            checked={day.enabled}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                business_hours: {
                                  ...settings.business_hours,
                                  [key]: { ...day, enabled: e.target.checked },
                                },
                              })
                            }
                            className="rounded accent-emerald-400"
                          />
                        </label>
                        {day.enabled && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="time"
                              value={day.start}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  business_hours: {
                                    ...settings.business_hours,
                                    [key]: { ...day, start: e.target.value },
                                  },
                                })
                              }
                              className="w-full rounded-lg border border-surface-container-high bg-[#081524] px-2 py-1 text-[11px] text-white"
                            />
                            <span className="text-slate-500 text-xs">-</span>
                            <input
                              type="time"
                              value={day.end}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  business_hours: {
                                    ...settings.business_hours,
                                    [key]: { ...day, end: e.target.value },
                                  },
                                })
                              }
                              className="w-full rounded-lg border border-surface-container-high bg-[#081524] px-2 py-1 text-[11px] text-white"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Reporte Matutino y Recordatorios */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-3 border-t border-surface-container-high/40">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    WhatsApp Reporte Diario / Urgencias
                  </label>
                  <input
                    type="text"
                    value={settings.daily_report_phone}
                    onChange={(e) => setSettings({ ...settings, daily_report_phone: e.target.value })}
                    placeholder="+584121234567"
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3 py-2 text-xs text-white outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Hora del Reporte (0-23h)</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={settings.daily_report_hour}
                    onChange={(e) =>
                      setSettings({ ...settings, daily_report_hour: parseInt(e.target.value || "8", 10) })
                    }
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3 py-2 text-xs text-white outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Recordatorio (horas antes)</label>
                  <input
                    type="number"
                    min={1}
                    max={72}
                    value={settings.reminder_hours_before}
                    onChange={(e) =>
                      setSettings({ ...settings, reminder_hours_before: parseInt(e.target.value || "24", 10) })
                    }
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3 py-2 text-xs text-white outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Plantilla Meta Recordatorio</label>
                  <input
                    type="text"
                    value={settings.reminder_template_name}
                    onChange={(e) => setSettings({ ...settings, reminder_template_name: e.target.value })}
                    placeholder="recordatorio_cita"
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3 py-2 text-xs font-mono text-white outline-none focus:border-primary"
                  />
                </div>
              </div>

              {settingsError && (
                <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl p-2.5">
                  {settingsError}
                </p>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-[#003824] hover:bg-emerald-300 font-bold text-xs transition disabled:opacity-50"
                >
                  {savingSettings ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : settingsSaved ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>
                    {savingSettings ? "Guardando..." : settingsSaved ? "¡Configuración Guardada!" : "Guardar Configuración"}
                  </span>
                </button>
              </div>
            </section>
          </form>
        )}
      </div>

      {/* Modal Agendar Cita Manual */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-surface-container-high bg-[#081524] p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-surface-container-high/40">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary" /> Agendar Nueva Cita
              </h3>
              <button onClick={() => setShowNewModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="space-y-3.5 pt-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Nombre del Cliente / Paciente *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej: Carlos Pérez"
                  className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3 py-2 text-xs text-white outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">WhatsApp *</label>
                <input
                  type="text"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+584121234567"
                  className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3 py-2 text-xs text-white outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Motivo / Servicio</label>
                <input
                  type="text"
                  value={newReason}
                  onChange={(e) => setNewReason(e.target.value)}
                  placeholder="Ej: Reunión comercial / Consulta / Limpieza"
                  className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3 py-2 text-xs text-white outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Fecha *</label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3 py-2 text-xs text-white outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Hora (24h) *</label>
                  <input
                    type="time"
                    required
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    className="w-full rounded-xl border border-surface-container-high bg-[#030914] px-3 py-2 text-xs text-white outline-none focus:border-primary"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-rose-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newUrgent}
                  onChange={(e) => setNewUrgent(e.target.checked)}
                  className="rounded accent-rose-500"
                />
                <span>Marcar como Urgente</span>
              </label>

              {createError && (
                <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl p-2">
                  {createError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-surface-container-high/40">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-white/5"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingAppt}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-primary text-[#003824] hover:bg-emerald-300 disabled:opacity-50"
                >
                  {creatingAppt ? "Agendando..." : "Guardar Cita"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
