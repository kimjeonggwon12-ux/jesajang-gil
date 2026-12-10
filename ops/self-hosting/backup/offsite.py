#!/usr/bin/env python3
"""새 백업 버킷에 암호화 사본을 만들고 내려받아 검증한다."""
import json
import os
from pathlib import Path
import subprocess
from backup import ROOT, require, restic
from state import atomic_json, stamp
from r2 import load_remote, request, usage


def remote_args(config):
    return ['restic', '--repo', 's3:' + config['endpoint'] + '/' + config['bucket'] + '/' + config['prefix'] + 'repository',
            '--password-file', str(ROOT / 'config/password'), '--cache-dir', str(ROOT / 'remote-cache')]


def remote_env(config):
    return {**os.environ, 'AWS_ACCESS_KEY_ID': config['accessKeyId'], 'AWS_SECRET_ACCESS_KEY': config['secretAccessKey'], 'AWS_DEFAULT_REGION': 'auto'}


def sync():
    config = load_remote()
    local = json.loads((ROOT / 'config/backup.json').read_text())
    state = json.loads((ROOT / 'state/state.json').read_text())
    latest = state['lastSuccess']
    log = (ROOT / 'logs/offsite.private.log').open('ab')
    env = remote_env(config)

    def run(args, **kwargs):
        result = subprocess.run(args, env=env, stderr=log, timeout=600, **kwargs)
        require(result.returncode == 0, '외부 백업 실행 실패')
        return result.stdout

    try:
        before = usage(config)
        require(before['bytes'] + latest['archiveBytes'] + 1024**2 < config['maxBytes'], '외부 백업 용량 상한에 가까워 복사를 중단합니다.')
        run(remote_args(config) + ['copy', '--from-repo', local['repository'], '--from-password-file', str(ROOT / 'config/password'), latest['snapshotId']], stdout=log)
        snapshots = json.loads(run(remote_args(config) + ['snapshots', '--json'], stdout=subprocess.PIPE))
        chosen = [x for x in snapshots if x.get('original') == latest['snapshotId'] or latest['stagePath'] in x.get('paths', [])]
        require(len(chosen) == 1, '외부 보관 스냅샷을 확인하세요.')
        remote_id = chosen[0]['id']
        manifest_path = latest['stagePath'] + '/manifest.json'
        remote = run(remote_args(config) + ['dump', remote_id, manifest_path], stdout=subprocess.PIPE)
        original = run(restic(local, 'dump', latest['snapshotId'], manifest_path), stdout=subprocess.PIPE)
        require(json.loads(remote) == json.loads(original), '외부 백업 내용 불일치')
        run(remote_args(config) + ['check', '--read-data'], stdout=log)
        state.update(offsiteVerifiedAt=stamp(), offsiteSnapshotId=remote_id,
                     offsiteSourceSnapshotId=latest['snapshotId'], offsiteUsage=usage(config), offsiteStatus='succeeded')
        atomic_json(ROOT / 'state/state.json', state)
        health = json.loads((ROOT / 'state/health.json').read_text())
        health.update(offsiteVerifiedAt=state['offsiteVerifiedAt'], offsiteSnapshotId=remote_id, offsiteUsage=state['offsiteUsage'])
        request(config, 'PUT', config['prefix'] + 'monitor/latest.json', body=json.dumps(health).encode())
        print(json.dumps({'offsiteVerified': True, 'snapshotId': remote_id, 'usage': state['offsiteUsage']}))
    except Exception:
        state.update(offsiteStatus='failed', offsiteFailedAt=stamp())
        atomic_json(ROOT / 'state/state.json', state)
        raise RuntimeError('외부 백업 실패. 기존 백업과 마지막 성공 기록은 보존했습니다.') from None
    finally:
        log.close()


if __name__ == '__main__':
    os.umask(0o077)
    sync()
