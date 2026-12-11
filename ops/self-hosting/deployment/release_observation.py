"""배포 자원 사전 검사와 개인정보 없는 단계/상태 조회 증적. 업무 요청을 재전송하지 않는다."""
import json,pathlib,re,threading,time,urllib.request,urllib.error
GIB=1024**3
GROUP=pathlib.Path('/sys/fs/cgroup/user.slice/user-1002.slice')
POLICY=pathlib.Path(__file__).with_name('resource-budget.json')

def key_values(text):
 out={}
 for line in text.splitlines():
  k,_,v=line.partition(' ')
  try:out[k]=int(v)
  except ValueError:pass
 return out

def read_number(path):
 try:
  s=path.read_text().strip();return None if s=='max' else int(s)
 except (OSError,ValueError):return None

def snapshot(group=GROUP,meminfo=pathlib.Path('/proc/meminfo')):
 out={k:read_number(group/k.replace('_','.')) for k in ['memory_current','memory_peak','memory_high','memory_max']}
 for file,name in [('memory.events','memoryEvents'),('cpu.stat','cpuStat')]:
  try:out[name]=key_values((group/file).read_text())
  except OSError:out[name]={}
 for file,name in [('memory.pressure','memoryPressure'),('io.pressure','ioPressure')]:
  try:out[name]={line.split()[0]:int(line.rsplit('total=',1)[1])for line in (group/file).read_text().splitlines()}
  except (OSError,ValueError,IndexError):out[name]={}
 try:
  m=key_values(meminfo.read_text().replace(' kB',''));out['hostTotalBytes']=m.get('MemTotal:',0)*1024;out['hostAvailableBytes']=m.get('MemAvailable:',0)*1024
 except OSError:out.update(hostTotalBytes=0,hostAvailableBytes=0)
 # 상위 한도만 늘리고 하위 공유 slice의 더 작은 제한을 놓치지 않는다.
 limits=[]
 for p in [group,group/'user@1002.service',group/'user@1002.service/app.slice']:
  for kind in ['memory.high','memory.max']:
   n=read_number(p/kind)
   if n is not None:limits.append(n)
 out['effectiveParentBytes']=min(limits)if limits else None
 return out

def check_budget(resources,policy):
 required=(policy['buildMaxGiB']+policy['slotMaxGiB']*policy['slots']+policy['headroomGiB'])*GIB
 high=resources.get('effectiveParentBytes');total=resources.get('hostTotalBytes',0)
 if high is None or high<required or not total or policy['parentMaxGiB']*GIB>total//2 or resources.get('hostAvailableBytes',0)<(policy['buildMaxGiB']+policy['headroomGiB'])*GIB:
  raise RuntimeError('deployment_resource_budget_review_required')
 return {'requiredBytes':required,'effectiveParentBytes':high,'hostAvailableBytes':resources['hostAvailableBytes']}

def preflight():return check_budget(snapshot(),json.loads(POLICY.read_text()))

class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None

def probe(url):
 started=time.monotonic();out={}
 try:
  req=urllib.request.Request(url,headers={'Cache-Control':'no-store'})
  with urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect).open(req,timeout=5)as r:
   data=json.loads(r.read(4097))
   if not isinstance(data,dict):raise ValueError('invalid response')
   release=r.headers.get('X-SCJ-Release');out={'status':r.status,'ok':data.get('ok')is True,'release':release if release and re.fullmatch('[a-f0-9]{40}',release) else None}
 except urllib.error.HTTPError as error:out={'status':error.code,'ok':False,'error':'http_status'}
 except OSError as error:
  # 연결 예외 본문에는 URL 등이 들어갈 수 있으므로 종류만 저장한다.
  reason=getattr(error,'reason',error);out={'ok':False,'error':'timeout'if isinstance(reason,TimeoutError) else type(error).__name__}
 except (ValueError,TypeError):out={'ok':False,'error':'invalid_response'}
 out['ms']=round((time.monotonic()-started)*1000);return out

class Observation:
 def __init__(self,root,commit,active=False):
  self.path=root/('observation-'+commit+'.json');self.lock=threading.RLock();self.stop=threading.Event();self.active=active
  self.data={'commit':commit,'startedAt':time.time(),'phase':'preflight','phases':[],'probes':[],'resourcesBefore':snapshot()};self.thread=None
 def save(self):
  with self.lock:
   tmp=self.path.with_suffix('.new');tmp.write_text(json.dumps(self.data));tmp.chmod(0o600);tmp.replace(self.path)
 def stage(self,name):
  with self.lock:self.data['phase']=name;self.data['phases'].append({'phase':name,'at':time.time(),'resources':snapshot()});self.save()
 def watch(self):
  while not self.stop.is_set():
   sample=probe('https://edu.scjthomas.kr/teachers/_scj/health')
   with self.lock:self.data['probes'].append({'at':time.time(),'phase':self.data['phase'],**sample});self.save()
   self.stop.wait(3)
 def __enter__(self):
  self.save()
  if self.active:self.thread=threading.Thread(target=self.watch,daemon=True);self.thread.start()
  return self
 def __exit__(self,kind,value,trace):
  self.stop.set()
  if self.thread:self.thread.join(timeout=6)
  with self.lock:self.data.update(finishedAt=time.time(),status='failed'if kind else 'completed',resourcesAfter=snapshot());self.save()
