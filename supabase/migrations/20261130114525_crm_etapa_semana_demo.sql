-- The trial is now a demo week, not a free month (30/11/2026, requested).
-- The stage is locked (allow_rename = false since 20261027131725_crm_funnel_stages_bloqueadas),
-- so it is renamed here rather than from the funnel settings. Same id: leads, history and the
-- "starts_onboarding" flag stay untouched.

update public.crm_funnel_stages
   set label = 'Semana demo'
 where id = 'b5bf5701-367a-4a85-bd43-a70ba0e44a11'
   and label = 'En prueba mes gratis';
