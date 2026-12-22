-- SmartStudy Migration 007: AI Examiner student helpers (Phase 6B)
-- Additive. Does not recreate migrations 003-006. Safe to run more than once.
--
--   * ai_server_time()           : server clock for the exam countdown
--   * get_attempt_review()       : model answers for a student's OWN, RELEASED attempt only
--   * release_exam_results()     : admin releases marked results for an exam
--   * start_exam_attempt()       : replaced to also require enrolment in the exam's unit
--
-- Model answers and rubrics stay in ai_question_answer_keys / ai_marking_audit, which students
-- still cannot select. get_attempt_review is the single, narrow door to model answers (never the
-- marking rubric), and it opens only after the attempt is marked and released.
begin;

-- Server time, so the browser can correct for a wrong device clock.
create or replace function public.ai_server_time()
returns timestamptz
language sql
stable
set search_path = ''
as $$ select now() $$;

revoke all on function public.ai_server_time() from public, anon;
grant execute on function public.ai_server_time() to authenticated;

-- Model answers for one of my own attempts, only once results are released.
create or replace function public.get_attempt_review(p_attempt_id uuid)
returns table (question_id uuid, model_answer text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_exam uuid;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  select a.exam_id into v_exam
  from public.ai_exam_attempts a
  where a.id = p_attempt_id
    and a.user_id = v_uid
    and a.status in ('MARKED', 'REVIEWED')
    and a.results_released_at is not null;
  if v_exam is null then
    raise exception 'Results are not available yet' using errcode = '42501';
  end if;

  return query
    select eq.question_id, k.model_answer
    from public.ai_examination_questions eq
    join public.ai_question_answer_keys k on k.question_id = eq.question_id
    where eq.exam_id = v_exam
      and k.model_answer is not null
      and btrim(k.model_answer) <> '';
end;
$$;

revoke all on function public.get_attempt_review(uuid) from public, anon;
grant execute on function public.get_attempt_review(uuid) to authenticated;

-- Admin: release marked results for every attempt of an exam. Returns how many were released.
create or replace function public.release_exam_results(p_exam_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := (select auth.uid());
  v_exam public.ai_examinations%rowtype;
  v_n integer;
begin
  if v_admin is null or not (select public.is_admin()) then
    raise exception 'Admins only' using errcode = '42501';
  end if;

  select * into v_exam from public.ai_examinations e where e.id = p_exam_id;
  if not found then
    raise exception 'Exam not found' using errcode = 'P0002';
  end if;
  if v_exam.results_release = 'AFTER_CLOSE' and (v_exam.closes_at is null or v_exam.closes_at > now()) then
    raise exception 'This exam releases results after it closes' using errcode = '23514';
  end if;

  with released as (
    update public.ai_exam_attempts a
       set results_released_at = now()
     where a.exam_id = p_exam_id
       and a.status in ('MARKED', 'REVIEWED')
       and a.results_released_at is null
    returning 1)
  select count(*)::integer into v_n from released;

  insert into public.admin_logs (admin_id, action, entity_type, entity_id, details)
  values (v_admin, 'ai_results_released', 'ai_examination', p_exam_id,
          jsonb_build_object('unit_id', v_exam.unit_id, 'attempts', v_n));
  return v_n;
end;
$$;

revoke all on function public.release_exam_results(uuid) from public, anon;
grant execute on function public.release_exam_results(uuid) to authenticated;

-- Same rules as migration 006, plus: the student must be enrolled in the exam's unit.
create or replace function public.start_exam_attempt(p_exam_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_exam public.ai_examinations%rowtype;
  v_existing uuid;
  v_n integer;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if exists (select 1 from public.profiles p where p.id = v_uid and p.is_suspended) then
    raise exception 'Account suspended' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || p_exam_id::text, 0));

  select * into v_exam from public.ai_examinations e where e.id = p_exam_id;
  if not found or v_exam.status <> 'PUBLISHED' then
    raise exception 'Exam is not available' using errcode = '42501';
  end if;
  if not exists (select 1 from public.units u where u.id = v_exam.unit_id and u.is_published) then
    raise exception 'Exam is not available' using errcode = '42501';
  end if;
  if not exists (select 1 from public.unit_enrolments en where en.user_id = v_uid and en.unit_id = v_exam.unit_id) then
    raise exception 'Enrol in this unit to take its exam' using errcode = '42501';
  end if;
  if v_exam.opens_at is not null and now() < v_exam.opens_at then
    raise exception 'Exam has not opened yet' using errcode = '42501';
  end if;
  if v_exam.closes_at is not null and now() >= v_exam.closes_at then
    raise exception 'Exam has closed' using errcode = '42501';
  end if;

  select a.id into v_existing from public.ai_exam_attempts a
  where a.exam_id = p_exam_id and a.user_id = v_uid and a.status = 'IN_PROGRESS' and now() <= a.deadline_at;
  if v_existing is not null then
    return v_existing;
  end if;

  select count(*) into v_n from public.ai_exam_attempts a where a.exam_id = p_exam_id and a.user_id = v_uid;
  if v_n >= v_exam.max_attempts then
    raise exception 'No attempts remaining' using errcode = '42501';
  end if;

  insert into public.ai_exam_attempts (unit_id, exam_id, user_id, attempt_no, started_at, deadline_at, total_marks)
  values (v_exam.unit_id, p_exam_id, v_uid, v_n + 1, now(),
          least(now() + make_interval(mins => v_exam.duration_minutes), coalesce(v_exam.closes_at, 'infinity'::timestamptz)),
          v_exam.total_marks)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.start_exam_attempt(uuid) from public, anon;
grant execute on function public.start_exam_attempt(uuid) to authenticated;

commit;
