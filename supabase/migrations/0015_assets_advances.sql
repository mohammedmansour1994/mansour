-- =====================================================================
-- 0015: fixed assets with depreciation, advance payments spread over
-- invoices, and a cost center on every invoice. Runs after 0014, and is
-- safe to run again.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables and accounts
-- ---------------------------------------------------------------------
alter table public.invoices add column if not exists cost_center_id uuid references public.cost_centers(id);

insert into public.gl_accounts (code, name_ar, name_en, type, parent_id, is_postable, sort, cf_category)
select v.code, v.ar, v.en, v.type, p.id, true, v.sort, 'investing'
  from (values ('4850','أرباح بيع أصول','Gain on disposal of assets','revenue','4',85),
               ('5976','خسائر بيع أو استبعاد أصول','Loss on disposal of assets','expense','5',76)) v(code, ar, en, type, parent, sort)
  join public.gl_accounts p on p.code = v.parent
on conflict (code) do nothing;

create table if not exists public.fixed_assets (
  id                uuid primary key default gen_random_uuid(),
  serial            text not null unique,
  company_id        uuid not null references public.companies(id),
  name              text not null,
  account_id        uuid not null references public.gl_accounts(id),
  purchase_date     date not null,
  cost              numeric(16,3) not null check (cost > 0),
  salvage           numeric(16,3) not null default 0 check (salvage >= 0),
  life_months       int not null check (life_months between 1 and 600),
  method            text not null default 'straight' check (method in ('straight','declining')),
  prior             numeric(16,3) not null default 0 check (prior >= 0),   -- depreciated before it was added here
  start_month       date not null check (extract(day from start_month) = 1), -- first month depreciated here
  vehicle_id        uuid references public.vehicles(id) on delete set null,
  cost_center_id    uuid references public.cost_centers(id),
  party_id          uuid references public.parties(id),
  entry_id          uuid references public.journal_entries(id) on delete set null,
  status            text not null default 'active' check (status in ('active','disposed','cancelled')),
  disposed_on       date,
  disposal_amount   numeric(16,3),
  disposal_entry_id uuid references public.journal_entries(id) on delete set null,
  notes             text,
  created_by        uuid references public.profiles(id) default auth.uid(),
  created_at        timestamptz not null default now(),
  check (salvage + prior <= cost)
);
create index if not exists fixed_assets_company_idx on public.fixed_assets (company_id, status);

create table if not exists public.asset_depreciation (
  asset_id   uuid not null references public.fixed_assets(id),
  month      date not null check (extract(day from month) = 1),
  company_id uuid not null references public.companies(id),
  amount     numeric(16,3) not null check (amount > 0),
  entry_id   uuid not null references public.journal_entries(id) on delete cascade,
  primary key (asset_id, month)
);
create index if not exists asset_depreciation_entry_idx on public.asset_depreciation (entry_id);
create index if not exists asset_depreciation_month_idx on public.asset_depreciation (company_id, month);

-- Part of a voucher that was not issued for one invoice (an advance), used to settle an invoice.
create table if not exists public.voucher_allocations (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id),
  voucher_id  uuid not null references public.vouchers(id),
  invoice_id  uuid not null references public.invoices(id),
  amount      numeric(16,3) not null check (amount > 0),
  created_by  uuid references public.profiles(id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists voucher_allocations_voucher_idx on public.voucher_allocations (voucher_id);
create index if not exists voucher_allocations_invoice_idx on public.voucher_allocations (invoice_id);

do $$
declare t text;
begin
  foreach t in array array['fixed_assets','asset_depreciation','voucher_allocations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated
                      using (public.has_company(company_id) and (select public.can(''finance'',''view'')))', t || '_select', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  foreach t in array array['fixed_assets','voucher_allocations'] loop
    execute format('drop trigger if exists audit_%1$s on public.%1$s', t);
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$s for each row execute function public.audit()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2. Posting: lines can carry a cost center (cc) and a vehicle (v)
-- ---------------------------------------------------------------------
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
  insert into public.journal_lines (entry_id, line_no, account_id, debit, credit, description, party_id, cost_center_id, vehicle_id)
  select eid, row_number() over (order by l.n), (l.v->>'a')::uuid, coalesce((l.v->>'d')::numeric, 0), coalesce((l.v->>'c')::numeric, 0),
         p_desc, (l.v->>'p')::uuid, (l.v->>'cc')::uuid, (l.v->>'v')::uuid
    from jsonb_array_elements(p_lines) with ordinality l(v, n)
   where coalesce((l.v->>'d')::numeric, 0) + coalesce((l.v->>'c')::numeric, 0) > 0;
  if gm then
    insert into public.journal_approvals (entry_id, level, decision, comment) values (eid, 99, 'posted', p_note);
  else
    perform public.je_submit(eid);
  end if;
  return eid;
end $$;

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
  if exists (select 1 from public.fixed_assets where e.id in (entry_id, disposal_entry_id)) or exists (select 1 from public.asset_depreciation where entry_id = e.id) then
    raise exception 'قيد الأصل أو الإهلاك يُعكس من صفحة الأصول الثابتة';
  end if;
  return public.je_reverse_internal(p_entry, p_date, coalesce(p_reason, '—'));
end $$;

-- ---------------------------------------------------------------------
-- 3. Invoices: cost center, and payments that come from an advance
-- ---------------------------------------------------------------------
create or replace function public.invoice_left(p_invoice uuid, p_asof date default null, p_pending boolean default false) returns numeric
language sql stable security invoker set search_path = public as $$
  select i.amount
       + coalesce((select sum(case when n.kind = 'add' then n.amount else -n.amount end)
                     from public.invoice_notes n join public.journal_entries e on e.id = n.entry_id
                    where n.invoice_id = i.id and n.status = 'active' and (e.status = 'posted' or (p_pending and n.kind = 'reduce'))
                      and (p_asof is null or n.note_date <= p_asof)), 0)
       - coalesce((select sum(v.amount) from public.vouchers v
                    where v.invoice_id = i.id and v.status = 'issued' and (p_asof is null or v.voucher_date <= p_asof)), 0)
       - coalesce((select sum(al.amount) from public.voucher_allocations al join public.vouchers v on v.id = al.voucher_id
                    where al.invoice_id = i.id and v.status = 'issued' and (p_asof is null or v.voucher_date <= p_asof)), 0)
    from public.invoices i where i.id = p_invoice
$$;

create or replace function public.invoice_has_payments(p_invoice uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.vouchers where invoice_id = p_invoice and status = 'issued')
      or exists (select 1 from public.voucher_allocations al join public.vouchers v on v.id = al.voucher_id
                  where al.invoice_id = p_invoice and v.status = 'issued')
$$;

drop function if exists public.invoice_save(uuid,uuid,text,uuid,date,date,numeric,numeric,numeric,date,text,text,jsonb,uuid,boolean);
create or replace function public.invoice_save(
  p_id uuid, p_company uuid, p_direction text, p_party uuid, p_period date, p_date date, p_subtotal numeric,
  p_discount numeric default 0, p_tax_rate numeric default 0, p_due date default null, p_reference text default null,
  p_description text default null, p_lines jsonb default '[]'::jsonb, p_account uuid default null, p_post boolean default false,
  p_cost_center uuid default null) returns uuid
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

  if p_cost_center is not null and not exists (select 1 from public.cost_centers where id = p_cost_center and (company_id is null or company_id = p_company)) then
    raise exception 'مركز التكلفة غير موجود';
  end if;
  if p_id is not null then
    select * into o from public.invoices where id = p_id for update;
    if o.id is null or o.company_id <> p_company or o.direction <> p_direction then raise exception 'الفاتورة غير موجودة'; end if;
    if o.status <> 'active' then raise exception 'الفاتورة ملغاة'; end if;
    select status into st from public.journal_entries where id = o.entry_id;
    if o.entry_id is not null and not p_post then raise exception 'الفاتورة مسجلة في الحسابات. ألغِها بدلاً من إزالتها من الحسابات'; end if;
    -- text, period, due date and items can change without touching the books
    same := o.party_id = p_party and o.invoice_date = p_date and o.amount = amt and o.tax_amount = tax
            and (not p_post or (o.entry_id is not null and st <> 'draft' and o.account_id is not distinct from p_account and o.cost_center_id is not distinct from p_cost_center));
    if not same then
      if public.invoice_has_payments(o.id) then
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
                                 subtotal, discount, tax_rate, tax_amount, amount, account_id, cost_center_id, created_by)
    values (iid, no, p_company, p_direction, p_party, date_trunc('month', p_period)::date, p_date, due, nullif(trim(p_reference), ''),
            nullif(trim(p_description), ''), coalesce(p_lines, '[]'::jsonb), sub, dis, rate, tax, amt, case when p_post then p_account end, p_cost_center, auth.uid());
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
             jsonb_build_object('a', p_account, 'c', net, 'cc', p_cost_center),
             case when tax > 0 then jsonb_build_object('a', public.tax_account('sales'), 'c', tax) else '{}'::jsonb end)
           else jsonb_build_array(
             jsonb_build_object('a', p_account, 'd', net, 'cc', p_cost_center),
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
           account_id = case when p_post then p_account end, cost_center_id = p_cost_center, entry_id = eid, updated_by = auth.uid(), updated_at = now()
     where id = iid;
  end if;
  return iid;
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
  perform public.fin_unpost(i.entry_id, current_date, 'إلغاء ' || i.serial || ': ' || p_reason);
  update public.invoices set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), cancel_reason = p_reason where id = i.id;
end $$;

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
    jsonb_build_object('a', account, case when up then 'c' else 'd' end, sub, 'cc', i.cost_center_id),
    case when tax > 0 then jsonb_build_object('a', public.tax_account(dir), case when up then 'c' else 'd' end, tax) else '{}'::jsonb end), nid, no);
  update public.invoice_notes set entry_id = eid where id = nid;
  return nid;
end $$;

-- Money received from a customer or paid to a supplier that no invoice has used yet
create or replace function public.party_credits(p_company uuid, p_party uuid default null)
returns table (voucher_id uuid, voucher_no text, type text, voucher_date date, party_id uuid, description text, amount numeric, left_amount numeric)
language sql stable security invoker set search_path = public as $$
  select * from (
    select v.id, v.voucher_no, v.type, v.voucher_date, v.party_id, v.description, v.amount,
           v.amount - coalesce((select sum(al.amount) from public.voucher_allocations al where al.voucher_id = v.id), 0) rest
      from public.vouchers v join public.gl_accounts a on a.id = v.counter_account_id
     where v.company_id = p_company and v.status = 'issued' and v.invoice_id is null and v.party_id is not null
       and (p_party is null or v.party_id = p_party) and a.subledger = 'party'
       and a.type = case when v.type = 'receipt' then 'asset' else 'liability' end) x
   where x.rest > 0
   order by x.voucher_date, x.voucher_no
$$;

create or replace function public.voucher_apply(p_voucher uuid, p_invoice uuid, p_amount numeric default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v public.vouchers; i public.invoices; free numeric; rest numeric; amt numeric; aid uuid;
begin
  select * into v from public.vouchers where id = p_voucher for update;
  select * into i from public.invoices where id = p_invoice for update;
  if v.id is null or i.id is null or v.company_id <> i.company_id or not public.has_company(v.company_id) then raise exception 'السند أو الفاتورة غير موجودة'; end if;
  if not public.has_cap('voucher.issue') then raise exception 'لا تملك صلاحية إصدار السندات'; end if;
  if i.status <> 'active' or not exists (select 1 from public.journal_entries where id = i.entry_id and status = 'posted') then
    raise exception 'الفاتورة غير مرحّلة في الحسابات';
  end if;
  if v.party_id is distinct from i.party_id or v.type <> (case when i.direction = 'sales' then 'receipt' else 'payment' end) then
    raise exception 'السند ليس لنفس العميل أو المورد';
  end if;
  select c.left_amount into free from public.party_credits(v.company_id, v.party_id) c where c.voucher_id = v.id;
  if coalesce(free, 0) <= 0 then raise exception 'السند مستخدم بالكامل'; end if;
  rest := public.invoice_left(i.id, null, true);
  amt := round(coalesce(p_amount, least(free, rest)), 3);
  if amt <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if amt > free then raise exception 'المبلغ أكبر من المتبقي في السند: %', free; end if;
  if amt > rest then raise exception 'المبلغ أكبر من المتبقي على الفاتورة: %', rest; end if;
  insert into public.voucher_allocations (company_id, voucher_id, invoice_id, amount, created_by)
  values (v.company_id, v.id, i.id, amt, auth.uid()) returning id into aid;
  return aid;
end $$;

create or replace function public.voucher_unapply(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare al public.voucher_allocations;
begin
  select * into al from public.voucher_allocations where id = p_id for update;
  if al.id is null or not public.has_company(al.company_id) then raise exception 'السند أو الفاتورة غير موجودة'; end if;
  if not public.has_cap('voucher.issue') then raise exception 'لا تملك صلاحية إصدار السندات'; end if;
  delete from public.voucher_allocations where id = p_id;
end $$;

-- ---------------------------------------------------------------------
-- 4. Fixed assets
-- ---------------------------------------------------------------------
-- One month's depreciation, given what was depreciated before it. The last month of the asset's life takes what is left.
create or replace function public.asset_month_amount(a public.fixed_assets, p_month date, p_done numeric) returns numeric
language sql immutable set search_path = public as $$
  select case when x.rest <= 0 then 0 else least(x.rest, round(greatest(0.001,
           case when a.method = 'straight' then (case when x.months <= 1 then x.rest else (a.cost - a.salvage) / a.life_months end)
                else greatest((a.cost - p_done) * 2 / a.life_months, x.rest / x.months) end), 3)) end
    from (select a.cost - a.salvage - p_done as rest,
                 greatest(1, a.life_months - ((extract(year from p_month) - extract(year from a.purchase_date)) * 12
                                              + extract(month from p_month) - extract(month from a.purchase_date))::int) as months) x
$$;

create or replace function public.asset_list(p_company uuid)
returns table (id uuid, done numeric, book_value numeric, last_month date, next_month date, next_amount numeric)
language sql stable security invoker set search_path = public as $$
  select a.id, d.done, a.cost - d.done, d.last_month, n.next_month,
         case when a.status = 'active' then public.asset_month_amount(a, n.next_month, d.done) else 0 end
    from public.fixed_assets a
    cross join lateral (select a.prior + coalesce(sum(x.amount), 0) done, max(x.month) last_month from public.asset_depreciation x where x.asset_id = a.id) d
    cross join lateral (select coalesce((d.last_month + interval '1 month')::date, a.start_month) next_month) n
   where a.company_id = p_company
$$;

-- What is still to come, month by month
create or replace function public.asset_plan(p_asset uuid) returns table (month date, amount numeric, book_value numeric)
language plpgsql stable security invoker set search_path = public as $$
declare a public.fixed_assets; s record; m date; done numeric; v numeric;
begin
  select * into a from public.fixed_assets where fixed_assets.id = p_asset;
  if a.id is null or a.status <> 'active' then return; end if;
  select * into s from public.asset_list(a.company_id) l where l.id = p_asset;
  m := s.next_month; done := s.done;
  loop
    v := public.asset_month_amount(a, m, done);
    exit when v <= 0;
    done := done + v;
    month := m; amount := v; book_value := a.cost - done;
    return next;
    m := (m + interval '1 month')::date;
  end loop;
end $$;

-- p_pay: none = already in the books or an old asset, cash = paid now, supplier = on the supplier's account
create or replace function public.asset_save(
  p_id uuid, p_company uuid, p_name text, p_account uuid, p_purchase date, p_cost numeric, p_salvage numeric, p_life int, p_method text,
  p_prior numeric default 0, p_start date default null, p_vehicle uuid default null, p_cost_center uuid default null, p_notes text default null,
  p_pay text default 'none', p_cash_account uuid default null, p_party uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  o public.fixed_assets; acc public.gl_accounts; aid uuid; no text; eid uuid; cr uuid; used boolean;
  c numeric := round(coalesce(p_cost, 0), 3); s numeric := round(coalesce(p_salvage, 0), 3); pr numeric := round(coalesce(p_prior, 0), 3);
  st date := date_trunc('month', coalesce(p_start, p_purchase))::date;
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not public.can('finance', case when p_id is null then 'create' else 'edit' end) then raise exception 'لا تملك صلاحية'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'اكتب اسم الأصل'; end if;
  if p_purchase is null then raise exception 'اختر التاريخ'; end if;
  if c <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if s < 0 or pr < 0 or s + pr > c then raise exception 'القيمة المتبقية والإهلاك السابق أكبر من تكلفة الأصل'; end if;
  if coalesce(p_life, 0) not between 1 and 600 then raise exception 'اكتب العمر الإنتاجي'; end if;
  if p_method is null or p_method not in ('straight','declining') then raise exception 'اختر طريقة الإهلاك'; end if;
  if st < date_trunc('month', p_purchase)::date then raise exception 'بداية الإهلاك قبل تاريخ الشراء'; end if;
  select * into acc from public.gl_accounts where id = p_account;
  if acc.id is null or not acc.is_postable or not acc.is_active or acc.is_contra or acc.is_cash or acc.type <> 'asset' or acc.subledger is not null then
    raise exception 'اختر حساب الأصل';
  end if;
  if p_vehicle is not null and not exists (select 1 from public.vehicles where id = p_vehicle and company_id = p_company) then raise exception 'السيارة غير موجودة'; end if;
  if p_cost_center is not null and not exists (select 1 from public.cost_centers where id = p_cost_center and (company_id is null or company_id = p_company)) then
    raise exception 'مركز التكلفة غير موجود';
  end if;

  if p_id is not null then
    select * into o from public.fixed_assets where id = p_id for update;
    if o.id is null or o.company_id <> p_company or o.status <> 'active' then raise exception 'الأصل غير موجود'; end if;
    used := o.entry_id is not null or exists (select 1 from public.asset_depreciation where asset_id = o.id);
    if used and (o.cost <> c or o.purchase_date <> p_purchase or o.account_id <> p_account or o.prior <> pr or o.start_month <> st) then
      raise exception 'التكلفة والتاريخ والحساب لا تتغير بعد تسجيل الأصل في الحسابات';
    end if;
    if s > c - (select done from public.asset_list(p_company) where id = o.id) then raise exception 'القيمة المتبقية والإهلاك السابق أكبر من تكلفة الأصل'; end if;
    update public.fixed_assets
       set name = trim(p_name), account_id = p_account, purchase_date = p_purchase, cost = c, salvage = s, life_months = p_life, method = p_method,
           prior = pr, start_month = st, vehicle_id = p_vehicle, cost_center_id = p_cost_center, notes = nullif(trim(p_notes), '')
     where id = o.id;
    return o.id;
  end if;

  if p_pay = 'cash' then
    select id into cr from public.gl_accounts where id = p_cash_account and is_cash and is_active and is_postable;
    if cr is null then raise exception 'اختر الصندوق أو البنك'; end if;
  elsif p_pay = 'supplier' then
    if not exists (select 1 from public.parties where id = p_party and (company_id is null or company_id = p_company)) then raise exception 'اختر العميل أو المورد'; end if;
    cr := public.party_control('purchase', p_party);
  elsif p_pay is distinct from 'none' then
    raise exception 'اختر طريقة الدفع';
  end if;
  no := public.next_doc_no('FA', p_purchase);
  aid := gen_random_uuid();
  insert into public.fixed_assets (id, serial, company_id, name, account_id, purchase_date, cost, salvage, life_months, method, prior, start_month,
                                   vehicle_id, cost_center_id, party_id, notes, created_by)
  values (aid, no, p_company, trim(p_name), p_account, p_purchase, c, s, p_life, p_method, pr, st, p_vehicle, p_cost_center,
          case when p_pay = 'supplier' then p_party end, nullif(trim(p_notes), ''), auth.uid());
  if cr is not null then
    eid := public.fin_post(p_company, p_purchase, 'شراء أصل ' || no || ' — ' || trim(p_name), null, 'asset', jsonb_build_array(
             jsonb_build_object('a', p_account, 'd', c, 'v', p_vehicle, 'cc', p_cost_center),
             jsonb_build_object('a', cr, 'c', c, 'p', case when p_pay = 'supplier' then p_party end)), aid, no);
    update public.fixed_assets set entry_id = eid where id = aid;
  end if;
  return aid;
end $$;

-- One entry per month for every asset of the company, up to the month given. Returns how many months were recorded.
create or replace function public.depreciation_run(p_company uuid, p_through date) returns int
language plpgsql security definer set search_path = public as $$
declare m date; last date := date_trunc('month', p_through)::date; dep uuid; acc uuid; ln jsonb; eid uuid; n int := 0; tot numeric;
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not public.can('finance','create') then raise exception 'لا تملك صلاحية'; end if;
  if p_through is null or last > date_trunc('month', current_date)::date then raise exception 'لا يُسجّل إهلاك شهر لم يبدأ'; end if;
  select id into dep from public.gl_accounts where code = '5975' and is_postable and is_active;
  select id into acc from public.gl_accounts where code = '1290' and is_postable and is_active;
  if dep is null or acc is null then raise exception 'حساب الإهلاك غير موجود في دليل الحسابات'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_company::text, 9));
  loop
    select min(l.next_month) into m from public.asset_list(p_company) l where l.next_amount > 0;
    exit when m is null or m > last;
    select jsonb_agg(jsonb_build_object('id', l.id, 'v', l.next_amount) order by a.serial), sum(l.next_amount) into ln, tot
      from public.asset_list(p_company) l join public.fixed_assets a on a.id = l.id
     where l.next_amount > 0 and l.next_month = m;
    eid := public.fin_post(p_company, (m + interval '1 month - 1 day')::date, 'إهلاك الأصول — ' || to_char(m, 'YYYY-MM'), null, 'asset',
             (select jsonb_agg(jsonb_build_object('a', dep, 'd', x->'v', 'v', a.vehicle_id, 'cc', a.cost_center_id) order by a.serial)
                from jsonb_array_elements(ln) x join public.fixed_assets a on a.id = (x->>'id')::uuid)
             || jsonb_build_array(jsonb_build_object('a', acc, 'c', tot)), p_company, 'إهلاك');
    insert into public.asset_depreciation (asset_id, month, company_id, amount, entry_id)
    select (x->>'id')::uuid, m, p_company, (x->>'v')::numeric, eid from jsonb_array_elements(ln) x;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Takes back the latest recorded month
create or replace function public.depreciation_undo(p_company uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m date; e uuid;
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not public.can('finance','edit') then raise exception 'لا تملك صلاحية'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_company::text, 9));
  select max(month) into m from public.asset_depreciation where company_id = p_company;
  if m is null then raise exception 'لا يوجد إهلاك مسجل'; end if;
  if exists (select 1 from public.asset_depreciation d join public.fixed_assets a on a.id = d.asset_id
              where d.company_id = p_company and d.month = m and a.status = 'disposed') then
    raise exception 'في هذا الشهر أصل مباع أو مستبعد. تراجع عن بيعه أولاً';
  end if;
  for e in select distinct entry_id from public.asset_depreciation where company_id = p_company and month = m loop
    delete from public.asset_depreciation where entry_id = e;
    perform public.fin_unpost(e, (m + interval '1 month - 1 day')::date, 'تراجع عن إهلاك ' || to_char(m, 'YYYY-MM'));
  end loop;
end $$;

-- Sell an asset, or write it off with an amount of zero
create or replace function public.asset_dispose(p_id uuid, p_date date, p_amount numeric, p_cash_account uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare a public.fixed_assets; s record; amt numeric := round(coalesce(p_amount, 0), 3); diff numeric; eid uuid; ln jsonb; g uuid; dep uuid;
begin
  select * into a from public.fixed_assets where id = p_id for update;
  if a.id is null or not public.has_company(a.company_id) or a.status <> 'active' then raise exception 'الأصل غير موجود'; end if;
  if not public.can('finance','edit') then raise exception 'لا تملك صلاحية'; end if;
  if p_date is null or p_date < a.purchase_date or p_date > current_date then raise exception 'تاريخ البيع غير صحيح'; end if;
  if amt < 0 then raise exception 'المبلغ غير صحيح'; end if;
  if amt > 0 and not exists (select 1 from public.gl_accounts where id = p_cash_account and is_cash and is_active and is_postable) then raise exception 'اختر الصندوق أو البنك'; end if;
  if exists (select 1 from public.journal_entries e where e.status <> 'posted'
              and (e.id = a.entry_id or e.id in (select entry_id from public.asset_depreciation where asset_id = a.id))) then
    raise exception 'قيود هذا الأصل بانتظار الاعتماد. اعتمدها أولاً';
  end if;
  select * into s from public.asset_list(a.company_id) l where l.id = a.id;
  if s.next_amount > 0 and s.next_month < date_trunc('month', p_date)::date then
    raise exception 'سجّل إهلاك الشهور السابقة للبيع أولاً، من %', to_char(s.next_month, 'YYYY-MM');
  end if;
  if s.last_month > date_trunc('month', p_date)::date then raise exception 'يوجد إهلاك مسجل بعد تاريخ البيع'; end if;
  select id into dep from public.gl_accounts where code = '1290' and is_postable and is_active;
  diff := amt - s.book_value;
  select id into g from public.gl_accounts where code = case when diff >= 0 then '4850' else '5976' end and is_postable and is_active;
  if dep is null or g is null then raise exception 'حساب الإهلاك غير موجود في دليل الحسابات'; end if;
  ln := jsonb_build_array(
    jsonb_build_object('a', dep, 'd', s.done), jsonb_build_object('a', p_cash_account, 'd', amt),
    jsonb_build_object('a', g, case when diff >= 0 then 'c' else 'd' end, abs(diff), 'v', a.vehicle_id, 'cc', a.cost_center_id),
    jsonb_build_object('a', a.account_id, 'c', a.cost, 'v', a.vehicle_id));
  eid := public.fin_post(a.company_id, p_date, (case when amt > 0 then 'بيع أصل ' else 'استبعاد أصل ' end) || a.serial || ' — ' || a.name, null, 'asset', ln, a.id, a.serial);
  update public.fixed_assets set status = 'disposed', disposed_on = p_date, disposal_amount = amt, disposal_entry_id = eid where id = a.id;
end $$;

-- Undo a sale, or remove an asset that was added by mistake and never depreciated
create or replace function public.asset_undo(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a public.fixed_assets; e uuid;
begin
  select * into a from public.fixed_assets where id = p_id for update;
  if a.id is null or not public.has_company(a.company_id) or a.status = 'cancelled' then raise exception 'الأصل غير موجود'; end if;
  if not public.can('finance','edit') then raise exception 'لا تملك صلاحية'; end if;
  e := case when a.status = 'disposed' then a.disposal_entry_id else a.entry_id end;
  if exists (select 1 from public.journal_entries where id = e and status = 'posted') and not public.has_cap('voucher.cancel') then
    raise exception 'لا تملك صلاحية إلغاء السندات';
  end if;
  if a.status = 'disposed' then
    update public.fixed_assets set status = 'active', disposed_on = null, disposal_amount = null, disposal_entry_id = null where id = a.id;
    perform public.fin_unpost(e, a.disposed_on, 'تراجع عن بيع ' || a.serial);
  else
    if exists (select 1 from public.asset_depreciation where asset_id = a.id) then raise exception 'الأصل عليه إهلاك مسجل. استبعده بدلاً من حذفه'; end if;
    update public.fixed_assets set status = 'cancelled' where id = a.id;
    if e is not null then perform public.fin_unpost(e, a.purchase_date, 'إلغاء ' || a.serial); end if;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 5. History, and who may call what
-- ---------------------------------------------------------------------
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
                          'bank_reconciliations','fiscal_years','fiscal_periods','cost_centers','fixed_assets','voucher_allocations')
     and (r.d->>'company_id' = p_company::text or (r.d->>'company_id' is null and l.table_name in ('parties','gl_accounts','cost_centers')))
     and (p_table is null or l.table_name = p_table) and (p_record is null or l.record_id = p_record::text)
     and (p_from is null or l.at >= p_from) and (p_to is null or l.at < p_to + 1)
   order by l.id desc limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'invoice_save(uuid,uuid,text,uuid,date,date,numeric,numeric,numeric,date,text,text,jsonb,uuid,boolean,uuid)', 'invoice_left(uuid,date,boolean)',
    'party_credits(uuid,uuid)', 'voucher_apply(uuid,uuid,numeric)', 'voucher_unapply(uuid)',
    'asset_month_amount(public.fixed_assets,date,numeric)', 'asset_list(uuid)', 'asset_plan(uuid)',
    'asset_save(uuid,uuid,text,uuid,date,numeric,numeric,int,text,numeric,date,uuid,uuid,text,text,uuid,uuid)',
    'depreciation_run(uuid,date)', 'depreciation_undo(uuid)', 'asset_dispose(uuid,date,numeric,uuid)', 'asset_undo(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  execute 'revoke execute on function public.invoice_has_payments(uuid) from public, anon, authenticated';
end $$;

notify pgrst, 'reload schema';
