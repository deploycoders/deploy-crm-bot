export interface QuickReply {
  id: string;
  shortcut: string; // ej: "/precios"
  title: string;    // ej: "Cotización y Tarifas"
  category: "ventas" | "soporte" | "general" | "pagos";
  text: string;
}

export const DEFAULT_QUICK_REPLIES: QuickReply[] = [
  {
    id: "qr-bienvenida",
    shortcut: "/bienvenida",
    title: "Saludo y toma de atención humana",
    category: "general",
    text: "¡Hola! Un gusto saludarte. He tomado la conversación para atenderte personalmente. ¿Cómo te puedo ayudar hoy?",
  },
  {
    id: "qr-precios",
    shortcut: "/precios",
    title: "Solicitud de detalles para cotizar",
    category: "ventas",
    text: "Con gusto te preparamos una cotización ajustada a lo que necesitas. ¿Podrías indicarme brevemente los detalles o el servicio de tu interés?",
  },
  {
    id: "qr-pagos",
    shortcut: "/pagos",
    title: "Métodos de pago disponibles",
    category: "pagos",
    text: "Contamos con métodos de pago flexibles (transferencia bancaria, pago móvil y divisas). Indícanos cuál prefieres para compartirte los datos.",
  },
  {
    id: "qr-cita",
    shortcut: "/cita",
    title: "Coordinación de cita o reunión",
    category: "ventas",
    text: "Podemos agendar una cita o reunión en el horario que mejor te convenga. ¿Qué día y hora prefieres?",
  },
  {
    id: "qr-despedida",
    shortcut: "/despedida",
    title: "Cierre cordial",
    category: "general",
    text: "Ha sido un placer atenderte. Quedamos atentos ante cualquier consulta adicional. ¡Que tengas un excelente día!",
  },
];

const LOCAL_STORAGE_PREFIX = "crm_quick_replies_custom";

function getQuickRepliesKey(tenantId?: string | null): string | null {
  if (typeof window === "undefined") return null;
  const resolved = tenantId || localStorage.getItem("crm_active_tenant_id");
  return resolved ? `${LOCAL_STORAGE_PREFIX}:${resolved}` : null;
}

export function getQuickReplies(tenantId?: string | null): QuickReply[] {
  if (typeof window === "undefined") return DEFAULT_QUICK_REPLIES;
  try {
    const key = getQuickRepliesKey(tenantId);
    if (!key) return DEFAULT_QUICK_REPLIES;
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("No se pudieron cargar respuestas rápidas de localStorage:", err);
  }
  return DEFAULT_QUICK_REPLIES;
}

export function saveQuickReplies(replies: QuickReply[], tenantId?: string | null) {
  if (typeof window === "undefined") return;
  try {
    const key = getQuickRepliesKey(tenantId);
    if (key) localStorage.setItem(key, JSON.stringify(replies));
  } catch (err) {
    console.error("Error guardando respuestas rápidas:", err);
  }
}
