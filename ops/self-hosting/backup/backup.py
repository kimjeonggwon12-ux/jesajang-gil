#!/usr/bin/env python3
"""지정 격리 DB만 일관된 논리 백업으로 만들고 암호화 저장소에 검증 보관한다."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import selectors
import shutil
import subprocess
import time
import uuid
from state import atomic_json, evaluate, sha256, stamp

HOME = Path('/srv/scj/db/teachersquare')
PROFILE = os.environ.get('SCJ_BACKUP_PROFILE', 'rehearsal')
if PROFILE not in ['rehearsal','production']:
    raise RuntimeError('백업 프로필을 확인하세요.')
ROOT = HOME / ('backup-system' if PROFILE == 'rehearsal' else 'backup-production')


def require(value, message):
    if not value:
        raise RuntimeError(message)


def command(args, log, **kwargs):
    result = subprocess.run(args, stderr=log, timeout=300, **kwargs)
    require(result.returncode == 0, 'backup_command_failed')
    return result


def validate(config):
    require(config.get('profile') == PROFILE, '실행 프로필과 백업 설정이 다릅니다.')
    if PROFILE == 'rehearsal':
        require(re.fullmatch(r'teachers_app_verify_[a-z0-9_]+', config.get('database', '')), '시험 DB 이름만 허용합니다.')
        require(re.fullmatch(r'[a-f0-9]{32}', config.get('runId', '')), '시험 DB 표식을 확인하세요.')
    else:
        require(config.get('phase') in ['prepared','active'], '운영 DB 준비/활성 상태를 확인하세요.')
        pattern = r'teachers_restore_[a-z0-9_]+_ready' if config['phase']=='prepared' else r'teachers_live_[a-z0-9_]+'
        require(re.fullmatch(pattern, config.get('database','')), '운영 DB 프로필의 대상을 확인하세요.')
        require(re.fullmatch(r'[a-f0-9]{32}',config.get('runtimeId','')), '운영 DB 고유 표식을 확인하세요.')
    require(config.get('repository') == str(ROOT / 'repository'), '전용 암호화 보관 경로만 허용합니다.')


class Snapshot:
    def __init__(self, database, log):
        self.process = subprocess.Popen(['podman', 'exec', '-i', 'teachersquare-db', 'psql', '-X', '-qAt',
                                         '-U', 'scj_restore_admin', '-d', database, '-v', 'ON_ERROR_STOP=1'],
                                        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=log, bufsize=0)
        self.pending = b''

    def query(self, sql):
        marker = 'SCJ_BACKUP_' + uuid.uuid4().hex
        self.process.stdin.write((sql + '\n\\echo ' + marker + '\n').encode())
        self.process.stdin.flush()
        results, until = [], time.monotonic() + 180
        with selectors.DefaultSelector() as selector:
            selector.register(self.process.stdout, selectors.EVENT_READ)
            while time.monotonic() < until:
                if b'\n' in self.pending:
                    line, self.pending = self.pending.split(b'\n', 1)
                    if line.decode().strip() == marker:
                        return results
                    if line.strip():
                        results.append(json.loads(line))
                else:
                    require(selector.select(max(0, until - time.monotonic())), 'snapshot_timeout')
                    part = os.read(self.process.stdout.fileno(), 65536)
                    require(part, 'snapshot_disconnected')
                    self.pending += part
        raise RuntimeError('snapshot_timeout')

    def close(self):
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()


def restic(config, *args):
    return ['restic', '--repo', config['repository'], '--password-file', str(ROOT / 'config/password'),
            '--cache-dir', str(ROOT / 'cache'), *args]


def backup(config):
    validate(config)
    require(os.geteuid() == HOME.stat().st_uid and os.geteuid() != 0, 'DB 전용 계정에서 실행하세요.')
    for directory in [ROOT, ROOT / 'config', ROOT / 'state', ROOT / 'staging', ROOT / 'logs']:
        require(directory.is_dir() and not directory.is_symlink() and directory.stat().st_mode & 0o077 == 0, '백업 폴더는 비공개여야 합니다.')
    lock = (ROOT / '.backup.lock').open('a')
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    state_path = ROOT / 'state/state.json'
    state = json.loads(state_path.read_text()) if state_path.exists() else {}
    run_id = uuid.uuid4().hex
    attempt = {'runId': run_id, 'profile': PROFILE, 'phase': config.get('phase','rehearsal'), 'startedAt': stamp(), 'status': 'running'}
    state['latestAttempt'] = attempt
    atomic_json(state_path, state)
    atomic_json(ROOT / 'state/health.json', evaluate(state))
    stage = ROOT / 'staging' / run_id
    stage.mkdir(mode=0o700)
    log_path = ROOT / 'logs' / (run_id + '.private.log')
    phase, connection = 'guard', None
    try:
        with log_path.open('wb') as log:
            container = json.loads(command(['podman', 'inspect', 'teachersquare-db'], log, stdout=subprocess.PIPE).stdout)[0]
            require(container['State']['Running'] and container['HostConfig']['NetworkMode'] == 'none'
                    and not container['HostConfig'].get('PortBindings'), '격리 DB 실행 상태를 확인하세요.')
            connection = Snapshot(config['database'], log)
            probe = 'public.scj_review_probe()' if PROFILE=='rehearsal' else '(SELECT jsonb_build_object(\'runtimeId\',runtime_id,\'phase\',phase) FROM scj_runtime.identity WHERE singleton)'
            metadata = connection.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='120s'; SELECT jsonb_build_object('snapshot',pg_export_snapshot(),'readOnly',current_setting('transaction_read_only'),'database',current_database(),'probe',"+probe+");")[0]
            require(metadata['readOnly'] == 'on' and metadata['database'] == config['database'], '백업 대상 DB가 다릅니다.')
            if PROFILE=='rehearsal':
                require(metadata['probe']['runId'] == config['runId'], '시험 DB 표식이 다릅니다.')
            else:
                require(metadata['probe']['runtimeId']==config['runtimeId'] and metadata['probe']['phase']==config['phase'], '운영 DB 고유 표식/상태가 다릅니다.')
            require(re.fullmatch(r'[0-9a-fA-F-]+', metadata['snapshot']), '스냅샷을 확인하세요.')
            phase = 'dump'
            dump = stage / 'database.dump'
            with dump.open('wb') as output:
                command(['podman', 'exec', 'teachersquare-db', 'pg_dump', '-U', 'scj_restore_admin', '-d', config['database'],
                         '--format=custom', '--no-publications', '--no-subscriptions', '--lock-wait-timeout=5s',
                         '--snapshot=' + metadata['snapshot']], log, stdout=output)
            require(dump.stat().st_size > 1024, '백업 파일 크기를 확인하세요.')
            phase = 'inventory'
            inventory = connection.query((HOME / 'deploy/inventory.sql').read_text())
            connection.query('ROLLBACK;')
            connection.close()
            connection = None
            atomic_json(stage / 'inventory.private.json', inventory)
            # 지정 프로그램 설정만 보관한다. 다른 부서나 /etc 전체를 수집하지 않는다.
            settings = stage / 'settings'
            settings.mkdir(mode=0o700)
            sources = [('review-config' if PROFILE=='rehearsal' else 'production-config', HOME / ('integration/config' if PROFILE=='rehearsal' else 'production/config')),
                                 ('quadlet', HOME / '.config/containers/systemd'),
                                 ('review-proxy', HOME / '.config/systemd/user'),
                                 ('backup-tools', ROOT / 'deploy'),
                                 ('backup-config', ROOT / 'config')]
            for name, source in sources:
                destination = settings / name
                destination.mkdir(mode=0o700)
                for file in source.iterdir():
                    if file.is_file() and not file.is_symlink() and file.name not in ['password', 'remote.env']:
                        shutil.copyfile(file, destination / file.name)
            restore_tools = settings / 'restore-tools'
            restore_tools.mkdir(mode=0o700)
            shutil.copyfile(HOME / 'deploy/inventory.sql', restore_tools / 'inventory.sql')
            files = [{'path': str(file.relative_to(stage)), 'bytes': file.stat().st_size, 'sha256': sha256(file)}
                     for file in sorted(stage.rglob('*')) if file.is_file()]
            manifest = {'version': 1, 'runId': run_id, 'profile': PROFILE, 'phase': config.get('phase','rehearsal'), 'database': config['database'],
                        'takenAt': stamp(), 'files': files,
                        'tables': sum(x['kind'] == 'rows' for x in inventory),
                        'rows': sum(x.get('count', 0) for x in inventory)}
            atomic_json(stage / 'manifest.json', manifest)
            phase = 'encrypted_backup'
            result = command(restic(config, 'backup', '--json', '--tag', 'teachersquare-'+PROFILE, str(stage)), log, stdout=subprocess.PIPE)
            summaries = [json.loads(line) for line in result.stdout.splitlines()]
            snapshot = next(x['snapshot_id'] for x in summaries if x.get('message_type') == 'summary')
            require(re.fullmatch(r'[a-f0-9]{8,64}', snapshot), '완료된 스냅샷을 확인하세요.')
            phase = 'read_back'
            restored = command(restic(config, 'dump', snapshot, str(stage / 'manifest.json')), log, stdout=subprocess.PIPE).stdout
            require(json.loads(restored) == manifest, '암호화 백업의 재조회 결과가 다릅니다.')
            command(restic(config, 'check', '--read-data'), log, stdout=log)
            attempt = {**attempt, 'status': 'succeeded', 'completedAt': stamp(), 'verified': True,
                       'snapshotId': snapshot, 'archiveSha256': sha256(dump), 'archiveBytes': dump.stat().st_size,
                       'tables': manifest['tables'], 'rows': manifest['rows'], 'stagePath': str(stage)}
            state.update(latestAttempt=attempt, lastSuccess=attempt)
            atomic_json(state_path, state)
            atomic_json(ROOT / 'state/health.json', evaluate(state))
            shutil.rmtree(stage)
            print(json.dumps({k: attempt[k] for k in ['status', 'completedAt', 'snapshotId', 'archiveBytes', 'tables', 'rows']}))
    except Exception as error:
        attempt = {**attempt, 'status': 'failed', 'failedAt': stamp(), 'backupStage': phase, 'errorType': type(error).__name__}
        state['latestAttempt'] = attempt
        atomic_json(state_path, state)
        atomic_json(ROOT / 'state/health.json', evaluate(state))
        print(json.dumps({'status': 'failed', 'phase': phase, 'lastSuccessPreserved': bool(state.get('lastSuccess'))}))
        raise RuntimeError('백업 실패. 비공개 실행 기록을 확인하세요.') from None
    finally:
        if connection:
            connection.close()


if __name__ == '__main__':
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', type=Path, default=ROOT / 'config/backup.json')
    args = parser.parse_args()
    require(args.config.resolve() == ROOT / 'config/backup.json', '지정된 비공개 설정만 허용합니다.')
    require(args.config.stat().st_mode & 0o077 == 0, '설정 파일 권한을 확인하세요.')
    backup(json.loads(args.config.read_text()))
