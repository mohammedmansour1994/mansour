-- Payment cards, and no approval step: what a finance user records is posted at once.

-- ---------------------------------------------------------------------
-- 1. Cards. A card is loaded from a bank account and its money sits in the
--    custody of its holder (account 1146) until it is spent. Shared by all
--    companies, like the chart of accounts. Only the last four digits are kept.
-- ---------------------------------------------------------------------
create table if not exists public.payment_cards (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (trim(name) <> ''),
  bank         text not null default '',
  last4        text not null unique check (last4 ~ '^[0-9]{4}$'),
  employee_id  uuid references public.employees(id) on delete set null,
  account_id   uuid not null references public.gl_accounts(id),
  funded_from  uuid references public.gl_accounts(id),
  is_active    boolean not null default true,
  created_by   uuid references public.profiles(id) default auth.uid(),
  created_at   timestamptz not null default now()
);
alter table public.payment_cards enable row level security;
drop policy if exists payment_cards_select on public.payment_cards;
create policy payment_cards_select on public.payment_cards for select to authenticated
  using ((select public.can('finance','view')) or (select public.has_cap('voucher.issue')));
drop policy if exists payment_cards_insert on public.payment_cards;
create policy payment_cards_insert on public.payment_cards for insert to authenticated with check ((select public.can('finance','edit')));
drop policy if exists payment_cards_update on public.payment_cards;
create policy payment_cards_update on public.payment_cards for update to authenticated
  using ((select public.can('finance','edit'))) with check ((select public.can('finance','edit')));
revoke all on public.payment_cards from anon, authenticated;
grant select, insert, update on public.payment_cards to authenticated;
drop trigger if exists audit_payment_cards on public.payment_cards;
create trigger audit_payment_cards after insert or update or delete on public.payment_cards for each row execute function public.audit();

alter table public.journal_lines add column if not exists card_id uuid references public.payment_cards(id);
create index if not exists journal_lines_card_idx on public.journal_lines (card_id) where card_id is not null;

alter table public.vouchers drop constraint if exists vouchers_method_check;
alter table public.vouchers add constraint vouchers_method_check check (method in ('cash','bank_transfer','cheque','knet','card','other'));

-- Who pays without a request or an approval: the general manager, and finance users who issue vouchers.
create or replace function public.pays_directly() returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_role() = 'gm' or (public.has_cap('voucher.issue') and public.can('finance','create'))
$$;

-- Money is paid from a cash box, a bank account or a card; the forms send the id of any of them.
create or replace function public.pay_source(p_id uuid, out acc uuid, out emp uuid, out card uuid, out label text)
language plpgsql stable security definer set search_path = public as $$
begin
  select c.account_id, c.employee_id, c.id, 'بطاقة ' || c.name || ' ' || c.last4 into acc, emp, card, label
    from public.payment_cards c where c.id = p_id and c.is_active;
  if acc is null then
    select g.id, g.name_ar into acc, label from public.gl_accounts g where g.id = p_id and g.is_cash and g.is_active and g.is_postable;
  end if;
  if acc is null then raise exception 'اختر الصندوق أو البنك أو البطاقة'; end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. Paying from a card
-- ---------------------------------------------------------------------
create or replace function public.pv_direct(
  p_company uuid, p_date date, p_amount numeric, p_method text, p_cash_account uuid, p_counter_account uuid,
  p_employee uuid, p_party uuid, p_payee text, p_description text, p_reference text default null, p_cost_center uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare vid uuid; vno text; eid uuid; acc public.gl_accounts; src record;
begin
  if not public.pays_directly() then raise exception 'لا تملك صلاحية إصدار السندات. قدّم طلب صرف'; end if;
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if p_date is null then raise exception 'اختر التاريخ'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'اكتب البيان'; end if;
  select * into src from public.pay_source(p_cash_account);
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
                             round(p_amount, 3), p_counter_account, src.acc, p_employee, p_party, p_cost_center, null, true);
  if src.card is not null then
    update public.journal_lines set employee_id = src.emp, card_id = src.card where entry_id = eid and line_no = 2;
  end if;
  insert into public.vouchers (voucher_no, type, company_id, voucher_date, amount, method, cash_account_id, counter_account_id,
                               employee_id, party_id, payee_name, cost_center_id, description, reference, entry_id, issued_by)
  values (vno, 'payment', p_company, p_date, round(p_amount, 3), case when src.card is null then coalesce(p_method, 'cash') else 'card' end, src.acc, p_counter_account,
          p_employee, p_party, coalesce(nullif(trim(p_payee), ''), (select full_name_ar from public.employees where id = p_employee),
                                        (select name from public.parties where id = p_party)),
          p_cost_center, p_description, p_reference, eid, auth.uid())
  returning id into vid;
  update public.journal_entries set source_id = vid where id = eid;
  insert into public.journal_approvals (entry_id, level, decision, comment) values (eid, 99, 'posted', 'سند صرف ' || vno);
  return vid;
end $$;

create or replace function public.pv_issue(p_req uuid, p_cash_account uuid, p_method text, p_date date, p_reference text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare r public.payment_requests; vid uuid; vno text; eid uuid; payee text; src record;
begin
  select * into r from public.payment_requests where id = p_req for update;
  if r.id is null or not public.has_company(r.company_id) then raise exception 'الطلب غير موجود'; end if;
  if not (r.status = 'approved' or (r.status in ('submitted','reviewed') and public.pays_directly())) then raise exception 'لا يُصرف إلا طلب معتمد'; end if;
  if not public.has_cap('voucher.issue') then raise exception 'لا تملك صلاحية إصدار السندات'; end if;
  if r.requested_by = auth.uid() and not public.pays_directly() then raise exception 'مقدم الطلب لا يصدر سند صرف لطلبه'; end if;
  select * into src from public.pay_source(p_cash_account);
  payee := coalesce(r.payee_name, (select full_name_ar from public.employees where id = r.employee_id),
                    (select name from public.parties where id = r.party_id));
  vno := public.next_doc_no('PV', p_date);
  eid := public.v_post_entry(r.company_id, p_date, 'سند صرف ' || vno || ' — ' || r.description, coalesce(p_reference, r.req_no),
                             'payment_voucher', r.amount, r.account_id, src.acc, r.employee_id, r.party_id, r.cost_center_id, r.vehicle_id, true);
  if src.card is not null then
    update public.journal_lines set employee_id = src.emp, card_id = src.card where entry_id = eid and line_no = 2;
  end if;
  insert into public.vouchers (voucher_no, type, company_id, voucher_date, amount, method, cash_account_id, counter_account_id,
                               employee_id, party_id, payee_name, cost_center_id, vehicle_id, description, reference, request_id, entry_id, issued_by)
  values (vno, 'payment', r.company_id, p_date, r.amount, case when src.card is null then coalesce(p_method, 'cash') else 'card' end, src.acc, r.account_id,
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
  perform public.pr_log(p_req, 'paid', r.status, 'paid', 'سند صرف ' || vno);
  perform public.notify_user(r.requested_by, 'صُرف طلبك ' || r.req_no, 'سند صرف ' || vno, '/finance/vouchers/' || vid);
  return vid;
end $$;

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
  insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description, party_id, cost_center_id, vehicle_id, employee_id, card_id)
  select eid, row_number() over (order by l.n), (l.v->>'a')::uuid, coalesce((l.v->>'d')::numeric, 0), coalesce((l.v->>'c')::numeric, 0),
         p_desc, (l.v->>'p')::uuid, (l.v->>'cc')::uuid, (l.v->>'v')::uuid, (l.v->>'e')::uuid, (l.v->>'k')::uuid
    from jsonb_array_elements(p_lines) with ordinality l(v, n)
   where coalesce((l.v->>'d')::numeric, 0) + coalesce((l.v->>'c')::numeric, 0) > 0;
  if gm then
    insert into public.journal_approvals (entry_id, level, decision, comment) values (eid, 99, 'posted', p_note);
  else
    perform public.je_submit(eid);
  end if;
  return eid;
end $$;

create or replace function public.cash_transfer(
  p_company uuid, p_date date, p_amount numeric, p_from uuid, p_to uuid, p_reference text default null, p_description text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare no text; id uuid; amt numeric := round(coalesce(p_amount, 0), 3); a record; b record;
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not (public.has_cap('voucher.issue') and public.can('finance','create')) then raise exception 'لا تملك صلاحية التحويل بين الحسابات'; end if;
  if p_date is null then raise exception 'اختر التاريخ'; end if;
  if amt <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if p_from = p_to then raise exception 'اختر حسابين مختلفين'; end if;
  select * into a from public.pay_source(p_from);
  select * into b from public.pay_source(p_to);
  no := public.next_doc_no('TR', p_date);
  id := gen_random_uuid();
  return public.fin_post(p_company, p_date, 'تحويل ' || no || ' — من ' || a.label || ' إلى ' || b.label || coalesce(' — ' || nullif(trim(p_description), ''), ''),
    nullif(trim(p_reference), ''), 'bank',
    jsonb_build_array(jsonb_build_object('a', b.acc, 'd', amt, 'e', b.emp, 'k', b.card), jsonb_build_object('a', a.acc, 'c', amt, 'e', a.emp, 'k', a.card)), null, no);
end $$;

-- A reversed entry gives the money back to the same card. Without a date it is reversed on its own date, so it
-- leaves its month as if it was never there; today when that month is closed or a bank statement already matched it.
create or replace function public.je_reverse_internal(p_entry uuid, p_date date, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries; new_id uuid; d date := p_date;
begin
  select * into e from public.journal_entries where id = p_entry for update;
  if e.status <> 'posted' then raise exception 'لا يُعكس إلا قيد مُرحَّل'; end if;
  if d is null then
    d := case when public.je_period_open(e.company_id, e.entry_date)
                and not exists (select 1 from public.bank_cleared b join public.journal_lines l on l.id = b.line_id where l.entry_id = e.id)
              then e.entry_date else current_date end;
  end if;
  if not public.je_period_open(e.company_id, d) then raise exception 'الفترة المالية مقفلة'; end if;
  perform set_config('app.je_workflow','on', true);
  insert into public.journal_entries (company_id, entry_date, description, reference, source, status, total,
                                      reverses_entry_id, created_by, posted_by, posted_at, approved_by, approved_at)
  values (e.company_id, d, 'عكس القيد ' || e.entry_no || ' — ' || p_reason, e.reference,
          'reversal', 'posted', e.total, e.id, auth.uid(), auth.uid(), now(), auth.uid(), now())
  returning id into new_id;
  insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description,
                                    cost_center_id, employee_id, vehicle_id, group_id, platform, party_id, card_id)
  select new_id, line_no, account_id, credit, debit, description, cost_center_id, employee_id, vehicle_id, group_id, platform, party_id, card_id
    from public.journal_lines where entry_id = e.id;
  update public.journal_entries set status = 'reversed', reversed_by_entry_id = new_id where id = e.id;
  insert into public.journal_approvals (entry_id, level, decision, comment) values (e.id, 99, 'reversed', p_reason);
  return new_id;
end $$;

-- ---------------------------------------------------------------------
-- 3. Sending an entry posts it. The history keeps who recorded it and when.
--    Entries already waiting for approval, and saved drafts, stay as they are.
-- ---------------------------------------------------------------------
create or replace function public.je_submit(p_entry uuid) returns text
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries; d numeric; c numeric; n int;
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
  perform set_config('app.je_workflow','on', true);
  update public.journal_entries
     set status = 'posted', total = d, submitted_at = now(), required_levels = 1, approved_levels = 1, rejected_reason = null,
         approved_by = auth.uid(), approved_at = now(), posted_by = auth.uid(), posted_at = now()
   where id = p_entry;
  insert into public.journal_approvals (entry_id, level, decision, comment) values (p_entry, 99, 'posted', 'ترحيل مباشر');
  return 'posted';
end $$;

revoke execute on function public.pay_source(uuid), public.fin_post(uuid, date, text, text, text, jsonb, uuid, text),
  public.je_reverse_internal(uuid, date, text) from public, anon, authenticated;
revoke execute on function public.pays_directly() from public, anon;
grant execute on function public.pays_directly() to authenticated;
revoke execute on function public.je_submit(uuid), public.pv_issue(uuid, uuid, text, date, text) from public, anon;
grant execute on function public.je_submit(uuid), public.pv_issue(uuid, uuid, text, date, text) to authenticated;
notify pgrst, 'reload schema';
