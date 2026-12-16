-- =====================================================================
-- 0008 · Monthly salaries, leave, and expiry alerts by email
--   salary_months : one row per employee per month, with the bank transfer
--                   document and the deduction document (private "files" bucket).
--   leaves        : leave taken (annual leave reduces the balance).
--   employees.leave_opening_days : leave balance carried in from before the system.
--   alert_emails  : extra addresses that receive the daily expiry email.
--   Salary and leave are HR data: supervisors never see them.
--   Safe to run more than once.
-- =====================================================================

create table if not exists public.salary_months (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.companies(id),
  employee_id         uuid not null references public.employees(id) on delete cascade,
  month               date not null check (extract(day from month) = 1),
  basic               numeric(12,3) not null default 0 check (basic >= 0),
  allowances          numeric(12,3) not null default 0 check (allowances >= 0),
  commission          numeric(12,3) not null default 0 check (commission >= 0),
  overtime            numeric(12,3) not null default 0 check (overtime >= 0),
  deductions          numeric(12,3) not null default 0 check (deductions >= 0),
  deduction_reason    text,
  net                 numeric(12,3) generated always as (basic + allowances + commission + overtime - deductions) stored,
  paid_on             date,
  bank_doc_path       text,
  bank_doc_name       text,
  deduction_doc_path  text,
  deduction_doc_name  text,
  notes               text,
  created_by          uuid references public.profiles(id) default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (employee_id, month)
);
create index if not exists salary_months_company_month on public.salary_months (company_id, month);

create table if not exists public.leaves (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies(id),
  employee_id  uuid not null references public.employees(id) on delete cascade,
  leave_type   text not null default 'annual' check (leave_type in ('annual','sick','emergency','unpaid','other')),
  start_date   date not null,
  end_date     date not null,
  days         numeric(6,1) not null check (days > 0 and days <= 366),
  doc_path     text,
  doc_name     text,
  notes        text,
  created_by   uuid references public.profiles(id) default auth.uid(),
  created_at   timestamptz not null default now(),
  check (end_date >= start_date)
);
create index if not exists leaves_employee on public.leaves (employee_id, start_date);

alter table public.employees add column if not exists leave_opening_days numeric(6,1) not null default 0;

create table if not exists public.alert_emails (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at  timestamptz not null default now()
);

drop trigger if exists salary_months_touch on public.salary_months;
create trigger salary_months_touch before update on public.salary_months
  for each row execute function public.touch_updated_at();

alter table public.salary_months enable row level security;
alter table public.leaves        enable row level security;
alter table public.alert_emails  enable row level security;

do $$
declare t text;
begin
  foreach t in array array['salary_months','leaves'] loop
    execute format('drop policy if exists %1$s_select on public.%1$s', t);
    execute format('create policy %1$s_select on public.%1$s for select using (public.can(''hr'',''view'') and not public.is_supervisor() and public.has_company(company_id))', t);
    execute format('drop policy if exists %1$s_insert on public.%1$s', t);
    execute format('create policy %1$s_insert on public.%1$s for insert with check (public.can(''hr'',''create'') and not public.is_supervisor() and public.has_company(company_id) and exists (select 1 from public.employees e where e.id = employee_id and e.company_id = %1$s.company_id))', t);
    execute format('drop policy if exists %1$s_update on public.%1$s', t);
    execute format('create policy %1$s_update on public.%1$s for update using (public.can(''hr'',''edit'') and not public.is_supervisor() and public.has_company(company_id)) with check (public.has_company(company_id) and exists (select 1 from public.employees e where e.id = employee_id and e.company_id = %1$s.company_id))', t);
    execute format('drop policy if exists %1$s_delete on public.%1$s', t);
    execute format('create policy %1$s_delete on public.%1$s for delete using (public.can(''hr'',''delete'') and not public.is_supervisor() and public.has_company(company_id))', t);
  end loop;
end $$;

drop policy if exists alert_emails_select on public.alert_emails;
create policy alert_emails_select on public.alert_emails for select using (public.can('admin','view'));
drop policy if exists alert_emails_write on public.alert_emails;
create policy alert_emails_write on public.alert_emails for all
  using (public.can('admin','edit')) with check (public.can('admin','edit'));

grant select, insert, update, delete on public.salary_months, public.leaves, public.alert_emails to authenticated;

