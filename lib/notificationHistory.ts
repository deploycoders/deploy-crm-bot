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

const STORAGE_PREFIX = "crm_notification_history_v3";
const MAX_ITEMS = 250;
export const NOTIFICATIONS_UPDATED_EVENT = "crm:notifications-updated";

function getStorageKey(tenantId?: string | null): string | null {
  if (typeof window === "undefined") return null;
  const resolved = tenantId || localStorage.getItem("crm_active_tenant_id");
  return resolved ? `${STORAGE_PREFIX}:${resolved}` : null;
}

function emitUpdate() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}

export function getNotificationHistory(tenantId?: string | null): NotificationHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const key = getStorageKey(tenantId);
    if (!key) return [];
    const raw = localStorage.getItem(key);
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

function saveNotificationHistory(items: NotificationHistoryItem[], tenantId?: string | null) {
  if (typeof window === "undefined") return;
  try {
    const key = getStorageKey(tenantId);
    if (!key) return;
    const sorted = [...items]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, MAX_ITEMS);
    localStorage.setItem(key, JSON.stringify(sorted));
  } catch {
    // ignore quota errors
  }
  emitUpdate();
}

export function pushNotificationToHistory(
  item: Omit<NotificationHistoryItem, "read"> & { read?: boolean },
  tenantId?: string | null
): NotificationHistoryItem[] {
  const current = getNotificationHistory(tenantId);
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

  saveNotificationHistory(next, tenantId);
  return next;
}

export function markNotificationRead(id: string, tenantId?: string | null): NotificationHistoryItem[] {
  const current = getNotificationHistory(tenantId);
  const next = current.map((i) => (i.id === id ? { ...i, read: true } : i));
  saveNotificationHistory(next, tenantId);
  return next;
}

export function markAllNotificationsRead(tenantId?: string | null): NotificationHistoryItem[] {
  const current = getNotificationHistory(tenantId);
  const next = current.map((i) => ({ ...i, read: true }));
  saveNotificationHistory(next, tenantId);
  return next;
}

export function clearNotificationHistory(tenantId?: string | null): NotificationHistoryItem[] {
  saveNotificationHistory([], tenantId);
  return [];
}

export function getUnreadNotificationCount(tenantId?: string | null): number {
  return getNotificationHistory(tenantId).filter((i) => !i.read).length;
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
  const resolvedTenantId =
    tenantId || (typeof window !== "undefined" ? localStorage.getItem("crm_active_tenant_id") : null);

  // ESTRICTO: Nunca consultar sin tenant_id activo (evita mezclar datos entre organizaciones)
  if (!resolvedTenantId) {
    return [];
  }

  const existing = getNotificationHistory(resolvedTenantId);
  const existingById = new Map(existing.map((i) => [i.id, i]));
  const merged = new Map<string, NotificationHistoryItem>(existingById);

  try {
    // 1. Mensajes entrantes de clientes (hasta 60) del tenant activo
    const { data: recentMsgs, error: msgsError } = await supabase
      .from("messages")
      .select("id, conversation_id, content, created_at, conversations(id, tenant_id, unread_count, contacts(name, phone))")
      .eq("tenant_id", resolvedTenantId)
      .eq("sender", "client")
      .order("created_at", { ascending: false })
      .limit(60);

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

    // 2. Conversaciones que requieren asesor (waiting_agent o human_takeover) del tenant activo
    const { data: handoffConvs, error: convsError } = await supabase
      .from("conversations")
      .select("id, status, unread_count, last_message_preview, last_message_at, updated_at, contacts(name, phone)")
      .eq("tenant_id", resolvedTenantId)
      .in("status", ["waiting_agent", "human_takeover"])
      .order("updated_at", { ascending: false })
      .limit(40);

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

    // 3. Citas en tenant_appointments (hasta 50) del tenant activo
    const { data: recentAppts, error: apptsError } = await supabase
      .from("tenant_appointments")
      .select("id, patient_name, patient_phone, title, reason, status, start_at, is_urgent, created_at, updated_at")
      .eq("tenant_id", resolvedTenantId)
      .order("updated_at", { ascending: false })
      .limit(50);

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

  saveNotificationHistory(next, resolvedTenantId);
  return next;
}
