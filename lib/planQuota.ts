export type PlanTier = "starter" | "pro" | "enterprise";

export const PLAN_DEFAULTS: Record<PlanTier, { label: string; defaultAiLimit: number }> = {
  starter: { label: "Starter", defaultAiLimit: 1500 },
  pro: { label: "Pro", defaultAiLimit: 5000 },
  enterprise: { label: "Enterprise", defaultAiLimit: 20000 },
};

export interface TenantQuotaState {
  monthlyAiLimit?: number | null;
  monthlyAiUsed?: number | null;
  aiQuotaResetAt?: string | null;
}

export interface QuotaEvaluation {
  allowed: boolean;
  needsMonthlyReset: boolean;
  effectiveUsed: number;
  limit: number;
  reason?: string;
}

export function getNextMonthlyResetIso(now: Date = new Date()): string {
  const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
  return nextMonthStart.toISOString();
}

export function evaluateTenantAiQuota(
  state: TenantQuotaState,
  now: Date = new Date()
): QuotaEvaluation {
  const limit =
    typeof state.monthlyAiLimit === "number" && state.monthlyAiLimit >= 0
      ? state.monthlyAiLimit
      : PLAN_DEFAULTS.starter.defaultAiLimit;

  const rawUsed =
    typeof state.monthlyAiUsed === "number" && state.monthlyAiUsed >= 0
      ? state.monthlyAiUsed
      : 0;

  const resetDate = state.aiQuotaResetAt ? new Date(state.aiQuotaResetAt) : null;
  const needsMonthlyReset = Boolean(
    resetDate && !Number.isNaN(resetDate.getTime()) && now.getTime() >= resetDate.getTime()
  );

  const effectiveUsed = needsMonthlyReset ? 0 : rawUsed;

  if (limit === 0 || effectiveUsed >= limit) {
    return {
      allowed: false,
      needsMonthlyReset,
      effectiveUsed,
      limit,
      reason: `Cuota mensual de respuestas IA alcanzada (${effectiveUsed}/${limit}).`,
    };
  }

  return {
    allowed: true,
    needsMonthlyReset,
    effectiveUsed,
    limit,
  };
}

export interface SubscriptionBadgeInfo {
  status: "active" | "expiring" | "expired" | "none";
  daysRemaining: number | null;
  label: string;
}

export function getSubscriptionBadge(
  subscriptionEndsAt: string | null | undefined,
  now: Date = new Date()
): SubscriptionBadgeInfo {
  if (!subscriptionEndsAt) {
    return { status: "none", daysRemaining: null, label: "Sin vencimiento" };
  }

  const end = new Date(subscriptionEndsAt);
  if (Number.isNaN(end.getTime())) {
    return { status: "none", daysRemaining: null, label: "Sin vencimiento" };
  }

  const diffMs = end.getTime() - now.getTime();
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    return { status: "expired", daysRemaining, label: "Vencido" };
  }
  if (daysRemaining <= 5) {
    return {
      status: "expiring",
      daysRemaining,
      label: daysRemaining === 0 ? "Vence hoy" : `Vence en ${daysRemaining}d`,
    };
  }
  return {
    status: "active",
    daysRemaining,
    label: `Activo (${daysRemaining}d)`,
  };
}
