#!/usr/bin/env python3
"""고정 공동 브랜치의 검증된 Next.js를 두 슬롯으로 교체한다. DB/예약/키는 자동 변경하지 않는다."""
import argparse,fcntl,json,os,pathlib,re,shutil,signal,subprocess,tarfile,time,urllib.request,sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from release_observation import Observation,preflight
ROOT=pathlib.Path('/var/lib/scj/teachersquare-release')
APP=pathlib.Path('/srv/scj/apps/teachersquare')
REPO=APP/'deploy/source.git'
BRANCH='codex/ab-education-baseline-20261116'
REMOTE='https://github.com/kimjeonggwon12-ux/jesajang-gil.git'
ROUTE=pathlib.Path('/srv/scj/db/teachersquare/production/https/app-route.caddy')
STATIC_POOL=pathlib.Path('/srv/scj/db/teachersquare/production/https/static')
GATEWAY='teachersquare-db-https-production.service'
PORTS={'blue':18002,'green':18003}
UID=1002

def user(args,timeout=60):
 p=subprocess.run(['runuser','-u','app-teachersquare','--','env','XDG_RUNTIME_DIR=/run/user/1002','DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1002/bus','GIT_TERMINAL_PROMPT=0']+args,cwd='/',capture_output=True,timeout=timeout)
 if p.returncode:raise RuntimeError('managed_command_failed:'+args[0])
 return p.stdout.decode().strip()
def command(args,**kw):
 p=subprocess.run(args,cwd='/',capture_output=True,**kw)
 if p.returncode:raise RuntimeError('system_command_failed:'+args[0])
 return p.stdout.decode().strip()
def atomic(path,value,mode=0o600,uid=0):
 path.parent.mkdir(parents=True,exist_ok=True);tmp=path.with_name(path.name+'.new');tmp.write_text(value);tmp.chmod(mode);os.chown(tmp,uid,uid);tmp.replace(path)
def state():return json.loads((ROOT/'state.json').read_text())if(ROOT/'state.json').exists()else{}
def save(v):atomic(ROOT/'state.json',json.dumps(v,ensure_ascii=False,indent=2))
def health(port):
 try:
  with urllib.request.urlopen(f'http://127.0.0.1:{port}/teachers/_scj/health',timeout=6)as r:v=json.load(r)
  return v.get('ok')is True and v.get('preparation')is False and v.get('isolatedReview')is False and v.get('basePath')=='/teachers'
 except Exception:return False
def wait_health(port):
 for i in range(60):
  if health(port):return
  time.sleep(1)
 raise RuntimeError('candidate_health_failed')
def publish_static(image,commit,stage=lambda phase:None):
 if not re.fullmatch(r'[a-f0-9]{64}',image)or not re.fullmatch(r'[a-f0-9]{40}',commit):raise ValueError('invalid_static_source')
 import hashlib
 export=APP/'deploy/static-export';export.mkdir(parents=True,exist_ok=True);os.chown(export,UID,UID);export.chmod(0o700)
 destination=export/commit
 if destination.exists():raise RuntimeError('static_export_exists')
 destination.mkdir(mode=0o700);os.chown(destination,UID,UID)
 name='teachersquare-static-'+commit[:12]
 stage('static-create')
 user(['podman','create','--name',name,'--network=none','--userns=keep-id:uid=1000,gid=1000','--user','1000:1000',image],120)
 try:
  stage('static-copy');user(['podman','cp',name+':/app/next-app/.next/static/.',str(destination)],120)
 finally:user(['podman','rm',name],60)
 stage('static-publish')
 pool=STATIC_POOL
 if pool.is_symlink():raise RuntimeError('static_symlink_rejected')
 pool.mkdir(exist_ok=True,mode=0o700);os.chown(pool,1003,1003)
 count=0
 for source in sorted(destination.rglob('*')):
  if source.is_symlink():raise RuntimeError('static_symlink_rejected')
  relative=source.relative_to(destination);target=pool/relative
  if target.is_symlink():raise RuntimeError('static_symlink_rejected')
  if source.is_dir():target.mkdir(exist_ok=True,mode=0o700);os.chown(target,1003,1003);continue
  if not source.is_file():raise RuntimeError('invalid_static_file')
  data=source.read_bytes()
  if target.exists():
   if hashlib.sha256(target.read_bytes()).digest()!=hashlib.sha256(data).digest():raise RuntimeError('immutable_static_conflict')
  else:
   descriptor=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
   with os.fdopen(descriptor,'wb')as output:output.write(data);os.fchown(output.fileno(),1003,1003)
  count+=1
 atomic(ROOT/('static-'+commit+'.json'),json.dumps({'commit':commit,'files':count,'previousFilesRetained':True}))
 return count

def unit(slot,image,installed=True):
 if slot not in PORTS or not re.fullmatch(r'[a-f0-9]{64}',image):raise ValueError('invalid_release')
 parent=APP/'slots';parent.mkdir(parents=True,exist_ok=True);os.chown(parent,UID,UID);parent.chmod(0o700)
 directory=pathlib.Path(f'/etc/containers/systemd/users/{UID}');directory.mkdir(parents=True,exist_ok=True);directory.chmod(0o755)
 root=APP/'slots'/slot
 for p in [root,root/'cache']:p.mkdir(parents=True,exist_ok=True);os.chown(p,UID,UID);p.chmod(0o700)
 text=f'''[Unit]
Description=TeacherSquare Next.js {slot}
After=network-online.target
[Container]
Image={image}
ContainerName=teachersquare-live-{slot}
Pull=never
PublishPort=127.0.0.1:{PORTS[slot]}:3000
Network=slirp4netns:allow_host_loopback=true,enable_ipv6=false
AddHost=edu.scjthomas.kr:10.0.2.2
UserNS=keep-id:uid=1000,gid=1000
User=1000:1000
Environment=SCJ_RUNTIME_CONFIG=/run/secrets/runtime.json
Exec=node --dns-result-order=ipv4first --no-network-family-autoselection --import ./ops/self-hosting/runtime-preload.mjs ops/self-hosting/server.mjs
Volume={APP}/config/production.runtime.json:/run/secrets/runtime.json:ro
Volume={root}/cache:/app/next-app/.next/cache:rw
ReadOnly=true
Tmpfs=/tmp:rw,noexec,nosuid,size=64m
NoNewPrivileges=true
DropCapability=all
PidsLimit=256
StopTimeout=150
HealthCmd=node --import ./ops/self-hosting/runtime-preload.mjs ops/self-hosting/healthcheck.mjs
HealthInterval=60s
HealthStartPeriod=45s
HealthRetries=3
HealthOnFailure=kill
LogDriver=journald
[Service]
Restart=on-failure
RestartSec=5
TimeoutStartSec=180
TimeoutStopSec=180
MemoryHigh=1536M
MemoryMax=2G
CPUQuota=200%
TasksMax=512
'''+('[Install]\nWantedBy=default.target\n'if installed else '')
 atomic(pathlib.Path(f'/etc/containers/systemd/users/{UID}/teachersquare-live-{slot}.container'),text,0o644)
 user(['systemctl','--user','daemon-reload'])
def gateway_reload():
 # 관리 소켓은 비공개 디렉터리에 있으며 TCP 관리 포트를 열지 않는다.
 env=os.environ.copy()
 for line in pathlib.Path('/srv/scj/db/teachersquare/production/config/gateway.env').read_text().splitlines():
  if line.startswith('DATABASE_GATEWAY_KEY='):env['DATABASE_GATEWAY_KEY']=line.split('=',1)[1].strip().strip('\"').strip("'")
 if not pathlib.Path('/srv/scj/db/teachersquare/production/https/run/admin.sock').exists():
  command(['systemctl','restart',GATEWAY],timeout=120);return
 command(['caddy','reload','--config','/srv/scj/db/teachersquare/production/https/Caddyfile','--adapter','caddyfile','--address','unix//srv/scj/db/teachersquare/production/https/run/admin.sock'],env=env)
def route(slot,commit):
 if slot not in PORTS or not re.fullmatch(r'[a-f0-9]{40}',commit):raise ValueError('invalid_route')
 value=''.join(f'handle {path} {{\n skip_log\n header X-SCJ-Release {commit}\n reverse_proxy 127.0.0.1:{PORTS[slot]}\n}}\n'for path in ['/teachers/*','/teachers'])
 atomic(ROUTE,value,0o600,1003);gateway_reload()
def prepare_source(sha):
 if not re.fullmatch(r'[a-f0-9]{40}',sha):raise ValueError('invalid_commit')
 out=APP/'releases'/sha
 if out.exists():raise RuntimeError('release_directory_exists')
 out.mkdir(mode=0o700);os.chown(out,UID,UID)
 archive=ROOT/(sha+'.tar')
 with archive.open('wb')as f:
  p=subprocess.run(['runuser','-u','app-teachersquare','--','git','--git-dir',str(REPO),'archive',sha],stdout=f,cwd='/');assert p.returncode==0
 with tarfile.open(archive)as t:
  for m in t.getmembers():
   if m.issym()or m.islnk()or pathlib.PurePosixPath(m.name).is_absolute()or '..'in pathlib.PurePosixPath(m.name).parts:raise RuntimeError('unsafe_archive')
  t.extractall(out,filter='data')
 tracked=user(['git','--git-dir',str(REPO),'ls-tree','-r','--name-only',sha]).splitlines()
 (out/'self-hosting-source.json').write_text(json.dumps({'branch':BRANCH,'commit':sha,'files':tracked}))
 manifest=json.loads((out/'tools/operating-static-assets.json').read_text())
 import hashlib
 for item in manifest['files']:
  rel=pathlib.PurePosixPath(item['path'])
  if rel.is_absolute()or '..'in rel.parts:raise RuntimeError('unsafe_asset')
  src=APP/'deploy/assets-cache'/item['path'];b=src.read_bytes()
  if len(b)!=item['bytes']or hashlib.sha256(b).hexdigest()!=item['sha256']:raise RuntimeError('asset_mismatch')
  dst=out/item['path'];dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(b)
 for p in [out,*out.rglob('*')]:os.chown(p,UID,UID)
 archive.unlink();return out

def deploy(sha,approve=False):
 with Observation(ROOT,sha,bool(state().get('port')))as observation:return deploy_observed(sha,approve,observation)

def deploy_observed(sha,approve,observation):
 old=state();changes=[]
 if old.get('commit'):
  user(['git','--git-dir',str(REPO),'merge-base','--is-ancestor',old['commit'],sha])
  changes=user(['git','--git-dir',str(REPO),'diff','--name-only',old['commit'],sha]).splitlines()
  if not changes:old['commit']=sha;save(old);return {'status':'same_tree','commit':sha}
  if not approve and any(p.startswith(('ops/self-hosting/','supabase/migrations/','.github/'))or p=='vercel.json'for p in changes):raise RuntimeError('infrastructure_review_required')
 elif not approve:raise RuntimeError('bootstrap_approval_required')
 preflight();observation.stage('source')
 folder=prepare_source(sha);observation.stage('build');tag='localhost/teachersquare:git-'+sha;build='teachersquare-build-'+sha[:12]
 user(['systemd-run','--user','--unit='+build,'--property=MemoryHigh=4G','--property=MemoryMax=6G','--property=CPUQuota=200%','--property=CPUWeight=10','--property=IOWeight=10','--property=IOSchedulingClass=idle','--property=Nice=10','--property=RuntimeMaxSec=900','--working-directory='+str(folder),'podman','build','--volume='+str(REPO)+':/run/scj/source.git:ro','--layers','--memory=6g','--build-arg','APP_BASE_PATH=/teachers','-f','ops/self-hosting/Containerfile','-t',tag,'.'])
 for i in range(900):
  status=user(['systemctl','--user','show',build,'-p','ActiveState','-p','ExecMainStatus']);
  if 'ActiveState=active'not in status and 'ActiveState=activating'not in status:break
  time.sleep(1)
 else:raise RuntimeError('build_timeout')
 if 'ExecMainStatus=0'not in status:raise RuntimeError('build_failed')
 image=user(['podman','image','inspect',tag,'--format','{{.Id}}']);publish_static(image,sha,observation.stage);observation.stage('candidate-start');slot='green'if old.get('slot')=='blue'else'blue';unit(slot,image)
 service=f'teachersquare-live-{slot}.service';user(['systemctl','--user','restart',service],180);observation.stage('candidate-health');wait_health(PORTS[slot]);previous=ROUTE.read_text()if ROUTE.exists()else None
 try:
  observation.stage('promote');route(slot,sha)
  for i in range(30):
   if health(PORTS[slot]):
    try:
     with urllib.request.urlopen('https://edu.scjthomas.kr/teachers/_scj/health',timeout=6)as r:
      if r.headers.get('X-SCJ-Release')==sha and json.load(r).get('ok')is True:break
    except Exception:pass
   time.sleep(1)
  else:raise RuntimeError('public_health_failed')
 except Exception:
  if previous is not None:atomic(ROUTE,previous,0o600,1003);gateway_reload()
  user(['systemctl','--user','stop',service],180);raise
 next_state={'commit':sha,'runtimeCommit':sha,'tree':user(['git','--git-dir',str(REPO),'rev-parse',sha+'^{tree}']),'slot':slot,'image':image,'port':PORTS[slot],'previous':old,'deployedAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())};save(next_state)
 observation.stage('retire')
 if old.get('slot'):
  user(['systemctl','--user','stop',f'teachersquare-live-{old["slot"]}.service'],180);unit(old['slot'],old['image'],False)
 observation.stage('complete')
 return {'status':'deployed','commit':sha,'slot':slot,'image':image}
def rollback():
 current=state();previous=current.get('previous');
 if not previous or not previous.get('slot'):raise RuntimeError('no_previous_release')
 unit(previous['slot'],previous['image']);user(['systemctl','--user','start',f'teachersquare-live-{previous["slot"]}.service'],180);wait_health(previous['port']);route(previous['slot'],previous['runtimeCommit']);save(previous);user(['systemctl','--user','stop',f'teachersquare-live-{current["slot"]}.service'],180);unit(current['slot'],current['image'],False)
 return {'status':'rolled_back','commit':previous['commit']}

def main():
 parser=argparse.ArgumentParser();parser.add_argument('action',choices=['watch','deploy','rollback','status']);parser.add_argument('commit',nargs='?');parser.add_argument('--approve-infra',action='store_true');args=parser.parse_args()
 if os.getuid()!=0:raise RuntimeError('operator_required')
 ROOT.mkdir(parents=True,exist_ok=True,mode=0o700);lock=(ROOT/'release.lock').open('a');fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
 if args.action=='status':print(json.dumps(state(),ensure_ascii=False));return
 try:
  if args.action=='rollback':result=rollback()
  else:
   user(['git','--git-dir',str(REPO),'fetch','--no-tags','origin','refs/heads/'+BRANCH+':refs/remotes/origin/approved'],120)
   head=user(['git','--git-dir',str(REPO),'rev-parse','refs/remotes/origin/approved'])
   sha=args.commit if args.action=='deploy'else head
   if not sha or not re.fullmatch(r'[a-f0-9]{40}',sha):raise RuntimeError('invalid_commit')
   if args.action=='watch'and sha==state().get('commit'):return
   if args.action=='deploy'and sha!=head:raise RuntimeError('approved_branch_head_required')
   result=deploy(sha,args.approve_infra)
  atomic(ROOT/'last-result.json',json.dumps({**result,'at':time.time()}));print(json.dumps(result))
 except Exception as error:
  atomic(ROOT/'last-result.json',json.dumps({'status':'failed','reason':str(error)if isinstance(error,RuntimeError)else type(error).__name__,'at':time.time(),'active':state().get('commit')}));raise
if __name__=='__main__':os.umask(0o077);main()
