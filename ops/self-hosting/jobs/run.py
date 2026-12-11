#!/usr/bin/env python3
"""기존 HTTP 예약을 전용 계정에서 한 번 실행한다. 실패/미확정 응답을 보존하고 자동 재시도하지 않는다."""
import datetime
import fcntl
import json
import os
from pathlib import Path
import sys
import urllib.request
import urllib.error

ROOT=Path('/var/lib/scj/teachersquare-jobs')
NAMES={'ts-evening-summary':'tsEveningSummary','video-package':'vtAuto','attendance-closing':'attAutoSummary','weekly-backup':'backupNow'}
def stamp():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def atomic(path,value):
 tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(value,ensure_ascii=False));tmp.chmod(0o600);tmp.replace(path)
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
def run(name,check_only=False):
 if name not in NAMES:raise ValueError('unknown job')
 ROOT.mkdir(mode=0o700,parents=True,exist_ok=True)
 state_name=name+('-check' if check_only else '')
 lock=(ROOT/(state_name+'.lock')).open('a')
 try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
 except BlockingIOError:return 0
 config=json.loads((Path(os.environ['CREDENTIALS_DIRECTORY'])/'job').read_text())
 if config['url'] not in {'https://jesajang-gil.vercel.app/api','https://edu.scjthomas.kr/teachers/api'} or config['body'].get('action')!=NAMES[name] or not config['body'].get('key'):raise ValueError('job target mismatch')
 state={'name':name,'startedAt':stamp(),'status':'running','automaticRetry':False}
 state['checkOnly']=check_only
 atomic(ROOT/(state_name+'.json'),state)
 try:
  payload={**config['body'],**({'checkOnly':True} if check_only and name=='weekly-backup' else {})}
  readonly_get=check_only and name!='weekly-backup'
  request=urllib.request.Request(config['url'],data=None if readonly_get else json.dumps(payload).encode(),headers={'Content-Type':'application/json'},method='GET' if readonly_get else 'POST')
  with urllib.request.build_opener(NoRedirect).open(request,timeout=330) as response:
   body=response.read(4*1024*1024+1);state['httpStatus']=response.status
  if len(body)>4*1024*1024:raise ValueError('response too large')
  result=json.loads(body);atomic(ROOT/(state_name+'.response.private.json'),result)
  if result.get('error') or result.get('ok') is False:
   state.update(status='needs_review',failureCount=len(result.get('failures',[])))
  else:state.update(status='succeeded')
 except Exception as error:
  state.update(status='unconfirmed',errorType=type(error).__name__)
 finally:
  state['finishedAt']=stamp();atomic(ROOT/(state_name+'.json'),state)
 print(json.dumps(state))
 return 0 if state['status']=='succeeded' else 1
if __name__=='__main__':
 os.umask(0o077)
 raise SystemExit(run(sys.argv[1],'--check' in sys.argv[2:]))
