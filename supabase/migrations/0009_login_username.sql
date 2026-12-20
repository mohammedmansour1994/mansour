-- Sign in with a username as well as an email, with a brute-force throttle,
-- and a masked-email hint for people who forgot which email they use.

create extension if not exists pgcrypto with schema extensions;

alter table public.profiles add column if not exists username text;
do $$ begin
  alter table public.profiles add constraint profiles_username_format
    check (username is null or username ~ '^[A-Za-z0-9._-]{3,32}$');
exception when duplicate_object then null; end $$;
create unique index if not exists profiles_username_key on public.profiles (lower(username));

-- Failed username sign-ins per username, in 15-minute windows. No policies: only the functions below touch it.
create table if not exists public.login_throttle (
  key          text primary key,
  fails        int not null default 0,
  window_start timestamptz not null default now()
);
alter table public.login_throttle enable row level security;

-- Returns the account email only when the username exists, the account is active
-- and the password is right; null otherwise. 10 failures lock the username for 15 minutes.
create or replace function public.login_email(p_login text, p_password text)
returns text
language plpgsql
security definer
set search_path = public, extensions, auth
as $$
declare
  v_key   text := lower(trim(coalesce(p_login, '')));
  v_email text;
  v_hash  text;
  t       public.login_throttle%rowtype;
begin
  if v_key = '' or coalesce(p_password, '') = '' then return null; end if;
  select * into t from public.login_throttle where key = v_key;
  if found and t.window_start > now() - interval '15 minutes' and t.fails >= 10 then
    return null;
  end if;
  select u.email, u.encrypted_password into v_email, v_hash
    from public.profiles p join auth.users u on u.id = p.id
   where lower(p.username) = v_key and p.is_active;
  if v_hash is not null and v_hash = extensions.crypt(p_password, v_hash) then
    delete from public.login_throttle where key = v_key;
    return v_email;
  end if;
  insert into public.login_throttle as lt (key, fails, window_start) values (v_key, 1, now())
  on conflict (key) do update set
    fails        = case when lt.window_start < now() - interval '15 minutes' then 1 else lt.fails + 1 end,
    window_start = case when lt.window_start < now() - interval '15 minutes' then now() else lt.window_start end;
  return null;
end $$;

-- "Forgot your email?": the email behind a username, masked (m•••••@gmail.com).
create or replace function public.login_hint(p_username text)
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  select left(split_part(u.email, '@', 1), 1) || '•••••@' || split_part(u.email, '@', 2)
    from public.profiles p join auth.users u on u.id = p.id
   where lower(p.username) = lower(trim(coalesce(p_username, ''))) and p.is_active
   limit 1;
$$;

revoke all on function public.login_email(text, text) from public;
revoke all on function public.login_hint(text) from public;
grant execute on function public.login_email(text, text) to anon, authenticated;
grant execute on function public.login_hint(text) to anon, authenticated;
