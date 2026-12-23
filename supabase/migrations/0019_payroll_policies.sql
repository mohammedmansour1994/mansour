-- =====================================================================
-- 0019 · Payroll policies and calculated monthly salaries
--   payroll_policies: how a driver's salary is worked out (one contract + vehicle + method + prices).
--   employees.pay_policy_id: the one policy a driver is paid by. pay_housing: the driver is charged company housing.
--   driver_month_pay: a driver's orders in one month, from which the screens calculate the salary for review.
--   Nothing here pays anyone, posts an entry or changes a salary already entered. Safe to run more than once.
-- =====================================================================

create table if not exists public.payroll_policies (
  id                    uuid primary key default gen_random_uuid(),
  company_id            uuid not null references public.companies(id),
  name                  text not null check (length(btrim(name)) between 1 and 120),
  contract_type         text,  -- as written in employees.contract_type; empty = any contract
  vehicle_type          text not null check (vehicle_type in ('car','motorbike')),
  -- per_order: price per order. target: a fixed amount plus a price per counted order, by tier.
  -- share: the driver keeps the invoice amount after the company's charges.
  method                text not null check (method in ('per_order','target','share')),
  client_order_rate     numeric(10,3) not null default 0 check (client_order_rate >= 0),   -- what the platform pays the company
  client_stacked_rate   numeric(10,3) not null default 0 check (client_stacked_rate >= 0),
  order_rate            numeric(10,3) not null default 0 check (order_rate >= 0),          -- per_order
  stacked_rate          numeric(10,3) not null default 0 check (stacked_rate >= 0),
  tiers                 jsonb not null default '[]' check (jsonb_typeof(tiers) = 'array'), -- target: [{from, fixed, rate}]
  stacked_weight        numeric(4,3) not null default 0.5 check (stacked_weight between 0 and 1),
  company_charge        numeric(10,3) not null default 0 check (company_charge >= 0),      -- share, per month
  vehicle_rent          numeric(10,3) not null default 0 check (vehicle_rent >= 0),
  per_order_charge      numeric(10,3) not null default 0 check (per_order_charge >= 0),
  residency_deduction   numeric(10,3) not null default 0 check (residency_deduction >= 0), -- every driver on the policy
  housing_deduction     numeric(10,3) not null default 0 check (housing_deduction >= 0),   -- only drivers with pay_housing
  notes                 text,
  created_by            uuid references public.profiles(id) default auth.uid(),
  created_at            timestamptz not null default now(),
  unique (company_id, name)
);

-- No "on delete": a policy that is still used cannot be deleted.
alter table public.employees add column if not exists pay_policy_id uuid references public.payroll_policies(id);
alter table public.employees add column if not exists pay_housing boolean not null default false;
create index if not exists employees_pay_policy on public.employees (pay_policy_id) where pay_policy_id is not null;

create table if not exists public.driver_month_pay (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id),
  employee_id    uuid not null references public.employees(id) on delete cascade,
  month          date not null check (extract(day from month) = 1),
  policy_id      uuid references public.payroll_policies(id),  -- empty: that month's rule is not known, nothing is calculated
  method_label   text,                                         -- the payment method as written in the source file
  orders         int not null check (orders >= 0),
  stacked_orders int check (stacked_orders between 0 and orders),
  revenue        numeric(12,3),                                -- platform invoice amount for the driver
  housing        boolean not null default false,
  file_income    numeric(12,3),                                -- the driver income stated in the source file, to compare with
  rider_id       text,
  source_file    text,
  created_by     uuid references public.profiles(id) default auth.uid(),
  created_at     timestamptz not null default now(),
  unique (employee_id, month)
);
create index if not exists driver_month_pay_company on public.driver_month_pay (company_id, month);
create index if not exists driver_month_pay_policy on public.driver_month_pay (policy_id);

alter table public.payroll_policies enable row level security;
alter table public.driver_month_pay enable row level security;

drop policy if exists payroll_policies_select on public.payroll_policies;
create policy payroll_policies_select on public.payroll_policies for select to authenticated
  using (public.can('hr','view') and public.has_company(company_id));
drop policy if exists payroll_policies_insert on public.payroll_policies;
create policy payroll_policies_insert on public.payroll_policies for insert to authenticated
  with check (public.can('hr','create') and not public.is_supervisor() and public.has_company(company_id));
drop policy if exists payroll_policies_update on public.payroll_policies;
create policy payroll_policies_update on public.payroll_policies for update to authenticated
  using (public.can('hr','edit') and not public.is_supervisor() and public.has_company(company_id))
  with check (public.can('hr','edit') and not public.is_supervisor() and public.has_company(company_id));
drop policy if exists payroll_policies_delete on public.payroll_policies;
create policy payroll_policies_delete on public.payroll_policies for delete to authenticated
  using (public.can('hr','delete') and not public.is_supervisor() and public.has_company(company_id));

-- Same rules as the traffic fines and dues: supervisors see only their own drivers.
drop policy if exists driver_month_pay_select on public.driver_month_pay;
create policy driver_month_pay_select on public.driver_month_pay for select to authenticated
  using (public.can('hr','view') and public.has_company(company_id)
         and (not public.is_supervisor() or public.supervises(employee_id)));
drop policy if exists driver_month_pay_insert on public.driver_month_pay;
create policy driver_month_pay_insert on public.driver_month_pay for insert to authenticated
  with check (public.can('hr','create') and not public.is_supervisor() and public.has_company(company_id)
              and exists (select 1 from public.employees e where e.id = employee_id and e.company_id = driver_month_pay.company_id));
drop policy if exists driver_month_pay_update on public.driver_month_pay;
create policy driver_month_pay_update on public.driver_month_pay for update to authenticated
  using (public.can('hr','edit') and not public.is_supervisor() and public.has_company(company_id))
  with check (public.can('hr','edit') and not public.is_supervisor() and public.has_company(company_id)
              and exists (select 1 from public.employees e where e.id = employee_id and e.company_id = driver_month_pay.company_id));
drop policy if exists driver_month_pay_delete on public.driver_month_pay;
create policy driver_month_pay_delete on public.driver_month_pay for delete to authenticated
  using (public.can('hr','delete') and not public.is_supervisor() and public.has_company(company_id));

drop trigger if exists audit_payroll_policies on public.payroll_policies;
create trigger audit_payroll_policies after insert or update or delete on public.payroll_policies
  for each row execute function public.audit();
drop trigger if exists audit_driver_month_pay on public.driver_month_pay;
create trigger audit_driver_month_pay after insert or update or delete on public.driver_month_pay
  for each row execute function public.audit();

revoke all on public.payroll_policies, public.driver_month_pay from anon;
grant select, insert, update, delete on public.payroll_policies, public.driver_month_pay to authenticated;
