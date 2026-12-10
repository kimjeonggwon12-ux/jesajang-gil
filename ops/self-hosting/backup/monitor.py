#!/usr/bin/env python3
"""백업 성공 시각·상태·암호화 저장소 접근과 디스크 여유를 확인한다."""
import json
import os
import datetime
from pathlib import Path
import shutil
import subprocess
from backup import ROOT, restic
from state import atomic_json, evaluate


def inspect(config):
    state_path = ROOT / 'state/state.json'
    state = json.loads(state_path.read_text()) if state_path.exists() else {}
    health = evaluate(state, max_age=config.get('maxAgeSeconds',30*3600))
    if (ROOT / 'config/remote.json').exists() and health['healthy']:
        try:
            verified = datetime.datetime.fromisoformat(state['offsiteVerifiedAt'])
            age = (datetime.datetime.now(datetime.timezone.utc) - verified).total_seconds()
            if age < 0 or age > config.get('maxAgeSeconds',30*3600) or state.get('offsiteStatus') == 'failed':
                health.update(state='offsite_failed' if state.get('offsiteStatus') == 'failed' else 'offsite_stale', healthy=False)
            elif state.get('offsiteSourceSnapshotId') != state.get('lastSuccess', {}).get('snapshotId'):
                health.update(state='offsite_pending', healthy=False)
        except (KeyError, ValueError, TypeError):
            health.update(state='offsite_missing', healthy=False)
    usage = shutil.disk_usage(ROOT)
    health['diskFreeBytes'] = usage.free
    if usage.free < 10 * 1024**3 or usage.free / usage.total < .1:
        health.update(state='disk_low', healthy=False)
    if config.get('profile') == 'production':
        try:
            expiry = datetime.datetime.fromisoformat(config['apiCredentialExpiresAt'])
            seconds = (expiry - datetime.datetime.now(datetime.timezone.utc)).total_seconds()
            if seconds < 14 * 86400:
                health.update(state='api_credential_expiring', healthy=False)
        except (KeyError, ValueError, TypeError):
            health.update(state='api_credential_expiry_missing', healthy=False)
    if health['healthy']:
        try:
            result = subprocess.run(restic(config, 'snapshots', '--json', state['lastSuccess']['snapshotId']),
                                    capture_output=True, timeout=60)
            if result.returncode or not json.loads(result.stdout):
                health.update(state='snapshot_missing', healthy=False)
        except (OSError, ValueError, subprocess.TimeoutExpired):
            health.update(state='repository_unreachable', healthy=False)
    atomic_json(ROOT / 'state/health.json', health)
    if not health['healthy'] and health['state'] != 'running':
        atomic_json(ROOT / 'state/incident.json', health)
    if (ROOT / 'config/remote.json').exists():
        try:
            from r2 import load_remote, request
            remote = load_remote()
            request(remote, 'PUT', remote['prefix'] + 'monitor/latest.json', body=json.dumps(health).encode())
        except Exception:
            health.update(state='offsite_monitor_unreachable', healthy=False)
            atomic_json(ROOT / 'state/health.json', health)
            atomic_json(ROOT / 'state/incident.json', health)
    print(json.dumps(health))
    return health


if __name__ == '__main__':
    os.umask(0o077)
    try:
        config = json.loads((ROOT / 'config/backup.json').read_text())
        health = inspect(config)
        raise SystemExit(0 if health['healthy'] or health['state'] == 'running' else 1)
    except (OSError, ValueError):
        print(json.dumps({'state': 'monitor_config_failed', 'healthy': False}))
        raise SystemExit(1)
