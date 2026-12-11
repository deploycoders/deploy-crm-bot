/**
 * Utilidades puras para resolver remitentes y destinatarios de WhatsApp Cloud API,
 * soportando números E.164 estándar y BSUIDs (Business-Scoped User IDs de Meta 2026).
 */

export interface ResolvedWhatsAppSender {
  recipientType: "phone" | "bsuid";
  /** Valor guardado en contacts.phone (ej: "+584124811591" o "bsuid:VE.134912...") */
  contactKey: string;
  /** Valor enviado a lib/whatsapp.ts */
  sendTarget: string;
}

const BSUID_REGEX = /^[A-Z]{2}\.[A-Za-z0-9._-]+$/;

export function isBsuidValue(value: string): boolean {
  const clean = value.trim();
  if (clean.startsWith("bsuid:")) {
    return BSUID_REGEX.test(clean.slice(6).trim());
  }
  return BSUID_REGEX.test(clean);
}

export function extractBsuid(value: string): string {
  const clean = value.trim();
  return clean.startsWith("bsuid:") ? clean.slice(6).trim() : clean;
}

export function resolveIncomingWhatsAppSender(
  msg: { from?: string; from_user_id?: string } | null | undefined,
  contactProfile?: { wa_id?: string; user_id?: string } | null
): ResolvedWhatsAppSender | null {
  const rawPhone = (msg?.from || contactProfile?.wa_id || "").toString().trim();
  const digits = rawPhone.replace(/\D/g, "");

  if (digits.length >= 7) {
    return {
      recipientType: "phone",
      contactKey: `+${digits}`,
      sendTarget: digits,
    };
  }

  const rawBsuid = (msg?.from_user_id || contactProfile?.user_id || "").toString().trim();
  if (rawBsuid && isBsuidValue(rawBsuid)) {
    const cleanBsuid = extractBsuid(rawBsuid);
    return {
      recipientType: "bsuid",
      contactKey: `bsuid:${cleanBsuid}`,
      sendTarget: `bsuid:${cleanBsuid}`,
    };
  }

  return null;
}

export function buildWhatsAppRecipientPayload(
  target: string | null | undefined
): { to: string } | { recipient: string } | null {
  if (!target || typeof target !== "string") return null;
  const trimmed = target.trim();
  if (!trimmed || trimmed.toLowerCase().includes("undefined")) return null;

  if (isBsuidValue(trimmed)) {
    return { recipient: extractBsuid(trimmed) };
  }

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) return null;

  return { to: digits };
}

export function formatMetaErrorSummary(err: any): string {
  if (!err) return "Error desconocido de Meta WhatsApp";
  if (typeof err === "string") return err;

  const metaErr = err.error || err;
  const code = metaErr.code ? `Código ${metaErr.code}` : "";
  const title = metaErr.title || metaErr.message || "";
  const detail = metaErr.error_data?.details || "";

  const parts = [code, title, detail].filter(Boolean);
  return parts.length > 0 ? parts.join(" — ") : JSON.stringify(err).slice(0, 200);
}
