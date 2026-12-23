-- Security check for 0011: tries each attack as a real user and reports. Everything is rolled back (it ends with a raise).
-- Run in the SQL editor; read the report in the error message. Before 0011 the A-lines succeed; after, they are blocked.
do $poc$
declare
  r text := '';
  co uuid := gen_random_uuid();
  u_sup uuid := gen_random_uuid(); u_fin uuid := gen_random_uuid(); u_fin2 uuid := gen_random_uuid();
  u_adm uuid := gen_random_uuid(); u_new uuid := gen_random_uuid(); u_hr uuid := gen_random_uuid();
  gm uuid;
  e_sup uuid := gen_random_uuid(); e_mine uuid := gen_random_uuid(); e_other uuid := gen_random_uuid();
  g uuid := gen_random_uuid();
  je_draft uuid; je_posted uuid; ln uuid; n int; t text; b boolean;
  a1 uuid; a2 uuid;
begin
  select id into a1 from public.gl_accounts where is_postable and is_active and not is_cash order by code limit 1;
  select id into a2 from public.gl_accounts where is_postable and is_active and not is_cash and id <> a1 order by code limit 1;
  select id into gm from public.profiles where role='gm' limit 1;
  if gm is null then
    gm := gen_random_uuid();
    insert into auth.users(id,email) values (gm,'gm@example.invalid');
    update public.profiles set role='gm', is_active=true where id=gm;
  end if;
  -- ---------- setup (as owner) ----------
  insert into public.companies(id,name) values (co,'POC co');
  insert into auth.users(id, instance_id, aud, role, email) values
    (u_sup,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','poc-sup@example.invalid'),
    (u_fin,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','poc-fin@example.invalid'),
    (u_fin2,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','poc-fin2@example.invalid'),
    (u_adm,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','poc-adm@example.invalid'),
    (u_hr,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','poc-hr@example.invalid');
  update public.profiles set role='supervisor', is_active=true where id=u_sup;
  update public.profiles set role='finance', is_active=true where id in (u_fin,u_fin2);
  update public.profiles set role='sys_admin', is_active=true where id=u_adm;
  update public.profiles set role='hr', is_active=true where id=u_hr;
  insert into public.user_companies select x, co from unnest(array[u_sup,u_fin,u_fin2,u_adm,u_hr]) x;
  insert into public.employees(id,company_id,full_name_ar,user_id) values (e_sup,co,'مشرف',u_sup),(e_mine,co,'سائقي',null),(e_other,co,'سائق آخر',null);
  insert into public.driver_groups(id,company_id,name,supervisor_id) values (g,co,'G',e_sup);
  update public.employees set group_id=g where id=e_mine;
  insert into storage.objects(bucket_id,name) values
    ('files', co||'/employees/'||e_other||'/passport.pdf'),
    ('files', co||'/employees/'||e_mine||'/salary/2026-12-slip/x.pdf'),
    ('files', co||'/payment_request/'||gen_random_uuid()||'/invoice.pdf');
  perform set_config('app.je_workflow','on',true);
  insert into public.journal_entries(company_id,description,status,created_by) values (co,'posted one','posted',u_fin2) returning id into je_posted;
  insert into public.journal_lines(entry_id,line_no,account_id,debit,credit) values (je_posted,1,a1,100,0),(je_posted,2,a2,0,100);
  select id into ln from public.journal_lines where entry_id=je_posted and line_no=1;
  perform set_config('app.je_workflow','off',true);

  -- ---------- A1: supervisor reads files of a driver NOT in his group ----------
  perform set_config('request.jwt.claims', json_build_object('sub',u_sup,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from storage.objects where bucket_id='files' and name like co||'/%';
  r := r || format(E'A1 supervisor sees %s of 3 company files (expected after fix: 0)\n', n);
  execute 'reset role';

  -- ---------- A2: HR user (no finance rights) reads payment-request invoices ----------
  perform set_config('request.jwt.claims', json_build_object('sub',u_hr,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from storage.objects where bucket_id='files' and name like co||'/payment_request/%';
  r := r || format(E'A2 HR sees %s finance invoices (expected after fix: 0)\n', n);
  execute 'reset role';

  -- ---------- A3: finance user approves own journal entry by rewriting created_by ----------
  perform set_config('request.jwt.claims', json_build_object('sub',u_fin,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.journal_entries(company_id,description) values (co,'my draft') returning id into je_draft;
  insert into public.journal_lines(entry_id,line_no,account_id,debit,credit) values (je_draft,1,a1,5,0),(je_draft,2,a2,0,5);
  begin
    update public.journal_entries set created_by = u_fin2 where id = je_draft;
    select created_by::text into t from public.journal_entries where id = je_draft;
    r := r || format(E'A3 created_by rewritten: %s\n', t = u_fin2::text);
  exception when others then r := r || E'A3 blocked: '||sqlerrm||E'\n'; end;

  -- ---------- A4: move a line out of a POSTED entry into my draft ----------
  begin
    update public.journal_lines set entry_id = je_draft, line_no = 9 where id = ln;
    select count(*) into n from public.journal_lines where entry_id = je_posted;
    r := r || format(E'A4 posted entry now has %s lines (2 = safe)\n', n);
  exception when others then r := r || E'A4 blocked: '||sqlerrm||E'\n'; end;
  execute 'reset role';

  -- ---------- A5: sys_admin locks out the GM ----------
  perform set_config('request.jwt.claims', json_build_object('sub',u_adm,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    update public.profiles set is_active=false where id = gm;
    get diagnostics n = row_count;
    r := r || format(E'A5 GM deactivated rows=%s\n', n);
  exception when others then r := r || E'A5 blocked: '||sqlerrm||E'\n'; end;
  execute 'reset role';

  -- ---------- A6: HR links himself to the supervisor's employee file ----------
  perform set_config('request.jwt.claims', json_build_object('sub',u_hr,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    update public.employees set user_id = u_hr where id = e_mine;
    get diagnostics n = row_count;
    r := r || format(E'A6 HR changed login link rows=%s\n', n);
  exception when others then r := r || E'A6 blocked: '||sqlerrm||E'\n'; end;
  execute 'reset role';

  -- ---------- A7: a brand-new sign-up ----------
  insert into auth.users(id, instance_id, aud, role, email) values (u_new,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','poc-new@example.invalid');
  select is_active into b from public.profiles where id=u_new;
  r := r || format(E'A7 new sign-up active=%s (expected after fix: false)\n', b);

  -- ---------- A8: logged-out (anon) can call next_doc_no ----------
  r := r || format(E'A8 anon can execute next_doc_no=%s, authenticated=%s\n',
        has_function_privilege('anon','public.next_doc_no(text,date)','execute'),
        has_function_privilege('authenticated','public.next_doc_no(text,date)','execute'));

  -- ---------- positive checks: legit access still works ----------
  perform set_config('request.jwt.claims', json_build_object('sub',u_sup,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.employees where company_id = co;
  r := r || format(E'OK1 supervisor sees %s employees (2 expected: self + own driver)\n', n);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',u_hr,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from storage.objects where bucket_id='files' and name like co||'/employees/%';
  r := r || format(E'OK2 HR sees %s employee files (2 expected)\n', n);
  begin
    insert into storage.objects(bucket_id,name,owner) values ('files', co||'/employees/'||e_other||'/new.pdf', u_hr);
    r := r || E'OK3 HR can upload an employee document\n';
  exception when others then r := r || E'OK3 FAILED: '||sqlerrm||E'\n'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',u_fin,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    update public.journal_entries set description = 'edited' where id = je_draft;
    perform public.je_submit(je_draft);
    r := r || E'OK4 finance can still edit + submit a draft\n';
  exception when others then r := r || E'OK4 FAILED: '||sqlerrm||E'\n'; end;
  execute 'reset role';

  r := r || format(E'X1 anon can call pv_issue=%s pr_approve=%s je_post=%s public_branding=%s\n',
        has_function_privilege('anon','public.pv_issue(uuid,uuid,text,date,text)','execute'),
        has_function_privilege('anon','public.pr_approve(uuid,text,text)','execute'),
        has_function_privilege('anon','public.je_post(uuid)','execute'),
        has_function_privilege('anon','public.public_branding()','execute'));
  r := r || format(E'X2 signed-in can call pv_issue=%s pr_gm_approve=%s can()=%s | still server-only: notify_user=%s v_post_entry=%s next_doc_no=%s\n',
        has_function_privilege('authenticated','public.pv_issue(uuid,uuid,text,date,text)','execute'),
        has_function_privilege('authenticated','public.pr_gm_approve(uuid,text)','execute'),
        has_function_privilege('authenticated','public.can(text,text)','execute'),
        has_function_privilege('authenticated','public.notify_user(uuid,text,text,text)','execute'),
        has_function_privilege('authenticated','public.v_post_entry(uuid,date,text,text,text,numeric,uuid,uuid,uuid,uuid,uuid,uuid,boolean)','execute'),
        has_function_privilege('authenticated','public.next_doc_no(text,date)','execute'));
  -- admin adds a user the way the create-user function does (PATCH profile as the caller)
  perform set_config('request.jwt.claims', json_build_object('sub',u_adm,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    update public.profiles set full_name='new', role='hr', is_active=true where id=u_new;
    get diagnostics n = row_count;
    r := r || format(E'OK7 admin activates a newly added user rows=%s\n', n);
  exception when others then r := r || E'OK7 FAILED: '||sqlerrm||E'\n'; end;
  execute 'reset role';
  raise exception E'POC REPORT (rolled back)\n%', r;
end $poc$;
