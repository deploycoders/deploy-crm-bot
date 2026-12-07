import crypto from "crypto";

export interface GoogleCalendarCredentials {
  calendarId: string;
  serviceAccountJson: string;
}

interface ParsedServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface BusyPeriod {
  start: string;
  end: string;
}

export interface GoogleEventInput {
  summary: string;
  description?: string;
  location?: string;
  startIso: string;
  endIso: string;
  timeZone: string;
  createMeetLink?: boolean;
}

export interface GoogleEventResult {
  success: boolean;
  eventId?: string;
  htmlLink?: string;
  meetLink?: string;
  error?: string;
}

// Caché en memoria de tokens OAuth2 (duran ~55 min)
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function parseServiceAccount(rawJson: string): ParsedServiceAccount | null {
  try {
    const parsed = typeof rawJson === "string" ? JSON.parse(rawJson) : rawJson;
    if (!parsed?.client_email || !parsed?.private_key) return null;
    return {
      client_email: String(parsed.client_email).trim(),
      private_key: String(parsed.private_key).replace(/\\n/g, "\n"),
      token_uri: parsed.token_uri || "https://oauth2.googleapis.com/token",
    };
  } catch {
    return null;
  }
}

/**
 * Obtiene un Access Token OAuth2 para Google Calendar API firmando un JWT RS256 nativamente
 * con la Service Account (sin dependencias externas pesadas).
 */
async function getGoogleAccessToken(rawServiceAccountJson: string): Promise<string> {
  const sa = parseServiceAccount(rawServiceAccountJson);
  if (!sa) {
    throw new Error("JSON de Service Account inválido: requiere client_email y private_key.");
  }

  const cached = tokenCache.get(sa.client_email);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/calendar",
      aud: sa.token_uri || "https://oauth2.googleapis.com/token",
      exp: nowSec + 3600,
      iat: nowSec,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetch(sa.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      `Error autenticando con Google OAuth2: ${tokenData.error_description || tokenData.error || tokenRes.status}`
    );
  }

  const ttlMs = Math.max(60, (tokenData.expires_in || 3600) - 300) * 1000;
  tokenCache.set(sa.client_email, {
    token: tokenData.access_token,
    expiresAt: Date.now() + ttlMs,
  });

  return tokenData.access_token;
}

/**
 * Prueba la conexión y permisos sobre el calendario configurado.
 */
export async function testGoogleCalendarConnection(creds: GoogleCalendarCredentials): Promise<{
  success: boolean;
  summary?: string;
  timeZone?: string;
  clientEmail?: string;
  error?: string;
}> {
  try {
    const sa = parseServiceAccount(creds.serviceAccountJson);
    if (!sa) {
      return { success: false, error: "El JSON de Service Account no tiene formato válido." };
    }
    const token = await getGoogleAccessToken(creds.serviceAccountJson);
    const calId = encodeURIComponent(creds.calendarId.trim());
    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${calId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        success: false,
        clientEmail: sa.client_email,
        error:
          data?.error?.message ||
          `No se pudo leer el calendario (${res.status}). Verifica que compartiste el calendario con ${sa.client_email} con permiso "Hacer cambios en eventos".`,
      };
    }
    return {
      success: true,
      summary: data.summary || creds.calendarId,
      timeZone: data.timeZone,
      clientEmail: sa.client_email,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Error conectando con Google Calendar" };
  }
}

/**
 * Consulta intervalos ocupados en Google Calendar mediante freeBusy API.
 */
export async function queryGoogleFreeBusy(
  creds: GoogleCalendarCredentials,
  timeMinIso: string,
  timeMaxIso: string,
  timeZone: string
): Promise<{ success: boolean; busy: BusyPeriod[]; error?: string }> {
  try {
    const token = await getGoogleAccessToken(creds.serviceAccountJson);
    const calId = creds.calendarId.trim();
    const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        timeMin: timeMinIso,
        timeMax: timeMaxIso,
        timeZone,
        items: [{ id: calId }],
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      console.warn("[GoogleCalendar] Error en freeBusy:", data?.error?.message || res.status);
      return { success: false, busy: [], error: data?.error?.message };
    }

    const calInfo = data?.calendars?.[calId];
    if (calInfo?.errors?.length) {
      return { success: false, busy: [], error: calInfo.errors[0]?.reason || "Calendar error" };
    }

    return {
      success: true,
      busy: Array.isArray(calInfo?.busy) ? calInfo.busy : [],
    };
  } catch (err: any) {
    console.warn("[GoogleCalendar] Excepción en freeBusy:", err?.message || err);
    return { success: false, busy: [], error: err?.message };
  }
}

/**
 * Crea un evento real en Google Calendar (con soporte opcional para Google Meet).
 */
export async function createGoogleCalendarEvent(
  creds: GoogleCalendarCredentials,
  input: GoogleEventInput
): Promise<GoogleEventResult> {
  try {
    const token = await getGoogleAccessToken(creds.serviceAccountJson);
    const calId = encodeURIComponent(creds.calendarId.trim());

    const payload: Record<string, any> = {
      summary: input.summary,
      description: input.description || "",
      location: input.location || undefined,
      start: { dateTime: input.startIso, timeZone: input.timeZone },
      end: { dateTime: input.endIso, timeZone: input.timeZone },
    };

    const queryParams = new URLSearchParams();
    if (input.createMeetLink) {
      queryParams.set("conferenceDataVersion", "1");
      payload.conferenceData = {
        createRequest: {
          requestId: `crm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      };
    }

    const url = `https://www.googleapis.com/calendar/v3/calendars/${calId}/events${
      queryParams.toString() ? `?${queryParams.toString()}` : ""
    }`;

    let res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    let data = await res.json();

    // Si la cuenta no soporta Meet (ej. Gmail personal con Service Account sin Workspace), reintentar sin conferenceData
    if (!res.ok && input.createMeetLink) {
      delete payload.conferenceData;
      res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${calId}/events`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      data = await res.json();
    }

    if (!res.ok) {
      console.error("[GoogleCalendar] Error creando evento:", data);
      return { success: false, error: data?.error?.message || `HTTP ${res.status}` };
    }

    const meetEntry = data?.conferenceData?.entryPoints?.find((e: any) => e.entryPointType === "video");
    return {
      success: true,
      eventId: data.id,
      htmlLink: data.htmlLink,
      meetLink: data.hangoutLink || meetEntry?.uri || undefined,
    };
  } catch (err: any) {
    console.error("[GoogleCalendar] Excepción creando evento:", err);
    return { success: false, error: err?.message || "Error creando evento en Google Calendar" };
  }
}

/**
 * Actualiza fecha/hora de un evento existente en Google Calendar (Reprogramación).
 */
export async function updateGoogleCalendarEvent(
  creds: GoogleCalendarCredentials,
  eventId: string,
  updates: {
    startIso: string;
    endIso: string;
    timeZone: string;
    summary?: string;
    description?: string;
  }
): Promise<GoogleEventResult> {
  try {
    const token = await getGoogleAccessToken(creds.serviceAccountJson);
    const calId = encodeURIComponent(creds.calendarId.trim());
    const evId = encodeURIComponent(eventId);

    const payload: Record<string, any> = {
      start: { dateTime: updates.startIso, timeZone: updates.timeZone },
      end: { dateTime: updates.endIso, timeZone: updates.timeZone },
    };
    if (updates.summary) payload.summary = updates.summary;
    if (updates.description) payload.description = updates.description;

    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${calId}/events/${evId}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data?.error?.message || `HTTP ${res.status}` };
    }

    return {
      success: true,
      eventId: data.id,
      htmlLink: data.htmlLink,
      meetLink: data.hangoutLink || undefined,
    };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

/**
 * Elimina un evento en Google Calendar (Cancelación).
 */
export async function deleteGoogleCalendarEvent(
  creds: GoogleCalendarCredentials,
  eventId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const token = await getGoogleAccessToken(creds.serviceAccountJson);
    const calId = encodeURIComponent(creds.calendarId.trim());
    const evId = encodeURIComponent(eventId);

    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${calId}/events/${evId}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (!res.ok && res.status !== 404 && res.status !== 410) {
      const txt = await res.text();
      return { success: false, error: txt || `HTTP ${res.status}` };
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}
