-- 새 DB에 기록을 받기 전/자료를 보존한 복귀 결정 뒤에만 해당 DB에서 실행한다.
-- 새 DB 쓰기 시작 후 옛 DB에서 이 파일만 실행해 복귀하지 않는다.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
SELECT set_config('scj.expected_database', :'expected_database', true);
SELECT set_config('scj.fence_run_id', :'fence_run_id', true);
DO $guard$
DECLARE target oid;
BEGIN
 IF current_database()<>current_setting('scj.expected_database') OR current_setting('scj.fence_run_id')!~'^[a-f0-9]{32}$' THEN RAISE EXCEPTION 'cutover target mismatch'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtext('teachersquare-write-fence-v1')) THEN RAISE EXCEPTION 'cutover operation already running'; END IF;
 target:=to_regprocedure('public.scj_cutover_block_write()');
 IF target IS NULL OR obj_description(target,'pg_proc') IS DISTINCT FROM 'TeacherSquare cutover fence v1; run='||current_setting('scj.fence_run_id') THEN
  RAISE EXCEPTION 'cutover fence identity mismatch';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='scj_cutover_write_fence' AND tgfoid<>target) THEN RAISE EXCEPTION 'unexpected cutover trigger'; END IF;
END
$guard$;
DO $remove$
DECLARE r record;
BEGIN
 FOR r IN SELECT t.tgrelid::regclass AS name FROM pg_trigger t WHERE t.tgname='scj_cutover_write_fence' AND t.tgfoid='public.scj_cutover_block_write()'::regprocedure ORDER BY t.tgrelid LOOP
  EXECUTE format('DROP TRIGGER scj_cutover_write_fence ON %s',r.name);
 END LOOP;
END
$remove$;
DROP FUNCTION public.scj_cutover_block_write();
COMMIT;
