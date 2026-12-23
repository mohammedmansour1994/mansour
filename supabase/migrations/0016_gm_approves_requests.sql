-- The general manager can approve any payment request in one step, their own included, and pay it.
-- Everyone else keeps the separation of duties: request, review, approve and pay by different people.

create or replace function public.pr_gm_approve(p_req uuid, p_comment text default null) returns text
language plpgsql security definer set search_path = public as $$
declare r public.payment_requests; was text;
begin
  if public.app_role() is distinct from 'gm' then raise exception 'هذا الاعتماد للمدير العام فقط'; end if;
  select * into r from public.payment_requests where id = p_req for update;
  if r.id is null or not public.has_company(r.company_id) then raise exception 'الطلب غير موجود'; end if;
  if r.status not in ('submitted','reviewed') then raise exception 'الطلب ليس بانتظار الاعتماد'; end if;
  was := r.status;
  perform set_config('app.pr_workflow','on', true);
  -- the first approver, if there is one, stays on record; the general manager is then the final approver
  update public.payment_requests set
     status = 'approved', last_comment = p_comment, approvals_done = required_approvals,
     approved_by = coalesce(approved_by, auth.uid()), approved_at = coalesce(approved_at, now()),
     final_approved_by = case when required_approvals > 1 then auth.uid() end,
     final_approved_at = case when required_approvals > 1 then now() end
   where id = p_req;
  perform public.pr_log(p_req, case when r.required_approvals > 1 then 'final_approved' else 'approved' end, was, 'approved', p_comment);
  if r.requested_by <> auth.uid() then
    perform public.notify_user(r.requested_by, 'اعتُمد طلبك ' || r.req_no, 'بانتظار إصدار سند الصرف', '/finance/requests/' || p_req);
  end if;
  return 'approved';
end $$;
revoke execute on function public.pr_gm_approve(uuid, text) from public, anon;
grant execute on function public.pr_gm_approve(uuid, text) to authenticated;

-- Same as before, except that the general manager may pay a request of their own.
create or replace function public.pv_issue(p_req uuid, p_cash_account uuid, p_method text, p_date date, p_reference text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare r public.payment_requests; vid uuid; vno text; eid uuid; payee text;
begin
  select * into r from public.payment_requests where id = p_req for update;
  if r.id is null or not public.has_company(r.company_id) then raise exception 'الطلب غير موجود'; end if;
  if r.status <> 'approved' then raise exception 'لا يُصرف إلا طلب معتمد'; end if;
  if not public.has_cap('voucher.issue') then raise exception 'لا تملك صلاحية إصدار السندات'; end if;
  if r.requested_by = auth.uid() and public.app_role() is distinct from 'gm' then raise exception 'مقدم الطلب لا يصدر سند صرف لطلبه'; end if;
  if not coalesce((select is_cash and is_active from public.gl_accounts where id = p_cash_account), false) then
    raise exception 'اختر الصندوق أو البنك';
  end if;
  payee := coalesce(r.payee_name, (select full_name_ar from public.employees where id = r.employee_id),
                    (select name from public.parties where id = r.party_id));
  vno := public.next_doc_no('PV', p_date);
  eid := public.v_post_entry(r.company_id, p_date, 'سند صرف ' || vno || ' — ' || r.description, coalesce(p_reference, r.req_no),
                             'payment_voucher', r.amount, r.account_id, p_cash_account, r.employee_id, r.party_id, r.cost_center_id, r.vehicle_id, true);
  insert into public.vouchers (voucher_no, type, company_id, voucher_date, amount, method, cash_account_id, counter_account_id,
                               employee_id, party_id, payee_name, cost_center_id, vehicle_id, description, reference, request_id, entry_id, issued_by)
  values (vno, 'payment', r.company_id, p_date, r.amount, coalesce(p_method, 'cash'), p_cash_account, r.account_id,
          r.employee_id, r.party_id, payee, r.cost_center_id, r.vehicle_id, r.description, p_reference, r.id, eid, auth.uid())
  returning id into vid;
  update public.journal_entries set source_id = vid where id = eid;
  -- the approval trail of the request becomes the approval trail of the entry
  insert into public.journal_approvals (entry_id, level, decision, actor, comment, at)
  select eid, 0, 'submitted', r.requested_by, 'طلب الصرف ' || r.req_no, coalesce(r.submitted_at, now())
  union all select eid, 1, 'approved', r.reviewed_by, 'مراجعة الإدارة المالية', r.reviewed_at where r.reviewed_by is not null
  union all select eid, 2, 'approved', r.approved_by, 'اعتماد الطلب', r.approved_at where r.approved_by is not null
  union all select eid, 3, 'approved', r.final_approved_by, 'الاعتماد النهائي', r.final_approved_at where r.final_approved_by is not null
  union all select eid, 99, 'posted', auth.uid(), 'سند صرف ' || vno, now();
  perform set_config('app.pr_workflow','on', true);
  update public.payment_requests set status = 'paid', paid_at = now(), voucher_id = vid where id = p_req;
  perform public.pr_log(p_req, 'paid', 'approved', 'paid', 'سند صرف ' || vno);
  perform public.notify_user(r.requested_by, 'صُرف طلبك ' || r.req_no, 'سند صرف ' || vno, '/finance/vouchers/' || vid);
  return vid;
end $$;
