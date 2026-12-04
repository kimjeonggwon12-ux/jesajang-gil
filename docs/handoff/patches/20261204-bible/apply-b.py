import os
p='next-app/components/presentation/classic-icons.json'; s=open(p,encoding='utf-8',newline='').read()
a='"connect":'; assert s.count(a)==1
s=s.replace(a,'"bible": "'+'<path d="M20 22H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M12 5v8.5M9 8h6"/>'.replace('"','\\"')+'",\n  "connect":')
import json; json.loads(s); open(p,'w',encoding='utf-8',newline='').write(s)
os.makedirs('next-app/app/(member)/bible',exist_ok=True)
open('next-app/app/(member)/bible/page.tsx','w',encoding='utf-8',newline='\n').write("""// 12/4 성경 탐색: A와 같은 화면(bible/bible.html)을 그대로 띄운다.
export default function Page(){return <iframe title="성경" src="/bible/bible.html" style={{display:'block',width:'100%',height:'calc(100dvh - 150px)',border:0}}/>;}
""")
p='shared/pilot-paths.mjs'; s=open(p,encoding='utf-8',newline='').read()
for a,b in (("'/calendar','/community','/connect',","'/calendar','/community','/bible','/connect',"),("'/community':'story','/connect'","'/community':'story','/bible':'bible','/connect'")):
    assert s.count(a)==1; s=s.replace(a,b)
open(p,'w',encoding='utf-8',newline='').write(s)
