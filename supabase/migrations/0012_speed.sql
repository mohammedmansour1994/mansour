-- Speed only: who may see what does not change.
-- 1) One call returns the totals of many months, instead of one call per month.
-- 2) Read rules ask "who is this user" once per query instead of once per row.

create or replace function public.gl_monthly_totals(p_company uuid, p_from date, p_to date)
returns table (month text, account_id uuid, debit numeric, credit numeric)
language sql stable set search_path = public as $$
  select to_char(e.entry_date, 'YYYY-MM'), l.account_id, sum(l.debit), sum(l.credit)
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  where e.status in ('posted','reversed') and e.source <> 'closing'
    and (p_company is null or e.company_id = p_company)
    and e.entry_date between p_from and p_to
  group by 1, 2
$$;
revoke all on function public.gl_monthly_totals(uuid, date, date) from public, anon;
grant execute on function public.gl_monthly_totals(uuid, date, date) to authenticated, service_role;

-- The signed-in user's assigned companies (the general manager sees all, checked separately as before).
create or replace function public.my_company_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select company_id from public.user_companies where user_id = auth.uid()
$$;
revoke all on function public.my_company_ids() from public, anon;
grant execute on function public.my_company_ids() to authenticated, service_role;

alter policy companies_select on public.companies
  using ((select public.app_role() = 'gm') or id in (select public.my_company_ids()));
alter policy companies_write on public.companies
  using ((select public.can('admin','edit'))) with check ((select public.can('admin','edit')));
alter policy employees_select on public.employees
  using ((select public.can('hr','view'))
     and ((select public.app_role() = 'gm') or company_id in (select public.my_company_ids()))
     and ((select not public.is_supervisor()) or public.supervises(id)));
alter policy vehicles_select on public.vehicles
  using ((select public.can('fleet','view'))
     and ((select public.app_role() = 'gm') or company_id in (select public.my_company_ids()))
     and ((select not public.is_supervisor()) or (current_driver_id is not null and public.supervises(current_driver_id))));
alter policy groups_select on public.driver_groups
  using ((select public.can('operations','view'))
     and ((select public.app_role() = 'gm') or company_id in (select public.my_company_ids()))
     and ((select not public.is_supervisor()) or supervisor_id = (select public.my_employee_id())));
alter policy driver_daily_select on public.driver_daily
  using ((select public.can('operations','view'))
     and ((select public.app_role() = 'gm') or company_id in (select public.my_company_ids()))
     and ((select not public.is_supervisor()) or public.supervises(employee_id)));
alter policy je_select on public.journal_entries
  using ((select public.can('finance','view'))
     and ((select public.app_role() = 'gm') or company_id in (select public.my_company_ids())));
alter policy jl_write on public.journal_lines
  using ((select public.can('finance','create')) and exists (select 1 from public.journal_entries e where e.id = entry_id))
  with check ((select public.can('finance','create')) and exists (select 1 from public.journal_entries e where e.id = entry_id));
alter policy pr_select on public.payment_requests
  using (((select public.app_role() = 'gm') or company_id in (select public.my_company_ids()))
     and (requested_by = (select auth.uid()) or (select public.has_cap('pr.view_all') or public.has_cap('pr.review')
          or public.has_cap('pr.approve') or public.has_cap('voucher.issue'))));
alter policy gla_select on public.gl_accounts using ((select auth.uid()) is not null);
alter policy gla_write on public.gl_accounts
  using ((select public.can('finance','edit'))) with check ((select public.can('finance','edit')));
alter policy parties_select on public.parties
  using ((select public.can('finance','view') or public.has_cap('pr.create')));
alter policy rcap_select on public.role_capabilities using ((select auth.uid()) is not null);
alter policy rcap_write on public.role_capabilities
  using ((select public.has_cap('users.manage'))) with check ((select public.has_cap('users.manage')));
alter policy role_permissions_select on public.role_permissions using ((select auth.uid()) is not null);
alter policy role_permissions_admin on public.role_permissions
  using ((select public.can('admin','edit'))) with check ((select public.can('admin','edit')));

notify pgrst, 'reload schema';
