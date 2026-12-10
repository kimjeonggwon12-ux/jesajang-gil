#!/usr/bin/env python3
"""DB API가 준비돼야 게이트웨이를 시작한다. 인증값/회원 자료는 출력하지 않는다."""
import http.client
from pathlib import Path
import socket
import time

root=Path('/srv/scj/db/teachersquare/production')
settings=root/'config/gateway.env'
if settings.stat().st_mode & 0o077:
    raise SystemExit('gateway settings must be private')
values=dict(line.split('=',1) for line in settings.read_text().splitlines() if '=' in line)
key=values['DATABASE_GATEWAY_KEY']
class Connection(http.client.HTTPConnection):
    def connect(self):
        self.sock=socket.socket(socket.AF_UNIX)
        self.sock.settimeout(3)
        self.sock.connect(str(root/'api-socket/postgrest.sock'))
for _ in range(30):
    connection=Connection('database.internal',timeout=3)
    try:
        connection.request('GET','/teachers?select=nid&limit=0',headers={'Authorization':'Bearer '+key})
        response=connection.getresponse()
        response.read()
        if response.status==200:
            print('production database API ready')
            raise SystemExit(0)
    except (OSError,http.client.HTTPException):
        pass
    finally:
        connection.close()
    time.sleep(1)
raise SystemExit('production database API unavailable')
