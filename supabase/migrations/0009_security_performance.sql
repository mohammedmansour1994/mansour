-- =====================================================================
-- 0009 · Security & performance hardening (Supabase advisor findings)
--   1. SECURITY DEFINER helpers were executable by anyone (incl. signed-out
--      "anon" callers through /rest/v1/rpc). Only public_branding() needs to
--      be public (login page). Trigger/internal functions are not callable at all.
--   2. touch_updated_at(): pin search_path.
--   3. RLS policies: wrap auth.uid() in (select ...) so it runs once per query.
--   4. Drop a duplicate index; index every foreign key that has no index.
--   Safe to run more than once.
-- =====================================================================

-- 1 ─ function privileges ---------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname,
           pg_get_function_result(p.oid) as ret
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
  loop
    if f.proname = 'public_branding' then
      continue;                                   -- login page (signed-out)
    end if;
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.ret in ('trigger','event_trigger')
       or f.proname in ('next_doc_no','notify_cap','notify_user','pr_log',
                        'v_post_entry','je_reverse_internal') then
      execute format('revoke execute on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- 2 ─ search_path ------------------------------------------------------------
alter function public.touch_updated_at() set search_path = public;

-- 3 ─ RLS: evaluate auth.uid() once per statement ---------------------------
alter policy ar_select on public.approval_rules using ((select auth.uid()) is not null);
alter policy cap_select on public.capabilities using ((select auth.uid()) is not null);
alter policy fs_select on public.finance_settings using ((select auth.uid()) is not null);
alter policy gla_select on public.gl_accounts using ((select auth.uid()) is not null);
alter policy rcap_select on public.role_capabilities using ((select auth.uid()) is not null);
alter policy role_permissions_select on public.role_permissions using ((select auth.uid()) is not null);
alter policy cc_select on public.cost_centers
  using ((select auth.uid()) is not null and (company_id is null or public.has_company(company_id)));
alter policy notif_select on public.notifications using (user_id = (select auth.uid()));
alter policy notif_update on public.notifications
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy pr_delete on public.payment_requests using (requested_by = (select auth.uid()));
alter policy pr_update on public.payment_requests
  using (requested_by = (select auth.uid()))
  with check (requested_by = (select auth.uid()) and public.has_company(company_id));
alter policy pr_select on public.payment_requests
  using (public.has_company(company_id) and (requested_by = (select auth.uid())
         or public.has_cap('pr.view_all') or public.has_cap('pr.review')
         or public.has_cap('pr.approve') or public.has_cap('voucher.issue')));
alter policy profiles_select on public.profiles
  using (id = (select auth.uid()) or public.can('admin','view'));
alter policy user_companies_select on public.user_companies
  using (user_id = (select auth.uid()) or public.can('admin','view'));
alter policy ucap_select on public.user_capabilities
  using (user_id = (select auth.uid()) or public.has_cap('users.manage'));
alter policy att_insert on public.attachments
  with check (public.has_company(company_id) and public.att_can_add(entity_type, entity_id)
              and uploaded_by = (select auth.uid()));
alter policy att_delete on public.attachments
  using (entity_type = 'payment_request' and uploaded_by = (select auth.uid())
         and exists (select 1 from public.payment_requests r
                     where r.id = attachments.entity_id and r.status in ('draft','returned')));
alter policy v_select on public.vouchers
  using (public.has_company(company_id) and (public.can('finance','view')
         or public.has_cap('voucher.issue')
         or exists (select 1 from public.payment_requests r
                    where r.id = vouchers.request_id and r.requested_by = (select auth.uid()))));

-- 4 ─ indexes ----------------------------------------------------------------
drop index if exists public.journal_lines_employee_id_idx1;

do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname,
           string_agg(quote_ident(a.attname), ', ' order by k.ord) as cols
    from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace and n.nspname = 'public'
    cross join lateral unnest(c.conkey) with ordinality k(attnum, ord)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
    where c.contype = 'f'
      and not exists (
        select 1 from pg_index i
        where i.indrelid = c.conrelid
          and array_to_string((i.indkey::int2[])[0:array_length(c.conkey,1)-1], ',')
              = array_to_string(c.conkey, ','))
    group by c.conrelid, c.conname
  loop
    execute format('create index if not exists %I on %s (%s)',
                   left(r.conname, 59) || '_idx', r.tbl, r.cols);
  end loop;
end $$;
