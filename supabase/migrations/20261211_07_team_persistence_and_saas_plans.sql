-- ==============================================================================
-- MIGRACIÓN 20261211_07: Persistencia Multi-Dispositivo (Notas, Asignaciones,
-- Respuestas Rápidas) y Gestión de Planes / Cuotas SaaS por Tenant
-- ==============================================================================

-- 1. Asignación real de conversaciones a miembros del equipo (auth.users)
ALTER TABLE IF EXISTS public.conversations
  ADD COLUMN IF NOT EXISTS assigned_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS conversations_tenant_assigned_idx
  ON public.conversations (tenant_id, assigned_user_id);

-- 2. Notas internas del asesor por contacto (persistentes entre PC y móvil)
CREATE TABLE IF NOT EXISTS public.contact_notes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id  uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  content     text NOT NULL DEFAULT '',
  updated_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (tenant_id, contact_id)
);

CREATE INDEX IF NOT EXISTS contact_notes_tenant_idx
  ON public.contact_notes (tenant_id);

-- 3. Respuestas rápidas (snippets) personalizables por organización
CREATE TABLE IF NOT EXISTS public.tenant_quick_replies (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shortcut    text NOT NULL,
  title       text NOT NULL,
  category    text NOT NULL DEFAULT 'general' CHECK (category IN ('ventas', 'soporte', 'general', 'pagos')),
  text        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at  timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS tenant_quick_replies_tenant_idx
  ON public.tenant_quick_replies (tenant_id);

-- 4. Planes SaaS, fecha de vencimiento y cuota mensual de respuestas IA por tenant
ALTER TABLE IF EXISTS public.tenants
  ADD COLUMN IF NOT EXISTS plan_tier text NOT NULL DEFAULT 'starter' CHECK (plan_tier IN ('starter', 'pro', 'enterprise')),
  ADD COLUMN IF NOT EXISTS subscription_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS monthly_ai_limit integer NOT NULL DEFAULT 1500 CHECK (monthly_ai_limit >= 0),
  ADD COLUMN IF NOT EXISTS monthly_ai_used integer NOT NULL DEFAULT 0 CHECK (monthly_ai_used >= 0),
  ADD COLUMN IF NOT EXISTS ai_quota_reset_at timestamptz NOT NULL DEFAULT (date_trunc('month', timezone('utc', now())) + interval '1 month');

-- 5. RLS estricto en las tablas nuevas (sin acceso anon)
ALTER TABLE public.contact_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.contact_notes FROM anon;
DROP POLICY IF EXISTS strict_tenant_isolation ON public.contact_notes;
CREATE POLICY strict_tenant_isolation ON public.contact_notes
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));

ALTER TABLE public.tenant_quick_replies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.tenant_quick_replies FROM anon;
DROP POLICY IF EXISTS strict_tenant_isolation ON public.tenant_quick_replies;
CREATE POLICY strict_tenant_isolation ON public.tenant_quick_replies
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));
