#!/usr/bin/env python3
"""부팅 전후 DB 해시·시퀀스·서비스·설정 보존을 읽기 전용으로 대조한다."""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--phase',choices=['before','after'],required=True)
p.add_argument('--databases',nargs='+',required=True)
a=p.parse_args()
assert os.geteuid()==0
assert all(re.fullmatch(r'teachers_(?:restore_[a-z0-9_]+_ready|app_verify_[a-z0-9_]+|live_[a-z0-9_]+)',d) for d in a.databases)
root=Path('/var/lib/scj/teachersquare-boot-check');root.mkdir(mode=0o700,parents=True,exist_ok=True)
assert root.stat().st_uid==0 and not root.is_symlink() and root.stat().st_mode & 0o077==0
os.umask(0o077)
home=Path('/srv/scj/db/teachersquare')
user=['runuser','-u','db-teachersquare','--','env','XDG_RUNTIME_DIR=/run/user/1003','DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1003/bus']
def output(args):return subprocess.check_output(args,cwd='/',stderr=subprocess.PIPE,timeout=180)
def digest(data):return hashlib.sha256(data).hexdigest()
sequences=r"""SELECT format('SELECT json_build_object(''kind'',''sequenceValue'',''name'',%L,''value'',last_value,''called'',is_called) FROM %I.%I;',schemaname||'.'||sequencename,schemaname,sequencename) FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename
\gexec
"""
databases={}
for database in a.databases:
    sql='BEGIN READ ONLY;\n'+(home/'deploy/inventory.sql').read_text()+'\n'+sequences+'\nROLLBACK;'
    args=user+['podman','exec','-i','teachersquare-db','psql','-X','-qAt','-U','scj_restore_admin','-d',database,'-v','ON_ERROR_STOP=1']
    result=subprocess.run(args,input=sql.encode(),capture_output=True,cwd='/',timeout=180)
    if result.returncode:raise RuntimeError('database boot verification query failed')
    rows=[json.loads(line) for line in result.stdout.splitlines() if line.strip()]
    databases[database]={'inventorySha256':digest(json.dumps(rows,sort_keys=True).encode()),
                         'tables':sum(r['kind']=='rows' for r in rows),'rows':sum(r.get('count',0) for r in rows),
                         'sequenceValues':sum(r['kind']=='sequenceValue' for r in rows)}
files=['/etc/caddy/Caddyfile','/etc/wireguard/wg0.conf','/etc/systemd/system/wg-firewall.service',
       str(home/'integration/https-review/Caddyfile'),str(home/'integration/https-review/gateway.env'),
       str(home/'production/config/postgrest.conf'),str(home/'production/config/gateway.env')]
configs={f:digest(Path(f).read_bytes()) for f in files}
units=['teachersquare-db.service','teachersquare-review-api.service','teachersquare-production-api.service',
       'teachersquare-review-app.service','teachersquare-backup.timer','teachersquare-backup-monitor.timer',
       'teachersquare-production-backup.timer','teachersquare-production-backup-monitor.timer']
services={u:output(user+['systemctl','--user','is-active',u]).decode().strip() for u in units}
for u in ['ssh.service','wg-quick@wg0.service','wg-firewall.service','teachersquare-db-https-review.service','teachersquare-db-web-firewall.service']:
    services[u]=output(['systemctl','is-active',u]).decode().strip()
container=json.loads(output(user+['podman','inspect','teachersquare-db']))[0]
assert container['HostConfig']['NetworkMode']=='none' and not container['HostConfig'].get('PortBindings')
state={'bootId':Path('/proc/sys/kernel/random/boot_id').read_text().strip(),
       'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
       'databases':databases,'configurationHashes':configs,'services':services,'postgresPortsPublished':False}
path=root/(a.phase+'.private.json')
if a.phase=='before':
    assert not path.exists(),'existing baseline must be reviewed before another reboot test'
else:
    before=json.loads((root/'before.private.json').read_text())
    state['comparisons']={'differentBoot':before['bootId']!=state['bootId'],'allDatabaseContent':before['databases']==databases,
                          'configurationHashes':before['configurationHashes']==configs,'allServicesActive':all(s=='active' for s in services.values())}
path.write_text(json.dumps(state,indent=2)+'\n');path.chmod(0o600)
print(json.dumps({'phase':a.phase,'bootId':state['bootId'],'databases':databases,'services':services,'comparisons':state.get('comparisons')}))
if a.phase=='after':assert all(state['comparisons'].values()),'boot recovery mismatch; private evidence preserved'
