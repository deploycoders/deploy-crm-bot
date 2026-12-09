import { supabase } from "@/lib/supabase";

export interface CRMTag {
  id: string;
  name: string;
  description: string;
  color: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
}

export const CRM_TAGS: CRMTag[] = [
  {
    id: "hot",
    name: "Prospecto Caliente",
    description: "Alta intención de compra o contratación inmediata",
    color: "#EF4444",
    bgClass: "bg-rose-500/15",
    borderClass: "border-rose-500/30",
    textClass: "text-rose-700 dark:text-rose-300",
  },
  {
    id: "cita",
    name: "Cita Agendada",
    description: "Tiene cita o reunión apartada en agenda / Google Calendar",
    color: "#10B981",
    bgClass: "bg-emerald-500/15",
    borderClass: "border-emerald-500/30",
    textClass: "text-emerald-700 dark:text-emerald-300",
  },
  {
    id: "proposal",
    name: "En Propuesta",
    description: "Solicitó cotización, precios o presupuesto formal",
    color: "#6366F1",
    bgClass: "bg-indigo-500/15",
    borderClass: "border-indigo-500/30",
    textClass: "text-indigo-700 dark:text-indigo-300",
  },
  {
    id: "followup",
    name: "Seguimiento",
    description: "Pidió tiempo para decidir o requiere contacto posterior",
    color: "#F59E0B",
    bgClass: "bg-amber-500/15",
    borderClass: "border-amber-500/30",
    textClass: "text-amber-700 dark:text-amber-300",
  },
  {
    id: "urgent",
    name: "Urgente",
    description: "Emergencia, dolor agudo o atención prioritaria",
    color: "#F97316",
    bgClass: "bg-orange-500/15",
    borderClass: "border-orange-500/30",
    textClass: "text-orange-700 dark:text-orange-300",
  },
  {
    id: "vip",
    name: "VIP / Mayoreo",
    description: "Cliente corporativo, alto volumen o pedido al mayoreo",
    color: "#EAB308",
    bgClass: "bg-yellow-500/15",
    borderClass: "border-yellow-500/30",
    textClass: "text-yellow-700 dark:text-yellow-300",
  },
  {
    id: "support",
    name: "Soporte Técnico",
    description: "Consulta técnica, reclamo, garantía o mantenimiento",
    color: "#0EA5E9",
    bgClass: "bg-sky-500/15",
    borderClass: "border-sky-500/30",
    textClass: "text-sky-700 dark:text-sky-300",
  },
  {
    id: "won",
    name: "Cliente Cerrado",
    description: "Venta confirmada o servicio contratado con éxito",
    color: "#22C55E",
    bgClass: "bg-green-500/15",
    borderClass: "border-green-500/30",
    textClass: "text-green-700 dark:text-green-300",
  },
  {
    id: "discarded",
    name: "Descartado",
    description: "Sin interés actual, fuera de alcance o cancelado",
    color: "#71717A",
    bgClass: "bg-zinc-500/15",
    borderClass: "border-zinc-500/30",
    textClass: "text-zinc-600 dark:text-zinc-400",
  },
];

export const VALID_CRM_TAG_IDS = new Set(CRM_TAGS.map((t) => t.id));

const LOCAL_STORAGE_PREFIX = "crm_lead_tags";

function getTagsStorageKey(tenantId?: string | null): string | null {
  if (typeof window === "undefined") return null;
  const resolved = tenantId || localStorage.getItem("crm_active_tenant_id");
  return resolved ? `${LOCAL_STORAGE_PREFIX}:${resolved}` : null;
}

export function getAllTagsMap(tenantId?: string | null): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const key = getTagsStorageKey(tenantId);
    if (!key) return {};
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getLeadTags(contactId: string, tenantId?: string | null): string[] {
  const map = getAllTagsMap(tenantId);
  return map[contactId] || [];
}

/**
 * Alterna una etiqueta localmente (aislada por tenant) y la sincroniza con Supabase.
 */
export function toggleLeadTag(contactId: string, tagId: string, tenantId?: string): string[] {
  const map = getAllTagsMap(tenantId);
  const current = map[contactId] || [];
  const exists = current.includes(tagId);

  let updated: string[];
  if (exists) {
    updated = current.filter((id) => id !== tagId);
  } else {
    updated = [...current, tagId];
  }

  map[contactId] = updated;

  try {
    const key = getTagsStorageKey(tenantId);
    if (key) localStorage.setItem(key, JSON.stringify(map));
  } catch (err) {
    console.error("Error guardando tags en localStorage:", err);
  }

  // Sincronizar en segundo plano con la base de datos si tenemos tenantId
  if (tenantId) {
    if (exists) {
      supabase
        .from("contact_tags")
        .delete()
        .eq("tenant_id", tenantId)
        .eq("contact_id", contactId)
        .eq("tag", tagId)
        .then(({ error }) => {
          if (error) console.warn("Aviso al eliminar tag en BD:", error.message);
        });
    } else {
      supabase
        .from("contact_tags")
        .upsert(
          {
            tenant_id: tenantId,
            contact_id: contactId,
            tag: tagId,
          },
          { onConflict: "tenant_id,contact_id,tag", ignoreDuplicates: true }
        )
        .then(({ error }) => {
          if (error) console.warn("Aviso al insertar tag en BD:", error.message);
        });
    }
  }

  return updated;
}

/**
 * Carga todos los tags de contactos desde Supabase (incluyendo los asignados automáticamente por el bot).
 */
export async function loadTagsFromDB(tenantId: string): Promise<Record<string, string[]>> {
  if (!tenantId) return getAllTagsMap();

  try {
    const { data, error } = await supabase
      .from("contact_tags")
      .select("contact_id, tag")
      .eq("tenant_id", tenantId);

    if (error || !data) return getAllTagsMap();

    const dbMap: Record<string, string[]> = {};
    for (const row of data) {
      if (!dbMap[row.contact_id]) dbMap[row.contact_id] = [];
      if (!dbMap[row.contact_id].includes(row.tag)) {
        dbMap[row.contact_id].push(row.tag);
      }
    }

    if (typeof window !== "undefined") {
      const key = getTagsStorageKey(tenantId);
      if (key) localStorage.setItem(key, JSON.stringify(dbMap));
    }

    return dbMap;
  } catch (err) {
    console.warn("Error cargando tags de base de datos:", err);
    return getAllTagsMap(tenantId);
  }
}
