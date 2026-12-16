-- =====================================================================
-- 0005 — Tighten branding: brand managers may change ONLY a company's
-- logo and colour (not its name, registration or other fields).
-- Run after 0004.
-- =====================================================================
drop policy if exists companies_brand on public.companies;

create or replace function public.set_company_brand(p_company uuid, p_logo_path text, p_color text, p_remove boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.can_brand() and public.has_company(p_company)) then
    raise exception 'لا تملك صلاحية تعديل شعار هذه الشركة';
  end if;
  if p_color is not null and p_color !~* '^#[0-9a-f]{6}$' then
    raise exception 'لون غير صالح';
  end if;
  if p_logo_path is not null and p_logo_path !~ ('^companies/' || p_company::text || '/') then
    raise exception 'مسار الشعار غير صالح';
  end if;
  update public.companies
     set brand_color = p_color,
         logo_path = case when p_remove then null else coalesce(p_logo_path, logo_path) end
   where id = p_company;
end $$;
revoke execute on function public.set_company_brand(uuid, text, text, boolean) from public, anon;
grant execute on function public.set_company_brand(uuid, text, text, boolean) to authenticated;
