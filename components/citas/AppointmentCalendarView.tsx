"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, Plus } from "lucide-react";
import {
  AppointmentItem,
  AvailableSlot,
  STATUS_META,
  formatAppointmentTime,
  getLocalDateKey,
} from "./types";

interface AppointmentCalendarViewProps {
  appointments: AppointmentItem[];
  availableSlots: AvailableSlot[];
  timezone: string;
  onSelectSlotToBook: (slot: AvailableSlot) => void;
  onConfirm: (id: string) => void;
  onRequestCancel: (appointment: AppointmentItem) => void;
}

type CalendarScale = "week" | "month";

function getStartOfWeek(baseDate: Date): Date {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function AppointmentCalendarView({
  appointments,
  availableSlots,
  timezone,
  onSelectSlotToBook,
  onConfirm,
  onRequestCancel,
}: AppointmentCalendarViewProps) {
  const [scale, setScale] = useState<CalendarScale>("week");
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedDayKey, setSelectedDayKey] = useState<string>(() =>
    getLocalDateKey(new Date(), timezone)
  );

  const todayKey = getLocalDateKey(new Date(), timezone);

  // Agrupar citas por fecha local (YYYY-MM-DD)
  const apptsByDay = useMemo(() => {
    const map = new Map<string, AppointmentItem[]>();
    for (const appt of appointments) {
      const key = getLocalDateKey(appt.start_at, appt.timezone || timezone);
      const list = map.get(key) || [];
      list.push(appt);
      map.set(key, list);
    }
    return map;
  }, [appointments, timezone]);

  // Agrupar huecos libres por fecha (YYYY-MM-DD)
  const slotsByDay = useMemo(() => {
    const map = new Map<string, AvailableSlot[]>();
    for (const s of availableSlots) {
      const list = map.get(s.date) || [];
      list.push(s);
      map.set(s.date, list);
    }
    return map;
  }, [availableSlots]);

  // Días de la semana actual (Lun-Dom)
  const weekDays = useMemo(() => {
    const start = getStartOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  // Días de la grilla mensual (siempre múltiplo de 7 empezando en lunes)
  const monthDays = useMemo(() => {
    const firstOfMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const gridStart = getStartOfWeek(firstOfMonth);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  const handleNavigate = (dir: -1 | 1) => {
    const next = new Date(anchorDate);
    if (scale === "week") {
      next.setDate(next.getDate() + dir * 7);
    } else {
      next.setMonth(next.getMonth() + dir);
    }
    setAnchorDate(next);
  };

  const handleToday = () => {
    const now = new Date();
    setAnchorDate(now);
    setSelectedDayKey(getLocalDateKey(now, timezone));
  };

  const headerLabel = useMemo(() => {
    if (scale === "week") {
      const first = weekDays[0];
      const last = weekDays[6];
      const fStr = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(first);
      const lStr = new Intl.DateTimeFormat("es-ES", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(last);
      return `${fStr} – ${lStr}`;
    }
    return new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(anchorDate);
  }, [scale, weekDays, anchorDate]);

  const selectedDayAppts = apptsByDay.get(selectedDayKey) || [];
  const selectedDaySlots = slotsByDay.get(selectedDayKey) || [];

  return (
    <div className="space-y-4">
      {/* Barra superior del calendario */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-line bg-panel px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-[10px] border border-surface-container-highest bg-background p-0.5">
            <button
              type="button"
              onClick={() => handleNavigate(-1)}
              aria-label="Periodo anterior"
              className="size-7 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="px-2.5 h-7 rounded-lg text-xs font-medium text-on-surface hover:bg-surface-container transition-colors"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => handleNavigate(1)}
              aria-label="Siguiente periodo"
              className="size-7 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <h2 className="text-sm font-semibold text-on-surface capitalize ml-1">{headerLabel}</h2>
        </div>

        <div className="inline-flex items-center rounded-[10px] border border-surface-container-highest bg-background p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setScale("week")}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
              scale === "week"
                ? "bg-surface-container-high text-on-surface"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            Semana
          </button>
          <button
            type="button"
            onClick={() => setScale("month")}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
              scale === "month"
                ? "bg-surface-container-high text-on-surface"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            Mes
          </button>
        </div>
      </div>

      {/* VISTA SEMANAL */}
      {scale === "week" && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const key = toDateKey(day);
            const isToday = key === todayKey;
            const dayAppts = apptsByDay.get(key) || [];
            const daySlots = slotsByDay.get(key) || [];
            const weekdayName = new Intl.DateTimeFormat("es-ES", { weekday: "short" }).format(day);

            return (
              <div
                key={key}
                className={`rounded-xl border bg-panel p-3 flex flex-col min-h-[260px] ${
                  isToday ? "border-primary/40" : "border-line"
                }`}
              >
                {/* Encabezado de columna */}
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-line">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] uppercase font-medium text-outline">
                      {weekdayName}
                    </span>
                    <span
                      className={`size-6 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums ${
                        isToday
                          ? "bg-primary text-on-primary"
                          : "text-on-surface"
                      }`}
                    >
                      {day.getDate()}
                    </span>
                  </div>

                  {daySlots.length > 0 && (
                    <span className="text-[10px] text-primary font-medium">
                      {daySlots.length} libres
                    </span>
                  )}
                </div>

                {/* Citas del día */}
                <div className="space-y-2 flex-1">
                  {dayAppts.map((appt) => {
                    const meta = STATUS_META[appt.status];
                    return (
                      <div
                        key={appt.id}
                        className={`rounded-lg border px-2.5 py-2 text-xs space-y-1 transition-colors ${meta.blockClass}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold tabular-nums text-[11px]">
                            {formatAppointmentTime(appt.start_at, appt.timezone)}
                          </span>
                          <span className={`size-1.5 rounded-full shrink-0 ${meta.dotClass}`} />
                        </div>
                        <p className="font-medium truncate leading-tight">{appt.patient_name}</p>
                        <p className="text-[11px] opacity-75 truncate">
                          {appt.reason || appt.title}
                        </p>
                      </div>
                    );
                  })}

                  {/* Disponibilidad sutil clickable */}
                  {daySlots.length > 0 && (
                    <div className="pt-1.5 space-y-1">
                      <p className="text-[10px] font-medium text-outline">Horarios libres</p>
                      <div className="flex flex-wrap gap-1">
                        {daySlots.slice(0, 4).map((slot) => (
                          <button
                            key={slot.startIso}
                            type="button"
                            onClick={() => onSelectSlotToBook(slot)}
                            className="px-1.5 py-0.5 rounded-md text-[10px] font-medium text-on-surface-variant hover:text-on-primary bg-background hover:bg-primary border border-line hover:border-primary transition-colors tabular-nums"
                            title={`Agendar el ${slot.dayLabel} a las ${slot.time12h}`}
                          >
                            {slot.time12h}
                          </button>
                        ))}
                        {daySlots.length > 4 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDayKey(key);
                              setScale("month");
                            }}
                            className="px-1.5 py-0.5 rounded-md text-[10px] text-outline hover:text-on-surface"
                          >
                            +{daySlots.length - 4}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {dayAppts.length === 0 && daySlots.length === 0 && (
                    <p className="text-[11px] text-outline pt-4 text-center">Sin agenda</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VISTA MENSUAL + PANEL LATERAL DEL DÍA SELECCIONADO */}
      {scale === "month" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-xl border border-line bg-panel p-4">
            <div className="grid grid-cols-7 gap-1.5 mb-2">
              {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => (
                <div
                  key={d}
                  className="text-center text-[11px] font-medium text-outline py-1"
                >
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {monthDays.map((day) => {
                const key = toDateKey(day);
                const isCurrentMonth = day.getMonth() === anchorDate.getMonth();
                const isToday = key === todayKey;
                const isSelected = key === selectedDayKey;
                const dayAppts = apptsByDay.get(key) || [];
                const daySlots = slotsByDay.get(key) || [];

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDayKey(key)}
                    className={`min-h-[78px] rounded-[10px] border p-2 text-left flex flex-col justify-between transition-colors ${
                      isSelected
                        ? "bg-surface-container border-primary"
                        : isToday
                        ? "bg-background border-primary/40"
                        : "bg-background/70 border-line hover:border-surface-container-highest"
                    } ${!isCurrentMonth ? "opacity-40" : ""}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs font-medium tabular-nums ${
                          isToday ? "text-primary font-semibold" : "text-on-surface"
                        }`}
                      >
                        {day.getDate()}
                      </span>
                      {daySlots.length > 0 && (
                        <span className="size-1.5 rounded-full bg-primary/70" title={`${daySlots.length} horarios libres`} />
                      )}
                    </div>

                    <div className="space-y-1 w-full mt-1">
                      {dayAppts.slice(0, 2).map((appt) => {
                        const meta = STATUS_META[appt.status];
                        return (
                          <div
                            key={appt.id}
                            className={`truncate rounded px-1.5 py-0.5 text-[10px] border ${meta.blockClass}`}
                          >
                            {appt.patient_name}
                          </div>
                        );
                      })}
                      {dayAppts.length > 2 && (
                        <p className="text-[10px] text-on-surface-variant pl-1">+{dayAppts.length - 2} más</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Panel detalle del día seleccionado */}
          <div className="rounded-xl border border-line bg-panel p-4 space-y-4">
            <div className="border-b border-line pb-3">
              <p className="text-xs font-medium text-outline">Detalle del día</p>
              <h3 className="text-sm font-semibold text-on-surface mt-0.5">{selectedDayKey}</h3>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-on-surface-variant">
                Citas ({selectedDayAppts.length})
              </p>
              {selectedDayAppts.length === 0 ? (
                <p className="text-xs text-outline">No hay citas registradas para este día.</p>
              ) : (
                selectedDayAppts.map((appt) => {
                  const meta = STATUS_META[appt.status];
                  return (
                    <div
                      key={appt.id}
                      className="rounded-[10px] border border-line bg-background p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-primary tabular-nums flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatAppointmentTime(appt.start_at, appt.timezone)}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-on-surface">{appt.patient_name}</p>
                        <p className="text-[11px] text-on-surface-variant mt-0.5">
                          {appt.reason || appt.title}
                        </p>
                      </div>
                      {(appt.status === "scheduled" || appt.status === "rescheduled") && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onConfirm(appt.id)}
                            className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-primary text-on-surface hover:text-on-primary text-[11px] font-medium transition-colors"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestCancel(appt)}
                            className="px-2.5 py-1 rounded-lg text-error hover:bg-error/10 text-[11px] font-medium transition-colors"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {selectedDaySlots.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-line">
                <p className="text-xs font-medium text-on-surface-variant">
                  Horarios disponibles ({selectedDaySlots.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedDaySlots.map((slot) => (
                    <button
                      key={slot.startIso}
                      type="button"
                      onClick={() => onSelectSlotToBook(slot)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-background hover:bg-primary text-on-surface hover:text-on-primary border border-line hover:border-primary transition-colors tabular-nums"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{slot.time12h}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
