-- Comments people leave on a figure of the financial statements. New table only: nothing existing changes.
create table if not exists public.statement_comments (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id),
  statement   text not null check (statement in ('bs','nature','fn','cf','eq')),
  period      text not null check (period ~ '^\d{4}-\d{2}:[a-z-]{3,8}$'),
  row_key     text not null check (length(row_key) <= 60),
  body        text not null check (length(btrim(body)) between 1 and 1000),
  critical    boolean not null default false,
  created_by  uuid not null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists statement_comments_idx on public.statement_comments (company_id, statement, period);
alter table public.statement_comments enable row level security;
drop policy if exists statement_comments_select on public.statement_comments;
create policy statement_comments_select on public.statement_comments for select to authenticated
  using (public.has_company(company_id) and (select public.can('finance','view')));
drop policy if exists statement_comments_insert on public.statement_comments;
create policy statement_comments_insert on public.statement_comments for insert to authenticated
  with check (created_by = (select auth.uid()) and public.has_company(company_id) and (select public.can('finance','view')));
-- people remove their own comments only
drop policy if exists statement_comments_delete on public.statement_comments;
create policy statement_comments_delete on public.statement_comments for delete to authenticated
  using (created_by = (select auth.uid()) and public.has_company(company_id) and (select public.can('finance','view')));
revoke all on public.statement_comments from anon, authenticated;
grant select, insert, delete on public.statement_comments to authenticated;
drop trigger if exists audit_statement_comments on public.statement_comments;
create trigger audit_statement_comments after insert or update or delete on public.statement_comments
  for each row execute function public.audit();
