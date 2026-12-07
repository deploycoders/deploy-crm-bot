"use client";

import { Check, MapPin, RefreshCw, Save, X } from "lucide-react";
import { CalendarSettingsForm, DAY_LABELS, TIMEZONES } from "./types";

interface CalendarSettingsDrawerProps {
  open: boolean;
  settings: CalendarSettingsForm;
  onChange: (next: CalendarSettingsForm) => void;
  saving: boolean;
  saved: boolean;
  error: string | null;
  testingConn: boolean;
  testResult: { ok: boolean; msg: string } | null;
  onTestGoogle: () => void;
  onSave: (e: React.FormEvent) => void;
  onClose: () => void;
}

export function CalendarSettingsDrawer({
  open,
  settings,
  onChange,
  saving,
  saved,
  error,
  testingConn,
  testResult,
  onTestGoogle,
  onSave,
  onClose,
}: CalendarSettingsDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex justify-end">
      <div className="w-full max-w-xl h-full bg-background border-l border-line flex flex-col shadow-2xl">
        {/* Header Drawer */}
        <div className="h-14 px-6 border-b border-line flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-on-surface">
              Configuración de agenda y Google Calendar
            </h2>
            <p className="text-[11px] text-on-surface-variant">
              Horarios laborales, sincronización, ubicación y recordatorios
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Contenido scrollable */}
        <form onSubmit={onSave} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Google Calendar */}
          <section className="rounded-xl border border-line bg-panel p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Google Calendar API
              </h3>
              <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.is_enabled}
                  onChange={(e) => onChange({ ...settings, is_enabled: e.target.checked })}
                  className="rounded accent-primary"
                />
                <span>Agenda activa en el bot</span>
              </label>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Google Calendar ID</label>
                <input
                  type="text"
                  value={settings.google_calendar_id}
                  onChange={(e) => onChange({ ...settings, google_calendar_id: e.target.value })}
                  placeholder="correo@gmail.com o id@group.calendar.google.com"
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface placeholder:text-outline outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-on-surface-variant">
                    JSON de Service Account
                  </label>
                  {settings.hasServiceAccount && (
                    <span className="text-[11px] font-mono text-primary truncate max-w-[240px]">
                      Conectada ({settings.serviceAccountEmail})
                    </span>
                  )}
                </div>
                <textarea
                  value={settings.service_account_json}
                  onChange={(e) => onChange({ ...settings, service_account_json: e.target.value })}
                  rows={3}
                  placeholder={
                    settings.hasServiceAccount
                      ? "Ya configurada. Pega un nuevo JSON solo para reemplazarla."
                      : '{"type":"service_account","client_email":"...","private_key":"..."}'
                  }
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs font-mono text-on-surface placeholder:text-outline outline-none focus:border-primary"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onTestGoogle}
                  disabled={testingConn}
                  className="px-3.5 py-1.5 rounded-[10px] border border-surface-container-highest bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-medium transition-colors disabled:opacity-40"
                >
                  {testingConn ? "Probando..." : "Probar conexión"}
                </button>
                {testResult && (
                  <span
                    className={`text-xs ${
                      testResult.ok ? "text-primary" : "text-error"
                    }`}
                  >
                    {testResult.msg}
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* Parámetros generales */}
          <section className="rounded-xl border border-line bg-panel p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Parámetros y ubicación
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Zona horaria</label>
                <select
                  value={settings.timezone}
                  onChange={(e) => onChange({ ...settings, timezone: e.target.value })}
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface outline-none focus:border-primary"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Responsable / Especialista</label>
                <input
                  type="text"
                  value={settings.specialist_name}
                  onChange={(e) => onChange({ ...settings, specialist_name: e.target.value })}
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Duración de cita (min)</label>
                <input
                  type="number"
                  min={10}
                  max={480}
                  value={settings.slot_duration_minutes}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      slot_duration_minutes: parseInt(e.target.value || "45", 10),
                    })
                  }
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Descanso entre citas (min)</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={settings.buffer_minutes}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      buffer_minutes: parseInt(e.target.value || "0", 10),
                    })
                  }
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface outline-none focus:border-primary"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> Dirección física (opcional)
                </label>
                <input
                  type="text"
                  value={settings.location_address}
                  onChange={(e) => onChange({ ...settings, location_address: e.target.value })}
                  placeholder="Ej: Av. Principal, Torre Ejecutiva, Piso 4"
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface placeholder:text-outline outline-none focus:border-primary"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Enlace de Google Maps (opcional)</label>
                <input
                  type="url"
                  value={settings.location_maps_url}
                  onChange={(e) => onChange({ ...settings, location_maps_url: e.target.value })}
                  placeholder="https://maps.google.com/..."
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface placeholder:text-outline outline-none focus:border-primary"
                />
              </div>

              <label className="sm:col-span-2 flex items-center gap-2 text-xs text-on-surface cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={settings.create_meet_link}
                  onChange={(e) => onChange({ ...settings, create_meet_link: e.target.checked })}
                  className="rounded accent-primary"
                />
                <span>Generar enlace de Google Meet automáticamente</span>
              </label>
            </div>
          </section>

          {/* Horarios por día */}
          <section className="rounded-xl border border-line bg-panel p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Horarios de atención
            </h3>

            <div className="space-y-2">
              {DAY_LABELS.map(({ key, label }) => {
                const day = settings.business_hours[key] || {
                  enabled: false,
                  start: "09:00",
                  end: "17:00",
                };
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 rounded-[10px] border border-line bg-background px-3 py-2"
                  >
                    <label className="flex items-center gap-2.5 text-xs font-medium text-on-surface w-28 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={day.enabled}
                        onChange={(e) =>
                          onChange({
                            ...settings,
                            business_hours: {
                              ...settings.business_hours,
                              [key]: { ...day, enabled: e.target.checked },
                            },
                          })
                        }
                        className="rounded accent-primary"
                      />
                      <span>{label}</span>
                    </label>

                    {day.enabled ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={day.start}
                          onChange={(e) =>
                            onChange({
                              ...settings,
                              business_hours: {
                                ...settings.business_hours,
                                [key]: { ...day, start: e.target.value },
                              },
                            })
                          }
                          className="rounded-lg border border-surface-container-highest bg-panel px-2 py-1 text-xs text-on-surface"
                        />
                        <span className="text-xs text-outline">a</span>
                        <input
                          type="time"
                          value={day.end}
                          onChange={(e) =>
                            onChange({
                              ...settings,
                              business_hours: {
                                ...settings.business_hours,
                                [key]: { ...day, end: e.target.value },
                              },
                            })
                          }
                          className="rounded-lg border border-surface-container-highest bg-panel px-2 py-1 text-xs text-on-surface"
                        />
                      </div>
                    ) : (
                      <span className="text-xs text-outline">No laborable</span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Reportes y recordatorios */}
          <section className="rounded-xl border border-line bg-panel p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Recordatorios y reporte matutino
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">
                  WhatsApp reporte diario / urgencias
                </label>
                <input
                  type="text"
                  value={settings.daily_report_phone}
                  onChange={(e) => onChange({ ...settings, daily_report_phone: e.target.value })}
                  placeholder="+584121234567"
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs font-mono text-on-surface outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Hora reporte diario (0-23h)</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={settings.daily_report_hour}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      daily_report_hour: parseInt(e.target.value || "8", 10),
                    })
                  }
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Recordatorio (horas antes)</label>
                <input
                  type="number"
                  min={1}
                  max={72}
                  value={settings.reminder_hours_before}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      reminder_hours_before: parseInt(e.target.value || "24", 10),
                    })
                  }
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Plantilla Meta</label>
                <input
                  type="text"
                  value={settings.reminder_template_name}
                  onChange={(e) =>
                    onChange({ ...settings, reminder_template_name: e.target.value })
                  }
                  className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs font-mono text-on-surface outline-none focus:border-primary"
                />
              </div>
            </div>
          </section>

          {error && (
            <p className="text-xs text-error bg-error/10 border border-error/25 rounded-[10px] p-3">
              {error}
            </p>
          )}

          {/* Footer sticky acciones */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-[10px] text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
            >
              Cerrar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] text-xs font-semibold bg-primary text-on-primary hover:bg-primary-container transition-colors disabled:opacity-40"
            >
              {saving ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : saved ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? "Guardando..." : saved ? "Guardado" : "Guardar cambios"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
