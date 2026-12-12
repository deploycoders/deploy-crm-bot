# Enfoque C — Operación Multi-Dispositivo, Subida de Archivos, Capa SaaS y TDD Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrar notas, asignaciones de chat y respuestas rápidas a PostgreSQL con RLS estricto, habilitar subida directa de imágenes/PDFs desde el dispositivo en `/chat`, agregar gestión de planes/cuotas IA por tenant en `/admin/tenants`, y cubrir las reglas críticas con tests Vitest (TDD).

**Architecture:** Cada nueva capacidad se construye en dos capas limpias: lógica pura testeable en `lib/` (`lib/planQuota.ts`, `lib/mediaUpload.ts`) con tests unitarios en Vitest, y rutas API autenticadas con `getTenantContext()` que aplican aislamiento estricto por `tenant_id` tanto en servidor como en PostgreSQL RLS. Las cuotas de IA solo pausan respuestas automáticas del bot y nunca bloquean la bandeja humana.

**Tech Stack:** Next.js 15 App Router, TypeScript, Supabase (PostgreSQL + RLS + Storage bucket `whatsapp-media`), Vitest 5.1.2, Tailwind CSS, Lucide Icons.

**Spec:** `docs/superpowers/specs/2026-12-11-enfoque-c-crm-operativo-design.md`

## Global Constraints

- Todas las tablas nuevas deben incluir `tenant_id uuid not null references public.tenants(id) on delete cascade` y políticas RLS basadas en `public.is_tenant_member(tenant_id)` (sin acceso `anon`).
- Agotar la cuota mensual de IA solo debe pausar respuestas automáticas de IA, nunca impedir que asesores humanos respondan en `/chat`.
- Cero menciones de tecnologías internas o versiones en la UI visible para clientes; usar iconos `lucide-react` y el sistema visual adaptable claro/oscuro de Wappy.
- Compatibilidad total con los tenants existentes (`Organización Principal` y `Jesus Business`).

## Review Focus

- **Archivo inválido o mayor a 10 MB en `/chat`:** un usuario que sube un `.exe` o un PDF de 15 MB debe recibir `400` claro en español sin tocar Supabase Storage.
- **Asignación cross-tenant en `PATCH /api/conversations/assign`:** intentar asignar una conversación a un `userId` que no pertenece al mismo tenant (o que no existe) debe rechazarse con `403/400`.
- **Reseteo de cuota IA al cambiar de mes:** un tenant que llegó a `1500/1500` el mes pasado debe reiniciarse automáticamente a `0` al cruzar `ai_quota_reset_at` sin intervención manual.
- **Vencimiento de suscripción (`subscription_ends_at`):** mostrar aviso claro cuando falten ≤ 5 días o esté vencida, sin bloquear el acceso de SuperAdmin al modo soporte.
- **Nota vacía o con espacios en `PUT /api/contacts/notes`:** guardar una nota vacía debe limpiar/actualizar la fila del contacto sin lanzar error 500 ni dejar basura en otro tenant.

---

### Task 1: Migración SQL de Persistencia Multi-Dispositivo y Planes SaaS

**Files:**
- Create: `supabase/migrations/20261211_07_team_persistence_and_saas_plans.sql`

**Interfaces:**
- Consumes: `public.tenants(id)`, `public.contacts(id)`, `public.conversations(id)`, `public.is_tenant_member(uuid)`, `public.is_tenant_admin(uuid)` (from `20261208_06_strict_multitenant_isolation.sql`).
- Produces:
  - Column `public.conversations.assigned_user_id uuid references auth.users(id) on delete set null`
  - Table `public.contact_notes (id, tenant_id, contact_id, content, updated_by, updated_at)` with unique `(tenant_id, contact_id)`
  - Table `public.tenant_quick_replies (id, tenant_id, shortcut, title, category, text, created_at, updated_at)`
  - Columns on `public.tenants`: `plan_tier text`, `subscription_ends_at timestamptz`, `monthly_ai_limit int`, `monthly_ai_used int`, `ai_quota_reset_at timestamptz`

- [ ] **Step 1: Write `supabase/migrations/20261211_07_team_persistence_and_saas_plans.sql`**

Create the idempotent SQL migration (`IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`) with indexes on `(tenant_id)` and `(tenant_id, assigned_user_id)`, `ENABLE ROW LEVEL SECURITY`, `REVOKE ALL ... FROM anon`, and `strict_tenant_isolation` policies on `contact_notes` and `tenant_quick_replies`.

- [ ] **Step 2: Verify SQL syntax and idempotency review**

Verify every table has `tenant_id NOT NULL`, `ON DELETE CASCADE`, `REVOKE ALL FROM anon`, and strict RLS policy using `public.is_tenant_member(tenant_id)`.

- [ ] **Step 3: Commit**

```powershell
git add supabase/migrations/20261211_07_team_persistence_and_saas_plans.sql
git commit -m "db(migrations): add contact_notes, tenant_quick_replies, assigned_user_id, and SaaS plan quota columns"
```

---

### Task 2: Cuotas de Plan SaaS (TDD + Webhook + Portal `/admin/tenants`)

**Files:**
- Create: `lib/planQuota.ts`
- Test: `lib/__tests__/planQuota.test.ts`
- Modify: `app/api/whatsapp/webhook/route.ts`
- Modify: `app/api/admin/tenants/route.ts`
- Modify: `app/admin/tenants/page.tsx`

**Interfaces:**
- Consumes: `tenants.plan_tier`, `tenants.subscription_ends_at`, `tenants.monthly_ai_limit`, `tenants.monthly_ai_used`, `tenants.ai_quota_reset_at`.
- Produces:
  - `PLAN_DEFAULTS: Record<PlanTier, { label: string; defaultAiLimit: number }>`
  - `evaluateTenantAiQuota(state: TenantQuotaState, now?: Date): { allowed: boolean; needsMonthlyReset: boolean; effectiveUsed: number; limit: number; reason?: string }`
  - `getSubscriptionBadge(subscriptionEndsAt: string | null | undefined, now?: Date): { status: "active" | "expiring" | "expired" | "none"; daysRemaining: number | null; label: string }`

- [ ] **Step 1: Write failing tests in `lib/__tests__/planQuota.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { evaluateTenantAiQuota, getSubscriptionBadge } from "@/lib/planQuota";

describe("evaluateTenantAiQuota", () => {
  it("allows AI replies when usage is below monthly limit", () => {
    const res = evaluateTenantAiQuota(
      { monthlyAiLimit: 1500, monthlyAiUsed: 200, aiQuotaResetAt: "2027-01-01T00:00:00Z" },
      new Date("2026-12-11T12:00:00Z")
    );
    expect(res.allowed).toBe(true);
    expect(res.needsMonthlyReset).toBe(false);
    expect(res.effectiveUsed).toBe(200);
  });

  it("blocks AI replies when monthly limit is reached in current cycle", () => {
    const res = evaluateTenantAiQuota(
      { monthlyAiLimit: 1500, monthlyAiUsed: 1500, aiQuotaResetAt: "2027-01-01T00:00:00Z" },
      new Date("2026-12-11T12:00:00Z")
    );
    expect(res.allowed).toBe(false);
    expect(res.needsMonthlyReset).toBe(false);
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
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test`
Expected: FAIL with cannot find `@/lib/planQuota`.

- [ ] **Step 3: Implement `lib/planQuota.ts`**

Implement `PlanTier = "starter" | "pro" | "enterprise"`, `PLAN_DEFAULTS`, `evaluateTenantAiQuota`, `getNextMonthlyResetIso`, and `getSubscriptionBadge`.

- [ ] **Step 4: Wire quota check into `app/api/whatsapp/webhook/route.ts` and plan editing into `app/api/admin/tenants/route.ts` + `app/admin/tenants/page.tsx`**

- In `webhook/route.ts`: before calling `generateAIResponse`, check `evaluateTenantAiQuota`. If `!allowed`, skip AI reply (leave conversation open for human advisors and log warning). After a successful AI reply, increment `monthly_ai_used` (or reset to `1` and bump `ai_quota_reset_at` if `needsMonthlyReset`).
- In `app/api/admin/tenants/route.ts`: return `planTier`, `subscriptionEndsAt`, `monthlyAiLimit`, `monthlyAiUsed` in `GET` and accept updates to them in `PATCH`.
- In `app/admin/tenants/page.tsx`: display plan badge, AI quota progress bar, expiration status badge, and an inline modal/controls to edit plan, quota, and expiration date per tenant.

- [ ] **Step 5: Run tests and TypeScript check**

Run: `pnpm test; if ($LASTEXITCODE -eq 0) { npx tsc --noEmit }`
Expected: PASS (0 TS errors, all tests green).

- [ ] **Step 6: Commit**

```powershell
git add lib/planQuota.ts lib/__tests__/planQuota.test.ts app/api/whatsapp/webhook/route.ts app/api/admin/tenants/route.ts app/admin/tenants/page.tsx
git commit -m "feat(saas): add tenant plan tiers, AI monthly quotas with auto-reset, and expiration management"
```

---

### Task 3: Subida Directa de Imágenes y PDFs en `/chat` (TDD + Storage API + UI)

**Files:**
- Create: `lib/mediaUpload.ts`
- Test: `lib/__tests__/mediaUpload.test.ts`
- Create: `app/api/chat/upload/route.ts`
- Modify: `app/chat/page.tsx`

**Interfaces:**
- Consumes: `getTenantContext()` from `lib/tenant.ts`, Supabase Storage bucket `whatsapp-media`.
- Produces:
  - `MAX_UPLOAD_BYTES = 10 * 1024 * 1024` (10 MB)
  - `validateChatMediaFile(meta: { name: string; type: string; size: number }): { valid: true; mediaType: "image" | "document"; safeName: string } | { valid: false; error: string }`
  - `POST /api/chat/upload` (`multipart/form-data` with field `file`) → `{ success: true, url: string, filename: string, mediaType: "image" | "document" }`

- [ ] **Step 1: Write failing tests in `lib/__tests__/mediaUpload.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { validateChatMediaFile, MAX_UPLOAD_BYTES } from "@/lib/mediaUpload";

describe("validateChatMediaFile", () => {
  it("accepts JPEG/PNG/WEBP images under 10 MB", () => {
    const res = validateChatMediaFile({ name: "foto clínica.png", type: "image/png", size: 500_000 });
    expect(res.valid).toBe(true);
    if (res.valid) {
      expect(res.mediaType).toBe("image");
      expect(res.safeName).toMatch(/^[a-z0-9._-]+$/i);
    }
  });

  it("accepts PDF documents under 10 MB", () => {
    const res = validateChatMediaFile({ name: "Presupuesto 2026.pdf", type: "application/pdf", size: 1_200_000 });
    expect(res.valid).toBe(true);
    if (res.valid) expect(res.mediaType).toBe("document");
  });

  it("rejects unsupported MIME types like executables", () => {
    const res = validateChatMediaFile({ name: "virus.exe", type: "application/x-msdownload", size: 1024 });
    expect(res.valid).toBe(false);
  });

  it("rejects files larger than 10 MB", () => {
    const res = validateChatMediaFile({ name: "big.pdf", type: "application/pdf", size: MAX_UPLOAD_BYTES + 1 });
    expect(res.valid).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test`
Expected: FAIL with cannot find `@/lib/mediaUpload`.

- [ ] **Step 3: Implement `lib/mediaUpload.ts` and `app/api/chat/upload/route.ts`**

- `lib/mediaUpload.ts`: allow `image/jpeg`, `image/png`, `image/webp`, `application/pdf`, max 10 MB, sanitize filename (`[^a-zA-Z0-9._-]` → `_`).
- `app/api/chat/upload/route.ts`: authenticate with `getTenantContext(request)`, validate with `validateChatMediaFile`, upload `Buffer` to `whatsapp-media/{tenant.tenantId}/outbound/{timestamp}_{safeName}`, return public URL.

- [ ] **Step 4: Add direct file picker to the media modal in `app/chat/page.tsx`**

Allow picking an image or PDF directly from disk (uploading via `POST /api/chat/upload` with `Authorization` + `X-Tenant-Id` headers, auto-filling `mediaUrl`, `mediaFilename`, `mediaType`, and showing upload progress), while keeping optional URL paste as fallback.

- [ ] **Step 5: Run tests and TypeScript check**

Run: `pnpm test; if ($LASTEXITCODE -eq 0) { npx tsc --noEmit }`
Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add lib/mediaUpload.ts lib/__tests__/mediaUpload.test.ts app/api/chat/upload/route.ts app/chat/page.tsx
git commit -m "feat(chat): add direct image and PDF upload to Supabase Storage with validation tests"
```

---

### Task 4: Persistencia en PostgreSQL de Notas, Asignaciones y Respuestas Rápidas

**Files:**
- Create: `app/api/contacts/notes/route.ts`
- Create: `app/api/conversations/assign/route.ts`
- Create: `app/api/quick-replies/route.ts`
- Modify: `app/chat/page.tsx`
- Modify: `app/equipo/page.tsx`

**Interfaces:**
- Consumes: `getTenantContext()` from `lib/tenant.ts`, tables `contact_notes`, `tenant_quick_replies`, and `conversations.assigned_user_id` from Task 1.
- Produces:
  - `GET /api/contacts/notes` → `{ success: true, notes: Record<string, string> }`
  - `PUT /api/contacts/notes` (`{ contactId, content }`) → `{ success: true }`
  - `PATCH /api/conversations/assign` (`{ conversationId, assignedUserId: string | null }`) → `{ success: true, assignedUserId: string | null }` (verifies `assignedUserId` belongs to `tenant.tenantId` in `organization_members`!)
  - `GET /api/quick-replies` → `{ success: true, replies: QuickReply[] }`
  - `POST /api/quick-replies` (`{ shortcut, title, category, text }`) → `{ success: true, reply: QuickReply }`
  - `DELETE /api/quick-replies?id=...` → `{ success: true }`

- [ ] **Step 1: Implement `app/api/contacts/notes/route.ts`, `app/api/conversations/assign/route.ts`, and `app/api/quick-replies/route.ts`**

Validate every request with `getTenantContext(request)`, enforce `tenant_id = tenant.tenantId`, verify target `assignedUserId` membership before updating `conversations.assigned_user_id`, and allow empty note strings to clear/upsert cleanly.

- [ ] **Step 2: Wire `app/chat/page.tsx` and `app/equipo/page.tsx` to PostgreSQL endpoints (with graceful fallback before SQL migration)**

- `app/chat/page.tsx`: load notes from `GET /api/contacts/notes`, quick replies from `GET /api/quick-replies`, and real team members from `GET /api/team/members`; save notes via `PUT /api/contacts/notes` and chat assignments via `PATCH /api/conversations/assign`.
- `app/equipo/page.tsx`: use real `orgMembers` and `conversations.assigned_user_id` via `PATCH /api/conversations/assign` for multi-device team distribution.

- [ ] **Step 3: Run tests and TypeScript check**

Run: `pnpm test; if ($LASTEXITCODE -eq 0) { npx tsc --noEmit }`
Expected: PASS.

- [ ] **Step 4: Commit**

```powershell
git add app/api/contacts/notes/route.ts app/api/conversations/assign/route.ts app/api/quick-replies/route.ts app/chat/page.tsx app/equipo/page.tsx
git commit -m "feat(team): persist advisor notes, chat assignments, and quick replies in PostgreSQL per tenant"
```

---

### Task 5: Verificación Final y Despliegue

**Files:**
- Verify all modified files across Tasks 1–4.

- [ ] **Step 1: Run full test suite and TypeScript + production build**

Run: `pnpm test; if ($LASTEXITCODE -eq 0) { npx tsc --noEmit }; if ($LASTEXITCODE -eq 0) { pnpm run build }`
Expected: All Vitest tests PASS, `tsc --noEmit` exits 0, `next build` exits 0.

- [ ] **Step 2: Push to `origin/main` and provide SQL migration instructions**

Run: `git push origin main`
Present the link to `supabase/migrations/20261211_07_team_persistence_and_saas_plans.sql` for the user to run once in Supabase SQL Editor.
