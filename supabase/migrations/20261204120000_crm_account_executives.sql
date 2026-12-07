-- Account Executives (4/12/2026, requested).
--
-- An SDR makes the calls; her Account Executive (AE) runs the demos. When one of the SDR's leads
-- reaches a stage marked «La ve el Account Executive» (`crm_funnel_stages.visible_para_ae`:
-- «Demo agendada» and the later live stages, Descartado excluded), every AE of that SDR can see
-- AND edit that lead (and what hangs from it: tasks, comments, meetings, client, history, emails,
-- notices). The lead stays in the SDR's portfolio: `assigned_to` does not change, the SDR keeps
-- seeing and working it and keeps her metrics.
--
-- Being an AE is a relationship, not a role: `users.rol` stays SUPERADMIN/SDR. Many-to-many: an SDR
-- can have several AEs, an AE can cover several SDRs, and a user can be both (SDR of her own leads
-- and AE of someone else's). Only a SUPERADMIN configures it (/equipo).
--
-- The AE gets nothing else: not the SDR's leads in earlier stages, not the catalog, not
-- crm_data_access. `solo_para` (test leads, restrictive) keeps winning. The rule depends on the
-- CURRENT stage: moved back to an earlier stage, the lead disappears for the AE; moved forward
-- again, it comes back.
--
-- This extends crm_puede_lead(), crm_puede_cliente(), the once-per-query readers
-- (crm_leads_que_leo(), crm_clientes_que_leo()) and the crm_leads select/update policies. If
-- crm_puede() changes, these change too. The MCP views (mcp_*, mcp_carteras_visibles()) are NOT
-- changed: the connector does not reflect AE access yet.
--
-- The front works without this migration (reads tolerate the missing table/column; writes answer
-- FALTA_MIGRACION). Apply with `supabase db push`.

-- ─── who covers whom ───────────────────────────────────────────────────────
create table if not exists public.crm_account_executives (
  sdr_id     uuid not null references public.users(id) on delete cascade,
  ae_id      uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (sdr_id, ae_id),
  constraint crm_account_executives_no_self check (sdr_id <> ae_id)
);

comment on table public.crm_account_executives is
  'Account Executive (ae_id) of each SDR (sdr_id). The AE sees and edits the SDR''s leads in stages with visible_para_ae. Only a SUPERADMIN writes it.';

create index if not exists crm_account_executives_ae_idx on public.crm_account_executives (ae_id);

alter table public.crm_account_executives enable row level security;

-- Every active user reads it (the front needs it to know who is an AE); only a SUPERADMIN writes.
-- No update: a pair is inserted or deleted.
drop policy if exists crm_account_executives_leer on public.crm_account_executives;
create policy crm_account_executives_leer on public.crm_account_executives for select to authenticated
  using ((select public.es_usuario()));
drop policy if exists crm_account_executives_insertar on public.crm_account_executives;
create policy crm_account_executives_insertar on public.crm_account_executives for insert to authenticated
  with check ((select public.crm_es_superadmin()));
drop policy if exists crm_account_executives_borrar on public.crm_account_executives;
create policy crm_account_executives_borrar on public.crm_account_executives for delete to authenticated
  using ((select public.crm_es_superadmin()));

revoke all on public.crm_account_executives from public, anon, authenticated;
grant select, insert, delete on public.crm_account_executives to authenticated;

-- The new table is also closed to the connector token (restrictive RLS). It is the policy of
-- oauth_guard_apply(), but ONLY on this table: calling oauth_guard_apply() redoes all of them and,
-- with `users` locked by the foreign keys above, it deadlocked with live traffic on 19/11/2026
-- (see 20261119181855_crm_call_gaps). `select public.oauth_guard_missing_tables();` must stay empty.
drop policy if exists oauth_clients_no_access on public.crm_account_executives;
create policy oauth_clients_no_access on public.crm_account_executives as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'client_id') is null)
  with check ((select auth.jwt() ->> 'client_id') is null);

-- ─── which stages the AE sees ──────────────────────────────────────────────
-- «La ve el Account Executive»: chosen by a SUPERADMIN in the funnel settings (the catalog RLS
-- already covers the column). Default false.
alter table public.crm_funnel_stages add column if not exists visible_para_ae boolean not null default false;

-- «Demo agendada» and every live stage after it, Descartado excluded. By label: the stage's
-- `value` is the generic 'CUSTOM', and the stage is locked (allow_rename = false since
-- 20261027131725_crm_funnel_stages_bloqueadas), so its label is stable. Fails loudly if it is
-- not there exactly once.
do $$
declare
  v_n        int;
  v_position int;
begin
  select count(*), min(position) into v_n, v_position
    from public.crm_funnel_stages
   where label = 'Demo agendada' and deleted_at is null;
  if v_n <> 1 then
    raise exception 'crm_account_executives: expected exactly one live stage labelled "Demo agendada", found %', v_n;
  end if;

  update public.crm_funnel_stages
     set visible_para_ae = true
   where deleted_at is null
     and value <> 'DISCARDED'
     and position >= v_position;
end $$;

-- ─── the permission functions ──────────────────────────────────────────────
-- Per row: the caller is AE of `p_owner` and `p_stage` is a live stage the AE sees.
create or replace function public.crm_ae_puede(p_owner uuid, p_stage uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.es_usuario() and coalesce(
    exists (select 1 from public.crm_account_executives e
             where e.ae_id = auth.uid() and e.sdr_id = p_owner)
    and exists (select 1 from public.crm_funnel_stages s
                 where s.id = p_stage and s.visible_para_ae and s.deleted_at is null),
    false);
$$;

-- Once per query (the read policies call them wrapped in `(select …)`, like crm_carteras_que_leo()).
-- The SDRs the caller covers as AE.
create or replace function public.crm_sdrs_que_cubro()
returns uuid[] language sql stable security definer set search_path to 'public' as $$
  select case when not public.es_usuario() then '{}'::uuid[]
    else array(select e.sdr_id from public.crm_account_executives e where e.ae_id = auth.uid())
  end;
$$;

-- The live stages the AE sees.
create or replace function public.crm_etapas_para_ae()
returns uuid[] language sql stable security definer set search_path to 'public' as $$
  select array(select s.id from public.crm_funnel_stages s where s.visible_para_ae and s.deleted_at is null);
$$;

-- crm_puede() through the lead's portfolio, plus the AE rule. A missing lead allows nothing.
create or replace function public.crm_puede_lead(p_lead_id uuid, p_nivel text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce(
    (select (public.crm_puede(l.assigned_to, p_nivel)
             or public.crm_ae_puede(l.assigned_to, l.funnel_stage_id))
            and (l.solo_para is null or l.solo_para = auth.uid())
       from public.crm_leads l where l.id = p_lead_id),
    false);
$$;

-- A client is visible if one of its active leads is (now also as AE).
create or replace function public.crm_puede_cliente(p_client_id uuid, p_nivel text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.crm_leads l
    where l.client_id = p_client_id and l.deleted_at is null
      and (l.solo_para is null or l.solo_para = auth.uid())
      and (public.crm_puede(l.assigned_to, p_nivel)
           or public.crm_ae_puede(l.assigned_to, l.funnel_stage_id)));
$$;

-- `crm_puede_lead(id, 'read')` for every lead at once (without looking at `deleted_at`, like that one).
create or replace function public.crm_leads_que_leo()
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select l.id from public.crm_leads l
  where (l.solo_para is null or l.solo_para = (select auth.uid()))
    and ((select public.crm_es_superadmin())
         or l.assigned_to = any((select public.crm_carteras_que_leo())::uuid[])
         or (l.assigned_to = any((select public.crm_sdrs_que_cubro())::uuid[])
             and l.funnel_stage_id = any((select public.crm_etapas_para_ae())::uuid[])));
$$;

-- `crm_puede_cliente(id, 'read')` for every client at once.
create or replace function public.crm_clientes_que_leo()
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select distinct l.client_id from public.crm_leads l
  where l.deleted_at is null
    and (l.solo_para is null or l.solo_para = (select auth.uid()))
    and ((select public.crm_es_superadmin())
         or l.assigned_to = any((select public.crm_carteras_que_leo())::uuid[])
         or (l.assigned_to = any((select public.crm_sdrs_que_cubro())::uuid[])
             and l.funnel_stage_id = any((select public.crm_etapas_para_ae())::uuid[])));
$$;

revoke execute on function public.crm_ae_puede(uuid, uuid) from public, anon;
revoke execute on function public.crm_sdrs_que_cubro() from public, anon;
revoke execute on function public.crm_etapas_para_ae() from public, anon;
grant execute on function public.crm_ae_puede(uuid, uuid) to authenticated;
grant execute on function public.crm_sdrs_que_cubro() to authenticated;
grant execute on function public.crm_etapas_para_ae() to authenticated;

-- ─── crm_leads policies ────────────────────────────────────────────────────
-- Read: the portfolios I read, plus the AE-visible leads of the SDRs I cover (once per query).
drop policy if exists crm_leads_leer on public.crm_leads;
create policy crm_leads_leer on public.crm_leads for select
  using ((select public.crm_es_superadmin())
         or assigned_to = any((select public.crm_carteras_que_leo())::uuid[])
         or (assigned_to = any((select public.crm_sdrs_que_cubro())::uuid[])
             and funnel_stage_id = any((select public.crm_etapas_para_ae())::uuid[])));

-- Update: the AE edits the lead while it is in an AE stage, before (using) and after (with check)
-- the change. She cannot move it out of the AE stages (nor discard it): the SDR or a SUPERADMIN
-- does that. Insert and delete stay as they were (no AE).
drop policy if exists crm_leads_editar on public.crm_leads;
create policy crm_leads_editar on public.crm_leads for update
  using (public.crm_puede(assigned_to, 'write') or public.crm_ae_puede(assigned_to, funnel_stage_id))
  with check (public.crm_puede(assigned_to, 'write') or public.crm_ae_puede(assigned_to, funnel_stage_id));

notify pgrst, 'reload schema';
