-- =====================================================================
-- 0018 · Pending dues of drivers and employees, month by month
--   What the monthly "pending dues" sheet (Talabat deductions) says a person still owes.
--   Each row is the BALANCE at the end of that month, not a new charge, so months are never added up.
--   The sheet's balance also contains the person's unpaid traffic fines, which are kept in 0017.
--   fines_included holds that part, for the months where it was worked out, so a statement can
--   count the fines once: total_due - fines_included = the rest. Safe to run more than once.
-- =====================================================================

create table if not exists public.driver_dues (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id),
  employee_id    uuid not null references public.employees(id) on delete cascade,
  month          date not null check (extract(day from month) = 1),
  total_due      numeric(12,3) not null check (total_due >= 0),
  fines_included numeric(12,3) check (fines_included >= 0 and fines_included <= total_due),
  signed_amount  numeric(12,3),  -- what the person signed for on the financial document
  remarks        text,
  source_file    text,
  source_row     int,
  created_by     uuid references public.profiles(id) default auth.uid(),
  created_at     timestamptz not null default now(),
  unique (employee_id, month)
);
create index if not exists driver_dues_company on public.driver_dues (company_id);

alter table public.driver_dues enable row level security;

-- Same rules as the traffic fines: supervisors only for their own drivers.
drop policy if exists driver_dues_select on public.driver_dues;
create policy driver_dues_select on public.driver_dues for select to authenticated
  using (public.can('hr','view') and public.has_company(company_id)
         and (not public.is_supervisor() or public.supervises(employee_id)));
drop policy if exists driver_dues_insert on public.driver_dues;
create policy driver_dues_insert on public.driver_dues for insert to authenticated
  with check (public.can('hr','create') and public.has_company(company_id)
              and exists (select 1 from public.employees e where e.id = employee_id and e.company_id = driver_dues.company_id));
drop policy if exists driver_dues_update on public.driver_dues;
create policy driver_dues_update on public.driver_dues for update to authenticated
  using (public.can('hr','edit') and public.has_company(company_id))
  with check (public.can('hr','edit') and public.has_company(company_id)
              and exists (select 1 from public.employees e where e.id = employee_id and e.company_id = driver_dues.company_id));
drop policy if exists driver_dues_delete on public.driver_dues;
create policy driver_dues_delete on public.driver_dues for delete to authenticated
  using (public.can('hr','delete') and public.has_company(company_id));

drop trigger if exists audit_driver_dues on public.driver_dues;
create trigger audit_driver_dues after insert or update or delete on public.driver_dues
  for each row execute function public.audit();

revoke all on public.driver_dues from anon;
grant select, insert, update, delete on public.driver_dues to authenticated;
