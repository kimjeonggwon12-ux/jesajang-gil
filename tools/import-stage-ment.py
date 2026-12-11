#!/usr/bin/env python3
"""PDF 원문을 비공개 읽기 자료로 변환한다. 출력 원문/스티커를 Git/public에 넣지 않는다."""
import argparse,base64,collections,gzip,hashlib,json,pathlib,re,statistics,zipfile
import pdfplumber

STEPS=['열기','핵심','근거','결단']
TITLES=['소망','말씀의 절대성','입막음','이단시비 해결','환경 문제 해결','자기 보기','분별','난해질문상담']
MANUAL={3:('preface','책 머리말'),4:('how-to','이 책 보는 방법'),5:('practice','새김을 위한 읽기 가이드'),6:('precautions','활용 시 유의 사항')}

def digest(data):return hashlib.sha256(data).hexdigest()
def append_run(runs,text,bold=False,mark=False):
 if not text:return
 if runs and runs[-1].get('bold',False)==bold and runs[-1].get('mark',False)==mark:runs[-1]['text']+=text
 else:runs.append({'text':text,**({'bold':True}if bold else{}),**({'mark':True}if mark else{})})
def plain(runs):return ''.join(x['text']for x in runs)
def cut(runs,start,end=None):
 end=len(plain(runs))if end is None else end;out=[];offset=0
 for run in runs:
  part=run['text'][max(0,start-offset):max(0,end-offset)]
  append_run(out,part,run.get('bold',False),run.get('mark',False));offset+=len(run['text'])
 return out
def rich_line(line,page):
 glyphs=[c for c in line['chars']if not c['text'].isspace()];cursor=0;runs=[]
 yellow=[r for r in page.rects if r.get('fill')and len(r.get('non_stroking_color')or())==3 and r['non_stroking_color'][0]>.9 and r['non_stroking_color'][1]>.7 and r['non_stroking_color'][2]<.55]
 for character in line['text']:
  if character.isspace():append_run(runs,character);continue
  c=glyphs[cursor]if cursor<len(glyphs)else{};cursor+=1
  midx=(c.get('x0',0)+c.get('x1',0))/2;midy=(c.get('top',0)+c.get('bottom',0))/2
  append_run(runs,character,'Bold'in c.get('fontname',''),any(r['x0']-.5<=midx<=r['x1']+.5 and r['top']-.5<=midy<=r['bottom']+.5 for r in yellow))
 tail=glyphs[-1]if glyphs else None
 # 원래 공백이 있는 줄끝은 공백, 낱말 중간에서 꺾인 줄끝은 붙여 쓴다.
 spaced=bool(tail and any(c['text'].isspace()and abs(c['top']-tail['top'])<2.5 and tail['x1']-.3<=c['x0']<=tail['x1']+12 for c in page.chars))
 return {'text':line['text'],'runs':runs,'top':line['top'],'bottom':line['bottom'],'x0':line['x0'],
  'size':statistics.median(c['size']for c in glyphs)if glyphs else 0,'spaceAfter':spaced}
def push(lines,line,runs=None):lines.append({**line,'runs':line['runs']if runs is None else runs})
def paragraphs(lines,manual=False):
 out=[];current=[];prev=None
 for line in lines:
  hard=prev and line['page']==prev['page']and line['top']-prev['bottom']>12
  if manual and 32.5<=line['x0']<=35.5:hard=True
  if manual and (re.match(r'^(?:\(\d+\)|\d+[.)]?\s|[•▪]\s)',line['text'])or re.match(r'^(?:무신앙|신앙인|성경적 교훈|말씀|예화|멘트|문답|상황극|열기|핵심|근거|결단)\s',line['text'])):hard=True
  if hard and current:out.append(current);current=[]
  if current:append_run(current,' 'if prev['spaceAfter']else'')
  for run in line['runs']:append_run(current,run['text'],run.get('bold',False),run.get('mark',False))
  prev=line
 if current:out.append(current)
 return out

def convert(pdf_path,stickers_path):
 source=pdf_path.read_bytes();chapters=[{'id':str(i+1),'title':t,'sourceTitle':'','goal':'','sections':[]}for i,t in enumerate(TITLES)]
 manual={key:{'id':key,'title':title,'paragraphs':[],'sourcePages':[page]}for page,(key,title)in MANUAL.items()}
 manual['epilogue']={'id':'epilogue','title':'마무리 글','paragraphs':[],'sourcePages':[]}
 all_entries=[];current=None;section=None;step=None;metadata=[];chapter_intro=None;manual_lines=collections.defaultdict(list);orphans=[]
 def finish():
  nonlocal current,metadata,step
  if current is None:return
  meta=' '.join(plain(p)for p in paragraphs(metadata));meta=re.sub(r'\s+',' ',meta).strip()
  match=re.match(r'^(.*?)\s*\[(무신앙|신앙인|성경적\s*교훈)\]\s*(멘트|말씀|예화|상황극|문답)\s*(?:·\s*)?(.*)$',meta)
  if not match:raise ValueError('제목/유형 확인: '+current['id'])
  current.update(title=match[1].strip(),audience=re.sub(r'\s+',' ',match[2]).strip(),kind=match[3],context=match[4].strip())
  current['stages']=[{'key':key,'paragraphs':paragraphs(current.pop('_'+key))}for key in STEPS]
  if not all(v['paragraphs']and any(plain(p).strip()for p in v['paragraphs'])for v in current['stages']):raise ValueError('4단계 누락: '+current['id'])
  all_entries.append(current);section['entries'].append(current);current=None;metadata=[];step=None
 with pdfplumber.open(pdf_path)as pdf:
  for page_no,page in enumerate(pdf.pages,1):
   lines=[{**rich_line(line,page),'page':page_no}for line in page.extract_text_lines(return_chars=True)if line['top']>=35 and line['bottom']<790]
   if page_no in MANUAL:
    key=MANUAL[page_no][0]
    if key=='practice':
     labels=[w for w in page.extract_words()if w['text']in STEPS and w['x0']<100 and 180<w['top']<270]
     if [w['text']for w in labels]!=STEPS:raise ValueError('읽기 가이드 표 확인')
     manual[key]['intro']=paragraphs([l for l in lines[1:]if l['top']<160],True);rows=[]
     for i,label in enumerate(labels):
      start=180 if i==0 else(labels[i-1]['bottom']+label['top'])/2
      end=266 if i==3 else(label['bottom']+labels[i+1]['top'])/2
      purpose_page=page.crop((105,start,299,end));purpose_lines=[{**rich_line(l,purpose_page),'page':page_no}for l in purpose_page.extract_text_lines(return_chars=True)]
      rows.append({'key':label['text'],'purpose':paragraphs(purpose_lines),'question':page.crop((300,start,550,end)).extract_text()or''})
     manual[key]['guide']=rows;manual_lines[key].extend(l for l in lines if l['top']>270)
    else:manual_lines[key].extend(lines[1:])
    continue
   if page_no<9:continue
   for line in lines:
    text=line['text'].strip()
    if re.match(r'^CH\s*AP\s*TER\s*\d+',text,re.I):
     finish();section=None;chapter_intro=int(re.sub(r'\D','',text));continue
    if page_no>=204:
     finish()
     if page_no not in manual['epilogue']['sourcePages']:manual['epilogue']['sourcePages'].append(page_no)
     if text!='에필로그':manual_lines['epilogue'].append(line)
     continue
    sub=re.match(r'^([1-8])-([1-9]\d?)\s+(.+)$',text)
    if sub:
     finish();chapter=chapters[int(sub[1])-1];sid=sub[1]+'-'+sub[2]
     if any(x['id']==sid for x in chapter['sections']):raise ValueError('소분류 중복 '+sid)
     section={'id':sid,'title':sub[3].strip(),'sourcePage':page_no,'entries':[]};chapter['sections'].append(section);chapter_intro=None;continue
    item=re.match(r'^([1-8]-\d{3})\s+(.+)$',text)
    if item:
     finish()
     if not section or not item[1].startswith(section['id'].split('-')[0]+'-'):raise ValueError('소분류 없는 글: '+item[1])
     current={'id':item[1],'chapter':item[1][0],'section':section['id'],'sourcePages':[page_no],'references':[],**{'_'+key:[]for key in STEPS}}
     metadata=[{**line,'runs':cut(line['runs'],item.start(2))}];step=None;continue
    if current:
     if page_no not in current['sourcePages']:current['sourcePages'].append(page_no)
     stage=re.match(r'^(열기|핵심|근거|결단)(?:\s+|$)(.*)$',text)
     if stage:
      step=stage[1];start=stage.start(2)
      if step=='열기'and stage[2].startswith('★'):start+=1
      while start<len(text)and text[start].isspace():start+=1
      push(current['_'+step],line,cut(line['runs'],start));continue
     if step and line['size']<9.8 and re.match(r'^[가-힣0-9]{1,5}\s*\d+:\d+',text):current['references'].append(text);continue
     if step:push(current['_'+step],line)
     else:metadata.append(line)
    elif chapter_intro:
     chapter=chapters[chapter_intro-1]
     if not chapter['sourceTitle']and line['size']>20:chapter['sourceTitle']=text
     elif text!='학습 목표'and not re.match(r'^\d{2}\s',text)and line['size']<14:
      chapter['goal']+=(' 'if chapter['goal']else'')+text
    elif text:orphans.append({'page':page_no,'text':text})
   if page_no%25==0:print(json.dumps({'readPages':page_no,'entries':len(all_entries)}),flush=True)
  finish();page_count=len(pdf.pages)
 for mid,lines in manual_lines.items():manual[mid]['paragraphs']=paragraphs(lines,True)
 counts=collections.Counter(x['kind']for x in all_entries);ids=[x['id']for x in all_entries]
 if len(ids)!=689 or len(set(ids))!=689:raise ValueError('원문 항목 수 확인: '+str(len(ids)))
 if [len(c['sections'])for c in chapters]!=[6,7,7,8,8,7,7,8]:raise ValueError('원문 소분류 수 확인')
 for chapter in chapters:
  article_ids=[x['id']for s in chapter['sections']for x in s['entries']]
  if article_ids!=[chapter['id']+'-'+str(i).zfill(3)for i in range(1,len(article_ids)+1)]:raise ValueError('번호 연속성 확인')
 art={}
 with zipfile.ZipFile(stickers_path)as z:
  for key,name in [('book','26. 계시된 책.png'),('lamp','20. 등불.png')]:
   found=[n for n in z.namelist()if n.endswith('/'+name)]
   if len(found)!=1:raise ValueError('스티커 선택 확인')
   data=z.read(found[0])
   if not data.startswith(b'\x89PNG\r\n\x1a\n')or len(data)>128000:raise ValueError('스티커 형식 확인')
   art[key]='data:image/png;base64,'+base64.b64encode(data).decode()
 book={'schema':1,'source':{'sha256':digest(source),'pages':page_count,'title':'복음방 단계 향상','publisher':'도마지파 교육부'},
  'chapters':chapters,'manual':list(manual.values()),'art':art,'stats':{'entries':len(ids),'sections':sum(len(c['sections'])for c in chapters),'kinds':dict(counts)}}
 return book,{'pages':page_count,'entries':len(ids),'sections':book['stats']['sections'],'kinds':dict(counts),'orphanLines':orphans}

def main():
 parser=argparse.ArgumentParser();parser.add_argument('pdf',type=pathlib.Path);parser.add_argument('stickers',type=pathlib.Path);parser.add_argument('output',type=pathlib.Path);args=parser.parse_args()
 output=args.output.resolve();repo=pathlib.Path(__file__).resolve().parents[1]
 if output==repo or repo in output.parents:raise ValueError('원문 출력은 Git 저장소 밖의 비공개 폴더를 사용하세요.')
 output.mkdir(parents=True,exist_ok=True,mode=0o700);output.chmod(0o700)
 book,audit=convert(args.pdf,args.stickers);data=json.dumps(book,ensure_ascii=False,separators=(',',':')).encode();packed=gzip.compress(data,mtime=0)
 sha=digest(packed);name='stage-ment-'+sha[:16]+'.json.gz'
 for filename,value in [(name,packed),('book.private.json',data),('audit.private.json',json.dumps(audit,ensure_ascii=False,indent=2).encode())]:
  path=output/filename;path.write_bytes(value);path.chmod(0o600)
 manifest={'schema':1,'objectKey':'learning/stage-ment/'+name,'sha256':sha,'bytes':len(packed),'unpackedBytes':len(data),'sourceSha256':book['source']['sha256'],'entries':book['stats']['entries']}
 (output/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');(output/'manifest.json').chmod(0o600)
 print(json.dumps({**manifest,'audit':{k:v for k,v in audit.items()if k!='orphanLines'},'orphanCount':len(audit['orphanLines'])},ensure_ascii=False),flush=True)
if __name__=='__main__':main()
