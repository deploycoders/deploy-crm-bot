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
      <div className="w-full max-w-md rounded-xl border border-[#343438] bg-[#1E1E21] p-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-[#2E2E32]">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-lg bg-[#232326] border border-[#343438] flex items-center justify-center text-[#34D399]">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F4F4F5]">Nueva cita</h3>
              <p className="text-[11px] text-[#A1A1AA]">
                Se sincronizará automáticamente con Google Calendar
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

        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#A1A1AA]">
              Nombre del cliente o paciente
            </label>
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Ej: José Pérez"
              className="w-full rounded-[10px] border border-[#343438] bg-[#171719] px-3 py-2 text-xs text-[#F4F4F5] placeholder:text-[#71717A] outline-none focus:border-[#34D399] transition"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#A1A1AA]">WhatsApp</label>
            <input
              type="text"
              required
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              placeholder="+584121234567"
              className="w-full rounded-[10px] border border-[#343438] bg-[#171719] px-3 py-2 text-xs font-mono text-[#F4F4F5] placeholder:text-[#71717A] outline-none focus:border-[#34D399] transition"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#A1A1AA]">Motivo o servicio</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej: Asesoría comercial / Consulta"
              className="w-full rounded-[10px] border border-[#343438] bg-[#171719] px-3 py-2 text-xs text-[#F4F4F5] placeholder:text-[#71717A] outline-none focus:border-[#34D399] transition"
            />
          </div>

          {quickSlots.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-[#71717A]">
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
                          ? "bg-[#34D399] text-[#091912] border-[#34D399]"
                          : "bg-[#171719] text-[#A1A1AA] hover:text-[#F4F4F5] border-[#2E2E32]"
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
              <label className="text-xs font-medium text-[#A1A1AA]">Fecha</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-[10px] border border-[#343438] bg-[#171719] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#34D399] transition"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#A1A1AA]">Hora (24h)</label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full rounded-[10px] border border-[#343438] bg-[#171719] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#34D399] transition"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#A1A1AA] cursor-pointer">
            <input
              type="checkbox"
              checked={isUrgent}
              onChange={(e) => setIsUrgent(e.target.checked)}
              className="rounded accent-[#34D399]"
            />
            <span>Marcar como atención urgente</span>
          </label>

          {error && (
            <p className="text-xs text-[#FCA5A5] bg-[#F87171]/10 border border-[#F87171]/25 rounded-[10px] p-2.5">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#2E2E32]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-[10px] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#232326] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-[10px] text-xs font-semibold bg-[#34D399] text-[#091912] hover:bg-[#2DD4A8] transition-colors disabled:opacity-40"
            >
              {submitting ? "Guardando..." : "Confirmar cita"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
