import { describe, it, expect } from "vitest";
import {
  evaluateTenantAiQuota,
  getSubscriptionBadge,
  getNextMonthlyResetIso,
  PLAN_DEFAULTS,
} from "@/lib/planQuota";

describe("evaluateTenantAiQuota", () => {
  it("allows AI replies when usage is below monthly limit", () => {
    const res = evaluateTenantAiQuota(
      { monthlyAiLimit: 1500, monthlyAiUsed: 200, aiQuotaResetAt: "2027-01-01T00:00:00Z" },
      new Date("2026-12-11T12:00:00Z")
    );
    expect(res.allowed).toBe(true);
    expect(res.needsMonthlyReset).toBe(false);
    expect(res.effectiveUsed).toBe(200);
    expect(res.limit).toBe(1500);
  });

  it("blocks AI replies when monthly limit is reached in current cycle", () => {
    const res = evaluateTenantAiQuota(
      { monthlyAiLimit: 1500, monthlyAiUsed: 1500, aiQuotaResetAt: "2027-01-01T00:00:00Z" },
      new Date("2026-12-11T12:00:00Z")
    );
    expect(res.allowed).toBe(false);
    expect(res.needsMonthlyReset).toBe(false);
    expect(res.reason).toContain("1500");
  });

  it("auto-resets usage to 0 when current date passes aiQuotaResetAt", () => {
    const res = evaluateTenantAiQuota(
      { monthlyAiLimit: 1500, monthlyAiUsed: 1500, aiQuotaResetAt: "2026-12-01T00:00:00Z" },
      new Date("2026-12-11T12:00:00Z")
    );
    expect(res.allowed).toBe(true);
    expect(res.needsMonthlyReset).toBe(true);
    expect(res.effectiveUsed).toBe(0);
  });

  it("exposes starter, pro, and enterprise defaults", () => {
    expect(PLAN_DEFAULTS.starter.defaultAiLimit).toBe(1500);
    expect(PLAN_DEFAULTS.pro.defaultAiLimit).toBe(5000);
    expect(PLAN_DEFAULTS.enterprise.defaultAiLimit).toBe(20000);
  });
});

describe("getSubscriptionBadge", () => {
  it("flags subscriptions expiring within 5 days", () => {
    const res = getSubscriptionBadge("2026-12-15T00:00:00Z", new Date("2026-12-11T00:00:00Z"));
    expect(res.status).toBe("expiring");
    expect(res.daysRemaining).toBe(4);
  });

  it("flags expired subscriptions", () => {
    const res = getSubscriptionBadge("2026-12-10T00:00:00Z", new Date("2026-12-11T00:00:00Z"));
    expect(res.status).toBe("expired");
    expect(res.daysRemaining).toBeLessThan(0);
  });

  it("returns active when more than 5 days remain", () => {
    const res = getSubscriptionBadge("2027-01-11T00:00:00Z", new Date("2026-12-11T00:00:00Z"));
    expect(res.status).toBe("active");
    expect(res.daysRemaining).toBeGreaterThan(5);
  });

  it("computes next month reset ISO date cleanly", () => {
    const next = getNextMonthlyResetIso(new Date("2026-12-11T15:30:00Z"));
    expect(next).toBe("2027-01-01T00:00:00.000Z");
  });
});
