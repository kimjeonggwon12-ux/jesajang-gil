#!/usr/bin/env python3
"""네트워크가 없는 전용 컨테이너의 새 시험 DB에 업무 스키마만 복원하고 대조한다."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import uuid

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--home', type=Path, required=True)
parser.add_argument('--database', required=True)
parser.add_argument('--archive', type=Path)
parser.add_argument('--expected-sha256')
parser.add_argument('--verify-existing', action='store_true', help='같은 덤프 표식의 기존 복원본을 다시 읽기 검증만 한다.')
args = parser.parse_args()
os.umask(0o077)

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

require(re.fullmatch('teachers_restore_[a-z0-9_]+',args.database), '시험 DB 이름만 허용합니다.')
require(args.home.resolve()==Path.cwd().resolve(), '전용 계정 홈에서 실행하세요.')
require(args.home.stat().st_uid==os.geteuid() and os.geteuid()!=0, '전용 실행 계정이 아닙니다.')
require(args.home.stat().st_mode & 0o077 == 0, '전용 계정 홈은 비공개여야 합니다.')
lock = (args.home/'.restore.lock').open('a')
try:
    fcntl.flock(lock,fcntl.LOCK_EX | fcntl.LOCK_NB)
except BlockingIOError:
    raise RuntimeError('다른 복원이 진행 중입니다.') from None
destination = args.home/'results'/(args.database+('-verify-'+uuid.uuid4().hex[:8] if args.verify_existing else ''))
destination.mkdir(mode=0o700,exist_ok=False)
source = json.loads((args.home/'backups/source-inventory.private.json').read_text())
manifest = json.loads((args.home/'backups/manifest.private.json').read_text())
archive_path = args.archive or args.home/'backups/source.dump'
require(archive_path.resolve().is_relative_to((args.home/'backups').resolve()), '전용 백업 폴더의 파일만 허용합니다.')
expected_sha = args.expected_sha256 if args.archive else manifest['archiveSha256']
require(expected_sha and re.fullmatch('[a-f0-9]{64}',expected_sha), '백업 해시를 확인하세요.')
archive = archive_path.read_bytes()
require(hashlib.sha256(archive).hexdigest()==expected_sha, '백업 파일 해시가 다릅니다.')
state = json.loads(subprocess.check_output(['podman','inspect','teachersquare-db']))[0]
require(state['HostConfig']['NetworkMode']=='none' and state['HostConfig']['ReadonlyRootfs'] is True, '격리된 읽기 전용 컨테이너가 아닙니다.')
require(not state['HostConfig'].get('PortBindings'), '포트가 공개된 컨테이너에서는 복원하지 않습니다.')
require(state['State']['Running'] is True, 'DB 컨테이너가 실행 중이 아닙니다.')

def execute(command,data=None):
    result = subprocess.run(['podman','exec','-i','teachersquare-db',*command],input=data,capture_output=True,timeout=180)
    if result.returncode:
        (destination/'failure.private.log').write_bytes(result.stderr)
        raise RuntimeError('복원 명령 실패. 비공개 로그를 확인하세요.')
    return result.stdout

def sql(statement,database='postgres'):
    return execute(['psql','-X','-qAt','-U','scj_restore_admin','-d',database,'-v','ON_ERROR_STOP=1'],statement.encode()).decode().strip()

def identifier(value):
    return '"'+value.replace('"','""')+'"'

def literal(value):
    return "'"+value.replace("'","''")+"'"

try:
    exists=sql('SELECT count(*) FROM pg_database WHERE datname='+literal(args.database))=='1'
    require(exists==args.verify_existing, '기존 DB를 덮어쓰지 않습니다. 검증 전용은 같은 덤프의 복원 DB만 허용합니다.')
    if args.verify_existing:
        marker=json.loads(sql('SELECT row_to_json(m) FROM scj_restore_guard.marker m',args.database))
        require(marker['preparation_only'] is True and marker['archive_sha256']==expected_sha, '기존 복원 DB 표식이 다릅니다.')
    records = {r['kind']:r['value'] for r in source if r['kind']!='rows'}
    db = records['database']
    actual_collation = sql("SELECT pg_database_collation_actual_version(oid) FROM pg_database WHERE datname=current_database()")
    require(actual_collation==records['database']['datcollversion'], '원본과 정렬 버전이 달라 복원을 중단합니다.')
    full_toc = execute(['pg_restore','--list'],archive).decode().splitlines()
    if not args.verify_existing:
        existing = set(json.loads(sql('SELECT json_agg(rolname) FROM pg_roles')))
        roles = {r['rolname']:r for r in records['roles'] if not r['rolname'].startswith(('pg_','cli_'))}
        for name,role in roles.items():
            if name not in existing:
                sql('CREATE ROLE '+identifier(name)+' NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION '+('INHERIT' if role['rolinherit'] else 'NOINHERIT')+' '+('BYPASSRLS' if role['rolbypassrls'] else 'NOBYPASSRLS'))
        # 기존 서버용 로그인/관리자 비밀번호를 시험 DB에 이식하지 않는다.
        for member in records['memberships']:
            if member['member'] in roles and (member['role'] in roles or member['role'] in existing):
                sql('GRANT '+identifier(member['role'])+' TO '+identifier(member['member'])+(' WITH ADMIN OPTION' if member['admin'] else ''))
        db = records['database']
        require(db['datlocprovider']=='i', '다른 정렬 방식은 따로 검토해야 합니다.')
        sql('CREATE DATABASE '+identifier(args.database)+' OWNER postgres TEMPLATE template0 ENCODING '+literal('UTF8')+' LOCALE_PROVIDER icu ICU_LOCALE '+literal(db['datlocale'])+' LC_COLLATE '+literal(db['datcollate'])+' LC_CTYPE '+literal(db['datctype']))
        full_toc = execute(['pg_restore','--list'],archive).decode().splitlines()
        public_toc = execute(['pg_restore','--list','--schema=public'],archive).decode().splitlines()
        selected = {line.split(';',1)[0] for line in public_toc if re.match(r'^\d+;',line)}
        prelude = re.compile(r' (?:SCHEMA - extensions postgres|EXTENSION - (?:pgcrypto|uuid-ossp) |ACL - SCHEMA (?:public|extensions) )')
        selected.update(line.split(';',1)[0] for line in full_toc if prelude.search(line))
        chosen = '\n'.join(line for line in full_toc if re.match(r'^\d+;',line) and line.split(';',1)[0] in selected)+'\n'
        require(not re.search(r' (?:SUBSCRIPTION|PUBLICATION|EVENT TRIGGER) ',chosen), '외부 실행 객체가 포함됐습니다.')
        require(not re.search(r' (?:TABLE|TABLE DATA) (?:cron|net|auth|storage|vault) ',chosen), '플랫폼 표가 포함됐습니다.')
        (destination/'selected-toc.private').write_text(chosen)
        restore_list = '/tmp/scj-restoration-'+args.database+'.list'
        execute(['sh','-c','umask 077; cat > '+restore_list],chosen.encode())
        execute(['pg_restore','--single-transaction','--exit-on-error','--use-list='+restore_list,'-U','scj_restore_admin','-d',args.database],archive)
        sql("CREATE SCHEMA scj_restore_guard; CREATE TABLE scj_restore_guard.marker (archive_sha256 text NOT NULL, preparation_only boolean NOT NULL CHECK(preparation_only)); INSERT INTO scj_restore_guard.marker VALUES ("+literal(expected_sha)+",true);",args.database)
    actual = [json.loads(line) for line in sql(Path(__file__).with_name('inventory.sql').read_text(),args.database).splitlines() if line]
    (destination/'actual-inventory.private.json').write_text(json.dumps(actual,ensure_ascii=False))
    current = {r['kind']:r['value'] for r in actual if r['kind']!='rows'}
    comparisons = {}
    for kind in ['tables','columns','constraints','indexes','functions','triggers','policies','sequences']:
        comparisons[kind] = records[kind]==current[kind]
    original_rows = {r['table']:r for r in source if r['kind']=='rows'}
    restored_rows = {r['table']:r for r in actual if r['kind']=='rows'}
    comparisons['allRows'] = original_rows==restored_rows
    # 실제 nextval 상태는 구조 목록에 없으므로 덤프의 SEQUENCE SET과 따로 대조한다.
    sequence_toc = '\n'.join(line for line in full_toc if re.match(r'^\d+;',line) and ' SEQUENCE SET public ' in line)+'\n'
    sequence_list = '/tmp/scj-sequences-'+args.database+'.list'
    execute(['sh','-c','umask 077; cat > '+sequence_list],sequence_toc.encode())
    sequence_sql = execute(['pg_restore','--data-only','--file=-','--use-list='+sequence_list],archive).decode()
    expected_sequences = {name.replace("''", "'"):{'value':int(value),'called':called=='true'} for name,value,called in re.findall(r"SELECT pg_catalog\.setval\('((?:[^']|'')+)', (-?\d+), (true|false)\);",sequence_sql)}
    require(len(expected_sequences)==sum(bool(re.match(r'^\d+;',line)) for line in sequence_toc.splitlines()), '시퀀스 상태 해석을 확인하세요.')
    actual_sequences = {}
    for name in expected_sequences:
        qualified = sql('SELECT '+literal(name)+'::regclass::text',args.database)
        actual_sequences[name] = json.loads(sql("SELECT json_build_object('value',last_value,'called',is_called) FROM "+qualified,args.database))
    comparisons['sequenceValues'] = expected_sequences==actual_sequences
    (destination/'sequence-values.private.json').write_text(json.dumps({'expected':expected_sequences,'actual':actual_sequences}))
    result = {'database':args.database,'archiveSha256':expected_sha,'comparisons':comparisons,'publicTables':len(original_rows),'publicRows':sum(r['count'] for r in original_rows.values()),'sourceVersion':manifest['captured']['version'],'targetVersion':sql('SHOW server_version',args.database),'sourceCollationVersion':db['datcollversion'],'targetCollationVersion':current['database']['datcollversion'],'containerNetwork':'none','portsPublished':False,'sourceBusinessWrites':0,'platformLoginCredentialsCopied':False,'cronJobsActivated':0,'storageObjectsCopied':False}
    result['sequenceValuesChecked'] = len(expected_sequences)
    (destination/'result.private.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result))
    require(all(comparisons.values()), '업무 구조 또는 자료 차이가 있습니다. 비공개 증적을 확인하세요.')
except Exception as error:
    (destination/'failed.private.json').write_text(json.dumps({'errorType':type(error).__name__,'complete':False}))
    raise RuntimeError('복원이 검증 완료되지 않았습니다. 자료는 보존했습니다.') from None
