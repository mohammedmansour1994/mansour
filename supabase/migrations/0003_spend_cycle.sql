-- =====================================================================
-- Sumou system — Phase 3: spend cycle, vouchers, sub-ledgers, fine-grained
-- permissions (RBAC with segregation of duties), attachments, notifications.
-- Run after 0001 and 0002.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Fine-grained capabilities (on top of module permissions)
-- ---------------------------------------------------------------------
create table public.capabilities (
  key       text primary key,
  label_ar  text not null,
  label_en  text not null,
  sort      int not null default 0
);
insert into public.capabilities (key, label_ar, label_en, sort) values
  ('pr.create',      'إنشاء طلب صرف',                          'Create spend requests', 1),
  ('pr.view_all',    'عرض كل طلبات الصرف (وليس طلباته فقط)',     'View all spend requests', 2),
  ('pr.review',      'مراجعة طلبات الصرف (الإدارة المالية)',     'Review spend requests', 3),
  ('pr.approve',     'اعتماد أو رفض طلبات الصرف',               'Approve or reject spend requests', 4),
  ('voucher.issue',  'إصدار سندات الصرف والقبض',                'Issue payment & receipt vouchers', 5),
  ('voucher.cancel', 'إلغاء سند بقيد عكسي',                     'Cancel vouchers (by reversal)', 6),
  ('je.create',      'إنشاء القيود اليومية',                     'Create journal entries', 7),
  ('je.approve',     'اعتماد القيود وترحيلها',                   'Approve & post journal entries', 8),
  ('ledger.view',    'الاطلاع على الذمم والأرصدة وكشوف الحساب',  'View balances & statements', 9),
  ('reports.view',   'عرض التقارير المالية',                     'View financial reports', 10),
  ('reports.board',  'تقارير الإدارة العليا ومجلس الإدارة',       'Board & executive reports', 11),
  ('coa.manage',     'إدارة دليل الحسابات والموازنة والأطراف',   'Manage chart of accounts, budget & parties', 12),
  ('period.close',   'إقفال الفترات المالية',                    'Close fiscal periods', 13),
  ('users.manage',   'إدارة المستخدمين والصلاحيات',              'Manage users & permissions', 14);

create table public.role_capabilities (
  role text not null,
  cap  text not null references public.capabilities(key) on delete cascade,
  primary key (role, cap)
);
insert into public.role_capabilities (role, cap) values
  ('finance','pr.create'),('finance','pr.view_all'),('finance','pr.review'),('finance','voucher.issue'),
  ('finance','je.create'),('finance','je.approve'),('finance','ledger.view'),('finance','reports.view'),
  ('finance','coa.manage'),('finance','period.close'),
  ('ops_manager','pr.create'),('ops_manager','pr.approve'),('ops_manager','reports.view'),
  ('supervisor','pr.create'),
  ('hr','pr.create'),('hr','ledger.view'),
  ('fleet','pr.create'),
  ('sys_admin','pr.create'),('sys_admin','users.manage');

-- Per-user overrides: granted = true adds, false removes a capability.
create table public.user_capabilities (
  user_id uuid not null references public.profiles(id) on delete cascade,
  cap     text not null references public.capabilities(key) on delete cascade,
  granted boolean not null,
  primary key (user_id, cap)
);

create or replace function public.has_cap_for(p_user uuid, p_cap text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when not exists (select 1 from public.profiles where id = p_user and is_active) then false
    when (select role from public.profiles where id = p_user) = 'gm' then true
    else coalesce(
      (select granted from public.user_capabilities where user_id = p_user and cap = p_cap),
      exists (select 1 from public.role_capabilities rc join public.profiles p on p.role = rc.role
               where p.id = p_user and rc.cap = p_cap))
  end
$$;
create or replace function public.has_cap(p_cap text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_cap_for(auth.uid(), p_cap)
$$;
create or replace function public.has_company_for(p_user uuid, p_company uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (select role from public.profiles where id = p_user) = 'gm'
      or exists (select 1 from public.user_companies where user_id = p_user and company_id = p_company)
$$;

alter table public.capabilities      enable row level security;
alter table public.role_capabilities enable row level security;
alter table public.user_capabilities enable row level security;
create policy cap_select  on public.capabilities      for select using (auth.uid() is not null);
create policy rcap_select on public.role_capabilities for select using (auth.uid() is not null);
create policy rcap_write  on public.role_capabilities for all
  using (public.has_cap('users.manage')) with check (public.has_cap('users.manage'));
create policy ucap_select on public.user_capabilities for select using (user_id = auth.uid() or public.has_cap('users.manage'));
create policy ucap_write  on public.user_capabilities for all
  using (public.has_cap('users.manage')) with check (public.has_cap('users.manage'));

-- ---------------------------------------------------------------------
-- 2. Chart of accounts: sub-ledgers, cash flow categories, new accounts
-- ---------------------------------------------------------------------
alter table public.gl_accounts add column subledger text check (subledger in ('employee','party'));
alter table public.gl_accounts add column is_cash boolean not null default false;
alter table public.gl_accounts add column cf_category text not null default 'operating'
  check (cf_category in ('operating','investing','financing'));

update public.gl_accounts set name_ar = 'سلف الموظفين والسائقين', name_en = 'Employee & driver advances' where code = '1140';
insert into public.gl_accounts (code, name_ar, name_en, type, parent_id, is_postable, sort)
select v.code, v.ar, v.en, v.type, p.id, true, v.sort
from (values
  ('1145','قروض الموظفين والسائقين','Employee & driver loans','asset','11',41),
  ('1146','عهد نقدية لدى الموظفين','Cash custody with employees','asset','11',42),
  ('1147','غرامات ومخالفات مستحقة على السائقين','Fines receivable from drivers','asset','11',43),
  ('1148','ذمم أخرى على الموظفين والسائقين','Other employee receivables','asset','11',44),
  ('2170','مستحقات السائقين والموظفين','Driver & employee dues payable','liability','21',7)
) v(code, ar, en, type, parent, sort)
join public.gl_accounts p on p.code = v.parent
on conflict (code) do nothing;

update public.gl_accounts set subledger = 'employee' where code in ('1140','1145','1146','1147','1148','2120','2170');
update public.gl_accounts set subledger = 'party'    where code in ('1131','1132','1139','1160','2110','2130');
update public.gl_accounts set is_cash = true where code in ('1110','1120');
update public.gl_accounts set cf_category = 'investing' where code like '12%';
update public.gl_accounts set cf_category = 'financing' where type = 'equity';

-- ---------------------------------------------------------------------
-- 3. Parties: suppliers, customers, platforms, landlords…
-- ---------------------------------------------------------------------
create table public.parties (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid references public.companies(id) on delete cascade, -- null = shared by all companies
  kind        text not null default 'supplier' check (kind in ('supplier','customer','platform','landlord','government','other')),
  name        text not null,
  name_en     text,
  phone       text,
  email       text,
  cr_number   text,
  iban        text,
  notes       text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.parties enable row level security;
create policy parties_select on public.parties for select
  using (public.can('finance','view') or public.has_cap('pr.create'));
create policy parties_write on public.parties for all
  using (public.has_cap('coa.manage') and (company_id is null or public.has_company(company_id)))
  with check (public.has_cap('coa.manage') and (company_id is null or public.has_company(company_id)));

alter table public.journal_lines add column party_id uuid references public.parties(id) on delete set null;
create index on public.journal_lines (employee_id);
create index on public.journal_lines (party_id);

-- journal entries can now come from vouchers and other documents
alter table public.journal_entries drop constraint if exists journal_entries_source_check;
alter table public.journal_entries add constraint journal_entries_source_check
  check (source in ('manual','expense','revenue','payroll','ap','ar','asset','bank','reversal','opening',
                    'payment_voucher','receipt_voucher','employee'));

-- reverse must also copy the party dimension
create or replace function public.je_reverse(p_entry uuid, p_date date default current_date, p_reason text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries; new_id uuid;
begin
  select * into e from public.journal_entries where id = p_entry for update;
  if e.id is null or not public.has_company(e.company_id) then raise exception 'القيد غير موجود'; end if;
  if e.status <> 'posted' then raise exception 'لا يُعكس إلا قيد مُرحَّل'; end if;
  if not (public.app_role() = 'gm' or public.can('finance','edit')) then raise exception 'لا تملك صلاحية'; end if;
  if e.source in ('payment_voucher','receipt_voucher') and current_setting('app.voucher_cancel', true) is distinct from 'on' then
    raise exception 'قيد السند يُعكس بإلغاء السند نفسه';
  end if;
  if not public.je_period_open(e.company_id, p_date) then raise exception 'الفترة المالية مقفلة'; end if;
  perform set_config('app.je_workflow','on', true);
  insert into public.journal_entries (company_id, entry_date, description, reference, source, status, total,
                                      reverses_entry_id, posted_by, posted_at, approved_by, approved_at)
  values (e.company_id, p_date, 'عكس القيد ' || e.entry_no || coalesce(' — ' || p_reason, ''), e.reference,
          'reversal', 'posted', e.total, e.id, auth.uid(), now(), auth.uid(), now())
  returning id into new_id;
  insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description,
                                    cost_center_id, employee_id, vehicle_id, group_id, platform, party_id)
  select new_id, line_no, account_id, credit, debit, description, cost_center_id, employee_id, vehicle_id, group_id, platform, party_id
    from public.journal_lines where entry_id = e.id;
  update public.journal_entries set status = 'reversed', reversed_by_entry_id = new_id where id = e.id;
  insert into public.journal_approvals (entry_id, level, decision, comment) values (e.id, 99, 'reversed', p_reason);
  return new_id;
end $$;

-- ---------------------------------------------------------------------
-- 4. Gap-free document numbering: PR-2026-00001, PV-2026-00001, RV-2026-00001
-- ---------------------------------------------------------------------
create table public.doc_sequences (
  doc_type text not null,
  year     int  not null,
  last     int  not null default 0,
  primary key (doc_type, year)
);
alter table public.doc_sequences enable row level security; -- no policies: only definer functions touch it

create or replace function public.next_doc_no(p_type text, p_date date) returns text
language plpgsql security definer set search_path = public as $$
declare y int := extract(year from p_date)::int; n int;
begin
  insert into public.doc_sequences (doc_type, year, last) values (p_type, y, 1)
  on conflict (doc_type, year) do update set last = public.doc_sequences.last + 1
  returning last into n;
  return p_type || '-' || y || '-' || lpad(n::text, 5, '0');
end $$;

-- ---------------------------------------------------------------------
-- 5. Settings
-- ---------------------------------------------------------------------
create table public.finance_settings (
  id                  int primary key default 1 check (id = 1),
  gm_approval_above   numeric(16,3) not null default 2000,  -- requests at or above need a 2nd approval by the GM
  require_attachment  boolean not null default true
);
insert into public.finance_settings default values;
alter table public.finance_settings enable row level security;
create policy fs_select on public.finance_settings for select using (auth.uid() is not null);
create policy fs_write  on public.finance_settings for update using (public.app_role() = 'gm') with check (public.app_role() = 'gm');

-- ---------------------------------------------------------------------
-- 6. Notifications (in-app)
-- ---------------------------------------------------------------------
create table public.notifications (
  id         bigserial primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  title      text not null,
  body       text,
  link       text,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index on public.notifications (user_id, read_at);
alter table public.notifications enable row level security;
create policy notif_select on public.notifications for select using (user_id = auth.uid());
create policy notif_update on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.notify_user(p_user uuid, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, body, link)
  select p_user, p_title, p_body, p_link where p_user is not null and p_user is distinct from auth.uid()
$$;
create or replace function public.notify_cap(p_cap text, p_company uuid, p_title text, p_body text, p_link text, p_except uuid default null) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, body, link)
  select p.id, p_title, p_body, p_link from public.profiles p
   where p.is_active and p.id is distinct from auth.uid() and p.id is distinct from p_except
     and public.has_cap_for(p.id, p_cap) and public.has_company_for(p.id, p_company)
$$;
revoke execute on function public.notify_user(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.notify_cap(text, uuid, text, text, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. Spend requests (طلبات الصرف)
-- ---------------------------------------------------------------------
create table public.payment_requests (
  id                 uuid primary key default gen_random_uuid(),
  req_no             text unique,
  company_id         uuid not null references public.companies(id),
  request_date       date not null default current_date,
  needed_by          date,
  priority           text not null default 'normal' check (priority in ('normal','urgent')),
  payee_type         text not null default 'other' check (payee_type in ('employee','party','other')),
  employee_id        uuid references public.employees(id),
  party_id           uuid references public.parties(id),
  payee_name         text,
  account_id         uuid not null references public.gl_accounts(id),
  cost_center_id     uuid references public.cost_centers(id),
  vehicle_id         uuid references public.vehicles(id),
  amount             numeric(16,3) not null check (amount > 0),
  description        text not null,
  status             text not null default 'draft'
                     check (status in ('draft','submitted','reviewed','approved','paid','returned','rejected','cancelled')),
  required_approvals int not null default 1,
  approvals_done     int not null default 0,
  requested_by       uuid references public.profiles(id) default auth.uid(),
  created_at         timestamptz not null default now(),
  submitted_at       timestamptz,
  reviewed_by        uuid references public.profiles(id),
  reviewed_at        timestamptz,
  approved_by        uuid references public.profiles(id),
  approved_at        timestamptz,
  final_approved_by  uuid references public.profiles(id),
  final_approved_at  timestamptz,
  paid_at            timestamptz,
  voucher_id         uuid,
  last_comment       text
);
create index on public.payment_requests (company_id, status);
create index on public.payment_requests (requested_by);

create table public.request_events (
  id          bigserial primary key,
  request_id  uuid not null references public.payment_requests(id) on delete cascade,
  action      text not null,  -- created, submitted, reviewed, returned, rejected, approved, final_approved, paid, cancelled, voucher_cancelled
  from_status text,
  to_status   text,
  actor       uuid references public.profiles(id) default auth.uid(),
  comment     text,
  at          timestamptz not null default now()
);

-- Requester is always the signed-in user; new requests always start as drafts.
create or replace function public.pr_on_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.pr_workflow', true) is distinct from 'on' then
    new.requested_by := auth.uid();
    new.status := 'draft';
    new.req_no := null; new.approvals_done := 0; new.required_approvals := 1;
    new.reviewed_by := null; new.approved_by := null; new.final_approved_by := null; new.voucher_id := null;
    new.submitted_at := null; new.reviewed_at := null; new.approved_at := null; new.final_approved_at := null; new.paid_at := null;
  end if;
  return new;
end $$;
create trigger pr_on_insert before insert on public.payment_requests for each row execute function public.pr_on_insert();

-- Only the workflow functions change status / approvals; the requester may edit only drafts and returned requests.
create or replace function public.pr_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.pr_workflow', true) = 'on' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then raise exception 'لا يُحذف إلا طلب في المسودة'; end if;
    return old;
  end if;
  if old.status not in ('draft','returned') then raise exception 'الطلب % لا يُعدَّل بعد إرساله', coalesce(old.req_no, ''); end if;
  if new.status is distinct from old.status or new.requested_by is distinct from old.requested_by
     or new.req_no is distinct from old.req_no or new.approvals_done is distinct from old.approvals_done
     or new.reviewed_by is distinct from old.reviewed_by or new.approved_by is distinct from old.approved_by
     or new.final_approved_by is distinct from old.final_approved_by or new.voucher_id is distinct from old.voucher_id then
    raise exception 'تغيير حالة الطلب يتم عبر دورة الاعتماد فقط';
  end if;
  return new;
end $$;
create trigger pr_guard before update or delete on public.payment_requests for each row execute function public.pr_guard();

create or replace function public.pr_can_see(p_req uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.payment_requests r
     where r.id = p_req and public.has_company(r.company_id)
       and (r.requested_by = auth.uid() or public.has_cap('pr.view_all') or public.has_cap('pr.review')
            or public.has_cap('pr.approve') or public.has_cap('voucher.issue')))
$$;

alter table public.payment_requests enable row level security;
alter table public.request_events   enable row level security;
-- checks the row's own columns (not pr_can_see), so INSERT ... RETURNING can see the row it just created
create policy pr_select on public.payment_requests for select
  using (public.has_company(company_id)
         and (requested_by = auth.uid() or public.has_cap('pr.view_all') or public.has_cap('pr.review')
              or public.has_cap('pr.approve') or public.has_cap('voucher.issue')));
create policy pr_insert on public.payment_requests for insert
  with check (public.has_cap('pr.create') and public.has_company(company_id));
create policy pr_update on public.payment_requests for update
  using (requested_by = auth.uid()) with check (requested_by = auth.uid() and public.has_company(company_id));
create policy pr_delete on public.payment_requests for delete using (requested_by = auth.uid());
create policy re_select on public.request_events for select using (public.pr_can_see(request_id));

-- ---------------------------------------------------------------------
-- 8. Attachments (several per document)
-- ---------------------------------------------------------------------
create table public.attachments (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies(id),
  entity_type  text not null check (entity_type in ('payment_request','voucher','journal_entry')),
  entity_id    uuid not null,
  file_path    text not null,
  file_name    text,
  mime_type    text,
  size_bytes   bigint,
  uploaded_by  uuid references public.profiles(id) default auth.uid(),
  uploaded_at  timestamptz not null default now()
);
create index on public.attachments (entity_type, entity_id);

create or replace function public.att_can_see(p_type text, p_id uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return case p_type
    when 'payment_request' then public.pr_can_see(p_id)
    when 'voucher' then exists (select 1 from public.vouchers v where v.id = p_id and public.has_company(v.company_id)
                                 and (public.can('finance','view') or public.has_cap('voucher.issue')))
    when 'journal_entry' then exists (select 1 from public.journal_entries e where e.id = p_id)
    else false end;
end $$;
-- Files can be added to a request only while it is a draft or returned; to vouchers/entries by finance.
create or replace function public.att_can_add(p_type text, p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case p_type
    when 'payment_request' then exists (select 1 from public.payment_requests r where r.id = p_id
                                         and ((r.requested_by = auth.uid() and r.status in ('draft','returned'))
                                              or public.has_cap('pr.review')))
    when 'voucher' then public.has_cap('voucher.issue')
    when 'journal_entry' then public.can('finance','create')
    else false end
$$;

alter table public.attachments enable row level security;
create policy att_select on public.attachments for select using (public.has_company(company_id) and public.att_can_see(entity_type, entity_id));
create policy att_insert on public.attachments for insert
  with check (public.has_company(company_id) and public.att_can_add(entity_type, entity_id) and uploaded_by = auth.uid());
-- Removing a file is possible only from a request that is still editable by its owner. Nothing else is ever deleted.
create policy att_delete on public.attachments for delete
  using (entity_type = 'payment_request' and uploaded_by = auth.uid()
         and exists (select 1 from public.payment_requests r where r.id = entity_id and r.status in ('draft','returned')));

-- ---------------------------------------------------------------------
-- 9. Vouchers (سندات الصرف والقبض)
-- ---------------------------------------------------------------------
create table public.vouchers (
  id                 uuid primary key default gen_random_uuid(),
  voucher_no         text not null unique,
  type               text not null check (type in ('payment','receipt')),
  company_id         uuid not null references public.companies(id),
  voucher_date       date not null,
  amount             numeric(16,3) not null check (amount > 0),
  method             text not null default 'cash' check (method in ('cash','bank_transfer','cheque','knet','other')),
  cash_account_id    uuid not null references public.gl_accounts(id),
  counter_account_id uuid not null references public.gl_accounts(id),
  employee_id        uuid references public.employees(id),
  party_id           uuid references public.parties(id),
  payee_name         text,
  cost_center_id     uuid references public.cost_centers(id),
  vehicle_id         uuid references public.vehicles(id),
  description        text not null,
  reference          text,        -- cheque / transfer number
  request_id         uuid references public.payment_requests(id),
  entry_id           uuid references public.journal_entries(id),
  status             text not null default 'issued' check (status in ('issued','cancelled')),
  issued_by          uuid references public.profiles(id),
  issued_at          timestamptz not null default now(),
  cancelled_by       uuid references public.profiles(id),
  cancelled_at       timestamptz,
  cancel_reason      text,
  cancel_entry_id    uuid references public.journal_entries(id)
);
create index on public.vouchers (company_id, type, voucher_date);
alter table public.payment_requests add constraint pr_voucher_fk foreign key (voucher_id) references public.vouchers(id);

alter table public.vouchers enable row level security;
create policy v_select on public.vouchers for select
  using (public.has_company(company_id) and (public.can('finance','view') or public.has_cap('voucher.issue')
         or exists (select 1 from public.payment_requests r where r.id = request_id and r.requested_by = auth.uid())));
-- vouchers are written only by the functions below (no insert/update/delete policies)

-- ---------------------------------------------------------------------
-- 10. Workflow functions
-- ---------------------------------------------------------------------
create or replace function public.pr_log(p_req uuid, p_action text, p_from text, p_to text, p_comment text) returns void
language sql security definer set search_path = public as $$
  insert into public.request_events (request_id, action, from_status, to_status, comment) values (p_req, p_action, p_from, p_to, p_comment)
$$;
revoke execute on function public.pr_log(uuid, text, text, text, text) from public, anon, authenticated;

create or replace function public.pr_submit(p_req uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r public.payment_requests; s public.finance_settings; v_link text;
begin
  select * into r from public.payment_requests where id = p_req for update;
  if r.id is null or r.requested_by <> auth.uid() then raise exception 'الطلب غير موجود'; end if;
  if r.status not in ('draft','returned') then raise exception 'الطلب ليس مسودة'; end if;
  select * into s from public.finance_settings where id = 1;
  if s.require_attachment and not exists (select 1 from public.attachments where entity_type = 'payment_request' and entity_id = p_req) then
    raise exception 'يجب إرفاق فاتورة أو مستند مؤيد قبل الإرسال';
  end if;
  if r.payee_type = 'employee' and r.employee_id is null then raise exception 'اختر الموظف أو السائق المستفيد'; end if;
  if r.payee_type = 'party' and r.party_id is null then raise exception 'اختر الجهة المستفيدة'; end if;
  if not (select is_postable and is_active from public.gl_accounts where id = r.account_id) then raise exception 'بند الصرف غير صالح'; end if;
  perform set_config('app.pr_workflow','on', true);
  update public.payment_requests set
     status = 'submitted', submitted_at = now(), approvals_done = 0,
     reviewed_by = null, reviewed_at = null, approved_by = null, approved_at = null, final_approved_by = null, final_approved_at = null,
     req_no = coalesce(req_no, public.next_doc_no('PR', request_date)),
     required_approvals = case when amount >= s.gm_approval_above and public.app_role() <> 'gm' then 2 else 1 end
   where id = p_req returning * into r;
  perform public.pr_log(p_req, 'submitted', 'draft', 'submitted', null); -- from draft or returned
  v_link := '/finance/requests/' || p_req;
  perform public.notify_cap('pr.review', r.company_id, 'طلب صرف جديد للمراجعة ' || r.req_no, r.description || ' — ' || r.amount || ' د.ك', v_link, r.requested_by);
  return r.req_no;
end $$;

-- p_decision: approve | return | reject
create or replace function public.pr_review(p_req uuid, p_decision text, p_comment text default null) returns text
language plpgsql security definer set search_path = public as $$
declare r public.payment_requests; v_link text;
begin
  select * into r from public.payment_requests where id = p_req for update;
  if r.id is null or not public.has_company(r.company_id) then raise exception 'الطلب غير موجود'; end if;
  if r.status <> 'submitted' then raise exception 'الطلب ليس بانتظار المراجعة'; end if;
  if not public.has_cap('pr.review') then raise exception 'لا تملك صلاحية المراجعة'; end if;
  if r.requested_by = auth.uid() then raise exception 'لا يمكنك مراجعة طلبك بنفسك'; end if;
  if p_decision in ('return','reject') and coalesce(trim(p_comment), '') = '' then raise exception 'اكتب السبب'; end if;
  perform set_config('app.pr_workflow','on', true);
  v_link := '/finance/requests/' || p_req;
  if p_decision = 'approve' then
    update public.payment_requests set status = 'reviewed', reviewed_by = auth.uid(), reviewed_at = now(), last_comment = p_comment where id = p_req;
    perform public.pr_log(p_req, 'reviewed', 'submitted', 'reviewed', p_comment);
    perform public.notify_cap('pr.approve', r.company_id, 'طلب صرف بانتظار اعتمادك ' || r.req_no, r.description || ' — ' || r.amount || ' د.ك', v_link, r.requested_by);
    perform public.notify_user(r.requested_by, 'تمت مراجعة طلبك ' || r.req_no, 'أُحيل إلى الاعتماد', v_link);
    return 'reviewed';
  elsif p_decision = 'return' then
    update public.payment_requests set status = 'returned', last_comment = p_comment where id = p_req;
    perform public.pr_log(p_req, 'returned', 'submitted', 'returned', p_comment);
    perform public.notify_user(r.requested_by, 'أُعيد طلبك للتعديل ' || r.req_no, p_comment, v_link);
    return 'returned';
  elsif p_decision = 'reject' then
    update public.payment_requests set status = 'rejected', last_comment = p_comment where id = p_req;
    perform public.pr_log(p_req, 'rejected', 'submitted', 'rejected', p_comment);
    perform public.notify_user(r.requested_by, 'رُفض طلبك ' || r.req_no, p_comment, v_link);
    return 'rejected';
  end if;
  raise exception 'قرار غير معروف';
end $$;

create or replace function public.pr_approve(p_req uuid, p_decision text, p_comment text default null) returns text
language plpgsql security definer set search_path = public as $$
declare r public.payment_requests; me text := public.app_role(); v_link text;
begin
  select * into r from public.payment_requests where id = p_req for update;
  if r.id is null or not public.has_company(r.company_id) then raise exception 'الطلب غير موجود'; end if;
  if r.status <> 'reviewed' then raise exception 'الطلب ليس بانتظار الاعتماد'; end if;
  if r.requested_by = auth.uid() then raise exception 'لا يمكنك اعتماد طلبك بنفسك'; end if;
  if r.reviewed_by = auth.uid() then raise exception 'المراجع لا يعتمد نفس الطلب (فصل المهام)'; end if;
  if r.approvals_done >= 1 then
    -- second (final) approval: general manager only, and not the same person as the first approver
    if me <> 'gm' then raise exception 'الاعتماد النهائي لهذا المبلغ للمدير العام'; end if;
    if r.approved_by = auth.uid() then raise exception 'لا يعتمد نفس الشخص مرتين'; end if;
  elsif not public.has_cap('pr.approve') then raise exception 'لا تملك صلاحية الاعتماد';
  end if;
  if p_decision in ('return','reject') and coalesce(trim(p_comment), '') = '' then raise exception 'اكتب السبب'; end if;
  perform set_config('app.pr_workflow','on', true);
  v_link := '/finance/requests/' || p_req;
  if p_decision = 'approve' then
    if r.approvals_done = 0 then
      update public.payment_requests set approvals_done = 1, approved_by = auth.uid(), approved_at = now(), last_comment = p_comment
       where id = p_req returning * into r;
      perform public.pr_log(p_req, 'approved', 'reviewed', 'reviewed', p_comment);
    else
      update public.payment_requests set approvals_done = 2, final_approved_by = auth.uid(), final_approved_at = now(), last_comment = p_comment
       where id = p_req returning * into r;
      perform public.pr_log(p_req, 'final_approved', 'reviewed', 'reviewed', p_comment);
    end if;
    if r.approvals_done >= r.required_approvals then
      update public.payment_requests set status = 'approved' where id = p_req;
      perform public.pr_log(p_req, 'ready_for_payment', 'reviewed', 'approved', null);
      perform public.notify_user(r.requested_by, 'اعتُمد طلبك ' || r.req_no, 'بانتظار إصدار سند الصرف', v_link);
      perform public.notify_cap('voucher.issue', r.company_id, 'طلب معتمد جاهز للصرف ' || r.req_no, r.description || ' — ' || r.amount || ' د.ك', v_link, r.requested_by);
      return 'approved';
    end if;
    insert into public.notifications (user_id, title, body, link)
      select p.id, 'طلب صرف يحتاج اعتمادك النهائي ' || r.req_no, r.description || ' — ' || r.amount || ' د.ك', v_link
        from public.profiles p where p.role = 'gm' and p.is_active and p.id <> auth.uid()
         and not exists (select 1 from public.notifications n where n.user_id = p.id and n.link = v_link and n.read_at is null);
    return 'partially_approved';
  elsif p_decision = 'return' then
    update public.payment_requests set status = 'returned', approvals_done = 0, last_comment = p_comment where id = p_req;
    perform public.pr_log(p_req, 'returned', 'reviewed', 'returned', p_comment);
    perform public.notify_user(r.requested_by, 'أُعيد طلبك للتعديل ' || r.req_no, p_comment, v_link);
    return 'returned';
  elsif p_decision = 'reject' then
    update public.payment_requests set status = 'rejected', last_comment = p_comment where id = p_req;
    perform public.pr_log(p_req, 'rejected', 'reviewed', 'rejected', p_comment);
    perform public.notify_user(r.requested_by, 'رُفض طلبك ' || r.req_no, p_comment, v_link);
    return 'rejected';
  end if;
  raise exception 'قرار غير معروف';
end $$;

create or replace function public.pr_cancel(p_req uuid, p_comment text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.payment_requests;
begin
  select * into r from public.payment_requests where id = p_req for update;
  if r.id is null or r.requested_by <> auth.uid() then raise exception 'الطلب غير موجود'; end if;
  if r.status not in ('submitted','returned') then raise exception 'لا يمكن إلغاء الطلب في هذه المرحلة'; end if;
  perform set_config('app.pr_workflow','on', true);
  update public.payment_requests set status = 'cancelled', last_comment = p_comment where id = p_req;
  perform public.pr_log(p_req, 'cancelled', r.status, 'cancelled', p_comment);
end $$;

-- Create a posted journal entry for a voucher (2 lines). Internal.
create or replace function public.v_post_entry(
  p_company uuid, p_date date, p_desc text, p_ref text, p_source text, p_amount numeric,
  p_dr_account uuid, p_cr_account uuid, p_employee uuid, p_party uuid, p_cc uuid, p_vehicle uuid,
  p_dims_on_debit boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  if not public.je_period_open(p_company, p_date) then raise exception 'الفترة المالية مقفلة'; end if;
  perform set_config('app.je_workflow','on', true);
  insert into public.journal_entries (company_id, entry_date, description, reference, source, status, total,
                                      created_by, submitted_at, approved_by, approved_at, posted_by, posted_at, required_levels, approved_levels)
  values (p_company, p_date, p_desc, p_ref, p_source, 'posted', p_amount, auth.uid(), now(), auth.uid(), now(), auth.uid(), now(), 1, 1)
  returning id into eid;
  insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description, employee_id, party_id, cost_center_id, vehicle_id)
  values
   (eid, 1, p_dr_account, p_amount, 0, p_desc,
      case when p_dims_on_debit then p_employee end, case when p_dims_on_debit then p_party end,
      case when p_dims_on_debit then p_cc end, case when p_dims_on_debit then p_vehicle end),
   (eid, 2, p_cr_account, 0, p_amount, p_desc,
      case when not p_dims_on_debit then p_employee end, case when not p_dims_on_debit then p_party end,
      case when not p_dims_on_debit then p_cc end, case when not p_dims_on_debit then p_vehicle end);
  return eid;
end $$;
revoke execute on function public.v_post_entry(uuid, date, text, text, text, numeric, uuid, uuid, uuid, uuid, uuid, uuid, boolean) from public, anon, authenticated;

-- Payment voucher: only from an approved request, by someone other than the requester.
create or replace function public.pv_issue(p_req uuid, p_cash_account uuid, p_method text, p_date date, p_reference text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare r public.payment_requests; vid uuid; vno text; eid uuid; payee text;
begin
  select * into r from public.payment_requests where id = p_req for update;
  if r.id is null or not public.has_company(r.company_id) then raise exception 'الطلب غير موجود'; end if;
  if r.status <> 'approved' then raise exception 'لا يُصرف إلا طلب معتمد'; end if;
  if not public.has_cap('voucher.issue') then raise exception 'لا تملك صلاحية إصدار السندات'; end if;
  if r.requested_by = auth.uid() then raise exception 'مقدم الطلب لا يصدر سند صرف لطلبه'; end if;
  if not coalesce((select is_cash and is_active from public.gl_accounts where id = p_cash_account), false) then
    raise exception 'اختر الصندوق أو البنك';
  end if;
  payee := coalesce(r.payee_name, (select full_name_ar from public.employees where id = r.employee_id),
                    (select name from public.parties where id = r.party_id));
  vno := public.next_doc_no('PV', p_date);
  eid := public.v_post_entry(r.company_id, p_date, 'سند صرف ' || vno || ' — ' || r.description, coalesce(p_reference, r.req_no),
                             'payment_voucher', r.amount, r.account_id, p_cash_account, r.employee_id, r.party_id, r.cost_center_id, r.vehicle_id, true);
  insert into public.vouchers (voucher_no, type, company_id, voucher_date, amount, method, cash_account_id, counter_account_id,
                               employee_id, party_id, payee_name, cost_center_id, vehicle_id, description, reference, request_id, entry_id, issued_by)
  values (vno, 'payment', r.company_id, p_date, r.amount, coalesce(p_method, 'cash'), p_cash_account, r.account_id,
          r.employee_id, r.party_id, payee, r.cost_center_id, r.vehicle_id, r.description, p_reference, r.id, eid, auth.uid())
  returning id into vid;
  update public.journal_entries set source_id = vid where id = eid;
  -- the approval trail of the request becomes the approval trail of the entry
  insert into public.journal_approvals (entry_id, level, decision, actor, comment, at)
  select eid, 0, 'submitted', r.requested_by, 'طلب الصرف ' || r.req_no, coalesce(r.submitted_at, now())
  union all select eid, 1, 'approved', r.reviewed_by, 'مراجعة الإدارة المالية', r.reviewed_at where r.reviewed_by is not null
  union all select eid, 2, 'approved', r.approved_by, 'اعتماد الطلب', r.approved_at where r.approved_by is not null
  union all select eid, 3, 'approved', r.final_approved_by, 'الاعتماد النهائي', r.final_approved_at where r.final_approved_by is not null
  union all select eid, 99, 'posted', auth.uid(), 'سند صرف ' || vno, now();
  perform set_config('app.pr_workflow','on', true);
  update public.payment_requests set status = 'paid', paid_at = now(), voucher_id = vid where id = p_req;
  perform public.pr_log(p_req, 'paid', 'approved', 'paid', 'سند صرف ' || vno);
  perform public.notify_user(r.requested_by, 'صُرف طلبك ' || r.req_no, 'سند صرف ' || vno, '/finance/vouchers/' || vid);
  return vid;
end $$;

-- Receipt voucher: money received (from a driver, a platform, a customer…)
create or replace function public.rv_issue(
  p_company uuid, p_date date, p_amount numeric, p_method text, p_cash_account uuid, p_counter_account uuid,
  p_employee uuid, p_party uuid, p_payer text, p_description text, p_reference text default null, p_cost_center uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare vid uuid; vno text; eid uuid; acc public.gl_accounts;
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not public.has_cap('voucher.issue') then raise exception 'لا تملك صلاحية إصدار السندات'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'اكتب البيان'; end if;
  if not coalesce((select is_cash and is_active from public.gl_accounts where id = p_cash_account), false) then
    raise exception 'اختر الصندوق أو البنك';
  end if;
  select * into acc from public.gl_accounts where id = p_counter_account;
  if acc.id is null or not acc.is_postable or acc.is_cash then raise exception 'الحساب المقابل غير صالح'; end if;
  if acc.subledger = 'employee' and p_employee is null then raise exception 'هذا الحساب يحتاج تحديد الموظف أو السائق'; end if;
  if acc.subledger = 'party' and p_party is null then raise exception 'هذا الحساب يحتاج تحديد الجهة'; end if;
  vno := public.next_doc_no('RV', p_date);
  eid := public.v_post_entry(p_company, p_date, 'سند قبض ' || vno || ' — ' || p_description, p_reference, 'receipt_voucher',
                             round(p_amount, 3), p_cash_account, p_counter_account, p_employee, p_party, p_cost_center, null, false);
  insert into public.vouchers (voucher_no, type, company_id, voucher_date, amount, method, cash_account_id, counter_account_id,
                               employee_id, party_id, payee_name, cost_center_id, description, reference, entry_id, issued_by)
  values (vno, 'receipt', p_company, p_date, round(p_amount, 3), coalesce(p_method, 'cash'), p_cash_account, p_counter_account,
          p_employee, p_party, coalesce(p_payer, (select full_name_ar from public.employees where id = p_employee),
                                        (select name from public.parties where id = p_party)),
          p_cost_center, p_description, p_reference, eid, auth.uid())
  returning id into vid;
  update public.journal_entries set source_id = vid where id = eid;
  insert into public.journal_approvals (entry_id, level, decision, comment) values (eid, 99, 'posted', 'سند قبض ' || vno);
  return vid;
end $$;

-- Cancel a voucher: never edited or deleted, reversed by an opposite posted entry.
create or replace function public.voucher_cancel(p_voucher uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v public.vouchers; rid uuid;
begin
  select * into v from public.vouchers where id = p_voucher for update;
  if v.id is null or not public.has_company(v.company_id) then raise exception 'السند غير موجود'; end if;
  if v.status <> 'issued' then raise exception 'السند ملغى مسبقاً'; end if;
  if not public.has_cap('voucher.cancel') then raise exception 'لا تملك صلاحية إلغاء السندات'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب الإلغاء'; end if;
  perform set_config('app.voucher_cancel','on', true);
  -- je_reverse checks finance edit permission; voucher.cancel is the permission that matters here
  perform set_config('app.je_workflow','on', true);
  rid := public.je_reverse_internal(v.entry_id, current_date, 'إلغاء ' || v.voucher_no || ': ' || p_reason);
  update public.vouchers set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), cancel_reason = p_reason, cancel_entry_id = rid
   where id = p_voucher;
  if v.request_id is not null then
    perform set_config('app.pr_workflow','on', true);
    update public.payment_requests set status = 'approved', voucher_id = null, paid_at = null where id = v.request_id;
    perform public.pr_log(v.request_id, 'voucher_cancelled', 'paid', 'approved', v.voucher_no || ': ' || p_reason);
  end if;
  return rid;
end $$;

-- Reversal without the finance-module check (callers do their own permission check).
create or replace function public.je_reverse_internal(p_entry uuid, p_date date, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries; new_id uuid;
begin
  select * into e from public.journal_entries where id = p_entry for update;
  if e.status <> 'posted' then raise exception 'لا يُعكس إلا قيد مُرحَّل'; end if;
  if not public.je_period_open(e.company_id, p_date) then raise exception 'الفترة المالية مقفلة'; end if;
  perform set_config('app.je_workflow','on', true);
  insert into public.journal_entries (company_id, entry_date, description, reference, source, status, total,
                                      reverses_entry_id, created_by, posted_by, posted_at, approved_by, approved_at)
  values (e.company_id, p_date, 'عكس القيد ' || e.entry_no || ' — ' || p_reason, e.reference,
          'reversal', 'posted', e.total, e.id, auth.uid(), auth.uid(), now(), auth.uid(), now())
  returning id into new_id;
  insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description,
                                    cost_center_id, employee_id, vehicle_id, group_id, platform, party_id)
  select new_id, line_no, account_id, credit, debit, description, cost_center_id, employee_id, vehicle_id, group_id, platform, party_id
    from public.journal_lines where entry_id = e.id;
  update public.journal_entries set status = 'reversed', reversed_by_entry_id = new_id where id = e.id;
  insert into public.journal_approvals (entry_id, level, decision, comment) values (e.id, 99, 'reversed', p_reason);
  return new_id;
end $$;
revoke execute on function public.je_reverse_internal(uuid, date, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 11. Reporting functions (security invoker: RLS applies)
-- ---------------------------------------------------------------------
-- Balances per employee or party on sub-ledger accounts
create or replace function public.subledger_totals(p_kind text, p_company uuid, p_from date, p_to date)
returns table (holder_id uuid, opening numeric, debit numeric, credit numeric)
language sql stable security invoker set search_path = public as $$
  select case when p_kind = 'employee' then l.employee_id else l.party_id end,
         sum(case when p_from is not null and e.entry_date < p_from then l.debit - l.credit else 0 end),
         sum(case when p_from is null or e.entry_date >= p_from then l.debit else 0 end),
         sum(case when p_from is null or e.entry_date >= p_from then l.credit else 0 end)
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  join public.gl_accounts a on a.id = l.account_id
  where e.status in ('posted','reversed') and a.subledger = p_kind
    and (p_company is null or e.company_id = p_company)
    and e.entry_date <= p_to
    and (case when p_kind = 'employee' then l.employee_id else l.party_id end) is not null
  group by 1
$$;

-- Cash flow (direct method): every non-cash line of an entry that moves cash, by category
create or replace function public.cash_flow(p_company uuid, p_from date, p_to date)
returns table (category text, account_id uuid, amount numeric)
language sql stable security invoker set search_path = public as $$
  with cash_entries as (
    select e.id from public.journal_entries e
     where e.status in ('posted','reversed') and e.entry_date between p_from and p_to
       and (p_company is null or e.company_id = p_company)
       and exists (select 1 from public.journal_lines l join public.gl_accounts a on a.id = l.account_id
                    where l.entry_id = e.id and a.is_cash)
  )
  select a.cf_category, a.id, sum(l.credit - l.debit)
    from public.journal_lines l join public.gl_accounts a on a.id = l.account_id
   where l.entry_id in (select id from cash_entries) and not a.is_cash
   group by 1, 2
$$;

-- ---------------------------------------------------------------------
-- 12. Audit trail on every new table
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['parties','payment_requests','attachments','vouchers','role_capabilities','user_capabilities','finance_settings'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$s
                    for each row execute function public.audit()', t);
  end loop;
end $$;
-- finance_settings / role_capabilities have no uuid id column: audit() reads new.id, so use a keyless variant
create or replace function public.audit_keyless() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (user_id, table_name, record_id, action, old_data, new_data)
  values (auth.uid(), tg_table_name, null, tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
drop trigger audit_finance_settings on public.finance_settings;
drop trigger audit_role_capabilities on public.role_capabilities;
drop trigger audit_user_capabilities on public.user_capabilities;
create trigger audit_finance_settings after insert or update or delete on public.finance_settings for each row execute function public.audit_keyless();
create trigger audit_role_capabilities after insert or update or delete on public.role_capabilities for each row execute function public.audit_keyless();
create trigger audit_user_capabilities after insert or update or delete on public.user_capabilities for each row execute function public.audit_keyless();

-- Who can read the audit log: GM and holders of users.manage (existing policy kept for admins)
create policy audit_select_cap on public.audit_log for select using (public.has_cap('users.manage') or public.app_role() = 'gm');

-- ---------------------------------------------------------------------
-- 13. Profitability / spend by cost center and by department (adds two dimensions)
-- ---------------------------------------------------------------------
create or replace function public.gl_dimension_pnl(p_company uuid, p_from date, p_to date, p_dim text)
returns table (dim_id text, revenue numeric, expense numeric)
language sql stable security invoker set search_path = public as $$
  select case p_dim
           when 'employee'    then l.employee_id::text
           when 'vehicle'     then l.vehicle_id::text
           when 'group'       then l.group_id::text
           when 'platform'    then l.platform
           when 'cost_center' then l.cost_center_id::text
           when 'department'  then coalesce(nullif(emp.department, ''), case when l.employee_id is not null then emp.job_type end)
         end as dim_id,
         sum(case when a.type = 'revenue' then l.credit - l.debit else 0 end),
         sum(case when a.type = 'expense' then l.debit - l.credit else 0 end)
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  join public.gl_accounts a on a.id = l.account_id
  left join public.employees emp on emp.id = l.employee_id and p_dim = 'department'
  where e.status in ('posted','reversed')
    and a.type in ('revenue','expense')
    and (p_company is null or e.company_id = p_company)
    and e.entry_date between p_from and p_to
  group by 1
$$;

-- ---------------------------------------------------------------------
-- 14. Names of the people on a document (requester, reviewer, approver…)
--     profiles are private to admins; this exposes only the display name.
-- ---------------------------------------------------------------------
create or replace function public.people_names(p_ids uuid[])
returns table (id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1))
    from public.profiles p
   where p.id = any(p_ids) and auth.uid() is not null
$$;
revoke execute on function public.people_names(uuid[]) from public, anon;
grant execute on function public.people_names(uuid[]) to authenticated;
