-- =====================================================================
-- 0014 — Finance, completed: customer and supplier files (credit limit,
--        payment terms), discount and tax on invoices, editing with a
--        history, credit / debit notes, aging, transfers between cash
--        accounts, bank reconciliation, year-end closing, audit trail.
--
-- Needs 0013. Adds things only; the one change to existing rows marks the
--        banks and cash boxes added by hand as cash accounts (section 2).
-- Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Customer and supplier files
-- ---------------------------------------------------------------------
alter table public.parties add column if not exists address      text;
alter table public.parties add column if not exists civil_id     text;
alter table public.parties add column if not exists tax_number   text;
alter table public.parties add column if not exists contact_name text;
alter table public.parties add column if not exists credit_limit numeric(16,3) check (credit_limit >= 0);
alter table public.parties add column if not exists payment_days int check (payment_days between 0 and 365);

-- ---------------------------------------------------------------------
-- 2. Accounts and kinds of entries
-- ---------------------------------------------------------------------
insert into public.gl_accounts (code, name_ar, name_en, type, parent_id, is_postable, sort)
select v.code, v.ar, v.en, v.type, p.id, true, v.sort
  from (values ('1180','ضريبة مشتريات قابلة للخصم','Input tax','asset','11',8),
               ('2180','ضريبة مبيعات مستحقة','Output tax payable','liability','21',8)) v(code, ar, en, type, parent, sort)
  join public.gl_accounts p on p.code = v.parent
on conflict (code) do nothing;

-- Banks and cash boxes added under 1110… / 1120… by hand were not marked as cash accounts,
-- so they could not be chosen to pay from or collect into.
update public.gl_accounts set is_cash = true
 where not is_cash and type = 'asset' and is_postable and code ~ '^11[12]0[0-9]{6}$';

alter table public.journal_entries drop constraint if exists journal_entries_source_check;
alter table public.journal_entries add constraint journal_entries_source_check
  check (source in ('manual','expense','revenue','payroll','ap','ar','asset','bank','reversal','opening',
                    'payment_voucher','receipt_voucher','employee','note','closing'));

-- ---------------------------------------------------------------------
-- 3. Invoices: amount = subtotal - discount + tax
-- ---------------------------------------------------------------------
alter table public.invoices add column if not exists subtotal   numeric(16,3);
alter table public.invoices add column if not exists discount   numeric(16,3) not null default 0 check (discount >= 0);
alter table public.invoices add column if not exists tax_rate   numeric(6,3)  not null default 0 check (tax_rate between 0 and 100);
alter table public.invoices add column if not exists tax_amount numeric(16,3) not null default 0 check (tax_amount >= 0);
alter table public.invoices add column if not exists updated_by uuid references public.profiles(id);
alter table public.invoices add column if not exists updated_at timestamptz;
update public.invoices set subtotal = amount where subtotal is null;

-- Credit notes (reduce what is owed) and debit notes (add to it)
create table if not exists public.invoice_notes (
  id             uuid primary key default gen_random_uuid(),
  serial         text not null unique,                 -- CN-2026-00001 (reduces) / DN-2026-00001 (adds)
  company_id     uuid not null references public.companies(id),
  direction      text not null check (direction in ('sales','purchase')),
  kind           text not null check (kind in ('reduce','add')),
  party_id       uuid not null references public.parties(id),
  invoice_id     uuid references public.invoices(id),
  note_date      date not null,
  subtotal       numeric(16,3) not null check (subtotal > 0),
  tax_rate       numeric(6,3)  not null default 0 check (tax_rate between 0 and 100),
  tax_amount     numeric(16,3) not null default 0 check (tax_amount >= 0),
  amount         numeric(16,3) not null check (amount > 0),
  reason         text not null,
  account_id     uuid not null references public.gl_accounts(id),
  entry_id       uuid references public.journal_entries(id) on delete set null,
  status         text not null default 'active' check (status in ('active','cancelled')),
  created_by     uuid references public.profiles(id) default auth.uid(),
  created_at     timestamptz not null default now(),
  cancelled_by   uuid references public.profiles(id),
  cancelled_at   timestamptz,
  cancel_reason  text
);
create index if not exists invoice_notes_party_idx   on public.invoice_notes (company_id, party_id);
create index if not exists invoice_notes_invoice_idx on public.invoice_notes (invoice_id);

-- ---------------------------------------------------------------------
-- 4. Bank reconciliation and closed years
-- ---------------------------------------------------------------------
create table if not exists public.bank_reconciliations (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references public.companies(id),
  account_id        uuid not null references public.gl_accounts(id),
  statement_date    date not null,
  statement_balance numeric(16,3) not null,
  book_balance      numeric(16,3) not null,
  lines_count       int not null default 0,
  note              text,
  created_by        uuid references public.profiles(id) default auth.uid(),
  created_at        timestamptz not null default now()
);
create index if not exists bank_recon_idx on public.bank_reconciliations (company_id, account_id, statement_date);
create table if not exists public.bank_cleared (
  line_id  uuid primary key references public.journal_lines(id),
  recon_id uuid not null references public.bank_reconciliations(id) on delete cascade
);
create index if not exists bank_cleared_recon_idx on public.bank_cleared (recon_id);

create table if not exists public.fiscal_years (
  company_id  uuid not null references public.companies(id) on delete cascade,
  year        int not null,
  net_profit  numeric(16,3) not null default 0,
  entry_id    uuid references public.journal_entries(id),
  closed_by   uuid references public.profiles(id) default auth.uid(),
  closed_at   timestamptz not null default now(),
  primary key (company_id, year)
);

-- Read by whoever may view finance; written only by the functions below.
do $$
declare t text;
begin
  foreach t in array array['invoice_notes','bank_reconciliations','fiscal_years'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated
                      using (public.has_company(company_id) and (select public.can(''finance'',''view'')))', t || '_select', t);
  end loop;
end $$;
alter table public.bank_cleared enable row level security;
drop policy if exists bank_cleared_select on public.bank_cleared;
create policy bank_cleared_select on public.bank_cleared for select to authenticated
  using (exists (select 1 from public.bank_reconciliations r where r.id = recon_id));
grant select on public.invoices, public.invoice_notes, public.bank_reconciliations, public.bank_cleared, public.fiscal_years to authenticated;

drop trigger if exists audit_invoice_notes on public.invoice_notes;
create trigger audit_invoice_notes after insert or update or delete on public.invoice_notes for each row execute function public.audit();
drop trigger if exists audit_bank_reconciliations on public.bank_reconciliations;
create trigger audit_bank_reconciliations after insert or update or delete on public.bank_reconciliations for each row execute function public.audit();
drop trigger if exists audit_fiscal_years on public.fiscal_years;
create trigger audit_fiscal_years after insert or update or delete on public.fiscal_years for each row execute function public.audit_keyless();
drop trigger if exists audit_fiscal_periods on public.fiscal_periods;
create trigger audit_fiscal_periods after insert or update or delete on public.fiscal_periods for each row execute function public.audit_keyless();
create index if not exists audit_log_record_idx on public.audit_log (table_name, record_id);
create index if not exists audit_log_at_idx on public.audit_log (at desc);

-- ---------------------------------------------------------------------
-- 5. The entry of a document changes only through its document
-- ---------------------------------------------------------------------
create or replace function public.je_doc_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare src uuid;
begin
  if current_setting('app.je_workflow', true) is distinct from 'on' then
    if tg_table_name = 'journal_entries' then
      src := old.source_id;
    else
      select source_id into src from public.journal_entries where id = coalesce(old.entry_id, new.entry_id);
    end if;
    if src is not null then raise exception 'هذا القيد تابع لمستند. عدّل المستند نفسه أو ألغِه'; end if;
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists je_doc_guard on public.journal_entries;
create trigger je_doc_guard before update or delete on public.journal_entries for each row execute function public.je_doc_guard();
drop trigger if exists je_doc_guard on public.journal_lines;
create trigger je_doc_guard before insert or update or delete on public.journal_lines for each row execute function public.je_doc_guard();

create or replace function public.je_reverse(p_entry uuid, p_date date default current_date, p_reason text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries;
begin
  select * into e from public.journal_entries where id = p_entry for update;
  if e.id is null or not public.has_company(e.company_id) then raise exception 'القيد غير موجود'; end if;
  if e.status <> 'posted' then raise exception 'لا يُعكس إلا قيد مُرحَّل'; end if;
  if not (public.app_role() = 'gm' or public.can('finance','edit')) then raise exception 'لا تملك صلاحية'; end if;
  if e.source in ('payment_voucher','receipt_voucher') and current_setting('app.voucher_cancel', true) is distinct from 'on' then
    raise exception 'قيد السند يُعكس بإلغاء السند نفسه';
  end if;
  if e.source = 'closing' then raise exception 'قيد الإقفال يُعكس بإعادة فتح السنة'; end if;
  if exists (select 1 from public.invoices where entry_id = e.id) then raise exception 'قيد الفاتورة يُعكس بإلغاء الفاتورة نفسها'; end if;
  if exists (select 1 from public.invoice_notes where entry_id = e.id) then raise exception 'قيد الإشعار يُعكس بإلغاء الإشعار نفسه'; end if;
  return public.je_reverse_internal(p_entry, p_date, coalesce(p_reason, '—'));
end $$;

-- ---------------------------------------------------------------------
-- 6. Internal helpers (not callable from outside)
-- ---------------------------------------------------------------------
-- Writes a balanced entry for a document. The general manager's is posted at once; anyone else's waits for approval.
-- p_lines: [{"a": account id, "d": debit, "c": credit, "p": party id}], zero lines are skipped.
create or replace function public.fin_post(
  p_company uuid, p_date date, p_desc text, p_ref text, p_source text, p_lines jsonb, p_source_id uuid, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare eid uuid; d numeric; c numeric; gm boolean := public.app_role() = 'gm';
begin
  if not public.je_period_open(p_company, p_date) then raise exception 'الفترة المالية مقفلة'; end if;
  select sum(coalesce((l->>'d')::numeric, 0)), sum(coalesce((l->>'c')::numeric, 0)) into d, c from jsonb_array_elements(p_lines) l;
  if d is distinct from c or coalesce(d, 0) <= 0 then raise exception 'القيد غير متوازن: مدين % ودائن %', d, c; end if;
  perform set_config('app.je_workflow','on', true);
  if gm then
    insert into public.journal_entries (company_id, entry_date, description, reference, source, source_id, status, total,
                                        created_by, submitted_at, approved_by, approved_at, posted_by, posted_at, required_levels, approved_levels)
    values (p_company, p_date, p_desc, p_ref, p_source, p_source_id, 'posted', d, auth.uid(), now(), auth.uid(), now(), auth.uid(), now(), 1, 1)
    returning id into eid;
  else
    insert into public.journal_entries (company_id, entry_date, description, reference, source, source_id, status, created_by)
    values (p_company, p_date, p_desc, p_ref, p_source, p_source_id, 'draft', auth.uid())
    returning id into eid;
  end if;
  insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description, party_id)
  select eid, row_number() over (order by l.n), (l.v->>'a')::uuid, coalesce((l.v->>'d')::numeric, 0), coalesce((l.v->>'c')::numeric, 0),
         p_desc, (l.v->>'p')::uuid
    from jsonb_array_elements(p_lines) with ordinality l(v, n)
   where coalesce((l.v->>'d')::numeric, 0) + coalesce((l.v->>'c')::numeric, 0) > 0;
  if gm then
    insert into public.journal_approvals (entry_id, level, decision, comment) values (eid, 99, 'posted', p_note);
  else
    perform public.je_submit(eid);
  end if;
  return eid;
end $$;

-- The account that carries what a customer owes us or what we owe a supplier. By code, so accounts can be renamed freely.
create or replace function public.party_control(p_direction text, p_party uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare pt public.parties; ctl uuid;
begin
  select * into pt from public.parties where id = p_party;
  select id into ctl from public.gl_accounts
   where is_postable and is_active
     and code = case when p_direction = 'purchase' then '2110'
                     when pt.kind <> 'platform' then '1160'
                     when trim(pt.name) = 'طلبات' then '1131'
                     when trim(pt.name) = 'كيتا' then '1132' else '1139' end;
  if ctl is null then raise exception 'حساب العملاء أو الموردين غير موجود في دليل الحسابات'; end if;
  return ctl;
end $$;

create or replace function public.tax_account(p_direction text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare a uuid;
begin
  select id into a from public.gl_accounts where code = case when p_direction = 'sales' then '2180' else '1180' end and is_postable and is_active;
  if a is null then raise exception 'حساب الضريبة غير موجود في دليل الحسابات'; end if;
  return a;
end $$;

-- Takes an entry out of the books: a posted one is reversed; one that never reached them is removed (the audit trail keeps it).
create or replace function public.fin_unpost(p_entry uuid, p_date date, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  select status into st from public.journal_entries where id = p_entry for update;
  if st = 'posted' then
    perform public.je_reverse_internal(p_entry, p_date, p_reason);
  elsif st in ('draft','submitted','approved','rejected') then
    perform set_config('app.je_workflow','on', true);
    delete from public.journal_entries where id = p_entry;
  end if;
end $$;

-- What is still to be paid on an invoice: its amount, plus and minus its notes, less its vouchers.
-- p_pending counts notes still waiting for approval too.
create or replace function public.invoice_left(p_invoice uuid, p_asof date default null, p_pending boolean default false) returns numeric
language sql stable security invoker set search_path = public as $$
  select i.amount
       + coalesce((select sum(case when n.kind = 'add' then n.amount else -n.amount end)
                     from public.invoice_notes n join public.journal_entries e on e.id = n.entry_id
                    where n.invoice_id = i.id and n.status = 'active' and (e.status = 'posted' or (p_pending and n.kind = 'reduce'))
                      and (p_asof is null or n.note_date <= p_asof)), 0)
       - coalesce((select sum(v.amount) from public.vouchers v
                    where v.invoice_id = i.id and v.status = 'issued' and (p_asof is null or v.voucher_date <= p_asof)), 0)
    from public.invoices i where i.id = p_invoice
$$;

-- ---------------------------------------------------------------------
-- 7. Add or edit an invoice
-- ---------------------------------------------------------------------
drop function if exists public.invoice_create(uuid,text,uuid,date,date,numeric,date,text,text,jsonb,uuid,boolean);

create or replace function public.invoice_save(
  p_id uuid, p_company uuid, p_direction text, p_party uuid, p_period date, p_date date, p_subtotal numeric,
  p_discount numeric default 0, p_tax_rate numeric default 0, p_due date default null, p_reference text default null,
  p_description text default null, p_lines jsonb default '[]'::jsonb, p_account uuid default null, p_post boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  o public.invoices; pt public.parties; acc public.gl_accounts; ctl uuid; iid uuid; no text; eid uuid; st text; txt text; owed numeric;
  sales boolean := p_direction = 'sales'; same boolean := false; due date := p_due;
  sub numeric := round(coalesce(p_subtotal, 0), 3); dis numeric := round(coalesce(p_discount, 0), 3); rate numeric := round(coalesce(p_tax_rate, 0), 3);
  tax numeric; amt numeric; net numeric;
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not public.can('finance', case when p_id is null then 'create' else 'edit' end) then raise exception 'لا تملك صلاحية إضافة الفواتير أو تعديلها'; end if;
  if p_direction not in ('sales','purchase') or p_direction is null then raise exception 'حدد نوع الفاتورة'; end if;
  if p_period is null or p_date is null then raise exception 'اختر شهر الفاتورة وتاريخها'; end if;
  if sub <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if dis < 0 or dis >= sub then raise exception 'الخصم يجب أن يكون أقل من مبلغ الفاتورة'; end if;
  if rate < 0 or rate > 100 then raise exception 'نسبة الضريبة غير صحيحة'; end if;
  if jsonb_typeof(coalesce(p_lines, '[]'::jsonb)) <> 'array' then raise exception 'بنود الفاتورة غير صالحة'; end if;
  net := sub - dis; tax := round(net * rate / 100, 3); amt := net + tax;
  select * into pt from public.parties where id = p_party;
  if pt.id is null or (pt.company_id is not null and pt.company_id <> p_company) then raise exception 'اختر العميل أو المورد'; end if;
  if due is null and pt.payment_days is not null then due := p_date + pt.payment_days; end if;
  if due < p_date then raise exception 'تاريخ الاستحقاق قبل تاريخ الفاتورة'; end if;

  if p_id is not null then
    select * into o from public.invoices where id = p_id for update;
    if o.id is null or o.company_id <> p_company or o.direction <> p_direction then raise exception 'الفاتورة غير موجودة'; end if;
    if o.status <> 'active' then raise exception 'الفاتورة ملغاة'; end if;
    select status into st from public.journal_entries where id = o.entry_id;
    if o.entry_id is not null and not p_post then raise exception 'الفاتورة مسجلة في الحسابات. ألغِها بدلاً من إزالتها من الحسابات'; end if;
    -- text, period, due date and items can change without touching the books
    same := o.party_id = p_party and o.invoice_date = p_date and o.amount = amt and o.tax_amount = tax
            and (not p_post or (o.entry_id is not null and st <> 'draft' and o.account_id is not distinct from p_account));
    if not same then
      if exists (select 1 from public.vouchers where invoice_id = o.id and status = 'issued') then
        raise exception 'الفاتورة عليها سندات. ألغِ السندات أولاً، أو اعمل إشعار خصم أو إضافة';
      end if;
      if exists (select 1 from public.invoice_notes where invoice_id = o.id and status = 'active') then
        raise exception 'الفاتورة عليها إشعارات. ألغِ الإشعارات أولاً';
      end if;
      if st = 'posted' and not public.has_cap('voucher.cancel') then raise exception 'تعديل فاتورة مُرحّلة يحتاج صلاحية إلغاء السندات'; end if;
    end if;
    no := o.serial; iid := o.id;
  else
    no := public.next_doc_no(case when sales then 'INV' else 'BILL' end, p_date);
    iid := gen_random_uuid();
  end if;

  if p_post then
    select * into acc from public.gl_accounts where id = p_account;
    if acc.id is null or not acc.is_postable or not acc.is_active or acc.type <> (case when sales then 'revenue' else 'expense' end) then
      raise exception 'اختر بند الفاتورة';
    end if;
  end if;

  if p_id is null then
    insert into public.invoices (id, serial, company_id, direction, party_id, period, invoice_date, due_date, reference, description, lines,
                                 subtotal, discount, tax_rate, tax_amount, amount, account_id, created_by)
    values (iid, no, p_company, p_direction, p_party, date_trunc('month', p_period)::date, p_date, due, nullif(trim(p_reference), ''),
            nullif(trim(p_description), ''), coalesce(p_lines, '[]'::jsonb), sub, dis, rate, tax, amt, case when p_post then p_account end, auth.uid());
  end if;

  if p_post and not same then
    if o.entry_id is not null then perform public.fin_unpost(o.entry_id, o.invoice_date, 'تعديل ' || no); end if;
    if sales and pt.credit_limit is not null and public.app_role() <> 'gm' then
      select coalesce(sum(l.debit - l.credit), 0) into owed
        from public.journal_lines l join public.journal_entries e on e.id = l.entry_id join public.gl_accounts a on a.id = l.account_id
       where l.party_id = p_party and e.company_id = p_company and e.status in ('posted','reversed') and a.subledger = 'party' and a.type = 'asset';
      if owed + amt > pt.credit_limit then
        raise exception 'الفاتورة تتجاوز حد الائتمان للعميل: الحد %، والرصيد الحالي %', pt.credit_limit, owed;
      end if;
    end if;
    ctl := public.party_control(p_direction, p_party);
    txt := (case when sales then 'فاتورة ' else 'فاتورة مورد ' end) || no || ' — ' || pt.name || coalesce(' — ' || nullif(trim(p_description), ''), '');
    eid := public.fin_post(p_company, p_date, txt, nullif(trim(p_reference), ''), case when sales then 'ar' else 'ap' end,
      case when sales then jsonb_build_array(
             jsonb_build_object('a', ctl, 'd', amt, 'p', p_party),
             jsonb_build_object('a', p_account, 'c', net),
             case when tax > 0 then jsonb_build_object('a', public.tax_account('sales'), 'c', tax) else '{}'::jsonb end)
           else jsonb_build_array(
             jsonb_build_object('a', p_account, 'd', net),
             case when tax > 0 then jsonb_build_object('a', public.tax_account('purchase'), 'd', tax) else '{}'::jsonb end,
             jsonb_build_object('a', ctl, 'c', amt, 'p', p_party)) end,
      iid, no);
  else
    eid := o.entry_id;
  end if;

  if p_id is null then
    if eid is not null then update public.invoices set entry_id = eid where id = iid; end if;
  else
    update public.invoices
       set party_id = p_party, period = date_trunc('month', p_period)::date, invoice_date = p_date, due_date = due,
           reference = nullif(trim(p_reference), ''), description = nullif(trim(p_description), ''), lines = coalesce(p_lines, '[]'::jsonb),
           subtotal = sub, discount = dis, tax_rate = rate, tax_amount = tax, amount = amt,
           account_id = case when p_post then p_account end, entry_id = eid, updated_by = auth.uid(), updated_at = now()
     where id = iid;
  end if;
  return iid;
end $$;

-- Pay or collect an invoice (all of it or a part): issues the matching voucher
create or replace function public.invoice_settle(
  p_invoice uuid, p_date date, p_amount numeric, p_method text, p_cash_account uuid, p_reference text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare i public.invoices; rest numeric; ctl uuid; vid uuid; txt text;
begin
  select * into i from public.invoices where id = p_invoice for update;
  if i.id is null or not public.has_company(i.company_id) then raise exception 'الفاتورة غير موجودة'; end if;
  if i.status <> 'active' then raise exception 'الفاتورة ملغاة'; end if;
  if not exists (select 1 from public.journal_entries where id = i.entry_id and status = 'posted') then
    raise exception 'الفاتورة غير مرحّلة في الحسابات';
  end if;
  rest := public.invoice_left(i.id, null, true);
  if round(coalesce(p_amount, 0), 3) > rest then raise exception 'المبلغ أكبر من المتبقي على الفاتورة: %', rest; end if;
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

-- Cancel an invoice: it stays in the archive marked as cancelled, and its entry leaves the books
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
  if exists (select 1 from public.invoice_notes where invoice_id = i.id and status = 'active') then
    raise exception 'ألغِ إشعارات هذه الفاتورة أولاً';
  end if;
  perform public.fin_unpost(i.entry_id, current_date, 'إلغاء ' || i.serial || ': ' || p_reason);
  update public.invoices set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), cancel_reason = p_reason where id = i.id;
end $$;

-- ---------------------------------------------------------------------
-- 8. Credit and debit notes
-- ---------------------------------------------------------------------
create or replace function public.note_save(
  p_company uuid, p_direction text, p_kind text, p_party uuid, p_invoice uuid, p_date date, p_amount numeric,
  p_tax_rate numeric, p_account uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  i public.invoices; pt public.parties; acc public.gl_accounts; nid uuid := gen_random_uuid(); no text; eid uuid; ctl uuid; txt text;
  dir text := p_direction; party uuid := p_party; account uuid := p_account; rate numeric := round(coalesce(p_tax_rate, 0), 3);
  sub numeric := round(coalesce(p_amount, 0), 3); tax numeric; amt numeric; rest numeric; up boolean;
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not public.can('finance','create') then raise exception 'لا تملك صلاحية'; end if;
  if p_kind not in ('reduce','add') or p_kind is null then raise exception 'حدد نوع الإشعار'; end if;
  if p_date is null then raise exception 'اختر التاريخ'; end if;
  if sub <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if rate < 0 or rate > 100 then raise exception 'نسبة الضريبة غير صحيحة'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب الإشعار'; end if;
  if p_invoice is not null then
    select * into i from public.invoices where id = p_invoice for update;
    if i.id is null or i.company_id <> p_company or i.status <> 'active' then raise exception 'الفاتورة غير موجودة'; end if;
    if not exists (select 1 from public.journal_entries where id = i.entry_id and status = 'posted') then raise exception 'الفاتورة غير مرحّلة في الحسابات'; end if;
    dir := i.direction; party := i.party_id; account := coalesce(p_account, i.account_id);
  end if;
  if dir not in ('sales','purchase') or dir is null then raise exception 'حدد نوع الإشعار'; end if;
  tax := round(sub * rate / 100, 3); amt := sub + tax;
  if i.id is not null and p_kind = 'reduce' then
    rest := public.invoice_left(i.id, null, true);
    if amt > rest then raise exception 'المبلغ أكبر من المتبقي على الفاتورة: %', rest; end if;
  end if;
  select * into pt from public.parties where id = party;
  if pt.id is null or (pt.company_id is not null and pt.company_id <> p_company) then raise exception 'اختر العميل أو المورد'; end if;
  select * into acc from public.gl_accounts where id = account;
  if acc.id is null or not acc.is_postable or not acc.is_active or acc.type <> (case when dir = 'sales' then 'revenue' else 'expense' end) then
    raise exception 'اختر البند';
  end if;
  if i.id is not null then
    select account_id into ctl from public.journal_lines where entry_id = i.entry_id and party_id = i.party_id limit 1;
  else
    ctl := public.party_control(dir, party);
  end if;
  no := public.next_doc_no(case when p_kind = 'reduce' then 'CN' else 'DN' end, p_date);
  txt := (case when p_kind = 'reduce' then 'إشعار خصم ' else 'إشعار إضافة ' end) || no || ' — ' || pt.name || ' — ' || trim(p_reason);
  up := (dir = 'sales') = (p_kind = 'add');   -- the party's account is debited
  insert into public.invoice_notes (id, serial, company_id, direction, kind, party_id, invoice_id, note_date, subtotal, tax_rate, tax_amount, amount, reason, account_id, created_by)
  values (nid, no, p_company, dir, p_kind, party, i.id, p_date, sub, rate, tax, amt, trim(p_reason), account, auth.uid());
  eid := public.fin_post(p_company, p_date, txt, coalesce(i.reference, i.serial), 'note', jsonb_build_array(
    jsonb_build_object('a', ctl, case when up then 'd' else 'c' end, amt, 'p', party),
    jsonb_build_object('a', account, case when up then 'c' else 'd' end, sub),
    case when tax > 0 then jsonb_build_object('a', public.tax_account(dir), case when up then 'c' else 'd' end, tax) else '{}'::jsonb end), nid, no);
  update public.invoice_notes set entry_id = eid where id = nid;
  return nid;
end $$;

create or replace function public.note_cancel(p_note uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare n public.invoice_notes; st text;
begin
  select * into n from public.invoice_notes where id = p_note for update;
  if n.id is null or not public.has_company(n.company_id) then raise exception 'الإشعار غير موجود'; end if;
  if n.status <> 'active' then raise exception 'الإشعار ملغى'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب الإلغاء'; end if;
  select status into st from public.journal_entries where id = n.entry_id;
  if not (public.has_cap('voucher.cancel') or (coalesce(st, '') <> 'posted' and public.can('finance','edit'))) then
    raise exception 'لا تملك صلاحية إلغاء الإشعارات';
  end if;
  if n.kind = 'add' and n.invoice_id is not null and st = 'posted' then
    perform 1 from public.invoices where id = n.invoice_id for update;
    if public.invoice_left(n.invoice_id, null, true) < n.amount then raise exception 'مبلغ الإشعار مدفوع. ألغِ سند السداد أولاً'; end if;
  end if;
  perform public.fin_unpost(n.entry_id, current_date, 'إلغاء ' || n.serial || ': ' || p_reason);
  update public.invoice_notes set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), cancel_reason = p_reason where id = n.id;
end $$;

-- ---------------------------------------------------------------------
-- 9. Transfers between cash accounts, and bank reconciliation
-- ---------------------------------------------------------------------
create or replace function public.cash_transfer(
  p_company uuid, p_date date, p_amount numeric, p_from uuid, p_to uuid, p_reference text default null, p_description text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare no text; id uuid; amt numeric := round(coalesce(p_amount, 0), 3); a text; b text;
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not (public.has_cap('voucher.issue') and public.can('finance','create')) then raise exception 'لا تملك صلاحية التحويل بين الحسابات'; end if;
  if p_date is null then raise exception 'اختر التاريخ'; end if;
  if amt <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if p_from = p_to then raise exception 'اختر حسابين مختلفين'; end if;
  select name_ar into a from public.gl_accounts where gl_accounts.id = p_from and is_cash and is_active and is_postable;
  select name_ar into b from public.gl_accounts where gl_accounts.id = p_to   and is_cash and is_active and is_postable;
  if a is null or b is null then raise exception 'اختر الصندوق أو البنك'; end if;
  no := public.next_doc_no('TR', p_date);
  id := gen_random_uuid();
  return public.fin_post(p_company, p_date, 'تحويل ' || no || ' — من ' || a || ' إلى ' || b || coalesce(' — ' || nullif(trim(p_description), ''), ''),
    nullif(trim(p_reference), ''), 'bank',
    jsonb_build_array(jsonb_build_object('a', p_to, 'd', amt), jsonb_build_object('a', p_from, 'c', amt)), null, no);
end $$;

-- Book lines of a cash account not yet matched to a bank statement
create or replace function public.bank_uncleared(p_company uuid, p_account uuid, p_to date)
returns table (line_id uuid, entry_id uuid, entry_no bigint, entry_date date, description text, reference text, debit numeric, credit numeric)
language sql stable security invoker set search_path = public as $$
  select l.id, e.id, e.entry_no::bigint, e.entry_date, coalesce(l.description, e.description), e.reference, l.debit, l.credit
    from public.journal_lines l join public.journal_entries e on e.id = l.entry_id
   where l.account_id = p_account and e.company_id = p_company and e.status in ('posted','reversed') and e.entry_date <= p_to
     and not exists (select 1 from public.bank_cleared c where c.line_id = l.id)
   order by e.entry_date, e.entry_no, l.line_no
$$;

create or replace function public.bank_cleared_balance(p_company uuid, p_account uuid) returns numeric
language sql stable security invoker set search_path = public as $$
  select coalesce(sum(l.debit - l.credit), 0)
    from public.bank_cleared c join public.journal_lines l on l.id = c.line_id join public.journal_entries e on e.id = l.entry_id
   where l.account_id = p_account and e.company_id = p_company
$$;

create or replace function public.bank_reconcile(
  p_company uuid, p_account uuid, p_date date, p_balance numeric, p_lines uuid[], p_note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid; ok int; ticked numeric; before numeric; book numeric; ids uuid[];
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not public.can('finance','edit') then raise exception 'لا تملك صلاحية التسوية البنكية'; end if;
  if p_date is null or p_balance is null then raise exception 'اكتب تاريخ كشف البنك ورصيده'; end if;
  if not coalesce((select is_cash from public.gl_accounts where id = p_account), false) then raise exception 'اختر الصندوق أو البنك'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_company::text || p_account::text, 7));
  if exists (select 1 from public.bank_reconciliations where company_id = p_company and account_id = p_account and statement_date > p_date) then
    raise exception 'توجد تسوية بتاريخ أحدث لهذا الحساب';
  end if;
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(coalesce(p_lines, '{}')) x;
  select count(*), coalesce(sum(debit - credit), 0) into ok, ticked from public.bank_uncleared(p_company, p_account, p_date) u where u.line_id = any(ids);
  if ok <> cardinality(ids) then raise exception 'بعض الحركات تغيّرت أو سبق تسويتها. أعد تحميل الصفحة'; end if;
  before := public.bank_cleared_balance(p_company, p_account);
  if before + ticked <> round(p_balance, 3) then
    raise exception 'يوجد فرق % بين رصيد كشف البنك والحركات المحددة', round(p_balance, 3) - before - ticked;
  end if;
  select coalesce(sum(l.debit - l.credit), 0) into book
    from public.journal_lines l join public.journal_entries e on e.id = l.entry_id
   where l.account_id = p_account and e.company_id = p_company and e.status in ('posted','reversed') and e.entry_date <= p_date;
  insert into public.bank_reconciliations (company_id, account_id, statement_date, statement_balance, book_balance, lines_count, note, created_by)
  values (p_company, p_account, p_date, round(p_balance, 3), book, ok, nullif(trim(p_note), ''), auth.uid()) returning id into rid;
  insert into public.bank_cleared (line_id, recon_id) select x, rid from unnest(ids) x;
  return rid;
end $$;

-- Undo the latest reconciliation of an account
create or replace function public.bank_reconcile_undo(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.bank_reconciliations;
begin
  select * into r from public.bank_reconciliations where id = p_id for update;
  if r.id is null or not public.has_company(r.company_id) then raise exception 'التسوية غير موجودة'; end if;
  if not public.can('finance','edit') then raise exception 'لا تملك صلاحية التسوية البنكية'; end if;
  if exists (select 1 from public.bank_reconciliations x where x.company_id = r.company_id and x.account_id = r.account_id
              and (x.statement_date, x.created_at) > (r.statement_date, r.created_at)) then
    raise exception 'ألغِ أحدث تسوية لهذا الحساب أولاً';
  end if;
  delete from public.bank_reconciliations where id = p_id;
end $$;

-- ---------------------------------------------------------------------
-- 10. Year-end closing
--     The closing entry moves the year's profit to retained earnings (3200).
--     Reports of a date range leave closing entries out, so a closed year
--     still shows its revenue and expenses; balances as of a date include them.
-- ---------------------------------------------------------------------
create or replace function public.gl_account_totals(p_company uuid, p_from date, p_to date)
returns table (account_id uuid, debit numeric, credit numeric)
language sql stable security invoker set search_path = public as $$
  select l.account_id, sum(l.debit), sum(l.credit)
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  where e.status in ('posted','reversed')
    and (p_company is null or e.company_id = p_company)
    and (p_from is null or (e.entry_date >= p_from and e.source <> 'closing'))
    and e.entry_date <= p_to
  group by l.account_id
$$;

create or replace function public.gl_monthly_totals(p_company uuid, p_from date, p_to date)
returns table (month text, account_id uuid, debit numeric, credit numeric)
language sql stable set search_path = public as $$
  select to_char(e.entry_date, 'YYYY-MM'), l.account_id, sum(l.debit), sum(l.credit)
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  where e.status in ('posted','reversed') and e.source <> 'closing'
    and (p_company is null or e.company_id = p_company)
    and e.entry_date between p_from and p_to
  group by 1, 2
$$;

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
  where e.status in ('posted','reversed') and e.source <> 'closing'
    and a.type in ('revenue','expense')
    and (p_company is null or e.company_id = p_company)
    and e.entry_date between p_from and p_to
  group by 1
$$;

create or replace function public.period_set_status(p_company uuid, p_year int, p_month int, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.app_role() = 'gm' or (public.app_role() = 'finance' and public.can('finance','edit'))) then
    raise exception 'لا تملك صلاحية إقفال الفترات';
  end if;
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if p_status = 'open' and exists (select 1 from public.fiscal_years where company_id = p_company and year = p_year) then
    raise exception 'السنة مقفلة. أعد فتح السنة أولاً';
  end if;
  insert into public.fiscal_periods (company_id, year, month, status, closed_by, closed_at)
  values (p_company, p_year, p_month, p_status,
          case when p_status = 'closed' then auth.uid() end,
          case when p_status = 'closed' then now() end)
  on conflict (company_id, year, month) do update
    set status = excluded.status, closed_by = excluded.closed_by, closed_at = excluded.closed_at;
end $$;

create or replace function public.year_close(p_company uuid, p_year int) returns numeric
language plpgsql security definer set search_path = public as $$
declare d date := make_date(p_year, 12, 31); re uuid; ln jsonb; net numeric; n int; eid uuid;
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if public.app_role() is distinct from 'gm' then raise exception 'إقفال السنة للمدير العام فقط'; end if;
  if d >= current_date then raise exception 'السنة لم تنتهِ بعد'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_company::text, 8));
  if exists (select 1 from public.fiscal_years where company_id = p_company and year >= p_year) then raise exception 'السنة مقفلة بالفعل'; end if;
  select count(*) into n from public.journal_entries where company_id = p_company and entry_date <= d and status in ('draft','submitted','approved');
  if n > 0 then raise exception 'يوجد % قيد غير مرحّل قبل نهاية السنة. رحّلها أو احذفها أولاً', n; end if;
  select id into re from public.gl_accounts where code = '3200' and is_postable and is_active;
  if re is null then raise exception 'حساب الأرباح المحتجزة غير موجود في دليل الحسابات'; end if;

  with b as (
    select l.account_id, sum(l.credit - l.debit) v
      from public.journal_lines l join public.journal_entries e on e.id = l.entry_id join public.gl_accounts a on a.id = l.account_id
     where e.company_id = p_company and e.entry_date <= d and e.status in ('posted','reversed') and a.type in ('revenue','expense')
     group by 1 having sum(l.credit - l.debit) <> 0)
  select coalesce(sum(v), 0),
         coalesce(jsonb_agg(jsonb_build_object('a', account_id, case when v > 0 then 'd' else 'c' end, abs(v))), '[]'::jsonb) into net, ln from b;
  if jsonb_array_length(ln) > 0 then
    perform set_config('app.je_workflow','on', true);
    insert into public.journal_entries (company_id, entry_date, description, source, status, total, created_by, submitted_at,
                                        approved_by, approved_at, posted_by, posted_at, required_levels, approved_levels)
    values (p_company, d, 'قيد إقفال سنة ' || p_year, 'closing', 'posted',
            (select greatest(sum((x->>'d')::numeric), sum((x->>'c')::numeric)) from jsonb_array_elements(ln) x),
            auth.uid(), now(), auth.uid(), now(), auth.uid(), now(), 1, 1)
    returning id into eid;
    insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description)
    select eid, row_number() over (), l.account_id, coalesce(l.d, 0), coalesce(l.c, 0), 'إقفال سنة ' || p_year
      from (select (x->>'a')::uuid account_id, (x->>'d')::numeric d, (x->>'c')::numeric c from jsonb_array_elements(ln) x
            union all select re, case when net < 0 then -net end, case when net > 0 then net end where net <> 0) l;
    insert into public.journal_approvals (entry_id, level, decision, comment) values (eid, 99, 'posted', 'إقفال سنة ' || p_year);
  end if;
  insert into public.fiscal_periods (company_id, year, month, status, closed_by, closed_at)
  select p_company, p_year, m, 'closed', auth.uid(), now() from generate_series(1, 12) m
  on conflict (company_id, year, month) do update set status = 'closed', closed_by = excluded.closed_by, closed_at = excluded.closed_at
    where fiscal_periods.status <> 'closed';
  insert into public.fiscal_years (company_id, year, net_profit, entry_id, closed_by) values (p_company, p_year, net, eid, auth.uid());
  return net;
end $$;

create or replace function public.year_reopen(p_company uuid, p_year int) returns void
language plpgsql security definer set search_path = public as $$
declare y public.fiscal_years; rid uuid;
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if public.app_role() is distinct from 'gm' then raise exception 'إعادة فتح السنة للمدير العام فقط'; end if;
  select * into y from public.fiscal_years where company_id = p_company and year = p_year for update;
  if y.year is null then raise exception 'السنة غير مقفلة'; end if;
  if exists (select 1 from public.fiscal_years where company_id = p_company and year > p_year) then raise exception 'أعد فتح السنة الأحدث أولاً'; end if;
  delete from public.fiscal_years where company_id = p_company and year = p_year;
  update public.fiscal_periods set status = 'open', closed_by = null, closed_at = null where company_id = p_company and year = p_year and month = 12;
  if y.entry_id is not null then
    rid := public.je_reverse_internal(y.entry_id, make_date(p_year, 12, 31), 'إعادة فتح سنة ' || p_year);
    update public.journal_entries set source = 'closing' where id = rid;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 11. Reports
-- ---------------------------------------------------------------------
-- Invoices in the books that still have something to pay, oldest due first
create or replace function public.invoice_open(p_company uuid, p_direction text, p_asof date default null, p_party uuid default null)
returns table (id uuid, serial text, reference text, description text, party_id uuid, invoice_date date, due_date date, amount numeric, left_amount numeric)
language sql stable security invoker set search_path = public as $$
  select x.id, x.serial, x.reference, x.description, x.party_id, x.invoice_date, x.due_date, x.amount, x.rest
    from (select i.*, public.invoice_left(i.id, p_asof) rest
            from public.invoices i join public.journal_entries e on e.id = i.entry_id
           where i.company_id = p_company and i.direction = p_direction and i.status = 'active' and e.status = 'posted'
             and (p_asof is null or i.invoice_date <= p_asof) and (p_party is null or i.party_id = p_party)) x
   where x.rest > 0
   order by coalesce(x.due_date, x.invoice_date), x.serial
$$;

-- How old each customer's or supplier's open balance is. "ledger" is the balance in the books:
-- it differs from the open invoices by payments and entries that are not tied to an invoice.
create or replace function public.party_aging(p_company uuid, p_direction text, p_asof date)
returns table (party_id uuid, not_due numeric, d30 numeric, d60 numeric, d90 numeric, older numeric, open_total numeric,
               open_count bigint, late_count bigint, late_total numeric, ledger numeric)
language sql stable security invoker set search_path = public as $$
  with o as (
    select x.party_id, x.left_amount v, p_asof - coalesce(x.due_date, x.invoice_date) age, x.due_date < p_asof late
      from public.invoice_open(p_company, p_direction, p_asof) x),
  a as (
    select o.party_id, coalesce(sum(v) filter (where age <= 0), 0) b0, coalesce(sum(v) filter (where age between 1 and 30), 0) b1,
           coalesce(sum(v) filter (where age between 31 and 60), 0) b2, coalesce(sum(v) filter (where age between 61 and 90), 0) b3,
           coalesce(sum(v) filter (where age > 90), 0) b4, sum(v) t, count(*) n, count(*) filter (where late) ln,
           coalesce(sum(v) filter (where late), 0) lt
      from o group by 1),
  g as (
    select l.party_id, sum(case when p_direction = 'sales' then l.debit - l.credit else l.credit - l.debit end) bal
      from public.journal_lines l join public.journal_entries e on e.id = l.entry_id join public.gl_accounts c on c.id = l.account_id
     where e.company_id = p_company and e.status in ('posted','reversed') and e.entry_date <= p_asof and l.party_id is not null
       and c.subledger = 'party' and c.type = case when p_direction = 'sales' then 'asset' else 'liability' end
     group by 1)
  select coalesce(a.party_id, g.party_id), coalesce(b0,0), coalesce(b1,0), coalesce(b2,0), coalesce(b3,0), coalesce(b4,0), coalesce(t,0),
         coalesce(n,0), coalesce(ln,0), coalesce(lt,0), coalesce(g.bal,0)
    from a full join g on g.party_id = a.party_id
   where coalesce(t, 0) <> 0 or coalesce(g.bal, 0) <> 0
$$;

-- Sales, purchases and tax by month and party, from invoices and notes that are in the books
create or replace function public.invoice_report(p_company uuid, p_from date, p_to date)
returns table (month text, direction text, party_id uuid, doc text, n bigint, net numeric, tax numeric, total numeric, discount numeric)
language sql stable security invoker set search_path = public as $$
  select to_char(i.invoice_date, 'YYYY-MM'), i.direction, i.party_id, 'invoice', count(*), sum(i.amount - i.tax_amount), sum(i.tax_amount), sum(i.amount), sum(i.discount)
    from public.invoices i join public.journal_entries e on e.id = i.entry_id
   where i.company_id = p_company and i.status = 'active' and e.status = 'posted' and i.invoice_date between p_from and p_to
   group by 1, 2, 3
  union all
  select to_char(x.note_date, 'YYYY-MM'), x.direction, x.party_id, x.kind, count(*),
         sum(case when x.kind = 'add' then x.subtotal else -x.subtotal end), sum(case when x.kind = 'add' then x.tax_amount else -x.tax_amount end),
         sum(case when x.kind = 'add' then x.amount else -x.amount end), 0
    from public.invoice_notes x join public.journal_entries e on e.id = x.entry_id
   where x.company_id = p_company and x.status = 'active' and e.status = 'posted' and x.note_date between p_from and p_to
   group by 1, 2, 3, 4
$$;

-- Who did what in finance, with the old and new value of every changed field
create or replace function public.finance_audit(
  p_company uuid, p_from date default null, p_to date default null, p_table text default null, p_record uuid default null,
  p_limit int default 100, p_offset int default 0)
returns table (id bigint, at timestamptz, user_name text, table_name text, record_id text, action text, label text, changes jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not (public.has_cap('users.manage') or public.can('finance','edit') or (p_record is not null and public.can('finance','view'))) then
    raise exception 'لا تملك صلاحية الاطلاع على سجل العمليات';
  end if;
  return query
  select l.id, l.at, p.full_name, l.table_name, l.record_id, l.action,
         coalesce(r.d->>'serial', r.d->>'voucher_no', r.d->>'req_no', case when r.d ? 'entry_no' then '#' || (r.d->>'entry_no') end,
                  case when r.d ? 'code' then (r.d->>'code') || ' ' || coalesce(r.d->>'name_ar', '') end, r.d->>'name',
                  case when r.d ? 'year' then (r.d->>'year') || coalesce('/' || (r.d->>'month'), '') end, r.d->>'statement_date'),
         case when l.action = 'UPDATE' then
           (select jsonb_object_agg(n.key, jsonb_build_array(l.old_data->n.key, n.value)) from jsonb_each(l.new_data) n
             where n.value is distinct from l.old_data->n.key and n.key not in ('updated_at','updated_by')) end
    from public.audit_log l
    cross join lateral (select coalesce(l.new_data, l.old_data) d) r
    left join public.profiles p on p.id = l.user_id
   where l.table_name in ('invoices','invoice_notes','vouchers','journal_entries','parties','gl_accounts','payment_requests',
                          'bank_reconciliations','fiscal_years','fiscal_periods','cost_centers')
     and (r.d->>'company_id' = p_company::text or (r.d->>'company_id' is null and l.table_name in ('parties','gl_accounts','cost_centers')))
     and (p_table is null or l.table_name = p_table) and (p_record is null or l.record_id = p_record::text)
     and (p_from is null or l.at >= p_from) and (p_to is null or l.at < p_to + 1)
   order by l.id desc limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0);
end $$;

-- ---------------------------------------------------------------------
-- 12. Who may call what
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'invoice_save(uuid,uuid,text,uuid,date,date,numeric,numeric,numeric,date,text,text,jsonb,uuid,boolean)',
    'invoice_left(uuid,date,boolean)', 'invoice_settle(uuid,date,numeric,text,uuid,text)', 'invoice_cancel(uuid,text)',
    'note_save(uuid,text,text,uuid,uuid,date,numeric,numeric,uuid,text)', 'note_cancel(uuid,text)',
    'cash_transfer(uuid,date,numeric,uuid,uuid,text,text)', 'bank_uncleared(uuid,uuid,date)', 'bank_cleared_balance(uuid,uuid)',
    'bank_reconcile(uuid,uuid,date,numeric,uuid[],text)', 'bank_reconcile_undo(uuid)', 'year_close(uuid,int)', 'year_reopen(uuid,int)',
    'invoice_open(uuid,text,date,uuid)', 'party_aging(uuid,text,date)', 'invoice_report(uuid,date,date)',
    'finance_audit(uuid,date,date,text,uuid,int,int)', 'gl_monthly_totals(uuid,date,date)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  foreach f in array array[
    'fin_post(uuid,date,text,text,text,jsonb,uuid,text)', 'fin_unpost(uuid,date,text)', 'party_control(text,uuid)', 'tax_account(text)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
