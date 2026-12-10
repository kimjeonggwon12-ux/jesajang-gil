"""백업 감시 판정. 원문·접속 비밀값 없이 상태와 파일 무결성만 다룬다."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import tempfile


def stamp():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def atomic_json(path, value):
    path = Path(path)
    fd, name = tempfile.mkstemp(prefix=path.name + '.', suffix='.new', dir=path.parent)
    temporary = Path(name)
    try:
        with os.fdopen(fd, 'w') as file:
            json.dump(value, file, ensure_ascii=False, indent=2)
            file.flush()
            os.fsync(file.fileno())
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def sha256(path):
    result = hashlib.sha256()
    with Path(path).open('rb') as file:
        for part in iter(lambda: file.read(1024 * 1024), b''):
            result.update(part)
    return result.hexdigest()


def evaluate(state, now=None, max_age=30 * 3600):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    latest, success = state.get('latestAttempt'), state.get('lastSuccess')
    code = 'healthy'
    try:
        if latest and latest['status'] == 'running':
            age = (now - datetime.datetime.fromisoformat(latest['startedAt'])).total_seconds()
            if age < 0 or age > 30 * 60:
                code = 'interrupted'
            else:
                code = 'running'
        elif latest and latest['status'] == 'failed':
            code = 'failed'
        elif not success:
            code = 'missing'
        else:
            age = (now - datetime.datetime.fromisoformat(success['completedAt'])).total_seconds()
            if age < 0 or age > max_age:
                code = 'stale'
            elif not success.get('verified') or not success.get('snapshotId'):
                code = 'unverified'
    except (KeyError, ValueError, TypeError):
        code = 'invalid'
    return {'version': 1, 'state': code, 'checkedAt': now.isoformat(),
            'profile': (success or latest or {}).get('profile','rehearsal'),
            'phase': (success or latest or {}).get('phase','rehearsal'),
            'lastSuccessAt': (success or {}).get('completedAt'),
            'offsiteVerifiedAt': state.get('offsiteVerifiedAt'),
            'healthy': code == 'healthy'}
