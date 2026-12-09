/**
 * lib/agents.ts
 * Gestión del equipo de asesores y asignación de leads aislada estrictamente por Tenant.
 */

export interface CRMAgent {
  id: string;
  name: string;
  role: string;
  avatar: string; // Iniciales o URL
  color: string;  // Color HEX para el badge
  bgClass: string;
  textClass: string;
  borderClass: string;
}

/** Estado base limpio por organización (sin asesores falsos compartidos entre empresas) */
export const DEFAULT_CRM_AGENTS: CRMAgent[] = [
  {
    id: "unassigned",
    name: "Sin asignar",
    role: "—",
    avatar: "?",
    color: "#64748B",
    bgClass: "bg-slate-500/15",
    textClass: "text-slate-400",
    borderClass: "border-slate-500/30",
  },
];

export const CRM_AGENTS = DEFAULT_CRM_AGENTS;

const AGENTS_STORAGE_PREFIX = "crm_team_agents";
const ASSIGNMENTS_STORAGE_PREFIX = "crm_lead_assignments";

function resolveTenantScope(tenantId?: string | null): string | null {
  if (typeof window === "undefined") return tenantId || null;
  return tenantId || localStorage.getItem("crm_active_tenant_id");
}

function getAgentsKey(tenantId?: string | null): string | null {
  const t = resolveTenantScope(tenantId);
  return t ? `${AGENTS_STORAGE_PREFIX}:${t}` : null;
}

function getAssignmentsKey(tenantId?: string | null): string | null {
  const t = resolveTenantScope(tenantId);
  return t ? `${ASSIGNMENTS_STORAGE_PREFIX}:${t}` : null;
}

const COLOR_PALETTES = [
  { color: "#4EDEA3", bgClass: "bg-emerald-500/15", textClass: "text-emerald-300", borderClass: "border-emerald-500/30" },
  { color: "#818CF8", bgClass: "bg-indigo-500/15", textClass: "text-indigo-300", borderClass: "border-indigo-500/30" },
  { color: "#F59E0B", bgClass: "bg-amber-500/15", textClass: "text-amber-300", borderClass: "border-amber-500/30" },
  { color: "#EC4899", bgClass: "bg-pink-500/15", textClass: "text-pink-300", borderClass: "border-pink-500/30" },
  { color: "#38BDF8", bgClass: "bg-sky-500/15", textClass: "text-sky-300", borderClass: "border-sky-500/30" },
  { color: "#A855F7", bgClass: "bg-purple-500/15", textClass: "text-purple-300", borderClass: "border-purple-500/30" },
  { color: "#F97316", bgClass: "bg-orange-500/15", textClass: "text-orange-300", borderClass: "border-orange-500/30" },
  { color: "#14B8A6", bgClass: "bg-teal-500/15", textClass: "text-teal-300", borderClass: "border-teal-500/30" },
];

/** Obtiene la lista dinámica de asesores del tenant activo */
export function getAllAgents(tenantId?: string | null): CRMAgent[] {
  if (typeof window === "undefined") return DEFAULT_CRM_AGENTS;
  try {
    const key = getAgentsKey(tenantId);
    if (!key) return DEFAULT_CRM_AGENTS;
    const raw = localStorage.getItem(key);
    if (!raw) return DEFAULT_CRM_AGENTS;
    const parsed: CRMAgent[] = JSON.parse(raw);
    if (!parsed.some((a) => a.id === "unassigned")) {
      return [DEFAULT_CRM_AGENTS[0], ...parsed];
    }
    return parsed;
  } catch {
    return DEFAULT_CRM_AGENTS;
  }
}

/** Genera iniciales a partir del nombre */
export function generateInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/** Agrega o edita un asesor en el tenant activo */
export function saveAgent(
  agent: { id?: string; name: string; role: string },
  tenantId?: string | null
): CRMAgent {
  const agents = getAllAgents(tenantId);
  const initials = generateInitials(agent.name);
  const key = getAgentsKey(tenantId);

  if (agent.id && agent.id !== "unassigned") {
    const index = agents.findIndex((a) => a.id === agent.id);
    if (index !== -1) {
      agents[index] = {
        ...agents[index],
        name: agent.name.trim(),
        role: agent.role.trim() || "Asesor",
        avatar: initials,
      };
      if (typeof window !== "undefined" && key) {
        localStorage.setItem(key, JSON.stringify(agents));
        window.dispatchEvent(new CustomEvent("crm:agents-updated"));
      }
      return agents[index];
    }
  }

  const palette = COLOR_PALETTES[agents.length % COLOR_PALETTES.length];
  const newAgent: CRMAgent = {
    id: `agent_${Date.now()}`,
    name: agent.name.trim(),
    role: agent.role.trim() || "Asesor",
    avatar: initials,
    ...palette,
  };

  const updated = [...agents, newAgent];
  if (typeof window !== "undefined" && key) {
    localStorage.setItem(key, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("crm:agents-updated"));
  }
  return newAgent;
}

/** Elimina un asesor (reasignando sus leads a "unassigned") */
export function deleteAgent(agentId: string, tenantId?: string | null): void {
  if (agentId === "unassigned") return;
  const agents = getAllAgents(tenantId).filter((a) => a.id !== agentId);
  const key = getAgentsKey(tenantId);
  const assignKey = getAssignmentsKey(tenantId);

  if (typeof window !== "undefined" && key) {
    localStorage.setItem(key, JSON.stringify(agents));

    const assignments = getAllAssignmentsMap(tenantId);
    let changed = false;
    for (const contactId in assignments) {
      if (assignments[contactId] === agentId) {
        delete assignments[contactId];
        changed = true;
      }
    }
    if (changed && assignKey) {
      localStorage.setItem(assignKey, JSON.stringify(assignments));
      window.dispatchEvent(new CustomEvent("crm:assignment-change"));
    }

    window.dispatchEvent(new CustomEvent("crm:agents-updated"));
  }
}

/** Devuelve el mapa completo { contactId -> agentId } del tenant activo */
export function getAllAssignmentsMap(tenantId?: string | null): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const key = getAssignmentsKey(tenantId);
    if (!key) return {};
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Obtiene el agentId asignado a un contacto (o "unassigned") */
export function getLeadAgent(contactId: string, tenantId?: string | null): string {
  const map = getAllAssignmentsMap(tenantId);
  return map[contactId] || "unassigned";
}

/** Asigna un agente a un lead y persiste el cambio en el tenant activo */
export function assignLeadAgent(
  contactId: string,
  agentId: string,
  tenantId?: string | null
): void {
  const map = getAllAssignmentsMap(tenantId);
  if (agentId === "unassigned") {
    delete map[contactId];
  } else {
    map[contactId] = agentId;
  }
  try {
    const key = getAssignmentsKey(tenantId);
    if (key) localStorage.setItem(key, JSON.stringify(map));
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("crm:assignment-change", {
          detail: { contactId, agentId },
        })
      );
    }
  } catch (err) {
    console.error("Error guardando asignación de asesor:", err);
  }
}

/** Devuelve el objeto CRMAgent por su id (fallback: "unassigned") */
export function getAgentById(agentId: string, tenantId?: string | null): CRMAgent {
  const agents = getAllAgents(tenantId);
  return agents.find((a) => a.id === agentId) ?? agents[0] ?? DEFAULT_CRM_AGENTS[0];
}
