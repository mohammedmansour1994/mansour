-- =====================================================================
-- 0006 · Daily operations log per driver
--   One row per driver, day and platform: orders, hours, supervisor in charge,
--   cash collected from customers. Plus the company's revenue per order for each
--   platform, used to estimate the month's revenue and the driver's salary.
--   Safe to run more than once.
-- =====================================================================

create table if not exists public.driver_daily (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies(id),
  employee_id     uuid not null references public.employees(id) on delete cascade,
  work_date       date not null,
  platform        text not null default 'talabat' check (platform in ('talabat','keeta','other')),
  orders          int  not null default 0 check (orders >= 0 and orders <= 1000),
  hours           numeric(5,2) not null default 0 check (hours >= 0 and hours <= 24),
  supervisor_id   uuid references public.employees(id) on delete set null,
  cash_collected  numeric(12,3) not null default 0 check (cash_collected >= 0),
  notes           text,
  created_by      uuid references public.profiles(id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (employee_id, work_date, platform)
);
create index if not exists driver_daily_company_date on public.driver_daily (company_id, work_date);
create index if not exists driver_daily_employee_date on public.driver_daily (employee_id, work_date);

create table if not exists public.platform_rates (
  company_id         uuid not null references public.companies(id) on delete cascade,
  platform           text not null check (platform in ('talabat','keeta','other')),
  revenue_per_order  numeric(10,3) not null default 0 check (revenue_per_order >= 0),
  working_days       int not null default 26 check (working_days between 1 and 31),
  primary key (company_id, platform)
);

-- keep updated_at fresh
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists driver_daily_touch on public.driver_daily;
create trigger driver_daily_touch before update on public.driver_daily
  for each row execute function public.touch_updated_at();

alter table public.driver_daily   enable row level security;
alter table public.platform_rates enable row level security;

-- Supervisors see and enter the days of their own drivers only.
drop policy if exists driver_daily_select on public.driver_daily;
create policy driver_daily_select on public.driver_daily for select
  using (public.can('operations','view') and public.has_company(company_id)
         and (not public.is_supervisor() or public.supervises(employee_id)));
drop policy if exists driver_daily_insert on public.driver_daily;
create policy driver_daily_insert on public.driver_daily for insert
  with check (public.can('operations','create') and public.has_company(company_id)
              and (not public.is_supervisor() or public.supervises(employee_id))
              and exists (select 1 from public.employees e where e.id = employee_id and e.company_id = driver_daily.company_id));
drop policy if exists driver_daily_update on public.driver_daily;
create policy driver_daily_update on public.driver_daily for update
  using (public.can('operations','edit') and public.has_company(company_id)
         and (not public.is_supervisor() or public.supervises(employee_id)))
  with check (public.has_company(company_id)
              and (not public.is_supervisor() or public.supervises(employee_id))
              and exists (select 1 from public.employees e where e.id = employee_id and e.company_id = driver_daily.company_id));
drop policy if exists driver_daily_delete on public.driver_daily;
create policy driver_daily_delete on public.driver_daily for delete
  using (public.can('operations','delete') and not public.is_supervisor() and public.has_company(company_id));

drop policy if exists platform_rates_select on public.platform_rates;
create policy platform_rates_select on public.platform_rates for select
  using (public.can('operations','view') and public.has_company(company_id));
drop policy if exists platform_rates_write on public.platform_rates;
create policy platform_rates_write on public.platform_rates for all
  using (public.can('operations','edit') and not public.is_supervisor() and public.has_company(company_id))
  with check (public.can('operations','edit') and not public.is_supervisor() and public.has_company(company_id));

grant select, insert, update, delete on public.driver_daily, public.platform_rates to authenticated;
