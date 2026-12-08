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

const STORAGE_KEY = "crm_notification_history_v1";
const MAX_ITEMS = 100;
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
    next[existsIdx] = { ...current[existsIdx], ...fullItem, read: current[existsIdx].read };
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

/**
 * Hidrata el histórico con actividad reciente real desde Supabase
 * (mensajes entrantes de clientes, handoffs activos y citas recientes)
 * sin sobrescribir el estado "leído" de los ítems ya guardados.
 */
export async function hydrateRecentNotificationsFromDB(): Promise<NotificationHistoryItem[]> {
  const existing = getNotificationHistory();
  const existingById = new Map(existing.map((i) => [i.id, i]));
  const merged = new Map<string, NotificationHistoryItem>(existingById);

  try {
    // 1. Últimos 15 mensajes entrantes de clientes
    const { data: recentMsgs } = await supabase
      .from("messages")
      .select("id, conversation_id, content, created_at, conversations(id, contacts(name, phone))")
      .eq("sender", "client")
      .order("created_at", { ascending: false })
      .limit(15);

    if (Array.isArray(recentMsgs)) {
      for (const m of recentMsgs as any[]) {
        const id = `db-msg-${m.id}`;
        const contact = m.conversations?.contacts;
        const name = contact?.name || contact?.phone || "Cliente de WhatsApp";
        const phone = contact?.phone || "";
        const content = String(m.content || "");
        const prev = existingById.get(id);

        merged.set(id, {
          id,
          type: "message",
          title: `Mensaje de ${name}`,
          subtitle: phone || undefined,
          body: content.length > 110 ? `${content.slice(0, 110)}...` : content || "Mensaje multimedia",
          conversationId: m.conversation_id,
          href: `/chat?id=${m.conversation_id}`,
          read: prev ? prev.read : true, // Históricos precargados entran como leídos para no saturar badge
          createdAt: new Date(m.created_at).getTime() || Date.now(),
        });
      }
    }

    // 2. Conversaciones en espera de asesor (waiting_agent)
    const { data: waitingConvs } = await supabase
      .from("conversations")
      .select("id, last_message_preview, updated_at, contacts(name, phone)")
      .eq("status", "waiting_agent")
      .order("updated_at", { ascending: false })
      .limit(10);

    if (Array.isArray(waitingConvs)) {
      for (const c of waitingConvs as any[]) {
        const id = `db-handoff-${c.id}`;
        const contact = c.contacts;
        const name = contact?.name || contact?.phone || "Cliente en espera";
        const phone = contact?.phone || "";
        const prev = existingById.get(id);

        merged.set(id, {
          id,
          type: "handoff",
          title: "Cliente esperando asesor",
          subtitle: phone ? `${name} (${phone})` : name,
          body:
            c.last_message_preview ||
            "Conversación remitida para atención humana prioritaria.",
          conversationId: c.id,
          href: `/chat?id=${c.id}`,
          read: prev ? prev.read : false, // Handoffs activos quedan pendientes de leer
          createdAt: new Date(c.updated_at).getTime() || Date.now(),
        });
      }
    }

    // 3. Últimas 10 citas creadas o actualizadas
    const { data: recentAppts } = await supabase
      .from("appointments")
      .select("id, client_name, client_phone, reason, status, start_time, created_at")
      .order("created_at", { ascending: false })
      .limit(10);

    if (Array.isArray(recentAppts)) {
      for (const a of recentAppts as any[]) {
        const id = `db-appt-${a.id}`;
        const prev = existingById.get(id);
        const startLabel = a.start_time
          ? new Date(a.start_time).toLocaleString("es-VE", {
              day: "2-digit",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "";

        merged.set(id, {
          id,
          type: "appointment",
          title: `Cita: ${a.client_name || a.client_phone || "Cliente"}`,
          subtitle: startLabel || a.client_phone || undefined,
          body: a.reason || `Estado: ${a.status || "pendiente"}`,
          appointmentId: a.id,
          href: "/citas",
          read: prev ? prev.read : true,
          createdAt: new Date(a.created_at).getTime() || Date.now(),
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
