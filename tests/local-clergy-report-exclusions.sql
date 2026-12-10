-- psql 전용. 연결한 DB의 일반 표는 읽거나 수정하지 않는다.
\set ON_ERROR_STOP on
begin;
create temporary table edu_roster_policy (
  roster_key text primary key, excluded_positions text[] not null default '{}',
  always_present_nids text[] not null default '{}', dept_overrides jsonb not null default '{}',
  source_note text not null default '', updated_at timestamptz not null default now()
);
insert into pg_temp.edu_roster_policy(roster_key) values ('기존 교육');
create temporary table old_backup as select to_jsonb(p) as row from pg_temp.edu_roster_policy p;
-- 운영 제안의 두 열 정의를 임시 표에 적용한다.
alter table pg_temp.edu_roster_policy add column excluded_nids text[], add column excluded_names text[];
insert into pg_temp.edu_roster_policy (roster_key,excluded_nids,excluded_names)
values ('교역자 출석 보고',array['990004'],array['가상제외']);
create temporary table new_backup as select to_jsonb(p) as row from pg_temp.edu_roster_policy p;
truncate pg_temp.edu_roster_policy;
insert into pg_temp.edu_roster_policy select (jsonb_populate_record(null::pg_temp.edu_roster_policy,row)).* from new_backup;
do $$ begin
  if (select count(*) from pg_temp.edu_roster_policy) <> 2
     or not exists(select 1 from pg_temp.edu_roster_policy where excluded_nids=array['990004'] and excluded_names=array['가상제외']) then
    raise exception '새 정책 복원 실패';
  end if;
end $$;
truncate pg_temp.edu_roster_policy;
insert into pg_temp.edu_roster_policy select (jsonb_populate_record(null::pg_temp.edu_roster_policy,row)).* from old_backup;
do $$ begin
  if not exists(select 1 from pg_temp.edu_roster_policy where roster_key='기존 교육' and excluded_nids is null and excluded_names is null) then
    raise exception '기존 정책행 복원 실패';
  end if;
end $$;
rollback;
