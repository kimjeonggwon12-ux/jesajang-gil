# 복음방·상담 교재(courses.json)에 나온 장절 → bible/key-verses.json + 검토용 중요성구_목록.csv
import json,re,sys,csv,collections
sys.stdout.reconfigure(encoding='utf-8')
B=json.load(open('제미나이/bible/krv.json',encoding='utf-8'))
T=[x for x in json.load(open('courses.json',encoding='utf-8')) if x['category'] in('복음방','상담')]
name={}
for i,b in enumerate(B): name[b['n']]=name[b['a']]=i
name.update({'미가서':32,'요한1서':61,'요한2서':62,'요한3서':63,'계시록':65,'아가서':21,'잠언서':19})
full=sorted((k for k in name if len(k)>=3),key=len,reverse=True); ab=sorted((k for k in name if len(k)<3),key=len,reverse=True)
BK=rf"(?P<bk>{'|'.join(full)}|(?<![가-힣])(?:{'|'.join(ab)}))"
HEAD=re.compile(BK+r"\s*(?=\d+\s*(?:[:：]\s*\d|[장편]\s*\d+\s*(?:[~∼～-]\s*\d+\s*)?절))")
REF=re.compile(r"(\d+)\s*(?:[:：]\s*|[장편]\s*)(\d+)")
END=re.compile(r"\s*(?:절\s*)?[~∼～\-–]\s*(?:(\d+)\s*[:：]\s*)?(\d+)(?!\s*[장편:：\d])")
MORE=re.compile(r"\s*절?\s*(?:[,·;]|[과와]\s)\s*(\d+)(?!\s*[:：장편\d]|\s*(?:가지|년|개|번|강|과\s|천|세|명|지파))")
NEXTCH=re.compile(r"\s*절?\s*[,·;]\s*(?=\d+\s*[:：]\s*\d)")
hits=collections.defaultdict(list); bad=[]; left=[]; big=[]
def add(b,c1,v1,c2,v2,src,ctx):
    for c in range(c1,c2+1):
        if not 1<=c<=len(B[b]['c']): bad.append((src,ctx)); return
        n=len(B[b]['c'][c-1]); s=v1 if c==c1 else 1; e=v2 if c==c2 else n
        if not(1<=s<=e<=n): bad.append((src,B[b]['a'],c,s,e,n,ctx)); return
    k=0
    for c in range(c1,c2+1):
        n=len(B[b]['c'][c-1])
        for v in range(v1 if c==c1 else 1,(v2 if c==c2 else n)+1): hits[b,c,v].append(src); k+=1
    if k>10: big.append((src,f"{B[b]['a']} {c1}:{v1}~{c2}:{v2}",k))
for x in T:
    t=x['content'].replace('​','').replace('﻿','')
    t=re.sub(r'(?m)^\s*Α.*Ω\s*$','',t); t=re.sub(r'\s+',' ',t)
    src=('상담' if x['category']=='상담' else '강의대사' if x['course_id'][:2]=='G1' else '교재')+' '+re.match(r'(?:제)?(\d+)',x['unit_name'])[1]
    used=[]; pos=0
    while (h:=HEAD.search(t,pos)):
        b=name[h['bk']]; p=h.end()
        while (m:=REF.match(t,p)):
            c,v=int(m[1]),int(m[2]); p=m.end(); ctx=t[max(0,h.start()-5):p+14]
            while True:
                e=END.match(t,p); c2,v2=c,v
                if e: c2=int(e[1]) if e[1] else c; v2=int(e[2]); p=e.end()
                add(b,c,v,c2,v2,src,ctx); c=c2
                n=MORE.match(t,p)
                if not n or int(n[1])<=v2 or int(n[1])>len(B[b]['c'][c-1]): break
                v=int(n[1]); p=n.end()
            q=NEXTCH.match(t,p)
            if not q: break
            p=q.end()
        used.append((h.start(),p)); pos=max(p,h.end())
    for m in re.finditer(r'\d+\s*[:：]\s*\d+|\d+\s*장\s*\d+\s*절',t):
        if not any(a<=m.start()<e for a,e in used): left.append((src,t[max(0,m.start()-18):m.end()+8]))
if __name__=='__main__':
    print('절 수',len(hits),'| 장절 없음',len(bad),'| 못 읽음',len(left),'| 10절 넘는 범위',len(big))
    for z in bad: print(' 없음',z)
    for z in left: print(' 못읽음',z)
    for z in big: print(' 긴범위',z)
    out={}
    for b,c,v in sorted(hits): out.setdefault(f'{b+1}/{c}',[]).append(v)
    d=json.dumps(out,separators=(',',':')); open('제미나이/bible/key-verses.json','w').write(d); print('json',len(d),'장',len(out))
    with open('중요성구_목록.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f); w.writerow(['성구','본문','나온 횟수','나온 곳'])
        for b,c,v in sorted(hits): s=hits[b,c,v]; w.writerow([f"{B[b]['a']} {c}:{v}",B[b]['c'][c-1][v-1],len(s),', '.join(dict.fromkeys(s))])
    print('많이 나온 성구',[(B[b]['a']+f' {c}:{v}',len(s)) for (b,c,v),s in sorted(hits.items(),key=lambda z:-len(z[1]))[:15]])
    print('책별',[(B[b]['a'],n) for b,n in collections.Counter(k[0] for k in hits).most_common(12)], '최다 장',collections.Counter(k[:2] for k in hits).most_common(5))
    print('출처별',collections.Counter(s.split()[0] for v in hits.values() for s in set(z.split()[0] for z in v)))
