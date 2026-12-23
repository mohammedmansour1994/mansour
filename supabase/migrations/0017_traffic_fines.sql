-- =====================================================================
-- 0017 · Traffic fines
--   One account per driver line (or per plate when the driver is unknown), with its
--   monthly entries: fines, sticker costs, and deductions taken from the driver.
--   company_id is empty when the line cannot be tied to a company; only the general
--   manager sees those. Safe to run more than once.
-- =====================================================================

create table if not exists public.traffic_fine_accounts (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid references public.companies(id),
  employee_id    uuid references public.employees(id) on delete set null,
  driver_name    text,
  civil_id       text,
  plate_no       text,
  match_status   text not null default 'unmatched' check (match_status in ('civil_id','name','unmatched')),
  paid_fines     numeric(12,3) not null default 0,   -- paid by the company to the traffic department
  paid_stickers  numeric(12,3) not null default 0,
  unpaid_balance numeric(12,3) not null default 0,   -- still owed to the traffic department, as recorded
  notes          text,
  source_file    text,
  source_row     int,
  created_by     uuid references public.profiles(id) default auth.uid(),
  created_at     timestamptz not null default now(),
  unique (source_file, source_row)
);
create index if not exists traffic_fine_accounts_company on public.traffic_fine_accounts (company_id);
create index if not exists traffic_fine_accounts_employee on public.traffic_fine_accounts (employee_id);

create table if not exists public.traffic_fine_entries (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references public.traffic_fine_accounts(id) on delete cascade,
  kind        text not null check (kind in ('fine','sticker','deduction')),
  month       date check (month is null or extract(day from month) = 1),  -- empty: before monthly tracking, or undated
  amount      numeric(12,3) not null check (amount > 0),
  notes       text,
  created_at  timestamptz not null default now(),
  unique nulls not distinct (account_id, kind, month)
);

alter table public.traffic_fine_accounts enable row level security;
alter table public.traffic_fine_entries  enable row level security;

drop policy if exists traffic_fine_accounts_select on public.traffic_fine_accounts;
create policy traffic_fine_accounts_select on public.traffic_fine_accounts for select to authenticated
  using (public.can('hr','view') and public.has_company(company_id)
         and (not public.is_supervisor() or public.supervises(employee_id)));
drop policy if exists traffic_fine_accounts_insert on public.traffic_fine_accounts;
create policy traffic_fine_accounts_insert on public.traffic_fine_accounts for insert to authenticated
  with check (public.can('hr','create') and public.has_company(company_id));
drop policy if exists traffic_fine_accounts_update on public.traffic_fine_accounts;
create policy traffic_fine_accounts_update on public.traffic_fine_accounts for update to authenticated
  using (public.can('hr','edit') and public.has_company(company_id))
  with check (public.can('hr','edit') and public.has_company(company_id));
drop policy if exists traffic_fine_accounts_delete on public.traffic_fine_accounts;
create policy traffic_fine_accounts_delete on public.traffic_fine_accounts for delete to authenticated
  using (public.can('hr','delete') and public.has_company(company_id));

-- Entries follow the account they belong to.
drop policy if exists traffic_fine_entries_select on public.traffic_fine_entries;
create policy traffic_fine_entries_select on public.traffic_fine_entries for select to authenticated
  using (exists (select 1 from public.traffic_fine_accounts a where a.id = account_id));
drop policy if exists traffic_fine_entries_insert on public.traffic_fine_entries;
create policy traffic_fine_entries_insert on public.traffic_fine_entries for insert to authenticated
  with check (public.can('hr','create') and exists (select 1 from public.traffic_fine_accounts a where a.id = account_id));
drop policy if exists traffic_fine_entries_update on public.traffic_fine_entries;
create policy traffic_fine_entries_update on public.traffic_fine_entries for update to authenticated
  using (public.can('hr','edit') and exists (select 1 from public.traffic_fine_accounts a where a.id = account_id))
  with check (public.can('hr','edit') and exists (select 1 from public.traffic_fine_accounts a where a.id = account_id));
drop policy if exists traffic_fine_entries_delete on public.traffic_fine_entries;
create policy traffic_fine_entries_delete on public.traffic_fine_entries for delete to authenticated
  using (public.can('hr','delete') and exists (select 1 from public.traffic_fine_accounts a where a.id = account_id));

drop trigger if exists audit_traffic_fine_accounts on public.traffic_fine_accounts;
create trigger audit_traffic_fine_accounts after insert or update or delete on public.traffic_fine_accounts
  for each row execute function public.audit();
drop trigger if exists audit_traffic_fine_entries on public.traffic_fine_entries;
create trigger audit_traffic_fine_entries after insert or update or delete on public.traffic_fine_entries
  for each row execute function public.audit();

-- Totals per account; runs with the reader's own permissions.
create or replace view public.traffic_fine_totals with (security_invoker = true) as
select a.*,
       coalesce(sum(e.amount) filter (where e.kind = 'fine'), 0)      as fines,
       coalesce(sum(e.amount) filter (where e.kind = 'sticker'), 0)   as stickers,
       coalesce(sum(e.amount) filter (where e.kind = 'deduction'), 0) as deducted
from public.traffic_fine_accounts a
left join public.traffic_fine_entries e on e.account_id = a.id
group by a.id;

revoke all on public.traffic_fine_accounts, public.traffic_fine_entries, public.traffic_fine_totals from anon;
grant select, insert, update, delete on public.traffic_fine_accounts, public.traffic_fine_entries to authenticated;
grant select on public.traffic_fine_totals to authenticated;
