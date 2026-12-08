"use client";

import { supabase } from "@/lib/supabase";

export type NotificationType = "message" | "handoff" | "appointment";

export interface NotificationHistoryItem {
  id: string;
  type: NotificationType;
  title: string;
  subtitle?: string;
  body: string;
  conversationId?: string;
  appointmentId?: string;
  href: string;
  read: boolean;
  createdAt: number; // timestamp ms
}

const STORAGE_KEY = "crm_notification_history_v2";
const MAX_ITEMS = 250;
export const NOTIFICATIONS_UPDATED_EVENT = "crm:notifications-updated";

function emitUpdate() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}

export function getNotificationHistory(): NotificationHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((i) => i && typeof i.id === "string" && typeof i.createdAt === "number")
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, MAX_ITEMS);
  } catch {
    return [];
  }
}

function saveNotificationHistory(items: NotificationHistoryItem[]) {
  if (typeof window === "undefined") return;
  try {
    const sorted = [...items]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, MAX_ITEMS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // ignore quota errors
  }
  emitUpdate();
}

export function pushNotificationToHistory(
  item: Omit<NotificationHistoryItem, "read"> & { read?: boolean }
): NotificationHistoryItem[] {
  const current = getNotificationHistory();
  const existsIdx = current.findIndex((i) => i.id === item.id);
  const fullItem: NotificationHistoryItem = {
    ...item,
    read: item.read ?? false,
  };

  let next: NotificationHistoryItem[];
  if (existsIdx >= 0) {
    next = [...current];
    next[existsIdx] = {
      ...current[existsIdx],
      ...fullItem,
      read: item.read === false ? false : current[existsIdx].read,
    };
  } else {
    next = [fullItem, ...current];
  }

  saveNotificationHistory(next);
  return next;
}

export function markNotificationRead(id: string): NotificationHistoryItem[] {
  const current = getNotificationHistory();
  const next = current.map((i) => (i.id === id ? { ...i, read: true } : i));
  saveNotificationHistory(next);
  return next;
}

export function markAllNotificationsRead(): NotificationHistoryItem[] {
  const current = getNotificationHistory();
  const next = current.map((i) => ({ ...i, read: true }));
  saveNotificationHistory(next);
  return next;
}

export function clearNotificationHistory(): NotificationHistoryItem[] {
  saveNotificationHistory([]);
  return [];
}

export function getUnreadNotificationCount(): number {
  return getNotificationHistory().filter((i) => !i.read).length;
}

const APPT_STATUS_LABELS: Record<string, string> = {
  scheduled: "Agendada",
  confirmed: "Confirmada",
  rescheduled: "Reprogramada",
  cancelled: "Cancelada",
  completed: "Completada",
};

/**
 * Hidrata el histórico completo con toda la actividad reciente real:
 * - Mensajes entrantes de clientes (hasta 60)
 * - Conversaciones en espera de asesor o con mensajes sin leer (hasta 40)
 * - Citas agendadas / actualizadas en tenant_appointments (hasta 50)
 * Preserva el estado leído/no leído de cada notificación ya vista.
 */
export async function hydrateRecentNotificationsFromDB(
  tenantId?: string | null
): Promise<NotificationHistoryItem[]> {
  const existing = getNotificationHistory();
  const existingById = new Map(existing.map((i) => [i.id, i]));
  const merged = new Map<string, NotificationHistoryItem>(existingById);

  try {
    // 1. Mensajes entrantes de clientes (hasta 60)
    let msgsQuery = supabase
      .from("messages")
      .select("id, conversation_id, content, created_at, conversations(id, tenant_id, unread_count, contacts(name, phone))")
      .eq("sender", "client")
      .order("created_at", { ascending: false })
      .limit(60);

    if (tenantId) {
      msgsQuery = msgsQuery.eq("tenant_id", tenantId);
    }

    const { data: recentMsgs, error: msgsError } = await msgsQuery;

    if (!msgsError && Array.isArray(recentMsgs)) {
      for (const m of recentMsgs as any[]) {
        const id = `db-msg-${m.id}`;
        const conv = m.conversations;
        const contact = conv?.contacts;
        const name = contact?.name || contact?.phone || "Cliente de WhatsApp";
        const phone = contact?.phone || "";
        const content = String(m.content || "");
        const prev = existingById.get(id);
        const hasUnread = (conv?.unread_count || 0) > 0;

        merged.set(id, {
          id,
          type: "message",
          title: `Mensaje de ${name}`,
          subtitle: phone || undefined,
          body: content.length > 140 ? `${content.slice(0, 140)}...` : content || "Mensaje multimedia",
          conversationId: m.conversation_id,
          href: `/chat?id=${m.conversation_id}`,
          read: prev ? prev.read : !hasUnread,
          createdAt: new Date(m.created_at).getTime() || Date.now(),
        });
      }
    }

    // 2. Conversaciones que requieren asesor (waiting_agent o human_takeover)
    let convsQuery = supabase
      .from("conversations")
      .select("id, status, unread_count, last_message_preview, last_message_at, updated_at, contacts(name, phone)")
      .in("status", ["waiting_agent", "human_takeover"])
      .order("updated_at", { ascending: false })
      .limit(40);

    if (tenantId) {
      convsQuery = convsQuery.eq("tenant_id", tenantId);
    }

    const { data: handoffConvs, error: convsError } = await convsQuery;

    if (!convsError && Array.isArray(handoffConvs)) {
      for (const c of handoffConvs as any[]) {
        const id = `db-handoff-${c.id}`;
        const contact = c.contacts;
        const name = contact?.name || contact?.phone || "Cliente en espera";
        const phone = contact?.phone || "";
        const prev = existingById.get(id);
        const isWaiting = c.status === "waiting_agent";
        const ts = c.last_message_at || c.updated_at;

        merged.set(id, {
          id,
          type: "handoff",
          title: isWaiting ? "Cliente esperando asesor" : `Atención humana: ${name}`,
          subtitle: phone ? `${name} (${phone})` : name,
          body:
            c.last_message_preview ||
            (isWaiting
              ? "Conversación remitida para atención humana prioritaria."
              : "Conversación atendida por un asesor."),
          conversationId: c.id,
          href: `/chat?id=${c.id}`,
          read: prev ? prev.read : !isWaiting,
          createdAt: ts ? new Date(ts).getTime() : Date.now(),
        });
      }
    }

    // 3. Citas en tenant_appointments (hasta 50)
    let apptsQuery = supabase
      .from("tenant_appointments")
      .select("id, patient_name, patient_phone, title, reason, status, start_at, is_urgent, created_at, updated_at")
      .order("updated_at", { ascending: false })
      .limit(50);

    if (tenantId) {
      apptsQuery = apptsQuery.eq("tenant_id", tenantId);
    }

    const { data: recentAppts, error: apptsError } = await apptsQuery;

    if (!apptsError && Array.isArray(recentAppts)) {
      for (const a of recentAppts as any[]) {
        const id = `db-appt-${a.id}`;
        const prev = existingById.get(id);
        const startLabel = a.start_at
          ? new Date(a.start_at).toLocaleString("es-VE", {
              day: "2-digit",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "";
        const statusLabel = APPT_STATUS_LABELS[a.status] || a.status || "Agendada";
        const ts = a.updated_at || a.created_at;

        merged.set(id, {
          id,
          type: "appointment",
          title: `Cita (${statusLabel}): ${a.patient_name || a.patient_phone || "Cliente"}`,
          subtitle: [startLabel, a.patient_phone].filter(Boolean).join(" • ") || undefined,
          body: a.reason || a.title || `Cita ${statusLabel.toLowerCase()} en agenda.`,
          appointmentId: a.id,
          href: "/citas",
          read: prev ? prev.read : a.status !== "scheduled",
          createdAt: ts ? new Date(ts).getTime() : Date.now(),
        });
      }
    }
  } catch (err) {
    console.warn("Error hidratando histórico de notificaciones:", err);
  }

  const next = Array.from(merged.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_ITEMS);

  saveNotificationHistory(next);
  return next;
}
