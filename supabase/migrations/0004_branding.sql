-- =====================================================================
-- 0004 — Branding: company logos and partner / platform logos
-- Run after 0003. Logos live in a PUBLIC storage bucket "branding"
-- (logos are not secret, and the sign-in page shows them before login).
-- =====================================================================

alter table public.companies add column if not exists logo_path text;
alter table public.companies add column if not exists brand_color text;

alter table public.parties add column if not exists code text;          -- e.g. 'talabat', 'keeta' (matches journal_lines.platform)
alter table public.parties add column if not exists logo_path text;
alter table public.parties add column if not exists brand_color text;
alter table public.parties add column if not exists show_on_login boolean not null default false;
create unique index if not exists parties_code_key on public.parties (code) where code is not null;

-- The two platforms the company works with, shared by all companies
insert into public.parties (company_id, kind, name, name_en, code, brand_color, show_on_login)
select null, 'platform', 'طلبات', 'Talabat', 'talabat', '#ff5a00', true
 where not exists (select 1 from public.parties where code = 'talabat');
insert into public.parties (company_id, kind, name, name_en, code, brand_color, show_on_login)
select null, 'platform', 'كيتا', 'Keeta', 'keeta', '#ffd000', true
 where not exists (select 1 from public.parties where code = 'keeta');

-- Public bucket for logos
insert into storage.buckets (id, name, public) values ('branding', 'branding', true)
on conflict (id) do update set public = true;

create or replace function public.can_brand() returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_role() = 'gm' or public.can('admin','edit') or public.has_cap('coa.manage')
$$;

drop policy if exists branding_insert on storage.objects;
drop policy if exists branding_update on storage.objects;
drop policy if exists branding_delete on storage.objects;
create policy branding_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and public.can_brand());
create policy branding_update on storage.objects for update to authenticated
  using (bucket_id = 'branding' and public.can_brand());
create policy branding_delete on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and public.can_brand());

-- Companies: allow the brand managers to set the logo (other columns stay under admin rules)
drop policy if exists companies_brand on public.companies;
create policy companies_brand on public.companies for update
  using (public.can_brand() and public.has_company(id)) with check (public.can_brand() and public.has_company(id));

-- What the sign-in page may show without a session: names and logos only
create or replace function public.public_branding()
returns table (kind text, name text, name_en text, code text, logo_path text, brand_color text)
language sql stable security definer set search_path = public as $$
  select 'company', c.name, c.name_en, null, c.logo_path, c.brand_color from public.companies c where c.is_parent
  union all
  select 'partner', p.name, p.name_en, p.code, p.logo_path, p.brand_color
    from public.parties p where p.show_on_login and p.is_active
$$;
grant execute on function public.public_branding() to anon, authenticated;
