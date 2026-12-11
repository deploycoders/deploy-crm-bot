# Diseño: Enfoque C — Operación Multi-Dispositivo, Subida de Archivos, Capa SaaS y TDD

**Fecha:** 2026-12-11  
**Proyecto:** Wappy (CRM Multi-Tenant WhatsApp + IA)

## 1. Intención y Por Qué
Permitir que los primeros clientes reales (clínicas, tiendas y agencias) operen Wappy en equipo sin pérdida de datos entre dispositivos, envíen archivos reales desde su equipo en el chat y puedan ser gestionados comercialmente por plan/vencimiento, respaldado por pruebas automatizadas con Vitest para evitar regresiones.

## 2. Objetivos, No-Objetivos y Anti-Objetivos
- **Objetivos:**
  1. Migrar notas del asesor, asignación de conversaciones a miembros reales y respuestas rápidas desde `localStorage` hacia PostgreSQL con aislamiento RLS estricto por `tenant_id`.
  2. Permitir subida directa de imágenes y documentos PDF desde computadora/móvil en `/chat` hacia Supabase Storage (`whatsapp-media`) con envío inmediato por WhatsApp.
  3. Incorporar gestión comercial SaaS en `/admin/tenants`: plan (`starter` / `pro` / `enterprise`), fecha de vencimiento (`subscription_ends_at`), cuota mensual de mensajes IA (`monthly_ai_limit` + `monthly_ai_used`), alerta visual próxima a vencer y bloqueo suave al exceder cuota.
  4. Mantener cobertura TDD con Vitest sobre las reglas críticas (resolución de remitentes WhatsApp/BSUID, verificación de límites de plan/cuota y aislamiento multi-tenant).
- **No-Objetivos (fuera de esta iteración):**
  - Pasarela de pagos automática con Stripe/MercadoPago (el cobro inicial sigue siendo manual con actualización en `/admin/tenants`).
  - Refactorización completa de `app/chat/page.tsx` en 15 subcomponentes o migración del webhook a colas externas.
- **Anti-Objetivos (qué sería un fallo):**
  - Mezclar notas, respuestas rápidas o archivos entre tenants distintos.
  - Bloquear la bandeja humana si un cliente agota su cuota mensual de IA (solo debe pausar respuestas automáticas de IA, nunca impedir que asesores humanos respondan).

## 3. Restricciones
- Next.js 15 App Router + Supabase (PostgreSQL + RLS + Storage) + Vercel Serverless.
- Todas las tablas nuevas deben incluir `tenant_id uuid not null references public.tenants(id) on delete cascade` y políticas RLS basadas en `public.is_tenant_member(tenant_id)`.
- Sin romper compatibilidad con los tenants existentes (`Organización Principal` y `Jesus Business`).

## 4. Enfoques Considerados
- **Enfoque A (Solo producto operativo):** rápido, pero deja el proyecto sin pruebas automatizadas.
- **Enfoque B (Solo arquitectura/tests):** mejora la calidad interna, pero mantiene las fricciones de `localStorage` y URL manual en multimedia.
- **Enfoque C (Híbrido — Seleccionado):** entrega los 3 bloques operativos de alto valor para clientes reales junto con pruebas automatizadas Vitest en las piezas críticas.

## 5. Decisiones de Arquitectura y Datos
1. **Migración SQL `20261211_07_team_persistence_and_saas_plans.sql`:**
   - `conversations`: agregar `assigned_user_id uuid references auth.users(id) on delete set null`.
   - `contact_notes`: `(id, tenant_id, contact_id, content, updated_by, updated_at)` con clave única `(tenant_id, contact_id)`.
   - `tenant_quick_replies`: `(id, tenant_id, shortcut, title, category, text, created_at, updated_at)`.
   - `tenants`: agregar `plan_tier text default 'starter'`, `subscription_ends_at timestamptz`, `monthly_ai_limit int default 1500`, `monthly_ai_used int default 0`, `ai_quota_reset_at timestamptz`.
2. **Endpoints nuevos / actualizados:**
   - `GET/PUT /api/contacts/notes`: leer/guardar notas por contacto (validado con `getTenantContext`).
   - `PATCH /api/conversations/assign`: asignar/desasignar `assigned_user_id` validando que el usuario pertenezca al mismo tenant.
   - `GET/POST/DELETE /api/quick-replies`: CRUD de respuestas rápidas del tenant.
   - `POST /api/chat/upload`: recibe `FormData` (imagen/PDF <= 10 MB), valida MIME, sube a `whatsapp-media/{tenantId}/...` y retorna `{ url, filename, mediaType }`.
   - `PATCH /api/admin/tenants`: permite actualizar `planTier`, `subscriptionEndsAt` y `monthlyAiLimit` desde `/admin/tenants`.
   - `app/api/whatsapp/webhook/route.ts`: verifica cuota IA del tenant antes de invocar Gemini y suma `monthly_ai_used` en cada respuesta automática.
3. **Suite de pruebas (Vitest):**
   - `lib/__tests__/whatsappSender.test.ts` (ya activo: 7 tests).
   - `lib/__tests__/planQuota.test.ts`: pruebas de límites de plan, vencimiento y reset mensual.
   - `lib/__tests__/mediaUpload.test.ts`: validación de tipos MIME, tamaños y sanitización de nombres de archivo.

## 6. Pendiente para el Plan de Implementación
- Al aprobar este diseño, invocar `superpowers:writing-plans` para desglosar cada tarea con archivos exactos, tests TDD y pasos de verificación.
