-- التسوية البنكية. تشغيله مرتين لا يضر.
-- Bank reconciliation: match a bank statement with the entries recorded on that bank account.

-- The bank accounts added by hand were not marked as cash accounts, so they could not be chosen
-- when paying, collecting or reconciling.
update public.gl_accounts set is_cash = true
 where not is_cash and type = 'asset' and is_postable and code ~ '^1120[0-9]{6}$';

create table if not exists public.bank_reconciliations (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references public.companies(id),
  account_id        uuid not null references public.gl_accounts(id),
  statement_date    date not null,
  opening_balance   numeric(16,3) not null default 0,
  statement_balance numeric(16,3) not null,
  book_balance      numeric(16,3) not null,
  lines_count       int not null default 0,
  note              text,
  created_by        uuid references public.profiles(id) default auth.uid(),
  created_at        timestamptz not null default now()
);
create index if not exists bank_recon_idx on public.bank_reconciliations (company_id, account_id, statement_date);
create index if not exists bank_recon_account_idx on public.bank_reconciliations (account_id);

-- The entry lines that appeared on a statement; a line is matched once.
create table if not exists public.bank_cleared (
  line_id  uuid primary key references public.journal_lines(id),
  recon_id uuid not null references public.bank_reconciliations(id) on delete cascade
);
create index if not exists bank_cleared_recon_idx on public.bank_cleared (recon_id);

-- Read by whoever may view finance; written only by the functions below.
alter table public.bank_reconciliations enable row level security;
alter table public.bank_cleared enable row level security;
drop policy if exists bank_reconciliations_select on public.bank_reconciliations;
create policy bank_reconciliations_select on public.bank_reconciliations for select to authenticated
  using (public.has_company(company_id) and (select public.can('finance','view')));
drop policy if exists bank_cleared_select on public.bank_cleared;
create policy bank_cleared_select on public.bank_cleared for select to authenticated
  using (exists (select 1 from public.bank_reconciliations r where r.id = recon_id));
revoke all on public.bank_reconciliations, public.bank_cleared from anon, authenticated;
grant select on public.bank_reconciliations, public.bank_cleared to authenticated;
drop trigger if exists audit_bank_reconciliations on public.bank_reconciliations;
create trigger audit_bank_reconciliations after insert or update or delete on public.bank_reconciliations
  for each row execute function public.audit();

-- Posted movements of the account that no statement has shown yet
create or replace function public.bank_uncleared(p_company uuid, p_account uuid, p_to date)
returns table (line_id uuid, entry_id uuid, entry_no bigint, entry_date date, description text, reference text, debit numeric, credit numeric)
language sql stable security invoker set search_path = public as $$
  select l.id, e.id, e.entry_no::bigint, e.entry_date, coalesce(l.description, e.description), e.reference, l.debit, l.credit
    from public.journal_lines l join public.journal_entries e on e.id = l.entry_id
   where l.account_id = p_account and e.company_id = p_company and e.status in ('posted','reversed') and e.entry_date <= p_to
     and not exists (select 1 from public.bank_cleared c where c.line_id = l.id)
   order by e.entry_date, e.entry_no, l.line_no
$$;

-- Save a match. The opening balance is typed for the account's first statement only; after that each
-- statement starts from the balance the last one ended with. Opening + matched lines must equal the closing balance.
create or replace function public.bank_match_save(
  p_company uuid, p_account uuid, p_date date, p_opening numeric, p_balance numeric, p_lines uuid[], p_note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare last public.bank_reconciliations; opening numeric; rid uuid; ok int; ticked numeric; book numeric; ids uuid[];
begin
  if not public.has_company(p_company) then raise exception 'لا تملك صلاحية على هذه الشركة'; end if;
  if not public.can('finance','edit') then raise exception 'لا تملك صلاحية التسوية البنكية'; end if;
  if p_date is null or p_balance is null then raise exception 'اكتب تاريخ كشف البنك ورصيده'; end if;
  if not coalesce((select is_cash from public.gl_accounts where id = p_account), false) then raise exception 'اختر حساب البنك'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_company::text || p_account::text, 7));
  select * into last from public.bank_reconciliations
   where company_id = p_company and account_id = p_account order by statement_date desc, created_at desc limit 1;
  if last.statement_date > p_date then raise exception 'توجد تسوية بتاريخ أحدث لهذا الحساب'; end if;
  opening := case when last.id is null then round(coalesce(p_opening, 0), 3) else last.statement_balance end;
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(coalesce(p_lines, '{}')) x;
  select count(*), coalesce(sum(u.debit - u.credit), 0) into ok, ticked
    from public.bank_uncleared(p_company, p_account, p_date) u where u.line_id = any(ids);
  if ok <> cardinality(ids) then raise exception 'بعض الحركات تغيّرت أو سبق تسويتها. أعد تحميل الصفحة'; end if;
  if opening + ticked <> round(p_balance, 3) then
    raise exception 'يوجد فرق % بين رصيد كشف البنك والحركات المحددة', round(p_balance, 3) - opening - ticked;
  end if;
  select coalesce(sum(l.debit - l.credit), 0) into book
    from public.journal_lines l join public.journal_entries e on e.id = l.entry_id
   where l.account_id = p_account and e.company_id = p_company and e.status in ('posted','reversed') and e.entry_date <= p_date;
  insert into public.bank_reconciliations (company_id, account_id, statement_date, opening_balance, statement_balance, book_balance, lines_count, note, created_by)
  values (p_company, p_account, p_date, opening, round(p_balance, 3), book, ok, nullif(trim(p_note), ''), auth.uid()) returning id into rid;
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

revoke execute on function public.bank_uncleared(uuid, uuid, date), public.bank_match_save(uuid, uuid, date, numeric, numeric, uuid[], text),
  public.bank_reconcile_undo(uuid) from public, anon;
grant execute on function public.bank_uncleared(uuid, uuid, date), public.bank_match_save(uuid, uuid, date, numeric, numeric, uuid[], text),
  public.bank_reconcile_undo(uuid) to authenticated;
