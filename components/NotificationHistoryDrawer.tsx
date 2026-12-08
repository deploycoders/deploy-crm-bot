"use client";

import React, { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarClock,
  CheckCheck,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import {
  NotificationHistoryItem,
  NOTIFICATIONS_UPDATED_EVENT,
  clearNotificationHistory,
  getNotificationHistory,
  hydrateRecentNotificationsFromDB,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/notificationHistory";
import { useAuth } from "@/context/AuthContext";

interface NotificationHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
}

type FilterTab = "all" | "unread" | "handoff" | "message" | "appointment";

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "Ahora";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Hace ${diffHr} h`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return "Ayer";
  if (diffDays < 7) return `Hace ${diffDays} días`;
  return new Date(timestamp).toLocaleDateString("es-VE", {
    day: "2-digit",
    month: "short",
  });
}

export function NotificationHistoryDrawer({ open, onClose }: NotificationHistoryDrawerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { activeTenant } = useAuth();

  const [items, setItems] = useState<NotificationHistoryItem[]>([]);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [syncing, setSyncing] = useState(false);

  const loadLocal = () => {
    setItems(getNotificationHistory());
  };

  useEffect(() => {
    loadLocal();
    const onUpdated = () => loadLocal();
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onUpdated);
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setSyncing(true);
    hydrateRecentNotificationsFromDB(activeTenant?.id)
      .then((list) => {
        if (active) setItems(list);
      })
      .finally(() => {
        if (active) setSyncing(false);
      });
    return () => {
      active = false;
    };
  }, [open, activeTenant?.id]);

  // Cerrar con Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const unreadCount = useMemo(() => items.filter((i) => !i.read).length, [items]);
  const counts = useMemo(
    () => ({
      all: items.length,
      unread: unreadCount,
      handoff: items.filter((i) => i.type === "handoff").length,
      message: items.filter((i) => i.type === "message").length,
      appointment: items.filter((i) => i.type === "appointment").length,
    }),
    [items, unreadCount]
  );

  const filteredItems = useMemo(() => {
    if (filter === "unread") return items.filter((i) => !i.read);
    if (filter === "handoff") return items.filter((i) => i.type === "handoff");
    if (filter === "message") return items.filter((i) => i.type === "message");
    if (filter === "appointment") return items.filter((i) => i.type === "appointment");
    return items;
  }, [items, filter]);

  const handleRefresh = async () => {
    setSyncing(true);
    try {
      const list = await hydrateRecentNotificationsFromDB(activeTenant?.id);
      setItems(list);
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenItem = (item: NotificationHistoryItem) => {
    setItems(markNotificationRead(item.id));
    onClose();

    if (item.conversationId) {
      if (pathname === "/chat") {
        window.dispatchEvent(
          new CustomEvent("crm:select-chat", { detail: { id: item.conversationId } })
        );
      } else {
        router.push(`/chat?id=${item.conversationId}`);
      }
      return;
    }

    router.push(item.href || "/");
  };

  if (!open) return null;

  const tabs: { key: FilterTab; label: string }[] = [
    { key: "all", label: `Todas (${counts.all})` },
    { key: "unread", label: counts.unread > 0 ? `Sin leer (${counts.unread})` : "Sin leer" },
    { key: "handoff", label: counts.handoff > 0 ? `Asesor (${counts.handoff})` : "Asesor" },
    { key: "message", label: counts.message > 0 ? `Mensajes (${counts.message})` : "Mensajes" },
    { key: "appointment", label: counts.appointment > 0 ? `Citas (${counts.appointment})` : "Citas" },
  ];

  return (
    <div className="fixed inset-0 z-[70] flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Drawer */}
      <aside className="relative z-10 flex h-[100dvh] w-full max-w-md flex-col border-l border-line bg-background shadow-2xl pb-[env(safe-area-inset-bottom)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-[10px] border border-line bg-panel flex items-center justify-center text-primary">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-on-surface leading-tight">
                Histórico de notificaciones
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                {unreadCount > 0
                  ? `${unreadCount} pendiente${unreadCount === 1 ? "" : "s"} por revisar`
                  : "Estás al día con todas las alertas"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={syncing}
              title="Actualizar histórico"
              className="size-8 rounded-[10px] border border-line bg-panel flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar notificaciones"
              className="size-8 rounded-[10px] border border-line bg-panel flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filtros + Acciones rápidas */}
        <div className="border-b border-line px-5 py-3 space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {tabs.map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-primary/15 text-primary border border-primary/30"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-panel border border-transparent"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {items.length > 0 && (
            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={() => setItems(markAllNotificationsRead())}
                disabled={unreadCount === 0}
                className="inline-flex items-center gap-1 text-on-surface-variant hover:text-primary transition-colors disabled:opacity-40"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Marcar todas leídas</span>
              </button>

              <button
                type="button"
                onClick={() => setItems(clearNotificationHistory())}
                className="inline-flex items-center gap-1 text-on-surface-variant hover:text-error transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpiar</span>
              </button>
            </div>
          )}
        </div>

        {/* Lista de notificaciones */}
        <div className="flex-1 overflow-y-auto divide-y divide-line">
          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center px-6 py-16">
              <div className="size-11 rounded-xl border border-line bg-panel flex items-center justify-center text-outline mb-3">
                <Bell className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-on-surface">Sin notificaciones</p>
              <p className="text-xs text-on-surface-variant mt-1 max-w-[240px]">
                Aquí aparecerá el historial de mensajes entrantes, solicitudes de asesor y citas agendadas.
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const isHandoff = item.type === "handoff";
              const isAppointment = item.type === "appointment";

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenItem(item)}
                  className={`w-full text-left px-5 py-3.5 flex items-start gap-3 transition-colors hover:bg-panel/80 ${
                    !item.read ? "bg-panel/45" : ""
                  }`}
                >
                  <div
                    className={`mt-0.5 size-8 shrink-0 rounded-[10px] border flex items-center justify-center ${
                      isHandoff
                        ? "border-error/30 bg-error/10 text-error"
                        : isAppointment
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-500"
                        : "border-primary/25 bg-primary/10 text-primary"
                    }`}
                  >
                    {isHandoff ? (
                      <ShieldAlert className="w-4 h-4" />
                    ) : isAppointment ? (
                      <CalendarClock className="w-4 h-4" />
                    ) : (
                      <MessageSquare className="w-4 h-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-on-surface truncate">
                        {item.title}
                      </p>
                      <span className="shrink-0 text-[10px] text-outline">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>

                    {item.subtitle && (
                      <p className="text-[11px] text-on-surface-variant truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    )}

                    <p className="text-xs text-on-surface-variant mt-1 line-clamp-2 leading-relaxed">
                      {item.body}
                    </p>
                  </div>

                  {!item.read && (
                    <span
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
                      aria-label="Sin leer"
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
