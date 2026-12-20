-- =====================================================================
-- 0010 · AI employees: a work log
--   What the AI employees (HR, IT, accounts, finance, operations) did:
--   morning reviews, notifications and emails they sent.
--   Written only by the server (service role); read by the general manager,
--   the system admin, and the managers of each area.
--   Safe to run more than once.
-- =====================================================================

create table if not exists public.ai_activity (
  id          bigserial primary key,
  agent       text not null check (agent in ('hr','it','accounts','finance','operations')),
  kind        text not null,
  summary     text not null,
  details     jsonb,
  actor       uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists ai_activity_agent_at on public.ai_activity (agent, created_at desc);

alter table public.ai_activity enable row level security;

drop policy if exists ai_activity_select on public.ai_activity;
create policy ai_activity_select on public.ai_activity for select using (
  public.app_role() in ('gm','sys_admin')
  or (agent = 'hr' and public.app_role() = 'hr')
  or (agent in ('accounts','finance') and public.app_role() = 'finance')
  or (agent = 'operations' and public.app_role() = 'ops_manager')
);
-- no insert/update/delete policies: only the service role writes here
