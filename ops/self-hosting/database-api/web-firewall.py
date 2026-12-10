#!/usr/bin/env python3
"""교사광장 HTTPS용 규칙 하나만 추가/제거한다. VPN·SSH 규칙은 수정하지 않는다."""
import argparse
import fcntl
import json
import os
import subprocess

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('action',choices=['add','remove','check'])
a=p.parse_args()
assert os.geteuid()==0
lock=open('/run/lock/teachersquare-db-web-firewall.lock','a')
fcntl.flock(lock,fcntl.LOCK_EX)
comment='scj-teachersquare-production-db-https'
def own_rules():
 rules=json.loads(subprocess.check_output(['nft','-j','list','chain','inet','wg-fw','input']))['nftables']
 return [x['rule'] for x in rules if x.get('rule',{}).get('comment')==comment]
rules=own_rules()
if a.action=='add' and not rules:
 subprocess.run(['nft','-f','-'],input=('insert rule inet wg-fw input tcp dport { 80, 443 } accept comment "'+comment+'"\n').encode(),check=True)
elif a.action=='remove':
 for r in rules:
  subprocess.run(['nft','delete','rule','inet','wg-fw','input','handle',str(r['handle'])],check=True)
print(json.dumps({'action':a.action,'ownRules':len(own_rules()),'postgresPortsOpened':False}))
