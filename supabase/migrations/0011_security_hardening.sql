-- =====================================================================
-- 0011 — Security hardening (results of the internal penetration test)
--
-- Safe to run more than once, and after 0016-0019: it only replaces the
-- trigger functions and policies listed below (checked against the live
-- database on 2026-12-23) and never re-grants a function that is server-only.
--
--  1. Files bucket: a user could read / list EVERY file of a company
--     (salary slips, invoices, other drivers' documents) just by having
--     that company. Access now follows the same rules as the tables.
--  2. Journal entries: the creator could change created_by (or the
--     workflow columns) of a draft and then approve their own entry.
--  3. Journal lines: a line of a POSTED entry could be moved to a draft
--     entry (changing entry_id), silently changing the posted ledger.
--  4. Profiles: an admin (sys_admin) could deactivate or delete the
--     General Manager's account and lock them out.
--  5. New sign-ups were created as active "hr" users. New accounts are
--     now inactive until an admin activates / invites them.
--  6. Employees: only admins can link an employee file to a login
--     (otherwise HR could make themselves a supervisor of any group);
--     a supervisor can never edit drivers outside their groups.
--  7. Small RLS gaps: group_history insert, documents update.
--  8. Payment requests: workflow columns (required_approvals, dates)
--     could be edited directly.
--  9. Function privileges: nothing callable by the anonymous (logged out)
--     role except public_branding(); trigger / internal functions are
--     not callable through the API at all (next_doc_no could be used to
--     burn voucher numbers).
-- 10. Buckets: size + type limits; branding logos no longer accept SVG
--     or HTML disguised as an image.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Storage: per-folder access to the private "files" bucket
--    Paths are "<company_id>/<kind>/<entity_id>/..." (see src/lib/storage.ts)
-- ---------------------------------------------------------------------
create or replace function public.files_can(p_name text, p_write boolean)
returns boolean
language plpgsql stable security definer
set search_path = public
as $$
declare
  parts text[] := storage.foldername(p_name);
  kind  text   := parts[2];
  ent   text   := parts[3];
  sub   text   := coalesce(parts[4], '');
  eid   uuid;
begin
  if not public.has_company_text(parts[1]) then return false; end if;
  if ent ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then eid := ent::uuid; end if;

  case kind
    when 'employees' then
      if sub in ('salary', 'leave') then          -- payroll files: HR only, never supervisors
        return not public.is_supervisor()
           and public.can('hr', case when p_write then 'edit' else 'view' end);
      end if;
      if p_write then
        return public.can('hr','create') or public.can('hr','edit') or public.can('documents','create');
      end if;
      return (public.can('hr','view') or public.can('documents','view'))
         and (not public.is_supervisor() or (eid is not null and public.supervises(eid)));

    when 'vehicles' then
      if p_write then
        return public.can('fleet','create') or public.can('fleet','edit') or public.can('documents','create');
      end if;
      return (public.can('fleet','view') or public.can('documents','view'))
         and (not public.is_supervisor() or exists (
               select 1 from public.vehicles v
                where v.id = eid and v.current_driver_id is not null and public.supervises(v.current_driver_id)));

    when 'companys' then                           -- company documents ("company" + "s")
      return not public.is_supervisor()
         and public.can('documents', case when p_write then 'create' else 'view' end);

    when 'payment_request', 'voucher', 'journal_entry', 'invoice' then
      if eid is null then return false; end if;
      return case when p_write then public.att_can_add(kind, eid) else public.att_can_see(kind, eid) end;

    when 'finance' then                            -- manual journal entry attachments
      return public.can('finance', case when p_write then 'create' else 'view' end);

    when 'cash' then                               -- cash handover receipts
      return public.can('operations', case when p_write then 'create' else 'view' end)
         and (not public.is_supervisor() or (eid is not null and public.supervises(eid)));

    else
      return false;
  end case;
end $$;

drop policy if exists files_select on storage.objects;
create policy files_select on storage.objects for select to authenticated
  using (bucket_id = 'files' and public.files_can(name, false));

drop policy if exists files_insert on storage.objects;
create policy files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and public.files_can(name, true));

update storage.buckets set file_size_limit = 15 * 1024 * 1024 where id = 'files';
update storage.buckets
   set file_size_limit = 2 * 1024 * 1024,
       allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif']
 where id = 'branding';

-- ---------------------------------------------------------------------
-- 2. Journal entries: workflow columns can't be edited directly
-- ---------------------------------------------------------------------
create or replace function public.je_on_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.je_workflow', true) is distinct from 'on' then
    new.created_by := auth.uid();
    new.status := 'draft';
    new.total := 0; new.required_levels := 0; new.approved_levels := 0;
    new.approved_by := null; new.approved_at := null; new.posted_by := null; new.posted_at := null;
    new.submitted_at := null; new.reverses_entry_id := null; new.reversed_by_entry_id := null;
    new.source_id := null;
    -- sources that only the system's own functions may write (vouchers, reversals, year closing, payroll, notes)
    if new.source is null or new.source in ('payment_voucher','receipt_voucher','reversal','closing','payroll','note') then
      new.source := 'manual';
    end if;
  end if;
  return new;
end $$;

create or replace function public.je_guard_entry()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.je_workflow', true) is distinct from 'on' then
    if tg_op = 'DELETE' and old.status <> 'draft' then
      raise exception 'لا يمكن حذف قيد غير مسودة';
    end if;
    if tg_op = 'UPDATE' then
      if old.status <> 'draft' or new.status <> 'draft' then
        raise exception 'القيد % لا يُعدَّل إلا عبر دورة الاعتماد', old.entry_no;
      end if;
      -- only the content of a draft is editable, never who made it or its workflow state
      new.entry_no := old.entry_no;           new.created_by := old.created_by;   new.created_at := old.created_at;
      new.source := old.source;               new.source_id := old.source_id;
      new.total := old.total;                 new.required_levels := old.required_levels;
      new.approved_levels := old.approved_levels;
      new.submitted_at := old.submitted_at;   new.approved_by := old.approved_by; new.approved_at := old.approved_at;
      new.posted_by := old.posted_by;         new.posted_at := old.posted_at;
      new.reverses_entry_id := old.reverses_entry_id; new.reversed_by_entry_id := old.reversed_by_entry_id;
    end if;
  end if;
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------------
-- 3. Journal lines: check the entry the line comes FROM as well
-- ---------------------------------------------------------------------
create or replace function public.je_guard_lines()
returns trigger language plpgsql security definer set search_path = public as $$
declare st text; st_old text;
begin
  if current_setting('app.je_workflow', true) is distinct from 'on' then
    if tg_op <> 'INSERT' then
      select status into st_old from public.journal_entries where id = old.entry_id;
      if st_old is not null and st_old <> 'draft' then
        raise exception 'لا يمكن تعديل سطور قيد غير مسودة (entry is %)', st_old;
      end if;
    end if;
    if tg_op <> 'DELETE' then
      select status into st from public.journal_entries where id = new.entry_id;
      if st is not null and st <> 'draft' then
        raise exception 'لا يمكن تعديل سطور قيد غير مسودة (entry is %)', st;
      end if;
    end if;
  end if;
  if tg_op <> 'DELETE' then
    if not coalesce((select is_postable and is_active from public.gl_accounts where id = new.account_id), false) then
      raise exception 'الحساب غير قابل للترحيل (header or inactive account)';
    end if;
  end if;
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------------
-- 4. Only the GM can change, deactivate or delete a GM account
-- ---------------------------------------------------------------------
create or replace function public.guard_gm_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and old.role = 'gm' and coalesce(public.app_role(), '') <> 'gm' then
    raise exception 'only the general manager can change a general manager account';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists guard_gm_profile on public.profiles;
create trigger guard_gm_profile before update or delete on public.profiles
  for each row execute function public.guard_gm_profile();

-- ---------------------------------------------------------------------
-- 5. New accounts start inactive (except the very first = GM).
--    The invite screen activates the account it invites.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare first_user boolean := not exists (select 1 from public.profiles);
begin
  insert into public.profiles (id, email, full_name, role, is_active)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    case when first_user then 'gm' else 'hr' end,
    first_user
  );
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 6. Employees: login link only by admins; supervisors stay in scope
-- ---------------------------------------------------------------------
create or replace function public.guard_employee_link()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and new.user_id is distinct from (case when tg_op = 'UPDATE' then old.user_id end)
     and not (public.can('admin','edit') or public.can('admin','create')) then
    raise exception 'ربط ملف الموظف بحساب مستخدم يتم من صفحة المستخدمين فقط';
  end if;
  return new;
end $$;

drop trigger if exists guard_employee_link on public.employees;
create trigger guard_employee_link before insert or update of user_id on public.employees
  for each row execute function public.guard_employee_link();

drop policy if exists employees_update on public.employees;
create policy employees_update on public.employees for update
  using (public.can('hr','edit') and public.has_company(company_id)
         and (not public.is_supervisor() or public.supervises(id)))
  with check (public.has_company(company_id));

-- ---------------------------------------------------------------------
-- 7. Small RLS gaps
-- ---------------------------------------------------------------------
drop policy if exists group_history_insert on public.group_history;
create policy group_history_insert on public.group_history for insert
  with check ((public.can('hr','edit') or public.can('operations','edit'))
              and exists (select 1 from public.employees e where e.id = group_history.employee_id));

drop policy if exists documents_update on public.documents;
create policy documents_update on public.documents for update
  using (public.can('documents','edit') and public.has_company(company_id))
  with check (public.has_company(company_id) and public.can_see_entity(entity_type, entity_id));

-- ---------------------------------------------------------------------
-- 8. Payment requests: workflow columns only through the workflow
-- ---------------------------------------------------------------------
create or replace function public.pr_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.pr_workflow', true) = 'on' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then raise exception 'لا يُحذف إلا طلب في المسودة'; end if;
    return old;
  end if;
  if old.status not in ('draft','returned') then raise exception 'الطلب % لا يُعدَّل بعد إرساله', coalesce(old.req_no, ''); end if;
  if new.status is distinct from old.status or new.requested_by is distinct from old.requested_by
     or new.req_no is distinct from old.req_no or new.approvals_done is distinct from old.approvals_done
     or new.reviewed_by is distinct from old.reviewed_by or new.approved_by is distinct from old.approved_by
     or new.final_approved_by is distinct from old.final_approved_by or new.voucher_id is distinct from old.voucher_id then
    raise exception 'تغيير حالة الطلب يتم عبر دورة الاعتماد فقط';
  end if;
  new.required_approvals := old.required_approvals;
  new.submitted_at := old.submitted_at; new.reviewed_at := old.reviewed_at; new.approved_at := old.approved_at;
  new.final_approved_at := old.final_approved_at; new.paid_at := old.paid_at;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 9. Function privileges
-- ---------------------------------------------------------------------
alter function public.touch_updated_at() set search_path = public;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname,
           p.prorettype in ('trigger'::regtype, 'event_trigger'::regtype) as is_trigger,
           has_function_privilege('authenticated', p.oid, 'execute') as had_auth
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname not in ('login_email','login_hint')   -- sign-in page (anon); see 0009_login_username
  loop
    -- note whether signed-in users could call it BEFORE revoking PUBLIC, so later
    -- migrations that deliberately keep a function server-only stay that way
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.is_trigger or f.proname in ('next_doc_no','handle_new_user','rls_auto_enable',
                                      'notify_cap','notify_user','pr_log','v_post_entry','je_reverse_internal') then
      execute format('revoke execute on function %s from authenticated', f.sig);
    elsif f.had_auth then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

grant execute on function public.public_branding() to anon;   -- sign-in page logos

-- (login_email / login_hint stay callable by anon: the username sign-in needs them; they have their own throttle)

-- functions created later should not be callable by anonymous users by default
alter default privileges in schema public revoke execute on functions from public, anon;
