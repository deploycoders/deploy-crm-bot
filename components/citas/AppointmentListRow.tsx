"use client";

import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  Check,
  CheckCheck,
  ExternalLink,
  MoreHorizontal,
  Phone,
  Trash2,
  Video,
} from "lucide-react";
import {
  AppointmentItem,
  STATUS_META,
  formatAppointmentDate,
  formatAppointmentTime,
  getInitials,
} from "./types";

interface AppointmentListRowProps {
  appointment: AppointmentItem;
  busy?: boolean;
  onConfirm: (id: string) => void;
  onComplete: (id: string) => void;
  onRequestCancel: (appointment: AppointmentItem) => void;
}

export function AppointmentListRow({
  appointment,
  busy,
  onConfirm,
  onComplete,
  onRequestCancel,
}: AppointmentListRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  const meta = STATUS_META[appointment.status];
  const isActive =
    appointment.status === "scheduled" ||
    appointment.status === "confirmed" ||
    appointment.status === "rescheduled";
  const isPending = appointment.status === "scheduled" || appointment.status === "rescheduled";

  const dateLabel = formatAppointmentDate(appointment.start_at, appointment.timezone);
  const timeLabel = formatAppointmentTime(appointment.start_at, appointment.timezone);

  return (
    <div
      className={`group rounded-xl border bg-panel hover:bg-surface-container/60 transition-colors px-4 py-3.5 sm:px-5 ${
        isPending ? "border-amber-500/35" : "border-line"
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Bloque izquierdo: Avatar + Cliente + Teléfono */}
        <div className="flex items-center gap-3.5 min-w-0 lg:w-[270px] shrink-0">
          <div className="relative size-10 rounded-full bg-surface-container border border-surface-container-highest flex items-center justify-center text-xs font-semibold text-on-surface shrink-0">
            {getInitials(appointment.patient_name)}
            {appointment.is_urgent && (
              <span
                title="Cita marcada como urgente"
                className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-error ring-2 ring-panel"
              />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-on-surface truncate">
                {appointment.patient_name}
              </p>
              {appointment.is_urgent && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-error/15 text-error shrink-0">
                  Urgente
                </span>
              )}
            </div>
            <p className="text-xs text-on-surface-variant flex items-center gap-1.5 mt-0.5 truncate">
              <Phone className="w-3 h-3 text-outline shrink-0" />
              <span className="font-mono text-[11px]">{appointment.patient_phone}</span>
            </p>
          </div>
        </div>

        {/* Bloque central: Fecha/Hora + Motivo */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 flex-1 min-w-0">
          <div className="sm:w-[165px] shrink-0">
            <p className="text-sm font-medium text-on-surface capitalize leading-snug">
              {dateLabel}
            </p>
            <p className="text-xs text-primary font-medium tabular-nums mt-0.5">
              {timeLabel}
            </p>
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-[13px] text-on-surface line-clamp-1">
              {appointment.reason || appointment.title}
            </p>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              {appointment.meet_link && (
                <a
                  href={appointment.meet_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-on-surface-variant hover:text-primary transition-colors"
                >
                  <Video className="w-3 h-3" />
                  <span>Google Meet</span>
                </a>
              )}
              {appointment.google_event_id && (
                <a
                  href={appointment.google_event_link || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1 text-[11px] text-outline hover:text-on-surface transition-colors ${
                    !appointment.google_event_link ? "pointer-events-none" : ""
                  }`}
                  title="Sincronizada con Google Calendar"
                >
                  <Calendar className="w-3 h-3 text-primary" />
                  <span>Google Calendar</span>
                  {appointment.google_event_link && <ExternalLink className="w-2.5 h-2.5" />}
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Bloque derecho: Estado + Acciones contextuales discretas */}
        <div className="flex items-center justify-between lg:justify-end gap-2.5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-line">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${meta.badgeClass}`}
          >
            <span className={`size-1.5 rounded-full ${meta.dotClass}`} />
            {meta.label}
          </span>

          <div className="flex items-center gap-1.5">
            {isPending && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onConfirm(appointment.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-medium bg-surface-container hover:bg-primary text-on-surface hover:text-on-primary border border-surface-container-highest hover:border-primary transition-colors disabled:opacity-40"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirmar</span>
              </button>
            )}

            {appointment.status === "confirmed" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onComplete(appointment.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-medium bg-surface-container hover:bg-surface-container-high text-on-surface border border-surface-container-highest transition-colors disabled:opacity-40"
              >
                <CheckCheck className="w-3.5 h-3.5 text-primary" />
                <span>Atendida</span>
              </button>
            )}

            {/* Menú de más opciones */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Más opciones"
                className="size-8 rounded-[10px] flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high border border-transparent hover:border-surface-container-highest transition-colors"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border border-surface-container-highest bg-panel shadow-xl p-1 z-30">
                  {isActive && appointment.status !== "confirmed" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onConfirm(appointment.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-on-surface hover:bg-surface-container-high text-left transition-colors"
                    >
                      <Check className="w-3.5 h-3.5 text-primary" />
                      <span>Confirmar cita</span>
                    </button>
                  )}

                  {isActive && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onComplete(appointment.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-on-surface hover:bg-surface-container-high text-left transition-colors"
                    >
                      <CheckCheck className="w-3.5 h-3.5 text-on-surface-variant" />
                      <span>Marcar atendida</span>
                    </button>
                  )}

                  {appointment.google_event_link && (
                    <a
                      href={appointment.google_event_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMenuOpen(false)}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-on-surface hover:bg-surface-container-high text-left transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-on-surface-variant" />
                      <span>Abrir en Google Calendar</span>
                    </a>
                  )}

                  {isActive && (
                    <>
                      <div className="my-1 h-px bg-line" />
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onRequestCancel(appointment);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-error hover:bg-error/10 text-left transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Cancelar cita</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
