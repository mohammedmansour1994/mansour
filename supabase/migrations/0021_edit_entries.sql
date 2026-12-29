-- Correcting what is already recorded: an entry or a voucher keeps its number and the change is
-- written in its history (who, when, why); audit_log keeps every value before and after.

alter table public.journal_approvals drop constraint if exists journal_approvals_decision_check;
alter table public.journal_approvals add constraint journal_approvals_decision_check
  check (decision in ('approved','rejected','submitted','posted','reversed','edited'));

-- What changed, in one line, for the history of the entry.
create or replace function public.je_edit_note(p_old public.journal_entries, p_new public.journal_entries, p_accounts text, p_reason text) returns text
language sql stable set search_path = public as $$
  select concat_ws(' · ',
    case when p_old.total <> p_new.total then 'المبلغ من ' || p_old.total || ' إلى ' || p_new.total end,
    case when p_old.entry_date <> p_new.entry_date then 'التاريخ من ' || p_old.entry_date || ' إلى ' || p_new.entry_date end,
    nullif(p_accounts, ''),
    case when p_old.description <> p_new.description then 'البيان كان: ' || p_old.description end,
    case when p_old.reference is distinct from p_new.reference then 'المرجع كان: ' || coalesce(p_old.reference, '—') end,
    nullif(trim(p_reason), ''))
$$;

create or replace function public.je_account_codes(p_entry uuid) returns text
language sql stable set search_path = public as $$
  select string_agg(case when l.debit > 0 then 'مدين ' else 'دائن ' end || a.code, '، ' order by l.debit = 0, a.code)
    from public.journal_lines l join public.gl_accounts a on a.id = l.account_id where l.entry_id = p_entry
$$;

-- "from A to B", as written in the description of a transfer (null when the entry is not one).
create or replace function public.je_transfer_names(p_entry uuid) returns text
language sql stable set search_path = public as $$
  select ' — من ' || max(q.name) filter (where q.credit > 0) || ' إلى ' || max(q.name) filter (where q.debit > 0)
    from (select l.debit, l.credit, coalesce('بطاقة ' || k.name || ' ' || k.last4, a.name_ar) as name
            from public.journal_lines l join public.gl_accounts a on a.id = l.account_id left join public.payment_cards k on k.id = l.card_id
           where l.entry_id = p_entry) q
  having count(*) = 2
$$;

-- p_lines: [{id, a account, k card, d debit, c credit, t text, e employee, p party, cc cost center}]
create or replace function public.je_edit(
  p_entry uuid, p_date date, p_description text, p_reference text, p_lines jsonb, p_reason text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare e public.journal_entries; e2 public.journal_entries; d numeric; c numeric; n int; moved text; moved2 text; txt text := trim(p_description); codes text; codes2 text; x record; o public.journal_lines; g public.gl_accounts; k public.payment_cards;
begin
  select * into e from public.journal_entries where id = p_entry for update;
  if e.id is null or not public.has_company(e.company_id) then raise exception 'القيد غير موجود'; end if;
  if not (public.can('finance','edit') or (e.status in ('draft','rejected') and public.can('finance','create'))) then raise exception 'لا تملك صلاحية'; end if;
  if e.status = 'reversed' or e.reverses_entry_id is not null then raise exception 'القيد المعكوس لا يُعدَّل'; end if;
  if e.source_id is not null or e.source in ('payment_voucher','receipt_voucher','closing','payroll')
     or exists (select 1 from public.vouchers where entry_id = e.id)
     or exists (select 1 from public.invoices where entry_id = e.id)
     or exists (select 1 from public.invoice_notes where entry_id = e.id)
     or exists (select 1 from public.fixed_assets where e.id in (entry_id, disposal_entry_id))
     or exists (select 1 from public.asset_depreciation where entry_id = e.id)
     or exists (select 1 from public.fiscal_years where entry_id = e.id) then
    raise exception 'هذا القيد تابع لمستند. عدّل المستند نفسه أو ألغِه';
  end if;
  if p_date is null then raise exception 'اختر التاريخ'; end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'اكتب البيان'; end if;
  if not public.je_period_open(e.company_id, e.entry_date) or not public.je_period_open(e.company_id, p_date) then raise exception 'الفترة المالية مقفلة'; end if;
  if p_date <> e.entry_date and exists (select 1 from public.bank_cleared b join public.journal_lines l on l.id = b.line_id where l.entry_id = e.id) then
    raise exception 'الحركة دي داخلة في تسوية بنكية. ألغِ التسوية الأول وبعدها عدّل';
  end if;

  select sum(round(coalesce(q.d, 0), 3)), sum(round(coalesce(q.c, 0), 3)), count(*) into d, c, n from jsonb_to_recordset(p_lines) q(id uuid, a uuid, k uuid, d numeric, c numeric);
  if n < 2 then raise exception 'القيد يحتاج سطرين على الأقل'; end if;
  if exists (select 1 from jsonb_to_recordset(p_lines) q(id uuid, a uuid, k uuid, d numeric, c numeric) where coalesce(q.d, 0) < 0 or coalesce(q.c, 0) < 0 or (coalesce(q.d, 0) > 0) = (coalesce(q.c, 0) > 0)) then raise exception 'اكتب مبلغ كل سطر أكبر من صفر'; end if;
  if d <> c then raise exception 'القيد غير متوازن: مدين % ودائن %', d, c; end if;
  if exists (select 1 from jsonb_to_recordset(p_lines) q(id uuid, a uuid, k uuid, d numeric, c numeric) where q.id is not null group by q.id having count(*) > 1)
     or exists (select 1 from jsonb_to_recordset(p_lines) q(id uuid, a uuid, k uuid, d numeric, c numeric) where q.id is not null and not exists (select 1 from public.journal_lines l where l.id = q.id and l.entry_id = e.id)) then
    raise exception 'القيد اتغيّر من مكان تاني. افتحه من جديد';
  end if;
  if exists (select 1 from public.bank_cleared b join public.journal_lines l on l.id = b.line_id left join jsonb_to_recordset(p_lines) q(id uuid, a uuid, k uuid, d numeric, c numeric) on q.id = l.id
              where l.entry_id = e.id and (q.id is null or q.a is distinct from l.account_id or coalesce(q.d, 0) <> l.debit or coalesce(q.c, 0) <> l.credit)) then
    raise exception 'الحركة دي داخلة في تسوية بنكية. ألغِ التسوية الأول وبعدها عدّل';
  end if;

  codes := public.je_account_codes(e.id);
  moved := case when e.source = 'bank' then public.je_transfer_names(e.id) end;
  perform set_config('app.je_workflow','on', true);
  delete from public.journal_lines l where l.entry_id = e.id and not exists (select 1 from jsonb_to_recordset(p_lines) q(id uuid, a uuid, k uuid, d numeric, c numeric) where q.id = l.id);
  for x in select * from rows from (jsonb_to_recordset(p_lines) as (id uuid, a uuid, k uuid, d numeric, c numeric, t text, e uuid, p uuid, cc uuid)) with ordinality q(id, a, k, d, c, t, e, p, cc, n) order by q.n loop
    o := null; k := null;
    if x.id is not null then select * into o from public.journal_lines where id = x.id; end if;
    if x.k is not null then
      select * into k from public.payment_cards where id = x.k and (is_active or id = o.card_id);
      if k.id is null then raise exception 'اختر الصندوق أو البنك أو البطاقة'; end if;
      x.a := k.account_id; x.e := k.employee_id;
    end if;
    if o.id is null or o.account_id <> x.a or o.party_id is distinct from x.p or o.employee_id is distinct from x.e then
      select * into g from public.gl_accounts where id = x.a;
      if g.id is null or not g.is_postable or not g.is_active then raise exception 'اختر الحساب'; end if;
      if g.subledger = 'party' and x.p is null then raise exception 'هذا الحساب يحتاج تحديد الجهة'; end if;
      if g.subledger = 'employee' and x.e is null and x.k is null then raise exception 'هذا الحساب يحتاج تحديد الموظف أو السائق'; end if;
      if x.p is not null and x.p is distinct from o.party_id and not exists (select 1 from public.parties where id = x.p and (company_id is null or company_id = e.company_id)) then
        raise exception 'الجهة غير موجودة';
      end if;
      if x.e is not null and x.k is null and x.e is distinct from o.employee_id and not exists (select 1 from public.employees where id = x.e and company_id = e.company_id) then
        raise exception 'الموظف غير موجود في هذه الشركة';
      end if;
    end if;
    if x.cc is not null and x.cc is distinct from o.cost_center_id and not exists (select 1 from public.cost_centers where id = x.cc and (company_id is null or company_id = e.company_id)) then
      raise exception 'مركز التكلفة غير موجود في هذه الشركة';
    end if;
    if o.id is null then
      insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description, employee_id, party_id, cost_center_id, card_id)
      values (e.id, x.n, x.a, coalesce(x.d, 0), coalesce(x.c, 0), coalesce(nullif(trim(x.t), ''), trim(p_description)), x.e, x.p, x.cc, x.k);
    else
      update public.journal_lines set line_no = x.n, account_id = x.a, debit = coalesce(x.d, 0), credit = coalesce(x.c, 0), description = coalesce(nullif(trim(x.t), ''), trim(p_description)),
             employee_id = x.e, party_id = x.p, cost_center_id = x.cc, card_id = x.k
       where id = x.id;
    end if;
  end loop;
  -- a transfer names its two accounts: when they change, its text follows
  moved2 := case when moved is not null then public.je_transfer_names(e.id) end;
  if moved2 is not null and moved <> moved2 and position(moved in txt) > 0 then
    update public.journal_lines set description = replace(description, moved, moved2) where entry_id = e.id;
    txt := replace(txt, moved, moved2);
  end if;
  update public.journal_entries set entry_date = p_date, description = txt, reference = nullif(trim(p_reference), ''),
         total = case when status = 'draft' then total else d end
   where id = e.id returning * into e2;
  codes2 := public.je_account_codes(e.id);
  insert into public.journal_approvals (entry_id, level, decision, comment)
  values (e.id, 99, 'edited', nullif(public.je_edit_note(e, e2, case when codes <> codes2 then 'الحسابات كانت: ' || codes end, p_reason), ''));
  perform set_config('app.je_workflow','off', true);
  return e.id;
end $$;

-- A voucher and its entry change together. A voucher that pays an invoice keeps its party and account,
-- one that pays a spend request keeps what was requested; cancel those to change that part.
create or replace function public.voucher_edit(
  p_voucher uuid, p_date date, p_amount numeric, p_method text, p_cash_account uuid, p_counter_account uuid,
  p_employee uuid, p_party uuid, p_payee text, p_description text, p_reference text, p_cost_center uuid, p_reason text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v public.vouchers; e public.journal_entries; e2 public.journal_entries; acc public.gl_accounts; src record; amt numeric := round(coalesce(p_amount, 0), 3);
        pay boolean; linked boolean; cash_line public.journal_lines; other_line public.journal_lines; codes text; codes2 text; card0 uuid; label text;
begin
  select * into v from public.vouchers where id = p_voucher for update;
  if v.id is null or not public.has_company(v.company_id) then raise exception 'السند غير موجود'; end if;
  pay := v.type = 'payment';
  if not public.has_cap('voucher.cancel') or not (case when pay then public.pays_directly() else public.has_cap('voucher.issue') end) then
    raise exception 'لا تملك صلاحية تعديل السندات';
  end if;
  if v.status <> 'issued' then raise exception 'السند ملغى مسبقاً'; end if;
  if p_date is null then raise exception 'اختر التاريخ'; end if;
  if extract(year from p_date) <> extract(year from v.voucher_date) then raise exception 'رقم السند تابع لسنته. لتغيير السنة ألغِ السند واعمل واحد جديد'; end if;
  if amt <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'اكتب البيان'; end if;
  select * into e from public.journal_entries where id = v.entry_id for update;
  if e.status is distinct from 'posted' then raise exception 'السند غير مرحّل في الحسابات'; end if;
  if not public.je_period_open(v.company_id, v.voucher_date) or not public.je_period_open(v.company_id, p_date) then raise exception 'الفترة المالية مقفلة'; end if;
  select * into cash_line  from public.journal_lines where entry_id = e.id and line_no = case when pay then 2 else 1 end;
  select * into other_line from public.journal_lines where entry_id = e.id and line_no = case when pay then 1 else 2 end;
  card0 := cash_line.card_id;

  -- the same card may have been stopped since
  if p_cash_account = card0 then
    select account_id as acc, employee_id as emp, id as card into src from public.payment_cards where id = card0;
  else
    select s.acc, s.emp, s.card into src from public.pay_source(p_cash_account) s;
  end if;
  if not pay and src.card is not null then raise exception 'اختر الصندوق أو البنك'; end if;

  linked := v.invoice_id is not null or exists (select 1 from public.voucher_allocations where voucher_id = v.id);
  if linked and (p_counter_account is distinct from v.counter_account_id or p_party is distinct from v.party_id or p_employee is distinct from v.employee_id) then
    raise exception 'السند مربوط بفاتورة. لتغيير الجهة أو الحساب ألغِ السند واعمل واحد جديد';
  end if;
  if v.invoice_id is not null and amt > v.amount and amt - v.amount > public.invoice_left(v.invoice_id, null, true) then
    raise exception 'المبلغ أكبر من المتبقي على الفاتورة: %', public.invoice_left(v.invoice_id, null, true) + v.amount;
  end if;
  if amt < coalesce((select sum(amount) from public.voucher_allocations where voucher_id = v.id), 0) then
    raise exception 'المبلغ أقل من اللي اتخصم من السند على الفواتير';
  end if;
  if v.request_id is not null and (amt <> v.amount or p_counter_account is distinct from v.counter_account_id or p_party is distinct from v.party_id or p_employee is distinct from v.employee_id) then
    raise exception 'السند تابع لطلب صرف. لتغيير المبلغ أو البند أو المستلم ألغِ السند';
  end if;
  if p_counter_account is distinct from v.counter_account_id or p_party is distinct from v.party_id or p_employee is distinct from v.employee_id then
    select * into acc from public.gl_accounts where id = p_counter_account;
    if acc.id is null or not acc.is_postable or not acc.is_active or acc.is_cash then raise exception 'الحساب المقابل غير صالح'; end if;
    if acc.subledger = 'employee' and p_employee is null then raise exception 'هذا الحساب يحتاج تحديد الموظف أو السائق'; end if;
    if acc.subledger = 'party' and p_party is null then raise exception 'هذا الحساب يحتاج تحديد الجهة'; end if;
    if p_party is not null and p_party is distinct from v.party_id and not exists (select 1 from public.parties where id = p_party and (company_id is null or company_id = v.company_id)) then
      raise exception 'الجهة غير موجودة';
    end if;
    if p_employee is not null and p_employee is distinct from v.employee_id and not exists (select 1 from public.employees where id = p_employee and company_id = v.company_id) then
      raise exception 'الموظف غير موجود في هذه الشركة';
    end if;
  end if;
  if p_cost_center is not null and p_cost_center is distinct from v.cost_center_id and not exists (select 1 from public.cost_centers where id = p_cost_center and (company_id is null or company_id = v.company_id)) then
    raise exception 'مركز التكلفة غير موجود في هذه الشركة';
  end if;
  if exists (select 1 from public.bank_cleared where line_id in (cash_line.id, other_line.id))
     and (amt <> v.amount or p_date <> v.voucher_date or src.acc <> cash_line.account_id) then
    raise exception 'الحركة دي داخلة في تسوية بنكية. ألغِ التسوية الأول وبعدها عدّل';
  end if;

  codes := public.je_account_codes(e.id);
  label := (case when pay then 'سند صرف ' else 'سند قبض ' end) || v.voucher_no || ' — ' || trim(p_description);
  perform set_config('app.je_workflow','on', true);
  update public.journal_lines set account_id = src.acc, debit = case when pay then 0 else amt end, credit = case when pay then amt else 0 end,
         description = label, employee_id = src.emp, card_id = src.card where id = cash_line.id;
  update public.journal_lines set account_id = p_counter_account, debit = case when pay then amt else 0 end, credit = case when pay then 0 else amt end,
         description = label, employee_id = p_employee, party_id = p_party, cost_center_id = p_cost_center where id = other_line.id;
  update public.journal_entries set entry_date = p_date, description = label, total = amt,
         reference = coalesce(nullif(trim(p_reference), ''), (select req_no from public.payment_requests where id = v.request_id))
   where id = e.id returning * into e2;
  update public.vouchers set voucher_date = p_date, amount = amt, method = case when src.card is null then coalesce(nullif(p_method, 'card'), 'cash') else 'card' end,
         cash_account_id = src.acc, counter_account_id = p_counter_account, employee_id = p_employee, party_id = p_party,
         payee_name = coalesce(nullif(trim(p_payee), ''), (select full_name_ar from public.employees where id = p_employee), (select name from public.parties where id = p_party)),
         cost_center_id = p_cost_center, description = trim(p_description), reference = nullif(trim(p_reference), '')
   where id = v.id;
  codes2 := public.je_account_codes(e.id);
  insert into public.journal_approvals (entry_id, level, decision, comment)
  values (e.id, 99, 'edited', nullif(public.je_edit_note(e, e2, concat_ws(' · ', case when codes <> codes2 then 'الحسابات كانت: ' || codes end,
    case when card0 is distinct from src.card then 'الدفع كان من ' || coalesce((select 'بطاقة ' || name || ' ' || last4 from public.payment_cards where id = card0), (select name_ar from public.gl_accounts where id = v.cash_account_id)) end), p_reason), ''));
  perform set_config('app.je_workflow','off', true);
  return v.id;
end $$;

-- ---------------------------------------------------------------------
-- Deleting what is recorded: a posted entry is undone by an opposite entry on its own date (je_reverse_internal),
-- both stay in the history, and the statements leave the pair out. The callers pass no date.
-- ---------------------------------------------------------------------
create or replace function public.je_reverse(p_entry uuid, p_date date default null, p_reason text default null) returns uuid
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
  if exists (select 1 from public.fixed_assets where e.id in (entry_id, disposal_entry_id)) or exists (select 1 from public.asset_depreciation where entry_id = e.id) then
    raise exception 'قيد الأصل أو الإهلاك يُعكس من صفحة الأصول الثابتة';
  end if;
  return public.je_reverse_internal(p_entry, p_date, coalesce(p_reason, '—'));
end $$;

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
  rid := public.je_reverse_internal(v.entry_id, null, 'إلغاء ' || v.voucher_no || ': ' || p_reason);
  update public.vouchers set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), cancel_reason = p_reason, cancel_entry_id = rid
   where id = p_voucher;
  if v.request_id is not null then
    perform set_config('app.pr_workflow','on', true);
    update public.payment_requests set status = 'approved', voucher_id = null, paid_at = null where id = v.request_id;
    perform public.pr_log(v.request_id, 'voucher_cancelled', 'paid', 'approved', v.voucher_no || ': ' || p_reason);
  end if;
  return rid;
end $$;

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
  if public.invoice_has_payments(i.id) then
    raise exception 'ألغِ سندات هذه الفاتورة أولاً';
  end if;
  if exists (select 1 from public.invoice_notes where invoice_id = i.id and status = 'active') then
    raise exception 'ألغِ إشعارات هذه الفاتورة أولاً';
  end if;
  perform public.fin_unpost(i.entry_id, null, 'إلغاء ' || i.serial || ': ' || p_reason);
  update public.invoices set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), cancel_reason = p_reason where id = i.id;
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
  perform public.fin_unpost(n.entry_id, null, 'إلغاء ' || n.serial || ': ' || p_reason);
  update public.invoice_notes set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), cancel_reason = p_reason where id = n.id;
end $$;

-- Posted movements of the account that no statement has shown yet, without the ones that were deleted
create or replace function public.bank_uncleared(p_company uuid, p_account uuid, p_to date)
returns table (line_id uuid, entry_id uuid, entry_no bigint, entry_date date, description text, reference text, debit numeric, credit numeric)
language sql stable security invoker set search_path = public as $$
  select l.id, e.id, e.entry_no::bigint, e.entry_date, coalesce(l.description, e.description), e.reference, l.debit, l.credit
    from public.journal_lines l join public.journal_entries e on e.id = l.entry_id
    left join public.journal_entries o on o.id = coalesce(e.reversed_by_entry_id, e.reverses_entry_id)
   where l.account_id = p_account and e.company_id = p_company and e.status in ('posted','reversed') and e.entry_date <= p_to
     and not exists (select 1 from public.bank_cleared c where c.line_id = l.id)
     and not (o.id is not null and o.entry_date = e.entry_date and (e.status = 'posted' or o.status = 'posted')
              and not exists (select 1 from public.bank_cleared c join public.journal_lines x on x.id = c.line_id where x.entry_id = o.id))
   order by e.entry_date, e.entry_no, l.line_no
$$;

-- What was agreed with a customer or a supplier: the items and their prices, filled in on every new invoice.
-- [{d item, q usual quantity (null = typed each time), p price}]
alter table public.parties add column if not exists contract_items jsonb not null default '[]'::jsonb;
alter table public.parties drop constraint if exists parties_contract_items_check;
alter table public.parties add constraint parties_contract_items_check check (jsonb_typeof(contract_items) = 'array');

revoke execute on function public.je_edit(uuid, date, text, text, jsonb, text),
  public.voucher_edit(uuid, date, numeric, text, uuid, uuid, uuid, uuid, text, text, text, uuid, text),
  public.je_edit_note(public.journal_entries, public.journal_entries, text, text), public.je_account_codes(uuid), public.je_transfer_names(uuid) from public, anon;
revoke execute on function public.je_edit_note(public.journal_entries, public.journal_entries, text, text), public.je_account_codes(uuid), public.je_transfer_names(uuid) from authenticated;
grant execute on function public.je_edit(uuid, date, text, text, jsonb, text),
  public.voucher_edit(uuid, date, numeric, text, uuid, uuid, uuid, uuid, text, text, text, uuid, text) to authenticated;
notify pgrst, 'reload schema';
