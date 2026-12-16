-- =====================================================================
-- 0007 · Cash handed over by drivers to the company
--   Each handover: driver, date, amount, who received it, and a photo of
--   the signed receipt (stored in the private "files" bucket under
--   <company_id>/cash/...). With the daily log (0006) this gives, per driver,
--   cash collected − cash handed over = cash still with the driver.
--   Safe to run more than once.
-- =====================================================================

create table if not exists public.cash_handovers (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id),
  employee_id    uuid not null references public.employees(id) on delete cascade,
  handover_date  date not null default current_date,
  amount         numeric(12,3) not null check (amount > 0 and amount < 1000000),
  received_by    text,
  reference      text,
  receipt_path   text,
  receipt_name   text,
  notes          text,
  created_by     uuid references public.profiles(id) default auth.uid(),
  created_at     timestamptz not null default now()
);
create index if not exists cash_handovers_company_date on public.cash_handovers (company_id, handover_date);
create index if not exists cash_handovers_employee on public.cash_handovers (employee_id, handover_date);

alter table public.cash_handovers enable row level security;

-- Same rules as the daily log: supervisors only for their own drivers.
drop policy if exists cash_handovers_select on public.cash_handovers;
create policy cash_handovers_select on public.cash_handovers for select
  using (public.can('operations','view') and public.has_company(company_id)
         and (not public.is_supervisor() or public.supervises(employee_id)));
drop policy if exists cash_handovers_insert on public.cash_handovers;
create policy cash_handovers_insert on public.cash_handovers for insert
  with check (public.can('operations','create') and public.has_company(company_id)
              and (not public.is_supervisor() or public.supervises(employee_id))
              and exists (select 1 from public.employees e where e.id = employee_id and e.company_id = cash_handovers.company_id));
drop policy if exists cash_handovers_delete on public.cash_handovers;
create policy cash_handovers_delete on public.cash_handovers for delete
  using (public.can('operations','delete') and not public.is_supervisor() and public.has_company(company_id));

grant select, insert, delete on public.cash_handovers to authenticated;
