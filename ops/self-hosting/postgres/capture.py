#!/usr/bin/env python3
"""읽기 전용 스냅샷의 DB 덤프와 업무 표/구조 대조 자료를 비공개로 보관한다."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import selectors
import subprocess
import time

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--connection-file', type=Path, required=True)
parser.add_argument('--expected-project', required=True)
parser.add_argument('--output', type=Path, required=True)
parser.add_argument('--pg-bin', type=Path, required=True)
args = parser.parse_args()
os.umask(0o077)

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

connection = json.loads(args.connection_file.read_text())
require(args.connection_file.stat().st_mode & 0o077 == 0, '접속 파일 권한은 600이어야 합니다.')
require(set(connection) <= {'PGHOST','PGPORT','PGUSER','PGPASSWORD','PGDATABASE','PGSSLMODE','PGSSLROOTCERT','PGOPTIONS','PGCONNECT_TIMEOUT'}, '허용하지 않은 접속 설정입니다.')
require(re.fullmatch('[a-z]{20}', args.expected_project), '프로젝트 식별값을 확인하세요.')
require(connection['PGUSER'].endswith('.' + args.expected_project), '원본 프로젝트가 다릅니다.')
require(connection['PGDATABASE'] == 'postgres', '원본 DB를 확인하세요.')
require(connection.get('PGSSLMODE') == 'verify-full', '원본 인증서를 검증해야 합니다.')
require(connection['PGHOST'].endswith('.pooler.supabase.com'), '원본 풀러 주소를 확인하세요.')
require(args.output.parent.stat().st_mode & 0o077 == 0, '출력 부모 폴더는 비공개여야 합니다.')
require(not any((p/'.git').exists() for p in [args.output.resolve(), *args.output.resolve().parents]), 'Git 폴더에는 덤프를 저장하지 않습니다.')
args.output.mkdir(mode=0o700, parents=False, exist_ok=False)
environment = {k:v for k,v in os.environ.items() if not k.startswith('PG')}
environment.update(connection)
log = (args.output/'capture.private.log').open('wb')
process = subprocess.Popen([str(args.pg_bin/'psql'),'-X','-qAt','-v','ON_ERROR_STOP=1'],env=environment,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=log,text=True,bufsize=1)

def read_until(marker):
    """멈춘 접속은 제한 시간 안에 종료하며 DB 응답 원문을 콘솔로 내보내지 않는다."""
    deadline = time.monotonic() + 180
    result, pending = [], b''
    # SQL 제한과 별개로 네트워크가 멎어도 대기가 끝나야 한다.
    with selectors.DefaultSelector() as selector:
        selector.register(process.stdout, selectors.EVENT_READ)
        while time.monotonic() < deadline:
            if b'\n' in pending:
                line, pending = pending.split(b'\n',1)
                line = line.decode().strip()
                if line == marker:
                    return result
                if line:
                    result.append(json.loads(line))
                continue
            if not selector.select(max(0,deadline-time.monotonic())):
                break
            chunk = os.read(process.stdout.fileno(),65536)
            if not chunk:
                raise RuntimeError('원본 연결 종료. 비공개 로그를 확인하세요.')
            pending += chunk
    raise RuntimeError('원본 응답 제한 시간 초과')

def query(sql):
    marker = 'SCJ_' + secrets.token_hex(16)
    process.stdin.write(sql + '\n\\echo ' + marker + '\n')
    process.stdin.flush()
    return read_until(marker)

try:
    started = query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='60s'; SET LOCAL lock_timeout='5s'; SET ROLE postgres; SELECT jsonb_build_object('snapshot',pg_export_snapshot(),'readOnly',current_setting('transaction_read_only'),'takenAt',clock_timestamp(),'version',current_setting('server_version'),'database',current_database(),'collationRecorded',datcollversion,'collationActual',pg_database_collation_actual_version(oid)) FROM pg_database WHERE datname=current_database();")[0]
    require(started['readOnly'] == 'on', '읽기 전용 스냅샷이 아닙니다.')
    require(re.fullmatch('[0-9A-Fa-f-]+', started['snapshot']), '스냅샷 식별값을 확인하세요.')
    require(started['collationRecorded']==started['collationActual'], '원본 정렬 버전 상태를 먼저 점검해야 합니다.')
    dump = args.output/'source.dump'
    command = [str(args.pg_bin/'pg_dump'),'--format=custom','--role=postgres','--snapshot='+started['snapshot'],'--lock-wait-timeout=5s','--no-publications','--no-subscriptions','--file='+str(dump)]
    with (args.output/'dump.private.log').open('wb') as dump_log:
        subprocess.run(command,env=environment,stdout=dump_log,stderr=dump_log,timeout=180,check=True)
    inventory = query(Path(__file__).with_name('inventory.sql').read_text())
    query('ROLLBACK;')
    process.stdin.write('\\q\n');process.stdin.flush();process.wait(timeout=10)
    manifest = {'captured':started,'archiveBytes':dump.stat().st_size,'archiveSha256':hashlib.sha256(dump.read_bytes()).hexdigest(),'format':'pg_dump-custom','publicTables':sum(r['kind']=='rows' for r in inventory),'publicRows':sum(r.get('count',0) for r in inventory),'sourceBusinessWrites':0,'publicationsIncluded':False,'subscriptionsIncluded':False}
    (args.output/'source-inventory.private.json').write_text(json.dumps(inventory,ensure_ascii=False))
    (args.output/'manifest.private.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:v for k,v in manifest.items() if k != 'captured'},ensure_ascii=False))
except Exception as error:
    (args.output/'failed.private.json').write_text(json.dumps({'errorType':type(error).__name__,'complete':False}))
    raise RuntimeError('캡처가 완료되지 않았습니다. 비공개 로그를 확인하세요.') from None
finally:
    if process.poll() is None:
        process.terminate()
        try:process.wait(timeout=5)
        except subprocess.TimeoutExpired:process.kill();process.wait()
    log.close()
