# 성경 프로그램(KRV.dat)의 verse 표만 → bible/krv.json. 소제목·각주·NIV는 저작권 때문에 쓰지 않음
import sqlite3,json,gzip,sys,re,glob
sys.stdout.reconfigure(encoding='utf-8')
c=sqlite3.connect('file:C:/Program Files/LifeTree/Bible/KRV.dat?mode=ro&immutable=1',uri=True)
books=[{'n':n,'a':a,'c':[]} for _,n,a in c.execute('select id,name,abbreviation from book order by id')]
books[56]['a']='몬'   # 원본은 빌레몬서도 '빌'(빌립보서와 겹침)
odd=[]; merged=[]
for b,ch,s,e,t in c.execute('select book_id,chapter,num_start,num_end,content from verse order by 1,2,3'):
    C=books[b-1]['c']
    while len(C)<ch: C.append([])
    V=C[ch-1]
    if len(V)!=s-1: odd.append((books[b-1]['a'],ch,s,len(V)))
    while len(V)<s-1: V.append('')
    t=t.strip()
    V.append(t)
    if e>s: merged.append((books[b-1]['a'],ch,s,e)); V+=['']*(e-s)   # 빈 글 = 앞 절과 합쳐진 절
    if re.search(r'[^가-힣0-9 ,.?!()\'"‘’“”:;\-~·\[\]]',t): odd.append((books[b-1]['a'],ch,s,t[:60]))
assert len(books)==66 and sum(len(b['c']) for b in books)==1189
d=json.dumps(books,ensure_ascii=False,separators=(',',':')).encode()
open('제미나이/bible/krv.json','wb').write(d)
print('절',sum(len(v) for b in books for v in b['c']),'bytes',len(d),'gzip',len(gzip.compress(d)))
print('합친 절',len(merged),merged); print('특이',len(odd),odd[:25])
P={'요15:5':(42,15,5),'창1:1':(0,1,1),'계22:21':(65,22,21),'시119:176':(18,119,176)}
for k,(b,ch,v) in P.items(): print(k,books[b]['c'][ch-1][v-1])
# 다른 개역한글 본문과 대조
idx=0
for f in glob.glob('../**/bible.json',recursive=True):
    j=json.load(open(f,encoding='utf-8')); same=diff=0; ex=[]
    for k,vs in j.items():
        if not re.fullmatch(r'\d+:\d+',k): continue
        b,ch=map(int,k.split(':')); V=books[b-1]['c'][ch-1]
        for i,t in enumerate(vs):
            t=t if isinstance(t,str) else str(t); n=lambda x:re.sub(r'[^가-힣]','',x)
            if i<len(V) and n(V[i])==n(t): same+=1
            else: diff+=1; ex.append((k,i+1,V[i] if i<len(V) else None,t))
    print(f,'같음',same,'다름',diff); [print('   ',e) for e in ex[:8]]
