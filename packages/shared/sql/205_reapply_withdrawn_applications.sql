-- Reopen withdrawn applications without losing their reference or history.
-- The row lock makes the three-submission cap hold for concurrent requests.
begin;
create or replace function hrms.reapply_application(
  p_application_id uuid,
  p_applicant_ref varchar,
  p_expected_updated_at timestamptz,
  p_full_name varchar,
  p_email varchar,
  p_contact_number varchar,
  p_cover_letter text,
  p_resume_path varchar,
  p_answers jsonb
) returns setof hrms.applications
language plpgsql as $$
declare
  prior hrms.applications%rowtype;
  submissions integer;
begin
  select * into prior from hrms.applications
    where id = p_application_id and applicant_ref = p_applicant_ref
    for update;
  if not found or prior.status <> 'WITHDRAWN'
     or prior.updated_at <> p_expected_updated_at then
    return;
  end if;

  select count(*) into submissions
    from hrms.application_events
    where application_id = prior.id and to_status = 'APPLIED';
  if submissions = 0 then
    insert into hrms.application_events
      (application_id, to_status, note, actor, created_at)
      values (prior.id, 'APPLIED', 'Original submission (history restored).', 'SYSTEM', prior.created_at);
    submissions := 1;
  end if;
  if submissions >= 3 then
    raise exception using errcode = '23514',
      message = 'You have reached the limit of 3 submissions for this job, including your first application.';
  end if;

  return query update hrms.applications set
    status = 'APPLIED', full_name = p_full_name, email = p_email,
    contact_number = p_contact_number, cover_letter = p_cover_letter,
    resume_path = p_resume_path, answers = p_answers,
    rating = null, next_step_at = null, next_step_location = null,
    offer_basic_salary = null, offer_allowance = null, offer_start_date = null,
    offer_status = null, offer_extended_at = null, offer_responded_at = null
    where id = prior.id returning *;

  insert into hrms.application_events
    (application_id, from_status, to_status, note, actor)
    values (prior.id, 'WITHDRAWN', 'APPLIED', 'You reapplied for this job.', 'APPLICANT');
  insert into hrms.outbox (event_type, application_id, data)
    values ('application.updated', prior.id,
      jsonb_build_object('from', 'WITHDRAWN', 'to', 'APPLIED', 'note', 'You reapplied for this job.'));
end $$;

revoke all on function hrms.reapply_application(uuid, varchar, timestamptz, varchar, varchar, varchar, text, varchar, jsonb) from public, anon, authenticated;
grant execute on function hrms.reapply_application(uuid, varchar, timestamptz, varchar, varchar, varchar, text, varchar, jsonb) to service_role;
commit;
notify pgrst, 'reload schema';
