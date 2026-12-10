#!/usr/bin/env python3
"""짧게 유효한 서명으로 허용한 파일 하나만 복호화해 내려준다. DB/임의 경로/목록 조회는 없다."""
import base64,hashlib,hmac,json,os,re,socketserver,time,urllib.parse,urllib.request
from pathlib import Path
from http.server import BaseHTTPRequestHandler
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag

CONFIG=json.loads((Path(os.environ['CREDENTIALS_DIRECTORY'])/'config').read_text())
assert CONFIG['bucket']=='teacher-square-server-backups' and CONFIG['prefix']=='teachersquare/production/app-encrypted/'
assert re.fullmatch(r'https://[a-f0-9]{32}\.r2\.cloudflarestorage\.com',CONFIG['endpoint'])
assert re.fullmatch(r'[a-f0-9]{64}',CONFIG['encryptionKey']) and re.fullmatch(r'[a-f0-9]{64}',CONFIG['downloadSecret'])
NAME=re.compile(r'backup-\d{8}-\d{6}(?:-(?:\d{3}-)?[a-f0-9-]{36})?\.json\.gz')
def unbase(s):return base64.urlsafe_b64decode(s+'='*((-len(s))%4))
def get_object(name):
 import datetime
 now=datetime.datetime.now(datetime.timezone.utc);date,day=now.strftime('%Y%m%dT%H%M%SZ'),now.strftime('%Y%m%d')
 host=urllib.parse.urlsplit(CONFIG['endpoint']).netloc;path='/'+CONFIG['bucket']+'/'+CONFIG['prefix']+name
 digest=hashlib.sha256(b'').hexdigest();headers={'host':host,'x-amz-content-sha256':digest,'x-amz-date':date};names=';'.join(sorted(headers))
 canonical='\n'.join(['GET',path,'',''.join(k+':'+headers[k]+'\n' for k in sorted(headers)),names,digest]);scope=day+'/auto/s3/aws4_request';string='AWS4-HMAC-SHA256\n'+date+'\n'+scope+'\n'+hashlib.sha256(canonical.encode()).hexdigest()
 sign=lambda k,v:hmac.new(k,v.encode(),hashlib.sha256).digest();key=sign(sign(sign(sign(('AWS4'+CONFIG['secretAccessKey']).encode(),day),'auto'),'s3'),'aws4_request')
 headers['authorization']='AWS4-HMAC-SHA256 Credential='+CONFIG['accessKeyId']+'/'+scope+', SignedHeaders='+names+', Signature='+hmac.new(key,string.encode(),hashlib.sha256).hexdigest()
 class NoRedirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,*args,**kwargs):return None
 with urllib.request.build_opener(NoRedirect).open(urllib.request.Request(CONFIG['endpoint']+path,headers=headers),timeout=30) as r:
  data=r.read(64*1024*1024+34)
 if len(data)>64*1024*1024+33 or data[:5]!=b'TSBK1':raise ValueError('invalid encrypted backup')
 return AESGCM(bytes.fromhex(CONFIG['encryptionKey'])).decrypt(data[5:17],data[33:]+data[17:33],None)
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  try:
   u=urllib.parse.urlsplit(self.path)
   if u.path!='/teachers/_backup/download':raise ValueError('path')
   token=urllib.parse.parse_qs(u.query,strict_parsing=True)['token'];assert len(token)==1 and len(token[0])<1500
   payload,signature=token[0].split('.');expected=hmac.new(CONFIG['downloadSecret'].encode(),payload.encode(),hashlib.sha256).digest()
   if not hmac.compare_digest(expected,unbase(signature)):raise ValueError('signature')
   p=json.loads(unbase(payload));now=int(time.time())
   if set(p)!={'name','exp'} or not NAME.fullmatch(p['name']) or type(p['exp']) is not int or not now<p['exp']<=now+630:raise ValueError('expired')
  except Exception:
   self.send_error(401,'Download authorization required');return
  try:data=get_object(p['name'])
  except Exception:
   self.send_error(503,'Backup could not be verified');return
  self.send_response(200);self.send_header('Content-Type','application/gzip');self.send_header('Content-Length',str(len(data)));self.send_header('Content-Disposition','attachment; filename="'+p['name']+'"');self.send_header('Cache-Control','private, no-store');self.send_header('Referrer-Policy','no-referrer');self.send_header('X-Content-Type-Options','nosniff');self.end_headers()
  try:self.wfile.write(data)
  except (BrokenPipeError,ConnectionResetError):pass
class Server(socketserver.ThreadingMixIn,socketserver.UnixStreamServer):daemon_threads=True
if __name__=='__main__':
 os.umask(0o007);socket=Path('/run/teachersquare-backup-download/http.sock')
 if socket.exists():socket.unlink()
 with Server(str(socket),Handler) as server:
  socket.chmod(0o660);server.serve_forever()
