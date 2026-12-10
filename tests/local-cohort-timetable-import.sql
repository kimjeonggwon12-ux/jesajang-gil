-- 격리 PostgreSQL에 제안 함수를 설치한 후 psql -v ON_ERROR_STOP=1 -f 로 실행한다.
begin;
do $test$
declare
  keep_id constant text := 'TEST-SCHEDULE-IMPORT-OTHER';
  course_a constant text := 'TEST-SCHEDULE-IMPORT-A';
  course_b constant text := 'TEST-SCHEDULE-IMPORT-B';
  packet jsonb;
  before_snapshot jsonb;
  after_snapshot jsonb;
  inserted integer;
begin
  if current_database() not like '%synth%' or not coalesce(inet_server_addr() in ('127.0.0.1','::1'),false) then
    raise exception '로컬 합성 DB에서만 실행합니다.';
  end if;
  if has_function_privilege('anon','public.cohort_import_schedule(jsonb)','execute') or
     has_function_privilege('authenticated','public.cohort_import_schedule(jsonb)','execute') or
     not has_function_privilege('service_role','public.cohort_import_schedule(jsonb)','execute') then
    raise exception '서버 전용 실행 권한 불일치';
  end if;
  insert into public.cohorts(cohort_id,title) values (course_a,'가상 수업'),(course_b,'가상 수업');
  insert into public.cohort_schedule(cohort_id,item_id,date,title) values
    (course_a,'TEST-SCHEDULE-IMPORT-OLD','2026-11-26','기존 수업'),
    (course_a,'TEST-SCHEDULE-IMPORT-NEIGHBOR','2026-11-27','다른 날'),
    (course_b,keep_id,'2026-11-26','다른 과정');
  select jsonb_agg(to_jsonb(s) order by s.id) into before_snapshot
    from public.cohort_schedule s where s.cohort_id in (course_a,course_b);
  -- 전송량을 나누던 기존 경계인 200개를 넘긴 곳에서 실패시킨다.
  select jsonb_build_object('cohort_id',course_a,'replace',true,'rows',jsonb_agg(
    jsonb_build_object('item_id',case when i=201 then keep_id else 'TEST-SCHEDULE-BATCH-'||i end,
        'date','2026-11-26','start_time','','end_time','','title','새 일정 '||i,'sub','','kind','교육')
    order by i)) into packet from generate_series(1,201) as i;
  begin
    perform public.cohort_import_schedule(packet);
    raise exception '중복 일정 번호가 저장됨';
  exception when unique_violation then
    null;
  end;
  select jsonb_agg(to_jsonb(s) order by s.id) into after_snapshot
    from public.cohort_schedule s where s.cohort_id in (course_a,course_b);
  if before_snapshot is distinct from after_snapshot then raise exception '실패 후 원본이 달라짐'; end if;
  packet := jsonb_set(packet,'{rows,200,item_id}','"TEST-SCHEDULE-BATCH-201"');
  inserted := public.cohort_import_schedule(packet);
  if inserted <> 201 or
     (select count(*) from public.cohort_schedule where cohort_id=course_a and date='2026-11-26') <> 201 or
     (select count(*) from public.cohort_schedule where item_id in (keep_id,'TEST-SCHEDULE-IMPORT-NEIGHBOR')) <> 2 then
    raise exception '정상 교체 결과나 인접 자료가 달라짐';
  end if;
end;
$test$;
rollback;
