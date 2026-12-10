-- 운영에는 최종 전환 승인/쓰기 점검 창에서만 실행한다. 현재는 복원 DB 시험용이다.
-- psql -v expected_database=<확인한 DB> -v fence_run_id=<32자리 임의값> -f freeze-writes.sql
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
SELECT set_config('scj.expected_database', :'expected_database', true);
SELECT set_config('scj.fence_run_id', :'fence_run_id', true);
DO $guard$
BEGIN
 IF current_database()<>current_setting('scj.expected_database') OR current_setting('scj.fence_run_id')!~'^[a-f0-9]{32}$' THEN
  RAISE EXCEPTION 'cutover target mismatch';
 END IF;
 IF NOT pg_try_advisory_xact_lock(hashtext('teachersquare-write-fence-v1')) THEN RAISE EXCEPTION 'cutover operation already running'; END IF;
 IF to_regprocedure('public.scj_cutover_block_write()') IS NOT NULL OR EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='scj_cutover_write_fence') THEN
  RAISE EXCEPTION 'existing cutover fence must be reviewed';
 END IF;
END
$guard$;
-- 진행 중인 쓰기가 있으면 기다리다가 제한 시간에 전체 트랜잭션을 취소한다.
DO $locks$
DECLARE r record;
BEGIN
 FOR r IN SELECT c.oid::regclass AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname LOOP
  EXECUTE format('LOCK TABLE %s IN SHARE ROW EXCLUSIVE MODE',r.name);
 END LOOP;
END
$locks$;
CREATE FUNCTION public.scj_cutover_block_write() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $function$
BEGIN
 RAISE EXCEPTION USING ERRCODE='55000', MESSAGE='TeacherSquare database cutover: writes are temporarily unavailable';
END
$function$;
-- 일회성 CLI 접속 역할을 복원본의 함수 소유자로 남기지 않는다.
ALTER FUNCTION public.scj_cutover_block_write() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.scj_cutover_block_write() FROM PUBLIC,anon,authenticated,service_role;
SELECT format('COMMENT ON FUNCTION public.scj_cutover_block_write() IS %L','TeacherSquare cutover fence v1; run='||current_setting('scj.fence_run_id')) \gexec
DO $install$
DECLARE r record;
BEGIN
 FOR r IN SELECT c.oid::regclass AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname LOOP
  EXECUTE format('CREATE TRIGGER scj_cutover_write_fence BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON %s FOR EACH STATEMENT EXECUTE FUNCTION public.scj_cutover_block_write()',r.name);
 END LOOP;
END
$install$;
COMMIT;
