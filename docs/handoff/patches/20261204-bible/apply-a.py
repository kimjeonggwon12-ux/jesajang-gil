# 운영 소스(src)에서 실행: 아래 탭 '나의교실' 다음에 '성경' (A app.html + B next-app)
def ed(p,rs):
    s=open(p,encoding='utf-8',newline='').read()
    nl='\r\n' if '\r\n' in s else '\n'
    for a,b in rs:
        assert s.count(a)==1,(p,s.count(a),a[:80]); s=s.replace(a,b.replace('\n',nl))
    open(p,'w',encoding='utf-8',newline='').write(s)
BOOK='<path d="M20 22H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M12 5v8.5M9 8h6"/>'
ed('app.html',[
 ("""      <button role="tab" class="tab" data-tab="connect" """,
  """      <!-- 12/4(사용자): 성경 탐색 = 따로 된 화면 bible/bible.html 을 #sec-bible 칸에 띄움 -->
      <button role="tab" class="tab" data-tab="bible" onclick="switchTab('bible')" title="성경" aria-label="성경">
        <span class="tab-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">"""+BOOK+"""</svg></span>
        <span class="tab-label">성경</span>
      </button>
      <button role="tab" class="tab" data-tab="connect" """),
 ("""      <!-- ===== SECTION: connect ===== (""",
  """      <!-- ===== SECTION: bible ===== 12/4: 처음 열 때만 불러옴(본문 4.4MB, 압축 1.2MB) -->
      <section id="sec-bible" class="app-section"><iframe id="bibleFrame" title="성경"></iframe></section>

      <!-- ===== SECTION: connect ===== ("""),
 ("const TAB_IDS = ['calendar', 'story', 'activity', 'connect',","const TAB_IDS = ['calendar', 'story', 'activity', 'bible', 'connect',"),
 ("const OWN_HEADER_TABS = ['activity', 'ai',","const OWN_HEADER_TABS = ['activity', 'bible', 'ai',"),
 ("""      const ownHeader = OWN_HEADER_TABS.includes(tab);\n""".replace('\n',''),
  """      if (tab === 'bible') { const f = document.getElementById('bibleFrame'); if (!f.getAttribute('src')) f.src = '/bible/bible.html'; }
      const ownHeader = OWN_HEADER_TABS.includes(tab);"""),
 ("""    /* PC 공용 헤더(#dkNav) + 가운데 1200px 본문 */""",
  """    /* 12/4 성경 탭: 화면 칸을 꽉 채우고 스크롤은 안쪽 화면이 맡음. 아이콘이 교재와 비슷해 이 탭만 이름을 같이 보임 */
    html[data-tab="bible"] #appSections { overflow:hidden; padding-bottom:calc(70px + env(safe-area-inset-bottom, 0px)); }
    #sec-bible.active { height:100%; }
    #bibleFrame { display:block; width:100%; height:100%; border:0; background:#fff; }
    #bottomTabBar .tab[data-tab="bible"] .tab-icon { flex-direction:column; }
    #bottomTabBar .tab[data-tab="bible"] .tab-icon svg { width:20px; height:20px; }
    #bottomTabBar .tab[data-tab="bible"] .tab-icon::after { content:'성경'; margin-top:2px; font-size:12px; font-weight:800; line-height:1; letter-spacing:-.02em; }
    @media (min-width: 1024px) {
      html.pz-dk[data-tab="bible"] #appSections { padding-bottom:0; }
      html.pz-dk #appSections > #sec-bible.app-section[id] { max-width:none; padding:0; }
    }

    /* PC 공용 헤더(#dkNav) + 가운데 1200px 본문 */"""),
])
import json
ed('next-app/lib/classic-navigation.mjs',[
 (" {id:'connect',label:'연결',href:'/connect'},"," {id:'bible',label:'성경',href:'/bible'},\n {id:'connect',label:'연결',href:'/connect'},"),
 (" if(path.startsWith('/connect'))return 'connect';"," if(path.startsWith('/bible'))return 'bible';\n if(path.startsWith('/connect'))return 'connect';")])
p='next-app/components/presentation/classic-icons.json'; s=open(p,encoding='utf-8').read(); j=json.loads(s); print('icons',list(j),type(j['connect']).__name__,str(j['connect'])[:90])
