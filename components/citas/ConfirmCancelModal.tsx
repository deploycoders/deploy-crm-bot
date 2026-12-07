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
      <div className="w-full max-w-md rounded-xl border border-[#343438] bg-[#1E1E21] p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-[10px] bg-[#F87171]/10 border border-[#F87171]/25 flex items-center justify-center text-[#F87171] shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F4F4F5]">Cancelar cita</h3>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Esta acción liberará el horario en tu agenda
                {appointment.google_event_id ? " y eliminará el evento en Google Calendar" : ""}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#71717A] hover:text-[#F4F4F5] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-[10px] border border-[#2E2E32] bg-[#171719] px-3.5 py-3 space-y-1 text-xs">
          <p className="font-medium text-[#F4F4F5]">{appointment.patient_name}</p>
          <p className="text-[#A1A1AA] capitalize">
            {formatAppointmentDate(appointment.start_at, appointment.timezone)} ·{" "}
            {formatAppointmentTime(appointment.start_at, appointment.timezone)}
          </p>
          <p className="text-[#71717A]">{appointment.reason || appointment.title}</p>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={cancelling}
            onClick={onClose}
            className="px-3.5 py-2 rounded-[10px] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#232326] transition-colors"
          >
            Mantener cita
          </button>
          <button
            type="button"
            disabled={cancelling}
            onClick={onConfirmCancel}
            className="px-4 py-2 rounded-[10px] text-xs font-medium bg-[#F87171]/15 hover:bg-[#F87171]/25 text-[#FCA5A5] border border-[#F87171]/30 transition-colors disabled:opacity-40"
          >
            {cancelling ? "Cancelando..." : "Sí, cancelar cita"}
          </button>
        </div>
      </div>
    </div>
  );
}
