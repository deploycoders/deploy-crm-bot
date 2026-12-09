-- ==============================================================================
-- MIGRACIÓN 20261208_06: Aislamiento Multi-Tenant Estricto (RLS + SuperAdmin + Audit Log)
-- ==============================================================================
-- Ejecuta este script en el SQL Editor de Supabase para eliminar cualquier
-- política permisiva antigua (USING true / acceso anon) en contacts, conversations
-- y messages, garantizando aislamiento total a nivel de base de datos entre empresas.

-- 1. Crear tabla audit_log si aún no existe
CREATE TABLE IF NOT EXISTS public.audit_log (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  action          text NOT NULL,
  user_id         uuid,
  user_name       text NOT NULL DEFAULT 'Usuario',
  conversation_id text,
  contact_id      text,
  metadata        jsonb DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS audit_log_tenant_created_idx
  ON public.audit_log (tenant_id, created_at DESC);

-- 2. Funciones de autorización con soporte SuperAdmin y bloqueo automático de tenants suspendidos
CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    lower(auth.jwt() ->> 'email') = 'admin@salesbot.crm'
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin',
    false
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_superadmin() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_tenant_member(target_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_superadmin()
  OR EXISTS (
    SELECT 1
    FROM public.organization_members m
    JOIN public.tenants t ON t.id = m.tenant_id
    WHERE m.tenant_id = target_tenant_id
      AND m.user_id = auth.uid()
      AND m.is_active = true
      AND t.is_active = true
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_tenant_member(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_tenant_admin(target_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_superadmin()
  OR EXISTS (
    SELECT 1
    FROM public.organization_members m
    JOIN public.tenants t ON t.id = m.tenant_id
    WHERE m.tenant_id = target_tenant_id
      AND m.user_id = auth.uid()
      AND m.is_active = true
      AND t.is_active = true
      AND m.role IN ('owner', 'admin')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_tenant_admin(uuid) TO authenticated;

-- 3. Purgar TODAS las políticas antiguas (incluyendo políticas abiertas USING(true) pre-multitenant)
--    y revocar acceso anónimo (anon) en todas las tablas del CRM.
DO $$
DECLARE
  tbl text;
  pol record;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'tenants',
    'organization_members',
    'tenant_channels',
    'tenant_invitations',
    'tenant_bot_settings',
    'contacts',
    'conversations',
    'messages',
    'contact_tags',
    'tenant_catalog',
    'whatsapp_templates',
    'scheduled_followups',
    'tenant_calendar_settings',
    'tenant_appointments',
    'audit_log'
  ]
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', tbl);

      FOR pol IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = tbl
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
      END LOOP;
    END IF;
  END LOOP;
END $$;

-- 4. Instalar políticas estrictas por tabla (SÓLO usuarios autenticados de su propio tenant activo)

-- tenants
CREATE POLICY tenants_select_member ON public.tenants
  FOR SELECT TO authenticated
  USING (public.is_superadmin() OR EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.tenant_id = id AND m.user_id = auth.uid() AND m.is_active = true
  ));

-- organization_members
CREATE POLICY org_members_select ON public.organization_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_tenant_member(tenant_id));

CREATE POLICY org_members_manage_admin ON public.organization_members
  FOR ALL TO authenticated
  USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

-- tenant_channels
CREATE POLICY tenant_channels_select ON public.tenant_channels
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));

CREATE POLICY tenant_channels_manage_admin ON public.tenant_channels
  FOR ALL TO authenticated
  USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

-- tenant_invitations
DO $$
BEGIN
  IF to_regclass('public.tenant_invitations') IS NOT NULL THEN
    CREATE POLICY tenant_invitations_select ON public.tenant_invitations
      FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
    CREATE POLICY tenant_invitations_manage ON public.tenant_invitations
      FOR ALL TO authenticated
      USING (public.is_tenant_admin(tenant_id))
      WITH CHECK (public.is_tenant_admin(tenant_id));
  END IF;
END $$;

-- tenant_bot_settings
CREATE POLICY tenant_bot_settings_select ON public.tenant_bot_settings
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));

CREATE POLICY tenant_bot_settings_manage ON public.tenant_bot_settings
  FOR ALL TO authenticated
  USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

-- Tablas operativas del CRM aisladas por tenant_id
DO $$
DECLARE
  op_tbl text;
BEGIN
  FOREACH op_tbl IN ARRAY ARRAY[
    'contacts',
    'conversations',
    'messages',
    'contact_tags',
    'tenant_catalog',
    'whatsapp_templates',
    'scheduled_followups',
    'tenant_calendar_settings',
    'tenant_appointments',
    'audit_log'
  ]
  LOOP
    IF to_regclass('public.' || op_tbl) IS NOT NULL THEN
      EXECUTE format(
        'CREATE POLICY strict_tenant_isolation ON public.%I FOR ALL TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id))',
        op_tbl
      );
    END IF;
  END LOOP;
END $$;
