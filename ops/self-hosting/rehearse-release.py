#!/usr/bin/env python3
"""실제 운영을 건드리지 않는 두 준비 컨테이너의 전환/실패/복귀 시험."""
import argparse
import datetime
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import time
import urllib.request
import urllib.error

HOME=Path('/srv/scj/apps/teachersquare/validation')
PORT=18083
PREFIX='teachersquare-release-rehearsal-'
class UnixHTTP(http.client.HTTPConnection):
 def __init__(self,filename):super().__init__('localhost',timeout=5);self.filename=str(filename)
 def connect(self):
  self.sock=socket.socket(socket.AF_UNIX,socket.SOCK_STREAM);self.sock.settimeout(5);self.sock.connect(self.filename)

def execute(root,image):
 os.umask(0o077)
 if os.getuid()==0:raise ValueError('전용 앱 계정으로 실행하세요.')
 if root.parent!=HOME or not re.fullmatch(r'release-rehearsal-[a-z0-9-]+',root.name) or root.exists():raise ValueError('새 전용 시험 폴더만 허용합니다.')
 if not re.fullmatch(r'[a-f0-9]{64}',image):raise ValueError('이미지 ID를 확인하세요.')
 if not HOME.is_dir() or HOME.is_symlink() or HOME.stat().st_uid!=os.getuid():raise ValueError('시험 상위 폴더를 확인하세요.')
 with socket.socket() as probe:probe.bind(('127.0.0.1',PORT))
 root.mkdir(mode=0o700);checks=[];proxy=None;containers=[]
 log=(root/'commands.private.log').open('w')
 suffix=hashlib.sha256(str(root).encode()).hexdigest()[:10]
 names={slot:PREFIX+slot+'-'+suffix for slot in ['blue','green']}
 def command(args,required=True,timeout=40):
  result=subprocess.run(args,cwd=root,capture_output=True,text=True,timeout=timeout)
  log.write(result.stdout+'\n'+result.stderr+'\n');log.flush()
  if required and result.returncode:raise RuntimeError('시험 명령 실패. 비공개 기록을 확인하세요.')
  return result
 def record(name):checks.append(name)
 def backend(slot):
  connection=UnixHTTP(root/slot/'socket/app.sock')
  try:
   connection.request('GET','/teachers/_scj/health');response=connection.getresponse();body=json.loads(response.read())
   return response.status==200 and body.get('ok') is True and body.get('preparation') is True and body.get('basePath')=='/teachers'
  finally:connection.close()
 def wait_for(check,seconds=25):
  until=time.monotonic()+seconds
  while time.monotonic()<until:
   try:
    if check():return
   except (OSError,ValueError,http.client.HTTPException):pass
   time.sleep(.25)
  raise RuntimeError('시험 준비 시간 초과')
 def start_slot(slot):
  for part in ['socket','cache']:(root/slot/part).mkdir(mode=0o700,parents=True,exist_ok=True)
  command(['podman','run','--detach','--pull=never','--name',names[slot],
   '--userns=keep-id:uid=1000,gid=1000','--user=1000:1000','--network=none','--read-only',
   '--security-opt=no-new-privileges','--cap-drop=all','--pids-limit=256',
   '--tmpfs=/tmp:rw,size=64m,mode=1777',
   '--volume='+str(root/slot/'socket')+':/run/app:rw',
   '--volume='+str(root/slot/'cache')+':/app/next-app/.next/cache:rw',
   '--env','SCJ_PREPARATION_MODE=1','--env','SCJ_LISTEN_SOCKET=/run/app/app.sock',image])
  if names[slot] not in containers:containers.append(names[slot])
  wait_for(lambda:backend(slot))
 def config(slot):
  return ('{\n auto_https off\n admin unix/'+str(root/'admin.sock')+'\n}\n:'+str(PORT)+
   ' {\n bind 127.0.0.1\n @teachers path /teachers /teachers/*\n handle @teachers {\n'+
   '  header X-Scj-Rehearsal-Slot '+slot+'\n  reverse_proxy unix/'+str(root/slot/'socket/app.sock')+
   '\n }\n handle {\n  respond "Not found" 404\n }\n}\n')
 active=root/'active.caddy';state=root/'active.json'
 def write_atomic(filename,text):
  temp=filename.with_suffix('.tmp');temp.write_text(text);temp.chmod(0o600);temp.replace(filename)
 def response(url,method='GET'):
  request=urllib.request.Request('http://127.0.0.1:'+str(PORT)+url,method=method)
  try:
   with urllib.request.urlopen(request,timeout=5) as r:return r.status,r.headers,r.read()
  except urllib.error.HTTPError as e:return e.code,e.headers,e.read()
 def routed(slot):
  status,headers,data=response('/teachers/_scj/health')
  return status==200 and headers.get('X-Scj-Rehearsal-Slot')==slot and json.loads(data).get('preparation') is True
 def reload_config(filename):
  command(['caddy','reload','--config',str(filename),'--adapter','caddyfile','--address','unix/'+str(root/'admin.sock')])
 def apply(slot,crash_after_check=False):
  try:
   if not backend(slot):return False
  except (OSError,ValueError,http.client.HTTPException):return False
  candidate=root/(slot+'.caddy');candidate.write_text(config(slot));candidate.chmod(0o600)
  command(['caddy','validate','--config',str(candidate),'--adapter','caddyfile'])
  old=active.read_text();old_state=state.read_text()
  if crash_after_check:command(['podman','stop','--time','5',names[slot]])
  try:
   reload_config(candidate)
   if not routed(slot):raise RuntimeError('후보 응답 실패')
   write_atomic(active,config(slot));write_atomic(state,json.dumps({'slot':slot,'image':image},sort_keys=True))
   return True
  except Exception:
   recovery=root/'recovery.caddy';recovery.write_text(old);recovery.chmod(0o600)
   reload_config(recovery);previous=json.loads(old_state)['slot'];wait_for(lambda:routed(previous))
   write_atomic(active,old);write_atomic(state,old_state)
   return False
 baseline=command(['podman','inspect','teachersquare-preview','--format','{{.State.Pid}} {{.Image}}']).stdout.strip()
 try:
  metadata=json.loads(command(['podman','image','inspect',image]).stdout)[0]
  if metadata['Id'].removeprefix('sha256:')!=image:raise ValueError('이미지 ID 불일치')
  if any(re.match(r'(AUTH_SIGNING|SUPABASE|DATABASE_API|TEACHERSQUARE|R2_|GEMINI|ATT_BOT)',line) for line in metadata['Config'].get('Env',[])):raise ValueError('운영 설정 없는 준비 이미지만 허용합니다.')
  start_slot('blue');start_slot('green');record('두 후보 모두 준비 모드이며 네트워크와 운영 키 없이 시작')
  active.write_text(config('blue'));active.chmod(0o600);state.write_text(json.dumps({'slot':'blue','image':image},sort_keys=True));state.chmod(0o600)
  command(['caddy','validate','--config',str(active),'--adapter','caddyfile'])
  env={**os.environ,'XDG_CONFIG_HOME':str(root/'caddy-config'),'XDG_DATA_HOME':str(root/'caddy-data')}
  proxy=subprocess.Popen(['caddy','run','--config',str(active),'--adapter','caddyfile'],cwd=root,env=env,stdout=log,stderr=log)
  wait_for(lambda:routed('blue'));record('기존 blue로 정상 응답')
  before=(active.read_bytes(),state.read_bytes())
  if apply('missing'):raise RuntimeError('잘못된 후보가 허용됨')
  if (active.read_bytes(),state.read_bytes())!=before or not routed('blue'):raise RuntimeError('실패 후보가 기존 상태를 변경함')
  record('시작하지 못한 후보는 전환하지 않고 기존 화면 유지')
  bad=root/'invalid.caddy';bad.write_text('invalid { {');bad.chmod(0o600)
  if command(['caddy','validate','--config',str(bad),'--adapter','caddyfile'],required=False).returncode==0:raise RuntimeError('잘못된 설정을 허용함')
  if not routed('blue'):raise RuntimeError('거절된 설정이 기존 경로를 변경함')
  record('잘못된 프록시 설정 거절 후 기존 화면 유지')
  if apply('green',crash_after_check=True) or not routed('blue') or (active.read_bytes(),state.read_bytes())!=before:raise RuntimeError('전환 중 후보 장애 복구 실패')
  record('전환 직후 후보가 중단되면 기존 blue와 설정으로 자동 복귀')
  command(['podman','rm',names['green']]);start_slot('green')
  if not apply('green') or not routed('green'):raise RuntimeError('정상 후보 전환 실패')
  record('정상 후보 green으로 전환 성공')
  status,headers,data=response('/teachers/manifest.json');manifest=json.loads(data)
  if status!=200 or manifest.get('scope')!='/teachers/' or manifest.get('id')!='/teachers/app.html':raise RuntimeError('설치 앱 경로 불일치')
  if response('/teachers/api','POST')[0]!=503 or response('/another-department/')[0]!=404:raise RuntimeError('준비/경로 경계 불일치')
  record('전환 뒤 PWA 범위·API 차단·다른 부서 경로 분리 유지')
  if not apply('blue') or not routed('blue') or (active.read_bytes(),state.read_bytes())!=before:raise RuntimeError('명시적 복귀 실패')
  record('기존 blue로 복귀한 뒤 응답과 원래 설정 일치')
  if (root/'admin.sock').stat().st_mode&0o077:raise RuntimeError('관리 소켓 권한 불일치')
  record('프록시 관리 소켓은 앱 계정만 접근')
  after=command(['podman','inspect','teachersquare-preview','--format','{{.State.Pid}} {{.Image}}']).stdout.strip()
  if before is None or baseline!=after:raise RuntimeError('기존 준비 앱이 바뀜')
  record('원래 준비 앱의 프로세스와 이미지 유지')
  result={'ok':True,'passed':len(checks),'checks':checks,'image':image,'preparationOnly':True,
   'productionWrites':0,'externalReportsSent':0,'publicRoutesChanged':False,'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}
  (root/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));(root/'result.json').chmod(0o600)
  return result
 finally:
  if proxy:
   proxy.terminate()
   try:proxy.wait(timeout=10)
   except subprocess.TimeoutExpired:proxy.kill();proxy.wait(timeout=5)
  for name in containers:command(['podman','rm','--force',name],required=False,timeout=30)
  log.close()

if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--root',required=True,type=Path);parser.add_argument('--image',required=True)
 args=parser.parse_args()
 print(json.dumps(execute(args.root,args.image),ensure_ascii=False))
