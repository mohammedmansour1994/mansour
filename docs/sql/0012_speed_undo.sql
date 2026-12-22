-- Undo of 0012_speed.sql: puts the previous read rules back.
alter policy companies_select on public.companies using (has_company(id));
alter policy companies_write on public.companies using (can('admin'::text, 'edit'::text)) with check (can('admin'::text, 'edit'::text));
alter policy driver_daily_select on public.driver_daily using ((can('operations'::text, 'view'::text) AND has_company(company_id) AND ((NOT is_supervisor()) OR supervises(employee_id))));
alter policy employees_select on public.employees using ((can('hr'::text, 'view'::text) AND has_company(company_id) AND ((NOT is_supervisor()) OR supervises(id))));
alter policy gla_select on public.gl_accounts using ((auth.uid() IS NOT NULL));
alter policy gla_write on public.gl_accounts using (can('finance'::text, 'edit'::text)) with check (can('finance'::text, 'edit'::text));
alter policy groups_select on public.driver_groups using ((can('operations'::text, 'view'::text) AND has_company(company_id) AND ((NOT is_supervisor()) OR (supervisor_id = my_employee_id()))));
alter policy je_select on public.journal_entries using ((can('finance'::text, 'view'::text) AND has_company(company_id)));
alter policy jl_write on public.journal_lines using ((can('finance'::text, 'create'::text) AND (EXISTS ( SELECT 1
   FROM journal_entries e
  WHERE (e.id = journal_lines.entry_id))))) with check ((can('finance'::text, 'create'::text) AND (EXISTS ( SELECT 1
   FROM journal_entries e
  WHERE (e.id = journal_lines.entry_id)))));
alter policy parties_select on public.parties using ((can('finance'::text, 'view'::text) OR has_cap('pr.create'::text)));
alter policy pr_select on public.payment_requests using ((has_company(company_id) AND ((requested_by = auth.uid()) OR has_cap('pr.view_all'::text) OR has_cap('pr.review'::text) OR has_cap('pr.approve'::text) OR has_cap('voucher.issue'::text))));
alter policy rcap_select on public.role_capabilities using ((auth.uid() IS NOT NULL));
alter policy rcap_write on public.role_capabilities using (has_cap('users.manage'::text)) with check (has_cap('users.manage'::text));
alter policy role_permissions_admin on public.role_permissions using (can('admin'::text, 'edit'::text)) with check (can('admin'::text, 'edit'::text));
alter policy role_permissions_select on public.role_permissions using ((auth.uid() IS NOT NULL));
alter policy vehicles_select on public.vehicles using ((can('fleet'::text, 'view'::text) AND has_company(company_id) AND ((NOT is_supervisor()) OR ((current_driver_id IS NOT NULL) AND supervises(current_driver_id)))));
