"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Sparkles, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { tenantRequestHeaders } from "@/lib/tenantClient";

interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  href: string;
  completed: boolean;
}

export function OnboardingChecklist() {
  const { activeTenant } = useAuth();
  const [steps, setSteps] = useState<OnboardingStep[]>([]);
  const [completedCount, setCompletedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(4);
  const [loading, setLoading] = useState(true);
  const [dismissed, setDismissed] = useState(false);

  const dismissKey = activeTenant?.id ? `wappy_onboarding_dismissed:${activeTenant.id}` : null;

  useEffect(() => {
    if (!activeTenant?.id) {
      setLoading(false);
      return;
    }

    if (typeof window !== "undefined" && dismissKey) {
      if (localStorage.getItem(dismissKey) === "true") {
        setDismissed(true);
        setLoading(false);
        return;
      }
    }

    let mounted = true;
    async function load() {
      try {
        const headers = await tenantRequestHeaders(activeTenant!.id);
        const res = await fetch("/api/onboarding/status", { headers, cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (mounted && data?.success && Array.isArray(data.steps)) {
          setSteps(data.steps);
          setCompletedCount(data.completedCount || 0);
          setTotalCount(data.totalCount || data.steps.length);
        }
      } catch {
        // Silencioso
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();
    return () => {
      mounted = false;
    };
  }, [activeTenant?.id, dismissKey]);

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== "undefined" && dismissKey) {
      try {
        localStorage.setItem(dismissKey, "true");
      } catch {
        // ignore
      }
    }
  };

  if (loading || dismissed || steps.length === 0 || completedCount >= totalCount) {
    return null;
  }

  const percent = Math.round((completedCount / totalCount) * 100);

  return (
    <section className="rounded-xl border border-line bg-panel p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="size-8 rounded-[10px] border border-primary/25 bg-primary/10 flex items-center justify-center text-primary shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-on-surface">
                Configura {activeTenant?.name || "tu espacio de trabajo"}
              </h2>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">
                {completedCount} de {totalCount} completados
              </span>
            </div>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Completa estos pasos iniciales para activar tu atención comercial automatizada.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          title="Ocultar guía de inicio"
          aria-label="Ocultar guía de inicio"
          className="size-7 rounded-lg flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Barra de progreso */}
      <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>

      {/* Pasos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {steps.map((step) => (
          <Link
            key={step.id}
            href={step.href}
            className={`group rounded-[10px] border p-3 flex flex-col justify-between gap-2 transition-colors ${
              step.completed
                ? "border-primary/25 bg-primary/5"
                : "border-line bg-background hover:border-primary/40 hover:bg-surface-container/60"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              {step.completed ? (
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-outline shrink-0 mt-0.5 group-hover:text-primary transition-colors" />
              )}
              {!step.completed && (
                <ArrowRight className="w-3.5 h-3.5 text-outline group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
              )}
            </div>

            <div>
              <p
                className={`text-xs font-semibold leading-snug ${
                  step.completed ? "text-on-surface-variant line-through" : "text-on-surface"
                }`}
              >
                {step.title}
              </p>
              <p className="text-[11px] text-on-surface-variant mt-1 line-clamp-2 leading-relaxed">
                {step.description}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
