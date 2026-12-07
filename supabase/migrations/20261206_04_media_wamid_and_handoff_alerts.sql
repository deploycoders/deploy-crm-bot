-- ==============================================================================
-- MIGRACIÓN 20261206_04: Deduplicación persistente (wamid), Media URLs y Storage
-- ==============================================================================

-- 1. Columnas para media y deduplicación persistente de mensajes de Meta (wamid)
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS external_message_id text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS media_url text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS media_type text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_tenant_external_id
  ON public.messages(tenant_id, external_message_id)
  WHERE external_message_id IS NOT NULL;

-- 2. Bucket público de Supabase Storage para fotos y audios entrantes de WhatsApp
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'whatsapp-media',
  'whatsapp-media',
  true,
  15728640, -- 15 MB
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'audio/ogg',
    'audio/mpeg',
    'audio/mp4',
    'audio/aac',
    'audio/wav',
    'audio/opus',
    'application/pdf'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Política de lectura pública para que el CRM y WhatsApp puedan visualizar los archivos
DROP POLICY IF EXISTS "Lectura publica whatsapp-media" ON storage.objects;
CREATE POLICY "Lectura publica whatsapp-media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'whatsapp-media');
