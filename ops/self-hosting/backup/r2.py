"""백업 전용 R2만 접근하는 S3 서명. 운영 사진·첨부 버킷은 허용하지 않는다."""
import datetime
import hashlib
import hmac
import json
from pathlib import Path
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from backup import ROOT, PROFILE, require

BUCKET = 'teacher-square-server-backups'
PREFIX = 'teachersquare/rehearsal/' if PROFILE=='rehearsal' else 'teachersquare/production/'


def load_remote():
    file = ROOT / 'config/remote.json'
    require(file.stat().st_mode & 0o077 == 0, '외부 보관 설정은 비공개여야 합니다.')
    config = json.loads(file.read_text())
    require(config['bucket'] == BUCKET and config['prefix'] == PREFIX, '백업 전용 버킷·경로만 허용합니다.')
    require(re.fullmatch(r'https://[a-f0-9]{32}\.r2\.cloudflarestorage\.com', config['endpoint']), 'R2 주소를 확인하세요.')
    require(0 < config['maxBytes'] <= 1024**3, '백업 보관 상한은 1GiB 이하입니다.')
    return config


def request(config, method, key='', query=None, body=b''):
    require(method in ['GET', 'HEAD', 'PUT'], '이 R2 클라이언트는 삭제를 수행하지 않습니다.')
    require(not key or key.startswith(PREFIX), '백업 경로 밖의 객체는 접근하지 않습니다.')
    require(key or method == 'GET', '버킷 변경을 허용하지 않습니다.')
    query = query or {}
    now = datetime.datetime.now(datetime.timezone.utc)
    date, day = now.strftime('%Y%m%dT%H%M%SZ'), now.strftime('%Y%m%d')
    host = urllib.parse.urlsplit(config['endpoint']).netloc
    path = '/' + config['bucket'] + ('/' + urllib.parse.quote(key, safe='/~') if key else '')
    encoded = '&'.join(urllib.parse.quote(str(k), safe='~') + '=' + urllib.parse.quote(str(v), safe='~') for k, v in sorted(query.items()))
    digest = hashlib.sha256(body).hexdigest()
    headers = {'host': host, 'x-amz-content-sha256': digest, 'x-amz-date': date}
    names = ';'.join(sorted(headers))
    canonical = '\n'.join([method, path, encoded, ''.join(k + ':' + headers[k] + '\n' for k in sorted(headers)), names, digest])
    scope = day + '/auto/s3/aws4_request'
    string = 'AWS4-HMAC-SHA256\n' + date + '\n' + scope + '\n' + hashlib.sha256(canonical.encode()).hexdigest()
    sign = lambda k, v: hmac.new(k, v.encode(), hashlib.sha256).digest()
    signing = sign(sign(sign(sign(('AWS4' + config['secretAccessKey']).encode(), day), 'auto'), 's3'), 'aws4_request')
    signature = hmac.new(signing, string.encode(), hashlib.sha256).hexdigest()
    headers['authorization'] = 'AWS4-HMAC-SHA256 Credential=' + config['accessKeyId'] + '/' + scope + ', SignedHeaders=' + names + ', Signature=' + signature
    url = config['endpoint'] + path + ('?' + encoded if encoded else '')
    req = urllib.request.Request(url, data=body if method == 'PUT' else None, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as response:
        return response.read()


def usage(config):
    token, total, count = '', 0, 0
    ns = {'s': 'http://s3.amazonaws.com/doc/2006-03-01/'}
    for _ in range(100):
        # 시험/운영 두 경로를 합산해 같은 1GiB 한도를 이중으로 쓰지 않는다.
        query = {'list-type': '2', 'prefix': 'teachersquare/', 'max-keys': '1000'}
        if token:
            query['continuation-token'] = token
        tree = ET.fromstring(request(config, 'GET', query=query))
        for item in tree.findall('s:Contents', ns):
            count += 1
            total += int(item.findtext('s:Size', namespaces=ns))
        if tree.findtext('s:IsTruncated', namespaces=ns) != 'true':
            return {'bytes': total, 'objects': count}
        token = tree.findtext('s:NextContinuationToken', namespaces=ns)
        require(token, 'R2 목록을 끝까지 확인하지 못했어요.')
    raise RuntimeError('백업 보관 목록 한도 초과')
