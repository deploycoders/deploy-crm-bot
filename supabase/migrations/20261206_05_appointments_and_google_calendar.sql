-- ==============================================================================
-- MIGRACIÓN 20261206_05: Agenda de Citas, Reuniones y Google Calendar por Tenant
-- ==============================================================================

-- 1. Configuración de Calendario, Horarios Laborales y Google Calendar por Tenant
CREATE TABLE IF NOT EXISTS public.tenant_calendar_settings (
  tenant_id              uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  is_enabled             boolean NOT NULL DEFAULT true,
  google_calendar_id     text,
  service_account_json   text,
  timezone               text NOT NULL DEFAULT 'America/Caracas',
  slot_duration_minutes  integer NOT NULL DEFAULT 45 CHECK (slot_duration_minutes BETWEEN 10 AND 480),
  buffer_minutes         integer NOT NULL DEFAULT 0 CHECK (buffer_minutes BETWEEN 0 AND 120),
  business_hours         jsonb NOT NULL DEFAULT '{
    "mon": { "enabled": true,  "start": "09:00", "end": "17:00" },
    "tue": { "enabled": true,  "start": "09:00", "end": "17:00" },
    "wed": { "enabled": true,  "start": "09:00", "end": "17:00" },
    "thu": { "enabled": true,  "start": "09:00", "end": "17:00" },
    "fri": { "enabled": true,  "start": "09:00", "end": "17:00" },
    "sat": { "enabled": true,  "start": "09:00", "end": "13:00" },
    "sun": { "enabled": false, "start": "09:00", "end": "13:00" }
  }'::jsonb,
  specialist_name        text DEFAULT 'Especialista',
  location_address       text,
  location_maps_url      text,
  create_meet_link       boolean NOT NULL DEFAULT false,
  daily_report_phone     text,
  daily_report_hour      integer NOT NULL DEFAULT 8 CHECK (daily_report_hour BETWEEN 0 AND 23),
  last_daily_report_date text,
  reminder_hours_before  integer NOT NULL DEFAULT 24 CHECK (reminder_hours_before BETWEEN 1 AND 72),
  reminder_template_name text NOT NULL DEFAULT 'recordatorio_cita',
  updated_at             timestamptz NOT NULL DEFAULT now()
);

-- 2. Tabla Espejo de Citas y Reuniones (sincronizada con Google Calendar)
CREATE TABLE IF NOT EXISTS public.tenant_appointments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id        uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  conversation_id   uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  patient_name      text NOT NULL,
  patient_phone     text NOT NULL,
  title             text NOT NULL,
  reason            text,
  start_at          timestamptz NOT NULL,
  end_at            timestamptz NOT NULL,
  timezone          text NOT NULL DEFAULT 'America/Caracas',
  status            text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'confirmed', 'rescheduled', 'cancelled', 'completed')),
  is_urgent         boolean NOT NULL DEFAULT false,
  google_event_id   text,
  google_event_link text,
  meet_link         text,
  reminder_sent_at  timestamptz,
  notes             text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tenant_appointments_tenant_time
  ON public.tenant_appointments(tenant_id, start_at);

CREATE INDEX IF NOT EXISTS idx_tenant_appointments_status_time
  ON public.tenant_appointments(status, start_at)
  WHERE status IN ('scheduled', 'confirmed', 'rescheduled');

CREATE INDEX IF NOT EXISTS idx_tenant_appointments_contact
  ON public.tenant_appointments(tenant_id, patient_phone, start_at);

-- 3. Habilitar Row Level Security (RLS)
ALTER TABLE public.tenant_calendar_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_appointments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Miembros ven configuracion calendario de su tenant" ON public.tenant_calendar_settings;
CREATE POLICY "Miembros ven configuracion calendario de su tenant" ON public.tenant_calendar_settings
  FOR ALL USING (
    tenant_id IN (
      SELECT tenant_id FROM public.organization_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

DROP POLICY IF EXISTS "Miembros ven citas de su tenant" ON public.tenant_appointments;
CREATE POLICY "Miembros ven citas de su tenant" ON public.tenant_appointments
  FOR ALL USING (
    tenant_id IN (
      SELECT tenant_id FROM public.organization_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

-- 4. Habilitar Realtime para actualizaciones instantáneas en /citas
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'tenant_appointments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tenant_appointments;
  END IF;
END $$;
