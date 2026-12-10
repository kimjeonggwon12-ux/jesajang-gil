#!/usr/bin/env python3
"""암호화 백업을 새 격리 DB에 복원한다. 기존 DB 삭제·덮어쓰기 기능은 없다."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
from backup import HOME, ROOT, PROFILE, command, require, restic
from state import atomic_json, sha256


def identifier(value):
    return '"' + value.replace('"', '""') + '"'


def literal(value):
    return "'" + value.replace("'", "''") + "'"


def restore(database, offsite=False):
    require(re.fullmatch(r'teachers_backup_check_[a-z0-9_]+', database), '새 백업 복원 시험 DB 이름만 허용합니다.')
    require(os.geteuid() == HOME.stat().st_uid and os.geteuid() != 0, 'DB 전용 계정에서 실행하세요.')
    config = json.loads((ROOT / 'config/backup.json').read_text())
    state = json.loads((ROOT / 'state/state.json').read_text())
    latest = state['lastSuccess']
    snapshot_id = latest['snapshotId']
    restore_env = None
    restore_command = restic(config, 'restore', snapshot_id)
    if offsite:
        from r2 import load_remote
        from offsite import remote_args, remote_env
        require(state.get('offsiteStatus') == 'succeeded' and state.get('offsiteSourceSnapshotId') == snapshot_id,
                '최신 성공 백업과 같은 외부 보관본만 복원합니다.')
        remote = load_remote()
        snapshot_id = state['offsiteSnapshotId']
        restore_command = remote_args(remote) + ['restore', snapshot_id]
        restore_env = remote_env(remote)
    target = ROOT / 'restore-tests' / database
    target.mkdir(mode=0o700)
    with (target / 'restore.private.log').open('wb') as log:
        def execute(args, data=None):
            return command(['podman', 'exec', '-i', 'teachersquare-db', *args], log, input=data, stdout=subprocess.PIPE).stdout

        def sql(text, db='postgres'):
            return execute(['psql', '-X', '-qAt', '-U', 'scj_restore_admin', '-d', db, '-v', 'ON_ERROR_STOP=1'], text.encode()).decode().strip()

        container = json.loads(command(['podman', 'inspect', 'teachersquare-db'], log, stdout=subprocess.PIPE).stdout)[0]
        require(container['HostConfig']['NetworkMode'] == 'none' and not container['HostConfig'].get('PortBindings'), '격리 DB만 허용합니다.')
        require(sql('SELECT count(*) FROM pg_database WHERE datname=' + literal(database)) == '0', '기존 DB를 덮어쓰지 않습니다.')
        command(restore_command + ['--target', str(target)], log, stdout=log, env=restore_env)
        stage = target / latest['stagePath'].lstrip('/')
        manifest = json.loads((stage / 'manifest.json').read_text())
        for file in manifest['files']:
            path = stage / file['path']
            require(path.resolve().is_relative_to(stage.resolve()), '복원 파일 경로를 확인하세요.')
            require(path.stat().st_size == file['bytes'] and sha256(path) == file['sha256'], '복원 파일 해시 불일치')
        source = json.loads((stage / 'inventory.private.json').read_text())
        by_kind = {r['kind']: r['value'] for r in source if r['kind'] != 'rows'}
        d = by_kind['database']
        require(d['datlocprovider'] == 'i', '정렬 환경을 확인하세요.')
        sql('CREATE DATABASE ' + identifier(database) + ' OWNER postgres TEMPLATE template0 ENCODING \'UTF8\' LOCALE_PROVIDER icu ICU_LOCALE ' + literal(d['datlocale']) + ' LC_COLLATE ' + literal(d['datcollate']) + ' LC_CTYPE ' + literal(d['datctype']))
        execute(['pg_restore', '--single-transaction', '--exit-on-error', '-U', 'scj_restore_admin', '-d', database], (stage / 'database.dump').read_bytes())
        actual = [json.loads(line) for line in sql((HOME / 'deploy/inventory.sql').read_text(), database).splitlines() if line]
        kinds = {r['kind']: r['value'] for r in actual if r['kind'] != 'rows'}
        compared = {key: by_kind[key] == kinds[key] for key in ['tables', 'columns', 'constraints', 'indexes', 'functions', 'triggers', 'policies', 'sequences']}
        original = {r['table']: r for r in source if r['kind'] == 'rows'}
        restored = {r['table']: r for r in actual if r['kind'] == 'rows'}
        compared['allRows'] = original == restored
        toc = execute(['pg_restore','--list'], (stage/'database.dump').read_bytes()).decode().splitlines()
        sequence_lines = [line for line in toc if re.match(r'^\d+;',line) and ' SEQUENCE SET public ' in line]
        sequence_list = '/tmp/scj-backup-sequences-'+database+'.list'
        execute(['sh','-c','umask 077; cat > '+sequence_list], ('\n'.join(sequence_lines)+'\n').encode())
        sequence_sql = execute(['pg_restore','--data-only','--file=-','--use-list='+sequence_list], (stage/'database.dump').read_bytes()).decode()
        sequences = re.findall(r"SELECT pg_catalog\.setval\('((?:[^']|'')+)', (-?\d+), (true|false)\);",sequence_sql)
        require(len(sequences)==len(sequence_lines), '시퀀스 상태 해석을 확인하세요.')
        compared['sequenceValues'] = True
        for name,value,called in sequences:
            qualified=sql('SELECT '+literal(name.replace("''", "'"))+'::regclass::text',database)
            actual_sequence=json.loads(sql("SELECT json_build_object('value',last_value,'called',is_called) FROM "+qualified,database))
            compared['sequenceValues'] &= actual_sequence=={'value':int(value),'called':called=='true'}
        execute(['rm','--',sequence_list])
        if PROFILE=='production':
            marker=json.loads(sql('SELECT row_to_json(i) FROM scj_runtime.identity i WHERE singleton',database))
            compared['runtimeIdentity']=marker['runtime_id']==config['runtimeId'] and marker['phase']==config['phase']
        result = {'database': database, 'snapshotId': snapshot_id, 'source': 'r2' if offsite else 'local', 'fileHashesVerified': len(manifest['files']),
                  'tables': len(original), 'rows': sum(x['count'] for x in original.values()), 'comparisons': compared,
                  'existingDatabaseWrites': 0, 'sequenceValuesChecked':len(sequences)}
        atomic_json(target / 'result.json', result)
        require(all(compared.values()), '복원 차이를 비공개 기록에서 확인하세요.')
        print(json.dumps(result))


if __name__ == '__main__':
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--database', required=True)
    parser.add_argument('--offsite', action='store_true')
    args = parser.parse_args()
    restore(args.database, args.offsite)
