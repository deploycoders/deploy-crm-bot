"use client";

import { AlertTriangle, X } from "lucide-react";
import { AppointmentItem, formatAppointmentDate, formatAppointmentTime } from "./types";

interface ConfirmCancelModalProps {
  appointment: AppointmentItem | null;
  cancelling: boolean;
  onClose: () => void;
  onConfirmCancel: () => void;
}

export function ConfirmCancelModal({
  appointment,
  cancelling,
  onClose,
  onConfirmCancel,
}: ConfirmCancelModalProps) {
  if (!appointment) return null;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-surface-container-highest bg-panel p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-[10px] bg-error/10 border border-error/25 flex items-center justify-center text-error shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-on-surface">Cancelar cita</h3>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Esta acción liberará el horario en tu agenda
                {appointment.google_event_id ? " y eliminará el evento en Google Calendar" : ""}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-outline hover:text-on-surface transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-[10px] border border-line bg-background px-3.5 py-3 space-y-1 text-xs">
          <p className="font-medium text-on-surface">{appointment.patient_name}</p>
          <p className="text-on-surface-variant capitalize">
            {formatAppointmentDate(appointment.start_at, appointment.timezone)} ·{" "}
            {formatAppointmentTime(appointment.start_at, appointment.timezone)}
          </p>
          <p className="text-outline">{appointment.reason || appointment.title}</p>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={cancelling}
            onClick={onClose}
            className="px-3.5 py-2 rounded-[10px] text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          >
            Mantener cita
          </button>
          <button
            type="button"
            disabled={cancelling}
            onClick={onConfirmCancel}
            className="px-4 py-2 rounded-[10px] text-xs font-medium bg-error/15 hover:bg-error/25 text-error border border-error/30 transition-colors disabled:opacity-40"
          >
            {cancelling ? "Cancelando..." : "Sí, cancelar cita"}
          </button>
        </div>
      </div>
    </div>
  );
}
