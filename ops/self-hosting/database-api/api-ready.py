#!/usr/bin/env python3
"""선택한 시험/운영 API의 인증 조회가 준비된 뒤 HTTPS를 시작한다."""
import argparse
import http.client
from pathlib import Path
import socket
import time

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--profile',choices=['rehearsal','production'],required=True)
a=p.parse_args()
home=Path('/srv/scj/db/teachersquare')
settings,sock=(home/'integration/https-review/gateway.env',home/'integration/api-socket/postgrest.sock') if a.profile=='rehearsal' else (home/'production/config/gateway.env',home/'production/api-socket/postgrest.sock')
if settings.stat().st_mode & 0o077:
    raise SystemExit('gateway settings must be private')
key=dict(line.split('=',1) for line in settings.read_text().splitlines() if '=' in line)['DATABASE_GATEWAY_KEY']
class Connection(http.client.HTTPConnection):
    def connect(self):
        self.sock=socket.socket(socket.AF_UNIX)
        self.sock.settimeout(3)
        self.sock.connect(str(sock))
for _ in range(60):
    connection=Connection('database.internal',timeout=3)
    try:
        connection.request('GET','/teachers?select=nid&limit=0',headers={'Authorization':'Bearer '+key})
        response=connection.getresponse()
        response.read()
        if response.status==200:
            print(a.profile+' database API ready')
            raise SystemExit(0)
    except (OSError,http.client.HTTPException):
        pass
    finally:
        connection.close()
    time.sleep(1)
raise SystemExit(a.profile+' database API unavailable')
