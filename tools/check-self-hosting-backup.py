#!/usr/bin/env python3
"""DB 권한 없이 R2의 비공개 감시 기록만 읽는다. 백업·복원·발송은 하지 않는다."""
import datetime
import json
import os
from pathlib import Path
import sys
import urllib.error
import urllib.parse
import urllib.request
import hashlib
import hmac
import re

BUCKET = 'teacher-square-server-backups'
PREFIX = 'teachersquare/rehearsal/'


def read_status(config):
    """고정된 감시 객체의 GET만 서명한다. DB·쓰기 권한은 필요 없다."""
    now = datetime.datetime.now(datetime.timezone.utc)
    date, day = now.strftime('%Y%m%dT%H%M%SZ'), now.strftime('%Y%m%d')
    host = urllib.parse.urlsplit(config['endpoint']).netloc
    profile=config.get('profile','rehearsal')
    if profile not in ['rehearsal','production']:
        raise ValueError('invalid profile')
    path = '/' + BUCKET + '/teachersquare/' + profile + '/monitor/latest.json'
    digest = hashlib.sha256(b'').hexdigest()
    headers = {'host': host, 'x-amz-content-sha256': digest, 'x-amz-date': date}
    names = ';'.join(sorted(headers))
    canonical = '\n'.join(['GET', path, '', ''.join(k + ':' + headers[k] + '\n' for k in sorted(headers)), names, digest])
    scope = day + '/auto/s3/aws4_request'
    string = 'AWS4-HMAC-SHA256\n' + date + '\n' + scope + '\n' + hashlib.sha256(canonical.encode()).hexdigest()
    def sign(key, value):
        return hmac.new(key, value.encode(), hashlib.sha256).digest()
    signing = sign(sign(sign(sign(('AWS4' + config['secretAccessKey']).encode(), day), 'auto'), 's3'), 'aws4_request')
    signature = hmac.new(signing, string.encode(), hashlib.sha256).hexdigest()
    headers['authorization'] = 'AWS4-HMAC-SHA256 Credential=' + config['accessKeyId'] + '/' + scope + ', SignedHeaders=' + names + ', Signature=' + signature
    request = urllib.request.Request(config['endpoint'] + path, headers=headers, method='GET')
    with urllib.request.urlopen(request, timeout=30) as response:
        data = response.read(256 * 1024 + 1)
    if len(data) > 256 * 1024:
        raise ValueError('large response')
    return json.loads(data)


def evaluate_remote(health, now=None, profile='rehearsal', expected_phase='active'):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    try:
        if profile not in ['rehearsal','production']:
            return 'invalid_profile'
        if profile=='production' and (health.get('profile')!='production' or health.get('phase')!=expected_phase):
            return 'wrong_database_phase'
        checked = datetime.datetime.fromisoformat(health['checkedAt'])
        success = datetime.datetime.fromisoformat(health['lastSuccessAt'])
        offsite = datetime.datetime.fromisoformat(health['offsiteVerifiedAt'])
        if not (0 <= (now - checked).total_seconds() <= 45 * 60):
            return 'monitor_stale'
        max_age=2*3600 if profile=='production' else 30*3600
        if not (0 <= (now - success).total_seconds() <= max_age):
            return 'backup_stale'
        if not (0 <= (now - offsite).total_seconds() <= max_age):
            return 'offsite_stale'
        if health.get('healthy') is not True or health.get('state') != 'healthy':
            return 'backup_incident'
        return 'healthy'
    except (KeyError, ValueError, TypeError):
        return 'invalid_status'


def main():
    config = {'endpoint': os.environ.get('SELF_HOSTED_BACKUP_R2_ENDPOINT', ''), 'bucket': BUCKET, 'prefix': PREFIX,
              'profile': os.environ.get('SELF_HOSTED_BACKUP_PROFILE','rehearsal'),
              'accessKeyId': os.environ.get('SELF_HOSTED_BACKUP_R2_ACCESS_KEY_ID', ''),
              'secretAccessKey': os.environ.get('SELF_HOSTED_BACKUP_R2_SECRET_ACCESS_KEY', '')}
    try:
        if not all([config['endpoint'], config['accessKeyId'], config['secretAccessKey']]):
            raise ValueError('missing settings')
        if not re.fullmatch(r'https://[a-f0-9]{32}\.r2\.cloudflarestorage\.com', config['endpoint']):
            raise ValueError('invalid endpoint')
        health = read_status(config)
        phase=os.environ.get('SELF_HOSTED_BACKUP_EXPECTED_PHASE','active')
        if phase not in ['prepared','active']:
            raise ValueError('invalid phase')
        state = evaluate_remote(health,profile=config['profile'],expected_phase=phase)
    except urllib.error.HTTPError as error:
        state = 'authentication_failed' if error.code in [401, 403] else 'status_unreachable'
    except Exception:
        state = 'status_unreachable'
    print(json.dumps({'checkOnly': True, 'profile':config['profile'], 'state': state, 'ok': state == 'healthy'}))
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as file:
            file.write('## 자체 서버 백업 확인\n\n결과: ' + state + '\n\nR2 감시 기록만 조회했습니다. DB·백업 생성·기존 보고에는 접근하지 않습니다.\n')
    return 0 if state == 'healthy' else 1


if __name__ == '__main__':
    raise SystemExit(main())
