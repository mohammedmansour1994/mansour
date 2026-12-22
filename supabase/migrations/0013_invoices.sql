-- =====================================================================
-- 0013 — Invoices of customers and suppliers, archived by month with
--        their scans, and direct payment vouchers.
--
-- Only adds things: no existing row is changed or deleted.
-- Needs 0001–0003. Works with or without 0006–0012.
-- Scans are stored in the private "files" bucket under
-- "<company_id>/finance/invoices/…", which follows the finance permission.
-- =====================================================================

create table if not exists public.invoices (
  id             uuid primary key default gen_random_uuid(),
  serial         text not null unique,                 -- INV-2026-00001 (sales) / BILL-2026-00001 (purchase)
  company_id     uuid not null references public.companies(id),
  direction      text not null check (direction in ('sales','purchase')),
  party_id       uuid not null references public.parties(id),
  period         date not null check (extract(day from period) = 1),   -- the month the invoice belongs to
  invoice_date   date not null,
  due_date       date,
  reference      text,                                 -- the number printed on the supplier's / platform's invoice
  description    text,
  lines          jsonb not null default '[]'::jsonb,   -- [{"d": text, "q": number, "p": number}]
  amount         numeric(16,3) not null check (amount > 0),
  account_id     uuid references public.gl_accounts(id),
  entry_id       uuid references public.journal_entries(id) on delete set null,   -- empty = archive only
  status         text not null default 'active' check (status in ('active','cancelled')),
  created_by     uuid references public.profiles(id) default auth.uid(),
  created_at     timestamptz not null default now(),
  cancelled_by   uuid references public.profiles(id),
  cancelled_at   timestamptz,
  cancel_reason  text
);
create index if not exists invoices_period_idx on public.invoices (company_id, period);
create index if not exists invoices_party_idx  on public.invoices (party_id);

alter table public.invoices enable row level security;
drop policy if exists invoices_select on public.invoices;
create policy invoices_select on public.invoices for select to authenticated
  using (public.has_company(company_id) and public.can('finance','view'));
-- written only by the functions below (no insert / update / delete policies)

alter table public.vouchers add column if not exists invoice_id uuid references public.invoices(id);
create index if not exists vouchers_invoice_idx on public.vouchers (invoice_id);

drop trigger if exists audit_invoices on public.invoices;
create trigger audit_invoices after insert or update or delete on public.invoices
  for each row execute function public.audit();

-- ---------------------------------------------------------------------
-- Scans: the attachments table accepts invoices too
-- ---------------------------------------------------------------------
alter table public.attachments drop constraint if exists attachments_entity_type_check;
alter table public.attachments add constraint attachments_entity_type_check
  check (entity_type in ('payment_request','voucher','journal_entry','invoice'));

create or replace function public.att_can_see(p_type text, p_id uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return case p_type
    when 'payment_request' then public.pr_can_see(p_id)
    when 'voucher' then exists (select 1 from public.vouchers v where v.id = p_id and public.has_company(v.company_id)
                                 and (public.can('finance','view') or public.has_cap('voucher.issue')))
    when 'journal_entry' then exists (select 1 from public.journal_entries e where e.id = p_id)
    when 'invoice' then exists (select 1 from public.invoices i where i.id = p_id and public.has_company(i.company_id)
                                 and public.can('finance','view'))
    else false end;
end $$;

create or replace function public.att_can_add(p_type text, p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case p_type
    when 'payment_request' then exists (select 1 from public.payment_requests r where r.id = p_id
                                         and ((r.requested_by = auth.uid() and r.status in ('draft','returned'))
                                              or public.has_cap('pr.review')))
    when 'voucher' then public.has_cap('voucher.issue')
    when 'journal_entry' then public.can('finance','create')
    when 'invoice' then exists (select 1 from public.invoices i where i.id = p_id and public.has_company(i.company_id)
                                 and public.can('finance','create'))
    else false end
$$;

-- ---------------------------------------------------------------------
-- Add an invoice. p_post = true also records it in the books:
--   sales:    Dr receivable (customer / platform)   Cr revenue account
--   purchase: Dr expense account                    Cr accounts payable (supplier)
-- The general manager's entry is posted at once; anyone else's waits for approval.
-- ---------------------------------------------------------------------
create or replace function public.invoice_create(
  p_company uuid, p_direction text, p_party uuid, p_period date, p_date date, p_amount numeric,
  p_due date default null, p_reference text default null, p_description text default null,
  p_lines jsonb default '[]'::jsonb, p_account uuid default null, p_post boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  pt public.parties; acc public.gl_accounts; ctl uuid; iid uuid; no text; eid uuid; txt text;
  amt numeric := round(coalesce(p_amount, 0), 3); sales boolean := p_direction = 'sales';
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not public.can('finance','create') then raise exception 'لا تملك صلاحية إضافة الفواتير'; end if;
  if p_direction not in ('sales','purchase') or p_direction is null then raise exception 'حدد نوع الفاتورة'; end if;
  if p_period is null or p_date is null then raise exception 'اختر شهر الفاتورة وتاريخها'; end if;
  if amt <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if jsonb_typeof(coalesce(p_lines, '[]'::jsonb)) <> 'array' then raise exception 'بنود الفاتورة غير صالحة'; end if;
  select * into pt from public.parties where id = p_party;
  if pt.id is null or (pt.company_id is not null and pt.company_id <> p_company) then raise exception 'اختر العميل أو المورد'; end if;

  no := public.next_doc_no(case when sales then 'INV' else 'BILL' end, p_date);
  if p_post then
    select * into acc from public.gl_accounts where id = p_account;
    if acc.id is null or not acc.is_postable or not acc.is_active
       or acc.type <> (case when sales then 'revenue' else 'expense' end) then
      raise exception 'اختر بند الفاتورة';
    end if;
    if sales then
      -- a platform with its own receivable account ("مستحقات طلبات") uses it
      select id into ctl from public.gl_accounts
       where subledger = 'party' and type = 'asset' and is_postable and is_active
         and (code = case when pt.kind = 'platform' then '1139' else '1160' end
              or (pt.kind = 'platform' and name_ar = 'مستحقات ' || trim(pt.name)))
       order by (name_ar = 'مستحقات ' || trim(pt.name)) desc limit 1;
    else
      select id into ctl from public.gl_accounts where code = '2110' and is_postable and is_active;
    end if;
    if ctl is null then raise exception 'حساب العملاء أو الموردين غير موجود في دليل الحسابات'; end if;
    txt := (case when sales then 'فاتورة ' else 'فاتورة مورد ' end) || no || ' — ' || pt.name || coalesce(' — ' || nullif(trim(p_description), ''), '');
    if public.app_role() = 'gm' then
      eid := public.v_post_entry(p_company, p_date, txt, p_reference, case when sales then 'ar' else 'ap' end, amt,
                                 case when sales then ctl else acc.id end, case when sales then acc.id else ctl end,
                                 null, p_party, null, null, sales);
      insert into public.journal_approvals (entry_id, level, decision, comment) values (eid, 99, 'posted', no);
    else
      if not public.je_period_open(p_company, p_date) then raise exception 'الفترة المالية مقفلة'; end if;
      perform set_config('app.je_workflow','on', true);
      insert into public.journal_entries (company_id, entry_date, description, reference, source, status, created_by)
      values (p_company, p_date, txt, p_reference, case when sales then 'ar' else 'ap' end, 'draft', auth.uid())
      returning id into eid;
      insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description, party_id) values
        (eid, 1, case when sales then ctl else acc.id end, amt, 0, txt, case when sales then p_party end),
        (eid, 2, case when sales then acc.id else ctl end, 0, amt, txt, case when not sales then p_party end);
      perform public.je_submit(eid);
    end if;
  end if;

  insert into public.invoices (serial, company_id, direction, party_id, period, invoice_date, due_date, reference, description,
                               lines, amount, account_id, entry_id, created_by)
  values (no, p_company, p_direction, p_party, date_trunc('month', p_period)::date, p_date, p_due, nullif(trim(p_reference), ''),
          nullif(trim(p_description), ''), coalesce(p_lines, '[]'::jsonb), amt, case when p_post then p_account end, eid, auth.uid())
  returning id into iid;
  if eid is not null then update public.journal_entries set source_id = iid where id = eid; end if;
  return iid;
end $$;

-- ---------------------------------------------------------------------
-- Payment voucher without a spend request. General manager only: everyone
-- else keeps going through request → review → approval → voucher.
-- ---------------------------------------------------------------------
create or replace function public.pv_direct(
  p_company uuid, p_date date, p_amount numeric, p_method text, p_cash_account uuid, p_counter_account uuid,
  p_employee uuid, p_party uuid, p_payee text, p_description text, p_reference text default null, p_cost_center uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare vid uuid; vno text; eid uuid; acc public.gl_accounts;
begin
  if public.app_role() is distinct from 'gm' then raise exception 'سند الصرف المباشر للمدير العام فقط. قدّم طلب صرف'; end if;
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if p_date is null then raise exception 'اختر التاريخ'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'اكتب البيان'; end if;
  if not coalesce((select is_cash and is_active from public.gl_accounts where id = p_cash_account), false) then
    raise exception 'اختر الصندوق أو البنك';
  end if;
  select * into acc from public.gl_accounts where id = p_counter_account;
  if acc.id is null or not acc.is_postable or not acc.is_active or acc.is_cash then raise exception 'الحساب المقابل غير صالح'; end if;
  if acc.subledger = 'employee' and p_employee is null then raise exception 'هذا الحساب يحتاج تحديد الموظف أو السائق'; end if;
  if acc.subledger = 'party' and p_party is null then raise exception 'هذا الحساب يحتاج تحديد الجهة'; end if;
  if p_party is not null and not exists (select 1 from public.parties where id = p_party and (company_id is null or company_id = p_company)) then
    raise exception 'الجهة غير موجودة';
  end if;
  if p_employee is not null and not exists (select 1 from public.employees where id = p_employee and company_id = p_company) then
    raise exception 'الموظف غير موجود في هذه الشركة';
  end if;
  vno := public.next_doc_no('PV', p_date);
  eid := public.v_post_entry(p_company, p_date, 'سند صرف ' || vno || ' — ' || p_description, p_reference, 'payment_voucher',
                             round(p_amount, 3), p_counter_account, p_cash_account, p_employee, p_party, p_cost_center, null, true);
  insert into public.vouchers (voucher_no, type, company_id, voucher_date, amount, method, cash_account_id, counter_account_id,
                               employee_id, party_id, payee_name, cost_center_id, description, reference, entry_id, issued_by)
  values (vno, 'payment', p_company, p_date, round(p_amount, 3), coalesce(p_method, 'cash'), p_cash_account, p_counter_account,
          p_employee, p_party, coalesce(nullif(trim(p_payee), ''), (select full_name_ar from public.employees where id = p_employee),
                                        (select name from public.parties where id = p_party)),
          p_cost_center, p_description, p_reference, eid, auth.uid())
  returning id into vid;
  update public.journal_entries set source_id = vid where id = eid;
  insert into public.journal_approvals (entry_id, level, decision, comment) values (eid, 99, 'posted', 'سند صرف ' || vno);
  return vid;
end $$;

-- ---------------------------------------------------------------------
-- Pay or collect an invoice (all of it or a part): issues the matching voucher
-- ---------------------------------------------------------------------
create or replace function public.invoice_settle(
  p_invoice uuid, p_date date, p_amount numeric, p_method text, p_cash_account uuid, p_reference text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare i public.invoices; paid numeric; ctl uuid; vid uuid; txt text;
begin
  select * into i from public.invoices where id = p_invoice for update;
  if i.id is null or not public.has_company(i.company_id) then raise exception 'الفاتورة غير موجودة'; end if;
  if i.status <> 'active' then raise exception 'الفاتورة ملغاة'; end if;
  if not exists (select 1 from public.journal_entries where id = i.entry_id and status = 'posted') then
    raise exception 'الفاتورة غير مرحّلة في الحسابات';
  end if;
  select coalesce(sum(amount), 0) into paid from public.vouchers where invoice_id = i.id and status = 'issued';
  if round(coalesce(p_amount, 0), 3) > i.amount - paid then raise exception 'المبلغ أكبر من المتبقي على الفاتورة: %', i.amount - paid; end if;
  -- the receivable / payable line of the invoice's own entry
  select account_id into ctl from public.journal_lines
   where entry_id = i.entry_id and party_id = i.party_id and (case when i.direction = 'sales' then debit else credit end) > 0 limit 1;
  txt := (case when i.direction = 'sales' then 'تحصيل فاتورة ' else 'سداد فاتورة ' end) || coalesce(i.reference, i.serial);
  if i.direction = 'sales' then
    vid := public.rv_issue(i.company_id, p_date, p_amount, p_method, p_cash_account, ctl, null, i.party_id, null, txt, p_reference, null);
  else
    vid := public.pv_direct(i.company_id, p_date, p_amount, p_method, p_cash_account, ctl, null, i.party_id, null, txt, p_reference, null);
  end if;
  update public.vouchers set invoice_id = i.id where id = vid;
  return vid;
end $$;

-- ---------------------------------------------------------------------
-- Cancel an invoice: it stays in the archive marked as cancelled, and its entry is reversed
-- ---------------------------------------------------------------------
create or replace function public.invoice_cancel(p_invoice uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare i public.invoices; st text;
begin
  select * into i from public.invoices where id = p_invoice for update;
  if i.id is null or not public.has_company(i.company_id) then raise exception 'الفاتورة غير موجودة'; end if;
  if i.status <> 'active' then raise exception 'الفاتورة ملغاة'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب الإلغاء'; end if;
  select status into st from public.journal_entries where id = i.entry_id;
  -- an invoice that never reached the books can be cancelled by whoever may edit finance
  if not (public.has_cap('voucher.cancel') or (coalesce(st, '') <> 'posted' and public.can('finance','edit'))) then
    raise exception 'لا تملك صلاحية إلغاء الفواتير';
  end if;
  if exists (select 1 from public.vouchers where invoice_id = i.id and status = 'issued') then
    raise exception 'ألغِ سندات هذه الفاتورة أولاً';
  end if;
  if st = 'posted' then
    perform public.je_reverse_internal(i.entry_id, current_date, 'إلغاء ' || i.serial || ': ' || p_reason);
  elsif st in ('draft','submitted','approved') then
    perform set_config('app.je_workflow','on', true);
    update public.journal_entries set status = 'rejected', rejected_reason = 'أُلغيت الفاتورة: ' || p_reason where id = i.entry_id;
  end if;
  update public.invoices set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), cancel_reason = p_reason where id = i.id;
end $$;

-- Months that have invoices, with count and totals (for the year view)
create or replace function public.invoice_months(p_company uuid, p_direction text default null, p_party uuid default null)
returns table (period date, direction text, n bigint, total numeric)
language sql stable security invoker set search_path = public as $$
  select i.period, i.direction, count(*), sum(i.amount) from public.invoices i
   where i.company_id = p_company and i.status = 'active'
     and (p_direction is null or i.direction = p_direction) and (p_party is null or i.party_id = p_party)
   group by 1, 2
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.invoice_create(uuid,text,uuid,date,date,numeric,date,text,text,jsonb,uuid,boolean)',
    'public.pv_direct(uuid,date,numeric,text,uuid,uuid,uuid,uuid,text,text,text,uuid)',
    'public.invoice_settle(uuid,date,numeric,text,uuid,text)',
    'public.invoice_cancel(uuid,text)',
    'public.invoice_months(uuid,text,uuid)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
