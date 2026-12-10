-- psql -v ON_ERROR_STOP=1. 로컬 합성 DB에 제안 함수를 먼저 설치한다.
begin;
do $$
begin
  if current_database() not like '%synth%' or inet_server_addr() is null
     or inet_server_addr() not in ('127.0.0.1'::inet,'::1'::inet) then
    raise exception '로컬 합성 DB에서만 실행하세요.';
  end if;
  if has_function_privilege('anon','public.cohort_set_attendance(jsonb)','execute')
     or has_function_privilege('authenticated','public.cohort_set_attendance(jsonb)','execute')
     or not has_function_privilege('service_role','public.cohort_set_attendance(jsonb)','execute') then
    raise exception '출석 저장 실행 권한 오류';
  end if;
end $$;
insert into public.cohorts(cohort_id,title,start_time,end_time)
values ('ATOMIC-CHECK','격리 출석 확인','09:00','18:00');
insert into public.cohort_members(cohort_id,member_id,name) values
  ('ATOMIC-CHECK','9800000000001','시험 교육생 하나'),
  ('ATOMIC-CHECK','9800000000002','시험 교육생 둘');
insert into public.attend_meetings(meeting_id,cohort_id,date,start_time,end_time)
values ('ATOMIC-MEETING','ATOMIC-CHECK','2040-01-08','09:00','18:00');
insert into public.attend_records(record_id,meeting_id,member_id,name,method,answers,pick_district)
values ('ATOMIC-ORIGINAL','ATOMIC-MEETING','9800000000001','시험 교육생 하나','QR','{"confirm":true}','시험 구역');
alter table public.attend_records add constraint tsq_attendance_local_failure
  check (meeting_id not like 'ATOMIC-%' or nid<>'9800000000002' or late<>'17분 지각') not valid;

do $$
declare
  base jsonb := '{"course_id":"ATOMIC-CHECK","date":"2040-01-08","date_label":"01/08","new_meeting_id":"ATOMIC-NEW","today":"2040-01-09","now":"2040-01-09 09:00","ids":["9800000000001","9800000000002"],"status":"지각","note":"09:17","actor":"시험 담당"}';
  saved jsonb;
  state_before jsonb;
  state_after jsonb;
  r public.attend_records%rowtype;
begin
  select to_jsonb(a) into strict state_before from public.attend_records a where record_id='ATOMIC-ORIGINAL';
  begin
    perform public.cohort_set_attendance(base);
    raise exception '복수 입력 실패 조건이 작동하지 않음';
  exception when check_violation then null;
  end;
  select to_jsonb(a) into strict state_after from public.attend_records a where record_id='ATOMIC-ORIGINAL';
  if state_before<>state_after then raise exception '실패 후 기존 출석 변경'; end if;
  begin
    perform public.cohort_set_attendance(base||'{"date":"2040-01-09","date_label":"01/09"}');
    raise exception '새 회차 실패 조건이 작동하지 않음';
  exception when check_violation then null;
  end;
  if exists(select 1 from public.attend_meetings where meeting_id='ATOMIC-NEW') then raise exception '빈 회차 잔류'; end if;
  saved := public.cohort_set_attendance(base||'{"ids":["9800000000001"]}');
  select * into strict r from public.attend_records where record_id='ATOMIC-ORIGINAL';
  if saved->>'changed'<>'1' or r.late<>'17분 지각' or r.answers<>'{"confirm":true}' or r.pick_district<>'시험 구역'
    or r.at<>'2040-01-08 09:17'::timestamp then raise exception '지각 저장·기존 설문 보존 실패'; end if;
  perform public.cohort_set_attendance(base||'{"status":"출석"}');
  perform public.cohort_set_attendance(base||'{"status":"출석"}');
  if (select count(*) from public.attend_records where meeting_id='ATOMIC-MEETING')<>2 then raise exception '중복 저장'; end if;
  saved := public.cohort_set_attendance(base||'{"ids":["9900000000000"]}');
  if not (saved ? 'error') then raise exception '타 교육생 거절 실패'; end if;
  perform public.cohort_set_attendance(base||'{"ids":["9800000000001"],"status":"부분","note":"15:00부터"}');
  if (select late from public.attend_records where record_id='ATOMIC-ORIGINAL')<>'15:00부터 결석' then raise exception '부분 결석 저장 오류'; end if;
  perform public.cohort_set_attendance(base||'{"ids":["9800000000001"],"status":"결석"}');
  if (select count(*) from public.attend_records where meeting_id='ATOMIC-MEETING')<>1 then raise exception '결석 대상 불일치'; end if;
  saved := public.cohort_set_attendance(base||'{"date":"2040-01-07","status":"결석"}');
  if saved->>'changed'<>'0' or exists(select 1 from public.attend_meetings where meeting_id='ATOMIC-NEW') then raise exception '결석 빈 회차 오류'; end if;
  saved := public.cohort_set_attendance(base||'{"date":"2040-01-07","status":"출석"}');
  if saved->>'changed'<>'2' or (select status from public.attend_meetings where meeting_id='ATOMIC-NEW')<>'집계완료'
    then raise exception '지난 회차 생성 오류'; end if;
end $$;
rollback;
