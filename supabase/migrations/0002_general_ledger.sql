-- =====================================================================
-- Sumou system — Phase 2: General Ledger (double entry)
--   chart of accounts · cost centers · fiscal periods · journal entries
--   approval workflow (draft → submitted → approved → posted → reversed)
--   approval rules by amount · budgets · reporting functions
-- Run after 0001_foundation.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- Chart of accounts
-- ---------------------------------------------------------------------
create table public.gl_accounts (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  name_ar      text not null,
  name_en      text,
  type         text not null check (type in ('asset','liability','equity','revenue','expense')),
  parent_id    uuid references public.gl_accounts(id) on delete restrict,
  is_postable  boolean not null default true,   -- false for header (group) accounts
  is_contra    boolean not null default false,  -- e.g. accumulated depreciation
  suggested    boolean not null default false,
  is_active    boolean not null default true,
  sort         int not null default 0,
  created_at   timestamptz not null default now()
);
create index on public.gl_accounts (parent_id);

-- ---------------------------------------------------------------------
-- Cost centers (departments, branches, projects). Drivers, vehicles,
-- groups and platforms are also dimensions directly on each line.
-- ---------------------------------------------------------------------
create table public.cost_centers (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid references public.companies(id) on delete cascade,
  code        text not null,
  name_ar     text not null,
  name_en     text,
  parent_id   uuid references public.cost_centers(id) on delete set null,
  is_active   boolean not null default true,
  unique (company_id, code)
);

-- ---------------------------------------------------------------------
-- Fiscal periods (one per company and month). Closed periods refuse posting.
-- ---------------------------------------------------------------------
create table public.fiscal_periods (
  company_id  uuid not null references public.companies(id) on delete cascade,
  year        int not null,
  month       int not null check (month between 1 and 12),
  status      text not null default 'open' check (status in ('open','closed')),
  closed_by   uuid references public.profiles(id),
  closed_at   timestamptz,
  primary key (company_id, year, month)
);

-- ---------------------------------------------------------------------
-- Journal entries
-- ---------------------------------------------------------------------
create sequence public.journal_no_seq start 1;

create table public.journal_entries (
  id                 uuid primary key default gen_random_uuid(),
  entry_no           bigint not null default nextval('public.journal_no_seq') unique,
  company_id         uuid not null references public.companies(id),
  entry_date         date not null default current_date,
  description        text not null,
  reference          text,
  source             text not null default 'manual'
                     check (source in ('manual','expense','revenue','payroll','ap','ar','asset','bank','reversal','opening')),
  source_id          uuid,
  status             text not null default 'draft'
                     check (status in ('draft','submitted','approved','posted','rejected','reversed')),
  total              numeric(16,3) not null default 0,
  required_levels    int not null default 0,
  approved_levels    int not null default 0,
  attachment_path    text,
  attachment_name    text,
  created_by         uuid references public.profiles(id) default auth.uid(),
  created_at         timestamptz not null default now(),
  submitted_at       timestamptz,
  approved_by        uuid references public.profiles(id),
  approved_at        timestamptz,
  posted_by          uuid references public.profiles(id),
  posted_at          timestamptz,
  rejected_reason    text,
  reverses_entry_id  uuid references public.journal_entries(id),
  reversed_by_entry_id uuid references public.journal_entries(id)
);
create index on public.journal_entries (company_id, entry_date);
create index on public.journal_entries (status);

create table public.journal_lines (
  id              uuid primary key default gen_random_uuid(),
  entry_id        uuid not null references public.journal_entries(id) on delete cascade,
  line_no         int not null default 1,
  account_id      uuid not null references public.gl_accounts(id),
  debit           numeric(16,3) not null default 0 check (debit >= 0),
  credit          numeric(16,3) not null default 0 check (credit >= 0),
  description     text,
  cost_center_id  uuid references public.cost_centers(id),
  employee_id     uuid references public.employees(id) on delete set null,
  vehicle_id      uuid references public.vehicles(id) on delete set null,
  group_id        uuid references public.driver_groups(id) on delete set null,
  platform        text,
  check ((debit > 0 and credit = 0) or (credit > 0 and debit = 0))
);
create index on public.journal_lines (entry_id);
create index on public.journal_lines (account_id);
create index on public.journal_lines (employee_id);
create index on public.journal_lines (vehicle_id);

-- Approval history (who approved / rejected, at which level, with comment)
create table public.journal_approvals (
  id          bigserial primary key,
  entry_id    uuid not null references public.journal_entries(id) on delete cascade,
  level       int not null,
  decision    text not null check (decision in ('approved','rejected','submitted','posted','reversed')),
  actor       uuid references public.profiles(id) default auth.uid(),
  comment     text,
  at          timestamptz not null default now()
);

-- Approval matrix: entries at or above min_amount need this role at this level.
create table public.approval_rules (
  id          uuid primary key default gen_random_uuid(),
  level       int not null check (level between 1 and 5),
  min_amount  numeric(16,3) not null default 0,
  role        text not null check (role in ('finance','gm')),
  unique (level)
);
insert into public.approval_rules (level, min_amount, role) values
  (1, 0,    'finance'),   -- every entry: finance manager / accountant
  (2, 2000, 'gm');        -- 2,000 KWD and above: general manager too

-- Budgets per company, account and month
create table public.budgets (
  company_id  uuid not null references public.companies(id) on delete cascade,
  account_id  uuid not null references public.gl_accounts(id) on delete cascade,
  year        int not null,
  month       int not null check (month between 1 and 12),
  amount      numeric(16,3) not null default 0,
  primary key (company_id, account_id, year, month)
);

-- =====================================================================
-- Integrity: lines can change only while the entry is a draft;
-- an entry's fields can change only while draft (status changes go
-- through the workflow functions below).
-- =====================================================================
create or replace function public.je_guard_lines() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  select status into st from public.journal_entries
   where id = coalesce(new.entry_id, old.entry_id);
  if st is not null and st <> 'draft' and current_setting('app.je_workflow', true) is distinct from 'on' then
    raise exception 'لا يمكن تعديل سطور قيد غير مسودة (entry is %)', st;
  end if;
  if tg_op <> 'DELETE' then
    if not (select is_postable and is_active from public.gl_accounts where id = new.account_id) then
      raise exception 'الحساب غير قابل للترحيل (header or inactive account)';
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger je_guard_lines before insert or update or delete on public.journal_lines
  for each row execute function public.je_guard_lines();

create or replace function public.je_guard_entry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.je_workflow', true) is distinct from 'on' then
    if tg_op = 'DELETE' and old.status <> 'draft' then
      raise exception 'لا يمكن حذف قيد غير مسودة';
    end if;
    if tg_op = 'UPDATE' and (old.status <> 'draft' or new.status <> 'draft') then
      raise exception 'القيد % لا يُعدَّل إلا عبر دورة الاعتماد', old.entry_no;
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger je_guard_entry before update or delete on public.journal_entries
  for each row execute function public.je_guard_entry();

-- New entries: the author is always the signed-in user, and workflow fields start empty
-- (so nobody can fake "created by someone else" to approve their own entry).
create or replace function public.je_on_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.je_workflow', true) is distinct from 'on' then
    new.created_by := auth.uid();
    new.status := 'draft';
    new.total := 0; new.required_levels := 0; new.approved_levels := 0;
    new.approved_by := null; new.approved_at := null; new.posted_by := null; new.posted_at := null;
    new.submitted_at := null; new.reverses_entry_id := null; new.reversed_by_entry_id := null;
  end if;
  return new;
end $$;
create trigger je_on_insert before insert on public.journal_entries
  for each row execute function public.je_on_insert();

-- =====================================================================
-- Workflow functions (called from the app with supabase.rpc)
-- =====================================================================
create or replace function public.je_totals(p_entry uuid, out debit numeric, out credit numeric, out lines int)
language sql stable set search_path = public as $$
  select coalesce(sum(debit),0), coalesce(sum(credit),0), count(*)::int
  from public.journal_lines where entry_id = p_entry
$$;

create or replace function public.je_period_open(p_company uuid, p_date date) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select status = 'open' from public.fiscal_periods
                   where company_id = p_company
                     and year = extract(year from p_date)::int
                     and month = extract(month from p_date)::int), true)
$$;

create or replace function public.je_submit(p_entry uuid) returns text
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries; d numeric; c numeric; n int; lv int;
begin
  select * into e from public.journal_entries where id = p_entry for update;
  if e.id is null or not public.has_company(e.company_id) then raise exception 'القيد غير موجود'; end if;
  if not public.can('finance','create') then raise exception 'لا تملك صلاحية'; end if;
  if e.status not in ('draft','rejected') then raise exception 'القيد ليس مسودة'; end if;
  select * into d, c, n from public.je_totals(p_entry);
  if n < 2 then raise exception 'القيد يحتاج سطرين على الأقل'; end if;
  if d <> c then raise exception 'القيد غير متوازن: مدين % ودائن %', d, c; end if;
  if d = 0 then raise exception 'قيمة القيد صفر'; end if;
  if not public.je_period_open(e.company_id, e.entry_date) then raise exception 'الفترة المالية مقفلة'; end if;
  select count(*) into lv from public.approval_rules where min_amount <= d;
  perform set_config('app.je_workflow','on', true);
  update public.journal_entries
     set status = 'submitted', total = d, submitted_at = now(),
         required_levels = greatest(lv, 1), approved_levels = 0, rejected_reason = null
   where id = p_entry;
  insert into public.journal_approvals (entry_id, level, decision) values (p_entry, 0, 'submitted');
  return 'submitted';
end $$;

create or replace function public.je_approve(p_entry uuid, p_comment text default null) returns text
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries; next_level int; need_role text; my_role text := public.app_role();
begin
  select * into e from public.journal_entries where id = p_entry for update;
  if e.id is null or not public.has_company(e.company_id) then raise exception 'القيد غير موجود'; end if;
  if e.status <> 'submitted' then raise exception 'القيد ليس بانتظار الاعتماد'; end if;
  -- segregation of duties: the creator cannot approve their own entry (except the GM)
  if e.created_by = auth.uid() and my_role <> 'gm' then raise exception 'لا يمكنك اعتماد قيد أنشأته'; end if;
  next_level := e.approved_levels + 1;
  select role into need_role from public.approval_rules where level = next_level;
  if not (my_role = 'gm' or (my_role = need_role and public.can('finance','edit'))) then
    raise exception 'هذا المستوى يحتاج اعتماد: %', need_role;
  end if;
  perform set_config('app.je_workflow','on', true);
  insert into public.journal_approvals (entry_id, level, decision, comment) values (p_entry, next_level, 'approved', p_comment);
  if next_level >= e.required_levels then
    update public.journal_entries set status = 'approved', approved_levels = next_level,
           approved_by = auth.uid(), approved_at = now() where id = p_entry;
    return 'approved';
  end if;
  update public.journal_entries set approved_levels = next_level where id = p_entry;
  return 'partially_approved';
end $$;

create or replace function public.je_reject(p_entry uuid, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries;
begin
  select * into e from public.journal_entries where id = p_entry for update;
  if e.id is null or not public.has_company(e.company_id) then raise exception 'القيد غير موجود'; end if;
  if e.status not in ('submitted','approved') then raise exception 'لا يمكن رفض هذا القيد'; end if;
  if not (public.app_role() = 'gm' or public.can('finance','edit')) then raise exception 'لا تملك صلاحية'; end if;
  perform set_config('app.je_workflow','on', true);
  update public.journal_entries set status = 'rejected', rejected_reason = p_reason,
         approved_levels = 0 where id = p_entry;
  insert into public.journal_approvals (entry_id, level, decision, comment) values (p_entry, e.approved_levels + 1, 'rejected', p_reason);
  -- a rejected entry goes back to its author as a draft for correction
  update public.journal_entries set status = 'draft' where id = p_entry;
  return 'rejected';
end $$;

create or replace function public.je_post(p_entry uuid) returns text
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries; d numeric; c numeric; n int;
begin
  select * into e from public.journal_entries where id = p_entry for update;
  if e.id is null or not public.has_company(e.company_id) then raise exception 'القيد غير موجود'; end if;
  if e.status <> 'approved' then raise exception 'لا يُرحَّل إلا قيد معتمد'; end if;
  if not (public.app_role() = 'gm' or public.can('finance','edit')) then raise exception 'لا تملك صلاحية'; end if;
  if not public.je_period_open(e.company_id, e.entry_date) then raise exception 'الفترة المالية مقفلة'; end if;
  select * into d, c, n from public.je_totals(p_entry);
  if d <> c then raise exception 'القيد غير متوازن'; end if;
  perform set_config('app.je_workflow','on', true);
  update public.journal_entries set status = 'posted', posted_by = auth.uid(), posted_at = now() where id = p_entry;
  insert into public.journal_approvals (entry_id, level, decision) values (p_entry, 99, 'posted');
  return 'posted';
end $$;

-- Reverse a posted entry with an opposite posted entry (the original is never edited).
create or replace function public.je_reverse(p_entry uuid, p_date date default current_date, p_reason text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries; new_id uuid;
begin
  select * into e from public.journal_entries where id = p_entry for update;
  if e.id is null or not public.has_company(e.company_id) then raise exception 'القيد غير موجود'; end if;
  if e.status <> 'posted' then raise exception 'لا يُعكس إلا قيد مُرحَّل'; end if;
  if not (public.app_role() = 'gm' or public.can('finance','edit')) then raise exception 'لا تملك صلاحية'; end if;
  if not public.je_period_open(e.company_id, p_date) then raise exception 'الفترة المالية مقفلة'; end if;
  perform set_config('app.je_workflow','on', true);
  insert into public.journal_entries (company_id, entry_date, description, reference, source, status, total,
                                      reverses_entry_id, posted_by, posted_at, approved_by, approved_at)
  values (e.company_id, p_date, 'عكس القيد ' || e.entry_no || coalesce(' — ' || p_reason, ''), e.reference,
          'reversal', 'posted', e.total, e.id, auth.uid(), now(), auth.uid(), now())
  returning id into new_id;
  insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description,
                                    cost_center_id, employee_id, vehicle_id, group_id, platform)
  select new_id, line_no, account_id, credit, debit, description, cost_center_id, employee_id, vehicle_id, group_id, platform
    from public.journal_lines where entry_id = e.id;
  update public.journal_entries set status = 'reversed', reversed_by_entry_id = new_id where id = e.id;
  insert into public.journal_approvals (entry_id, level, decision, comment) values (e.id, 99, 'reversed', p_reason);
  return new_id;
end $$;

create or replace function public.period_set_status(p_company uuid, p_year int, p_month int, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.app_role() = 'gm' or (public.app_role() = 'finance' and public.can('finance','edit'))) then
    raise exception 'لا تملك صلاحية إقفال الفترات';
  end if;
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  insert into public.fiscal_periods (company_id, year, month, status, closed_by, closed_at)
  values (p_company, p_year, p_month, p_status,
          case when p_status = 'closed' then auth.uid() end,
          case when p_status = 'closed' then now() end)
  on conflict (company_id, year, month) do update
    set status = excluded.status, closed_by = excluded.closed_by, closed_at = excluded.closed_at;
end $$;

-- =====================================================================
-- Reporting: totals per account for posted entries (RLS applies: invoker)
-- =====================================================================
create or replace function public.gl_account_totals(p_company uuid, p_from date, p_to date)
returns table (account_id uuid, debit numeric, credit numeric)
language sql stable security invoker set search_path = public as $$
  select l.account_id, sum(l.debit), sum(l.credit)
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  where e.status in ('posted','reversed')
    and (p_company is null or e.company_id = p_company)
    and (p_from is null or e.entry_date >= p_from)
    and e.entry_date <= p_to
  group by l.account_id
$$;

-- Profitability per driver / vehicle / group / platform for a date range
create or replace function public.gl_dimension_pnl(p_company uuid, p_from date, p_to date, p_dim text)
returns table (dim_id text, revenue numeric, expense numeric)
language sql stable security invoker set search_path = public as $$
  select case p_dim
           when 'employee' then l.employee_id::text
           when 'vehicle'  then l.vehicle_id::text
           when 'group'    then l.group_id::text
           when 'platform' then l.platform
         end as dim_id,
         sum(case when a.type = 'revenue' then l.credit - l.debit else 0 end),
         sum(case when a.type = 'expense' then l.debit - l.credit else 0 end)
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  join public.gl_accounts a on a.id = l.account_id
  where e.status in ('posted','reversed')
    and a.type in ('revenue','expense')
    and (p_company is null or e.company_id = p_company)
    and e.entry_date between p_from and p_to
  group by 1
$$;

-- =====================================================================
-- Row-level security
-- =====================================================================
alter table public.gl_accounts       enable row level security;
alter table public.cost_centers      enable row level security;
alter table public.fiscal_periods    enable row level security;
alter table public.journal_entries   enable row level security;
alter table public.journal_lines     enable row level security;
alter table public.journal_approvals enable row level security;
alter table public.approval_rules    enable row level security;
alter table public.budgets           enable row level security;

create policy gla_select on public.gl_accounts for select using (auth.uid() is not null);
create policy gla_write  on public.gl_accounts for all
  using (public.can('finance','edit')) with check (public.can('finance','edit'));

create policy cc_select on public.cost_centers for select
  using (auth.uid() is not null and (company_id is null or public.has_company(company_id)));
create policy cc_write on public.cost_centers for all
  using (public.can('finance','edit')) with check (public.can('finance','edit'));

create policy fp_select on public.fiscal_periods for select
  using (public.can('finance','view') and public.has_company(company_id));

create policy je_select on public.journal_entries for select
  using (public.can('finance','view') and public.has_company(company_id));
create policy je_insert on public.journal_entries for insert
  with check (public.can('finance','create') and public.has_company(company_id) and status = 'draft');
create policy je_update on public.journal_entries for update
  using (public.can('finance','create') and public.has_company(company_id))
  with check (public.has_company(company_id));
create policy je_delete on public.journal_entries for delete
  using (public.can('finance','create') and public.has_company(company_id));

create policy jl_select on public.journal_lines for select
  using (exists (select 1 from public.journal_entries e where e.id = entry_id));
create policy jl_write on public.journal_lines for all
  using (public.can('finance','create') and exists (select 1 from public.journal_entries e where e.id = entry_id))
  with check (public.can('finance','create') and exists (select 1 from public.journal_entries e where e.id = entry_id));

create policy ja_select on public.journal_approvals for select
  using (exists (select 1 from public.journal_entries e where e.id = entry_id));

create policy ar_select on public.approval_rules for select using (auth.uid() is not null);
create policy ar_write on public.approval_rules for all
  using (public.app_role() = 'gm') with check (public.app_role() = 'gm');

create policy budgets_select on public.budgets for select
  using (public.can('finance','view') and public.has_company(company_id));
create policy budgets_write on public.budgets for all
  using (public.can('finance','edit') and public.has_company(company_id))
  with check (public.can('finance','edit') and public.has_company(company_id));

do $$
declare t text;
begin
  foreach t in array array['gl_accounts','cost_centers','journal_entries','journal_lines'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$s
                    for each row execute function public.audit()', t);
  end loop;
end $$;

-- =====================================================================
-- Seed: chart of accounts
-- (code, name_ar, name_en, type, parent_code, postable, contra, suggested, sort)
-- =====================================================================
create temporary table _coa (code text, name_ar text, name_en text, type text, parent text,
                             postable boolean, contra boolean default false, suggested boolean default false, sort int default 0);
insert into _coa (code, name_ar, name_en, type, parent, postable, contra, suggested, sort) values
 ('1','الأصول','Assets','asset',null,false,false,false,1),
 ('11','الأصول المتداولة','Current assets','asset','1',false,false,false,1),
 ('1110','الصندوق (النقدية)','Cash on hand','asset','11',true,false,false,1),
 ('1120','البنوك','Banks','asset','11',true,false,false,2),
 ('1130','مستحقات المنصات','Platform receivables','asset','11',false,false,false,3),
 ('1131','مستحقات طلبات','Talabat receivable','asset','1130',true,false,false,1),
 ('1132','مستحقات كيتا','Keeta receivable','asset','1130',true,false,false,2),
 ('1139','مستحقات منصات أخرى','Other platforms receivable','asset','1130',true,false,false,3),
 ('1140','سلف ومديونيات الموظفين والسائقين','Employee & driver advances','asset','11',true,false,false,4),
 ('1150','مصروفات مدفوعة مقدماً','Prepaid expenses','asset','11',true,false,false,5),
 ('1160','عملاء آخرون','Other receivables','asset','11',true,false,false,6),
 ('1170','تأمينات مستردة','Refundable deposits','asset','11',true,false,true,7),
 ('12','الأصول الثابتة','Fixed assets','asset','1',false,false,false,2),
 ('1210','السيارات والدراجات','Vehicles & motorbikes','asset','12',true,false,false,1),
 ('1220','الأثاث والمعدات','Furniture & equipment','asset','12',true,false,false,2),
 ('1230','أجهزة الحاسب والجوالات','Computers & phones','asset','12',true,false,false,3),
 ('1290','مجمع الإهلاك','Accumulated depreciation','asset','12',true,true,false,9),
 ('2','الخصوم','Liabilities','liability',null,false,false,false,2),
 ('21','الخصوم المتداولة','Current liabilities','liability','2',false,false,false,1),
 ('2110','الموردون (دائنون)','Accounts payable','liability','21',true,false,false,1),
 ('2120','رواتب مستحقة','Salaries payable','liability','21',true,false,false,2),
 ('2130','مصروفات مستحقة','Accrued expenses','liability','21',true,false,false,3),
 ('2140','مخصص نهاية الخدمة','End of service provision','liability','21',true,false,false,4),
 ('2150','مخصص الإجازات','Leave provision','liability','21',true,false,true,5),
 ('2160','أمانات وتأمينات للغير','Deposits held','liability','21',true,false,true,6),
 ('3','حقوق الملكية','Equity','equity',null,false,false,false,3),
 ('3100','رأس المال','Capital','equity','3',true,false,false,1),
 ('3200','الأرباح المحتجزة','Retained earnings','equity','3',true,false,false,2),
 ('3300','جاري الشركاء','Partners current account','equity','3',true,false,false,3),
 ('4','الإيرادات','Revenue','revenue',null,false,false,false,4),
 ('4100','إيراد طلبات','Talabat revenue','revenue','4',true,false,false,1),
 ('4200','إيراد كيتا','Keeta revenue','revenue','4',true,false,false,2),
 ('4300','إيراد منصات أخرى','Other platforms revenue','revenue','4',true,false,false,3),
 ('4400','حوافز ومكافآت المنصات','Platform incentives','revenue','4',true,false,true,4),
 ('4500','تأجير سائقين أو سيارات للغير','Driver / vehicle leasing','revenue','4',true,false,true,5),
 ('4800','غرامات وخصومات محصّلة','Fines & deductions recovered','revenue','4',true,false,true,6),
 ('4900','إيرادات أخرى','Other revenue','revenue','4',true,false,false,9),
 ('5','المصروفات','Expenses','expense',null,false,false,false,5),
 ('5100','رواتب السائقين','Driver salaries','expense','5',false,false,false,1),
 ('5101','رواتب أساسية للسائقين','Driver basic salaries','expense','5100',true,false,false,1),
 ('5102','عمولة الطلبات','Order commissions','expense','5100',true,false,false,2),
 ('5103','حوافز السائقين','Driver incentives','expense','5100',true,false,false,3),
 ('5104','ساعات إضافية','Overtime','expense','5100',true,false,false,4),
 ('5200','رواتب الإدارة','Admin salaries','expense','5',false,false,false,2),
 ('5201','رواتب إدارية','Admin salaries','expense','5200',true,false,false,1),
 ('5202','بدلات','Allowances','expense','5200',true,false,false,2),
 ('5203','مكافآت','Bonuses','expense','5200',true,false,false,3),
 ('5300','مصروفات حكومية','Government fees','expense','5',false,false,false,3),
 ('5301','إذن عمل','Work permits','expense','5300',true,false,false,1),
 ('5302','ضمان صحي','Health insurance','expense','5300',true,false,false,2),
 ('5303','فحص طبي','Medical exams','expense','5300',true,false,false,3),
 ('5304','إصدار استمارات مرور','Vehicle registration','expense','5300',true,false,false,4),
 ('5305','إصدار الليسن','Driving licences','expense','5300',true,false,false,5),
 ('5306','اختبار تراي','Trial tests','expense','5300',true,false,false,6),
 ('5307','رسوم بلدية','Municipality fees','expense','5300',true,false,false,7),
 ('5308','تجديد إقامات','Residency renewals','expense','5300',true,false,true,8),
 ('5309','تأشيرات واستقدام','Visas & recruitment','expense','5300',true,false,true,9),
 ('5399','مصروفات حكومية أخرى','Other government fees','expense','5300',true,false,false,99),
 ('5400','مصروفات السكن','Housing','expense','5',false,false,false,4),
 ('5401','إيجار السكن','Housing rent','expense','5400',true,false,false,1),
 ('5402','كهرباء وماء السكن','Housing utilities','expense','5400',true,false,false,2),
 ('5403','صيانة وأثاث السكن','Housing maintenance','expense','5400',true,false,false,3),
 ('5500','إيجار السيارات','Vehicle rentals','expense','5',true,false,false,5),
 ('5600','البترول','Fuel','expense','5',true,false,false,6),
 ('5700','فواتير الاتصالات','Telecom','expense','5',true,false,false,7),
 ('5800','إيجار المكاتب ومرافقها','Office rent & utilities','expense','5',true,false,false,8),
 ('5910','صيانة السيارات','Vehicle maintenance','expense','5',true,false,true,9),
 ('5920','تأمين السيارات','Vehicle insurance','expense','5',true,false,true,10),
 ('5930','المخالفات المرورية','Traffic fines','expense','5',true,false,true,11),
 ('5940','معدات السائقين','Driver equipment','expense','5',true,false,true,12),
 ('5950','نقل ومواصلات السائقين','Driver transport','expense','5',true,false,true,13),
 ('5960','نهاية الخدمة والإجازات','End of service & leave','expense','5',true,false,true,14),
 ('5970','رسوم بنكية','Bank charges','expense','5',true,false,true,15),
 ('5975','الإهلاك','Depreciation','expense','5',true,false,true,16),
 ('5980','مصروفات إدارية وقرطاسية','Admin & stationery','expense','5',true,false,true,17),
 ('5985','برامج واشتراكات','Software & subscriptions','expense','5',true,false,true,18),
 ('5990','تسويق وتوظيف','Marketing & recruitment','expense','5',true,false,true,19),
 ('5999','مصروفات أخرى','Other expenses','expense','5',true,false,false,99);

insert into public.gl_accounts (code, name_ar, name_en, type, is_postable, is_contra, suggested, sort)
select code, name_ar, name_en, type, postable, contra, suggested, sort from _coa;
update public.gl_accounts a set parent_id = p.id
  from _coa c join public.gl_accounts p on p.code = c.parent
 where a.code = c.code;
drop table _coa;

-- Default cost centers
insert into public.cost_centers (company_id, code, name_ar, name_en) values
  (null, 'OPS', 'التشغيل', 'Operations'),
  (null, 'ADM', 'الإدارة العامة', 'General administration'),
  (null, 'FLT', 'الأسطول', 'Fleet'),
  (null, 'HR',  'الموارد البشرية', 'Human resources');
