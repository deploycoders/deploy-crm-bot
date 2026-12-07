"use client";

import { useEffect, useState } from "react";
import { Calendar, X } from "lucide-react";
import { AvailableSlot } from "./types";

interface NewAppointmentModalProps {
  open: boolean;
  initialDate?: string;
  initialTime?: string;
  availableSlots: AvailableSlot[];
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    patientName: string;
    patientPhone: string;
    reason: string;
    date: string;
    time: string;
    isUrgent: boolean;
  }) => Promise<void>;
}

export function NewAppointmentModal({
  open,
  initialDate = "",
  initialTime = "",
  availableSlots,
  submitting,
  error,
  onClose,
  onSubmit,
}: NewAppointmentModalProps) {
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime);
  const [isUrgent, setIsUrgent] = useState(false);

  useEffect(() => {
    if (open) {
      setDate(initialDate || availableSlots[0]?.date || "");
      setTime(initialTime || availableSlots[0]?.time || "");
    }
  }, [open, initialDate, initialTime, availableSlots]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim() || !patientPhone.trim() || !date || !time) return;
    await onSubmit({
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      reason: reason.trim() || "Cita / Reunión",
      date,
      time,
      isUrgent,
    });
    setPatientName("");
    setPatientPhone("");
    setReason("");
    setIsUrgent(false);
  };

  const quickSlots = availableSlots.slice(0, 6);

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-surface-container-highest bg-panel p-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-line">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-lg bg-surface-container border border-surface-container-highest flex items-center justify-center text-primary">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-on-surface">Nueva cita</h3>
              <p className="text-[11px] text-on-surface-variant">
                Se sincronizará automáticamente con Google Calendar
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

        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-on-surface-variant">
              Nombre del cliente o paciente
            </label>
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Ej: José Pérez"
              className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface placeholder:text-outline outline-none focus:border-primary transition"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-on-surface-variant">WhatsApp</label>
            <input
              type="text"
              required
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              placeholder="+584121234567"
              className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs font-mono text-on-surface placeholder:text-outline outline-none focus:border-primary transition"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-on-surface-variant">Motivo o servicio</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej: Asesoría comercial / Consulta"
              className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface placeholder:text-outline outline-none focus:border-primary transition"
            />
          </div>

          {quickSlots.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-outline">
                Próximos horarios disponibles
              </p>
              <div className="flex flex-wrap gap-1.5">
                {quickSlots.map((slot) => {
                  const selected = slot.date === date && slot.time === time;
                  return (
                    <button
                      key={slot.startIso}
                      type="button"
                      onClick={() => {
                        setDate(slot.date);
                        setTime(slot.time);
                      }}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                        selected
                          ? "bg-primary text-on-primary border-primary"
                          : "bg-background text-on-surface-variant hover:text-on-surface border-line"
                      }`}
                    >
                      {slot.dayLabel} · {slot.time12h}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-on-surface-variant">Fecha</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface outline-none focus:border-primary transition"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-on-surface-variant">Hora (24h)</label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full rounded-[10px] border border-surface-container-highest bg-background px-3 py-2 text-xs text-on-surface outline-none focus:border-primary transition"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer">
            <input
              type="checkbox"
              checked={isUrgent}
              onChange={(e) => setIsUrgent(e.target.checked)}
              className="rounded accent-primary"
            />
            <span>Marcar como atención urgente</span>
          </label>

          {error && (
            <p className="text-xs text-error bg-error/10 border border-error/25 rounded-[10px] p-2.5">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-[10px] text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-[10px] text-xs font-semibold bg-primary text-on-primary hover:bg-primary-container transition-colors disabled:opacity-40"
            >
              {submitting ? "Guardando..." : "Confirmar cita"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
