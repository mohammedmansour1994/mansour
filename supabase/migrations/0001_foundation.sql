-- =====================================================================
-- Sumou system — Phase 1: foundation
-- Companies, users & role permissions, HR (employees / drivers),
-- driver groups & supervisors, fleet (vehicles, handovers, photos),
-- documents, audit log, storage bucket.
--
-- Run once in the Supabase SQL editor (or `supabase db push`).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Companies (the parent company and its subsidiaries)
-- ---------------------------------------------------------------------
create table public.companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  name_en     text,
  is_parent   boolean not null default false,
  cr_number   text,               -- commercial registration
  notes       text,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Users, roles, permissions
-- ---------------------------------------------------------------------
-- gm          المدير العام
-- finance     المدير المالي / المحاسب
-- ops_manager مدير التشغيل
-- supervisor  المشرف (سوبر فايزر)
-- hr          موظف الموارد البشرية
-- fleet       مسؤول الأسطول
-- sys_admin   مدير النظام
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  email       text,
  role        text not null default 'hr'
              check (role in ('gm','finance','ops_manager','supervisor','hr','fleet','sys_admin')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Which companies a user can see (gm sees all regardless).
create table public.user_companies (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  company_id  uuid not null references public.companies(id) on delete cascade,
  primary key (user_id, company_id)
);

-- Editable permission matrix: role × module × action.
-- modules: hr, operations, fleet, finance, documents, admin
create table public.role_permissions (
  role        text not null,
  module      text not null,
  can_view    boolean not null default false,
  can_create  boolean not null default false,
  can_edit    boolean not null default false,
  can_delete  boolean not null default false,
  primary key (role, module)
);

insert into public.role_permissions (role, module, can_view, can_create, can_edit, can_delete) values
  -- finance
  ('finance','finance',    true, true, true, true),
  ('finance','operations', true, false,false,false),
  ('finance','hr',         true, false,false,false),
  ('finance','fleet',      true, false,false,false),
  ('finance','documents',  true, true, false,false),
  -- operations manager
  ('ops_manager','operations', true, true, true, true),
  ('ops_manager','hr',         true, false,false,false),
  ('ops_manager','fleet',      true, true, true, false),
  ('ops_manager','documents',  true, true, false,false),
  -- supervisor (rows are further limited to the supervisor's own groups)
  ('supervisor','operations', true, true, true, false),
  ('supervisor','hr',         true, false,false,false),
  ('supervisor','fleet',      true, false,false,false),
  ('supervisor','documents',  true, false,false,false),
  -- HR
  ('hr','hr',         true, true, true, true),
  ('hr','operations', true, false,false,false),
  ('hr','fleet',      true, false,false,false),
  ('hr','documents',  true, true, true, true),
  -- fleet
  ('fleet','fleet',      true, true, true, true),
  ('fleet','operations', true, false,false,false),
  ('fleet','hr',         true, false,false,false),
  ('fleet','finance',    true, false,false,false),
  ('fleet','documents',  true, true, true, false),
  -- system admin
  ('sys_admin','admin', true, true, true, true);

-- ---------------------------------------------------------------------
-- HR: employees (drivers, supervisors, admin staff)
-- ---------------------------------------------------------------------
create table public.employees (
  id                      uuid primary key default gen_random_uuid(),
  company_id              uuid not null references public.companies(id),
  user_id                 uuid unique references public.profiles(id) on delete set null, -- for supervisors / staff who log in
  employee_no             text,
  full_name_ar            text not null,
  full_name_en            text,
  job_type                text not null default 'driver'
                          check (job_type in ('driver','supervisor','admin')),
  job_title               text,
  department              text,
  status                  text not null default 'active'
                          check (status in ('active','on_leave','suspended','terminated')),
  nationality             text,
  birth_date              date,
  marital_status          text,
  -- contact
  phone                   text,
  whatsapp                text,
  email                   text,
  address                 text,
  emergency_phone         text,
  -- identity & residency
  civil_id                text,
  civil_id_expiry         date,
  passport_no             text,
  passport_expiry         date,
  residency_expiry        date,
  -- employment
  hire_date               date,
  contract_type           text,
  basic_salary            numeric(12,3),
  per_order_commission    numeric(12,3),
  allowances              numeric(12,3),
  bank_name               text,
  iban                    text,
  -- permits & licences
  work_permit_no          text,
  work_permit_expiry      date,
  health_insurance_expiry date,
  medical_exam_date       date,
  license_no              text,
  license_expiry          date,
  trial_test_result       text,
  -- housing
  housing                 text,
  room_no                 text,
  -- driver specifics
  group_id                uuid,       -- FK added after driver_groups
  talabat_account         text,
  keeta_account           text,
  other_platform_account  text,
  photo_path              text,
  notes                   text,
  created_at              timestamptz not null default now()
);
create index on public.employees (company_id);
create index on public.employees (group_id);

-- ---------------------------------------------------------------------
-- Operations: driver groups, each with a supervisor
-- ---------------------------------------------------------------------
create table public.driver_groups (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id),
  name           text not null,
  supervisor_id  uuid references public.employees(id) on delete set null,
  area           text,
  platform       text,
  notes          text,
  created_at     timestamptz not null default now()
);
alter table public.employees
  add constraint employees_group_fk foreign key (group_id)
  references public.driver_groups(id) on delete set null;

-- History of driver moves between groups.
create table public.group_history (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null references public.employees(id) on delete cascade,
  group_id     uuid references public.driver_groups(id) on delete set null,
  moved_at     timestamptz not null default now(),
  moved_by     uuid references public.profiles(id)
);

-- ---------------------------------------------------------------------
-- Fleet
-- ---------------------------------------------------------------------
create table public.vehicles (
  id                   uuid primary key default gen_random_uuid(),
  company_id           uuid not null references public.companies(id),
  plate_no             text not null,
  vehicle_type         text not null default 'car' check (vehicle_type in ('car','motorbike','van')),
  make                 text,
  model                text,
  year                 int,
  color                text,
  chassis_no           text,
  ownership            text not null default 'rented' check (ownership in ('owned','rented')),
  rental_company       text,
  monthly_rent         numeric(12,3),
  rent_start           date,
  rent_end             date,
  registration_no      text,   -- استمارة
  registration_expiry  date,
  insurer              text,
  insurance_type       text,
  insurance_expiry     date,
  status               text not null default 'active'
                       check (status in ('active','maintenance','stopped','returned')),
  current_driver_id    uuid references public.employees(id) on delete set null,
  current_odometer     int,
  notes                text,
  created_at           timestamptz not null default now()
);
create index on public.vehicles (company_id);
create index on public.vehicles (current_driver_id);

-- Handover log: who had which vehicle, when, at what odometer.
create table public.vehicle_assignments (
  id              uuid primary key default gen_random_uuid(),
  vehicle_id      uuid not null references public.vehicles(id) on delete cascade,
  employee_id     uuid references public.employees(id) on delete set null,
  assigned_at     timestamptz not null default now(),
  odometer_start  int,
  returned_at     timestamptz,
  odometer_end    int,
  notes           text,
  created_by      uuid references public.profiles(id)
);

create table public.vehicle_photos (
  id             uuid primary key default gen_random_uuid(),
  vehicle_id     uuid not null references public.vehicles(id) on delete cascade,
  assignment_id  uuid references public.vehicle_assignments(id) on delete set null,
  angle          text,  -- front, back, left, right, interior, odometer, damage
  file_path      text not null,
  taken_at       timestamptz not null default now(),
  uploaded_by    uuid references public.profiles(id)
);

-- ---------------------------------------------------------------------
-- Documents (attached to a company, employee or vehicle)
-- ---------------------------------------------------------------------
create table public.documents (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies(id),
  entity_type  text not null check (entity_type in ('company','employee','vehicle')),
  entity_id    uuid not null,
  doc_type     text not null,
  doc_no       text,
  issue_date   date,
  expiry_date  date,
  file_path    text,
  file_name    text,
  notes        text,
  uploaded_by  uuid references public.profiles(id),
  created_at   timestamptz not null default now()
);
create index on public.documents (entity_type, entity_id);
create index on public.documents (expiry_date);

-- ---------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------
create table public.audit_log (
  id          bigserial primary key,
  user_id     uuid,
  table_name  text not null,
  record_id   text,
  action      text not null,
  old_data    jsonb,
  new_data    jsonb,
  at          timestamptz not null default now()
);

-- =====================================================================
-- Helper functions used by row-level security
-- =====================================================================
create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.can(p_module text, p_action text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.app_role() = 'gm' then true
    when public.app_role() is null then false
    else coalesce((
      select case p_action
        when 'view'   then can_view
        when 'create' then can_create
        when 'edit'   then can_edit
        when 'delete' then can_delete
        else false end
      from public.role_permissions
      where role = public.app_role() and module = p_module
    ), false)
  end
$$;

create or replace function public.has_company(p_company uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_role() = 'gm'
      or exists (select 1 from public.user_companies
                 where user_id = auth.uid() and company_id = p_company)
$$;

-- Same, for storage paths "<company_id>/..." (returns false for non-uuids).
create or replace function public.has_company_text(p_company text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_company ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.has_company(p_company::uuid)
    else false end
$$;

create or replace function public.my_employee_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.employees where user_id = auth.uid()
$$;

create or replace function public.is_supervisor() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() = 'supervisor', false)
$$;

-- Is this employee visible to the current supervisor?
create or replace function public.supervises(p_employee uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_employee = public.my_employee_id()
      or exists (
        select 1 from public.employees e
        join public.driver_groups g on g.id = e.group_id
        where e.id = p_employee and g.supervisor_id = public.my_employee_id()
      )
$$;

-- =====================================================================
-- Row-level security
-- =====================================================================
alter table public.companies           enable row level security;
alter table public.profiles            enable row level security;
alter table public.user_companies      enable row level security;
alter table public.role_permissions    enable row level security;
alter table public.employees           enable row level security;
alter table public.driver_groups       enable row level security;
alter table public.group_history       enable row level security;
alter table public.vehicles            enable row level security;
alter table public.vehicle_assignments enable row level security;
alter table public.vehicle_photos      enable row level security;
alter table public.documents           enable row level security;
alter table public.audit_log           enable row level security;

-- companies
create policy companies_select on public.companies for select
  using (public.has_company(id));
create policy companies_write on public.companies for all
  using (public.can('admin','edit')) with check (public.can('admin','edit'));

-- profiles: everyone sees their own; admins see and manage all
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.can('admin','view'));
create policy profiles_admin on public.profiles for all
  using (public.can('admin','edit')) with check (public.can('admin','edit'));

create policy user_companies_select on public.user_companies for select
  using (user_id = auth.uid() or public.can('admin','view'));
create policy user_companies_admin on public.user_companies for all
  using (public.can('admin','edit')) with check (public.can('admin','edit'));

create policy role_permissions_select on public.role_permissions for select
  using (auth.uid() is not null);
create policy role_permissions_admin on public.role_permissions for all
  using (public.can('admin','edit')) with check (public.can('admin','edit'));

-- employees
create policy employees_select on public.employees for select
  using (public.can('hr','view') and public.has_company(company_id)
         and (not public.is_supervisor() or public.supervises(id)));
create policy employees_insert on public.employees for insert
  with check (public.can('hr','create') and public.has_company(company_id));
create policy employees_update on public.employees for update
  using (public.can('hr','edit') and public.has_company(company_id))
  with check (public.has_company(company_id));
create policy employees_delete on public.employees for delete
  using (public.can('hr','delete') and public.has_company(company_id));

-- driver groups
create policy groups_select on public.driver_groups for select
  using (public.can('operations','view') and public.has_company(company_id)
         and (not public.is_supervisor() or supervisor_id = public.my_employee_id()));
create policy groups_insert on public.driver_groups for insert
  with check (public.can('operations','create') and not public.is_supervisor()
              and public.has_company(company_id));
create policy groups_update on public.driver_groups for update
  using (public.can('operations','edit') and not public.is_supervisor()
         and public.has_company(company_id))
  with check (public.has_company(company_id));
create policy groups_delete on public.driver_groups for delete
  using (public.can('operations','delete') and public.has_company(company_id));

create policy group_history_select on public.group_history for select
  using (exists (select 1 from public.employees e where e.id = employee_id));
create policy group_history_insert on public.group_history for insert
  with check (public.can('hr','edit') or public.can('operations','edit'));

-- vehicles: supervisors only see vehicles held by their drivers
create policy vehicles_select on public.vehicles for select
  using (public.can('fleet','view') and public.has_company(company_id)
         and (not public.is_supervisor()
              or (current_driver_id is not null and public.supervises(current_driver_id))));
create policy vehicles_insert on public.vehicles for insert
  with check (public.can('fleet','create') and public.has_company(company_id));
create policy vehicles_update on public.vehicles for update
  using (public.can('fleet','edit') and public.has_company(company_id))
  with check (public.has_company(company_id));
create policy vehicles_delete on public.vehicles for delete
  using (public.can('fleet','delete') and public.has_company(company_id));

create policy va_select on public.vehicle_assignments for select
  using (exists (select 1 from public.vehicles v where v.id = vehicle_id));
create policy va_write on public.vehicle_assignments for all
  using (public.can('fleet','edit') and exists (select 1 from public.vehicles v where v.id = vehicle_id))
  with check (public.can('fleet','edit') and exists (select 1 from public.vehicles v where v.id = vehicle_id));

create policy vp_select on public.vehicle_photos for select
  using (exists (select 1 from public.vehicles v where v.id = vehicle_id));
create policy vp_insert on public.vehicle_photos for insert
  with check (public.can('fleet','edit') and exists (select 1 from public.vehicles v where v.id = vehicle_id));
create policy vp_delete on public.vehicle_photos for delete
  using (public.can('fleet','delete') and exists (select 1 from public.vehicles v where v.id = vehicle_id));

-- documents: visible only if the user can also see the record they belong to
create or replace function public.can_see_entity(p_type text, p_id uuid) returns boolean
language sql stable set search_path = public as $$
  select case p_type
    when 'employee' then exists (select 1 from public.employees where id = p_id)
    when 'vehicle'  then exists (select 1 from public.vehicles  where id = p_id)
    when 'company'  then not public.is_supervisor() and exists (select 1 from public.companies where id = p_id)
    else false end
$$;

create policy documents_select on public.documents for select
  using (public.can('documents','view') and public.has_company(company_id)
         and public.can_see_entity(entity_type, entity_id));
create policy documents_insert on public.documents for insert
  with check (public.can('documents','create') and public.has_company(company_id)
              and public.can_see_entity(entity_type, entity_id));
create policy documents_update on public.documents for update
  using (public.can('documents','edit') and public.has_company(company_id))
  with check (public.has_company(company_id));
create policy documents_delete on public.documents for delete
  using (public.can('documents','delete') and public.has_company(company_id));

create policy audit_select on public.audit_log for select
  using (public.app_role() = 'gm' or public.can('admin','view'));

-- =====================================================================
-- Triggers
-- =====================================================================
-- New auth user -> profile. The very first user becomes the general manager.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    -- Never trust a role sent by the client: new users start as 'hr'
    -- and an admin sets their real role from the Users screen.
    case when exists (select 1 from public.profiles) then 'hr' else 'gm' end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Only the general manager can grant or remove the 'gm' role.
create or replace function public.guard_gm_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and (new.role = 'gm' or (tg_op = 'UPDATE' and old.role = 'gm'))
     and new.role is distinct from (case when tg_op = 'UPDATE' then old.role end)
     and coalesce(public.app_role(), '') <> 'gm' then
    raise exception 'only the general manager can change the gm role';
  end if;
  return new;
end $$;
create trigger guard_gm_role before insert or update of role on public.profiles
  for each row execute function public.guard_gm_role();

-- Generic audit trigger
create or replace function public.audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (user_id, table_name, record_id, action, old_data, new_data)
  values (
    auth.uid(), tg_table_name,
    coalesce((case when tg_op = 'DELETE' then old.id else new.id end)::text, null),
    tg_op,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['companies','profiles','employees','driver_groups',
                           'vehicles','vehicle_assignments','documents','role_permissions']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$s
                    for each row execute function public.audit()', t);
  end loop;
end $$;

-- role_permissions has no id column; give the audit trigger something to read.
-- (to_jsonb(new) still captures the full row.)
-- Handled by coalesce above: we override for this table.
drop trigger audit_role_permissions on public.role_permissions;
create or replace function public.audit_perm() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (user_id, table_name, record_id, action, old_data, new_data)
  values (auth.uid(), 'role_permissions',
          coalesce(new.role, old.role) || '/' || coalesce(new.module, old.module),
          tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
create trigger audit_role_permissions after insert or update or delete on public.role_permissions
  for each row execute function public.audit_perm();

-- =====================================================================
-- Storage: one private bucket, paths start with the company id
--   <company_id>/employees/<id>/...  <company_id>/vehicles/<id>/...
-- =====================================================================
insert into storage.buckets (id, name, public) values ('files', 'files', false)
  on conflict (id) do nothing;

create policy files_select on storage.objects for select to authenticated
  using (bucket_id = 'files' and public.has_company_text((storage.foldername(name))[1]));
create policy files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and public.has_company_text((storage.foldername(name))[1]));
create policy files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'files' and public.has_company_text((storage.foldername(name))[1])
         and (public.can('documents','delete') or public.can('fleet','delete')));

-- Seed the parent company.
insert into public.companies (name, name_en, is_parent)
values ('شركة سمو العالمية لتوصيل الطلبات', 'Sumou International Delivery', true);
