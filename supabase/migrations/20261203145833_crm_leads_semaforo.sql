-- Dashboard classification (3/12/2026, requested): each lead can be marked green, yellow and/or red
-- from its row in the CRM Dashboard; multiselect since 4/12/2026 (requested, before this migration
-- was ever applied), so it is a text[]. It belongs to the team, so it lives in the database and every
-- SUPERADMIN sees the same marks. null = not marked. The front works without this migration (it
-- reads `*`; without the column nothing is marked) and marking answers FALTA_MIGRACION.
-- Writing follows the existing crm_leads RLS (write on the lead's portfolio); the Dashboard itself
-- is SUPERADMIN-only in the front.
alter table public.crm_leads add column if not exists semaforo text[];

alter table public.crm_leads drop constraint if exists crm_leads_semaforo_check;
alter table public.crm_leads add constraint crm_leads_semaforo_check
  check (semaforo is null or semaforo <@ array['verde', 'amarillo', 'rojo']::text[]);
