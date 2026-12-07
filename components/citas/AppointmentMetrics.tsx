"use client";

import { CalendarCheck, CalendarClock, Clock } from "lucide-react";

interface AppointmentMetricsProps {
  upcomingCount: number;
  pendingCount: number;
  weeklySlotsCount: number;
  googleSynced: boolean;
  loading: boolean;
}

export function AppointmentMetrics({
  upcomingCount,
  pendingCount,
  weeklySlotsCount,
  googleSynced,
  loading,
}: AppointmentMetricsProps) {
  const items = [
    {
      label: "Próximas citas",
      value: upcomingCount,
      hint: "Programadas y confirmadas",
      icon: CalendarCheck,
      accent: "text-primary",
    },
    {
      label: "Pendientes de confirmación",
      value: pendingCount,
      hint: pendingCount > 0 ? "Requieren seguimiento" : "Todo confirmado al día",
      icon: Clock,
      accent: pendingCount > 0 ? "text-amber-500 dark:text-[#FBBF24]" : "text-on-surface-variant",
    },
    {
      label: "Disponibilidad esta semana",
      value: weeklySlotsCount,
      hint: googleSynced
        ? "Horarios libres sincronizados con Google"
        : "Horarios libres en agenda interna",
      icon: CalendarClock,
      accent: "text-primary",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {items.map((metric) => {
        const Icon = metric.icon;
        return (
          <div
            key={metric.label}
            className="rounded-xl border border-line bg-panel px-5 py-4 flex items-start justify-between gap-3"
          >
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-medium text-on-surface-variant truncate">{metric.label}</p>
              {loading ? (
                <div className="h-8 w-14 rounded-md bg-surface-container-high animate-pulse mt-1" />
              ) : (
                <p className="text-2xl font-semibold text-on-surface tracking-tight tabular-nums">
                  {metric.value}
                </p>
              )}
              <p className="text-[11px] text-outline truncate">{metric.hint}</p>
            </div>

            <div className="size-9 rounded-[10px] bg-surface-container border border-surface-container-highest flex items-center justify-center shrink-0">
              <Icon className={`w-4 h-4 ${metric.accent}`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
