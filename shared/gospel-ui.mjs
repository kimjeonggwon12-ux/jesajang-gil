import {appPath,appStorage} from './app-path.mjs';
// 복음방 교재는 운영 A의 동일한 과목 화면과 API를 사용한다.
export function mountGospel(root, {request, memberId, name, notify, back, openCourse, showGospel}) {
  let live = true;
  const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0,10);
  const App = {memberId, name};
  const Back = back;
  const toast = (text, error = false) => { if (live) notify(text, error); };
  const callApi = async ({action, ...args}) => {
    if (!live) throw Error('화면이 닫혔어요.');
    const data = await request(action, args);
    if (!live) throw Error('화면이 닫혔어요.');
    return data;
  };
  const G = { list: null, cur: 0, body: null };
  const top = () => { const sc = document.getElementById('main-content') || document.getElementById('appSections') || document.scrollingElement; if (sc) sc.scrollTop = 0; window.scrollTo(0, 0); };
  const tx = (v) => String(v || '').replace(/</g, '&lt;');
  const ea = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const KINDS = [['book', '📖', '본 교재'], ['video', '🎬', '강의 영상'], ['ppt', '📊', '실전 PPT'], ['plan', '📝', '실전 교안'], ['ment', '💬', '멘트'], ['rel', '🎞️', '관련 영상'], ['guide', '🧭', '교육 가이드']];
  const KN = Object.fromEntries(KINDS.map(([k, i, l]) => [k, l]));
  const LINK = { video: 1, rel: 1 };
  const ACCEPT = { ppt: '.pptx,.ppt,.ppsx,.pps,.pdf', plan: '.hwp,.hwpx,.pdf,.docx', ment: '.hwp,.hwpx,.pdf,.docx,.txt', guide: '.hwp,.hwpx,.pdf,.docx,.pptx' };
  const EMPTY = {
    video: '등록된 강의 영상이 아직 없어요.<br>본 교재와 교육 가이드를 먼저 살펴보세요.', ppt: '준비된 실전 PPT가 아직 없어요.<br>올라오면 NEW로 알려 드려요.',
    plan: '준비된 실전 교안이 아직 없어요.<br>올라오면 NEW로 알려 드려요.', ment: '등록된 멘트가 아직 없어요.<br>교육 가이드의 진행 요령을 먼저 참고해 보세요.',
    rel: '등록된 관련 영상이 아직 없어요.<br>보충 영상이 추가되면 여기에 시리즈로 쌓여요.', guide: '이 과목의 교육 가이드(강의 안내)를 준비 중이에요.<br>본 교재를 먼저 확인해 주세요.',
  };
  const GUIDE_TPL = '1. 이 과의 강의 목표\n- \n\n2. 핵심 메시지와 필수 성구\n- \n\n3. 권장 강의 시간 및 진행 순서\n- 권장 총 시간: 분\n· 도입( 분): \n· 전개( 분): \n· 정리( 분): \n\n4. 단계별 활용 자료 (이 방의 자료)\n- 도입: 멘트 편 / 관련 영상 편\n- 전개: 실전 PPT 편 / 실전 교안 편\n- 참고: 강의 영상 편\n\n5. 현장 주의점 · 자주 나오는 질문\n- \n\n6. 강의 전 준비 체크\n- 본 교재 핵심 성구 확인\n- 실전 PPT·교안 최신 편 내려받기\n- 관련 영상 재생 확인\n- 멘트 숙지\n\n7. 다음 과와의 연결\n- ';
  const isFresh = (it) => it.at && (Date.parse(today) - Date.parse(it.at)) / 864e5 < 7;
  const itemsOf = (no, kind) => (G.items || []).filter((it) => it.lesson === no && (!kind || it.kind === kind));
  const sizeTx = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
  const extTx = (name) => (String(name || '').split('.').pop() || '').toUpperCase();
  // 숙달(이 기기): gs_prog = { 과번호: { s: [4단계], quiz: 맞힌 수 } }
  const prog = () => { try { return JSON.parse(appStorage(localStorage).getItem('gs_prog') || '{}'); } catch (e) { return {}; } };
  const pOf = (no) => { const g = prog()[no] || {}; return { s: Array.isArray(g.s) ? g.s : [!!g.read, false, false, false], quiz: g.quiz || 0 }; };
  const setProg = (no, v) => { const all = prog(); all[no] = Object.assign(pOf(no), v); try { appStorage(localStorage).setItem('gs_prog', JSON.stringify(all)); } catch (e) {} };
  const ytId = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/); return m ? m[1] : ''; };
  const loadItems = () => callApi({ action: 'getGospelItems', memberId: App.memberId }).then((r) => {
    G.items = (r && r.items) || []; G.approver = !!(r && r.approver); G.itemErr = r && r.error ? r.error : '';
  }).catch(() => { G.items = G.items || []; G.itemErr = '자료 목록을 불러오지 못했어요.'; });
  const showList = () => {
    const body = G.body; if (!body) return;
    body.innerHTML = '<div class="gs-list"><div class="gs-hd2"><span class="tag">센터 인도 필수 과목</span><b>복음방 필수 6과목</b><p>센터 인도 전 반드시 마스터할 6개 과제</p><small>개편 복음방 교재 (신43년 11월) · 과목을 눌러 방으로 들어가세요</small></div>'
      + '<div class="gs-grid">' + G.list.map((x) => {
        const its = itemsOf(x.no), cnt = KINDS.slice(1).map(([k, i]) => { const c = its.filter((it) => it.kind === k).length; return c ? i + c : ''; }).filter(Boolean).join(' ');
        return '<button type="button" class="gs-tile" data-no="' + x.no + '"><span class="req">필수</span>' + (its.some(isFresh) ? '<b class="nw">NEW</b>' : '') + '<span class="num">' + String(x.no).padStart(2, '0') + '</span><span class="lb">제' + x.no + '과 · 마스터 과제</span>'
          + '<span class="t">' + ea(x.title) + '</span>' + (cnt ? '<span class="pg">' + cnt + '</span>' : '') + '<span class="go">방 들어가기 ›</span></button>';
      }).join('') + '</div></div>';
    body.querySelectorAll('.gs-tile').forEach((c) => c.onclick = () => openLesson(+c.dataset.no, true));
  };
  const toList = () => { G.cur = 0; if (typeof Back !== 'undefined') Back.closed('gs'); showList(); top(); };
  function openLesson(no, fromList, tab) {
    const body = G.body, x = G.list.find((v) => v.no === no); if (!body || !x) return;
    G.cur = no; G.tab = tab || (G.tab === 'relfile' ? 'book' : G.tab) || 'book'; G.form = null;
    if (fromList) { G.tab = 'book'; if (typeof Back !== 'undefined') Back.open('gs', () => { G.cur = 0; showList(); }); }
    const prev = G.list.find((v) => v.no === no - 1), next = G.list.find((v) => v.no === no + 1);
    const tabKey = G.tab === 'quiz' ? 'book' : G.tab;
    body.innerHTML = '<div class="gs-list"><div class="gs-bar"><button type="button" class="gs-back">← 목차</button><span>제' + no + '과 방 · ' + ea(x.title) + '</span></div>'
      + '<div class="gs-rtabs" role="tablist">' + KINDS.map(([k, i, l]) => { const its = k === 'book' ? [] : itemsOf(no, k); return '<button type="button" role="tab" data-rt="' + k + '" class="' + (tabKey === k ? 'on' : '') + '">' + i + ' ' + l + (its.length ? ' <small>' + its.length + '</small>' : '') + (its.some(isFresh) ? '<i class="dot"></i>' : '') + '</button>'; }).join('') + '</div>'
      + '<div class="gs-view">불러오는 중...</div>'
      + '<div class="gs-pn">' + (prev ? '<button type="button" data-go="' + prev.no + '">◀ 제' + prev.no + '과</button>' : '<span></span>') + '<button type="button" class="gs-back">6과 목차</button>' + (next ? '<button type="button" data-go="' + next.no + '">제' + next.no + '과 ▶</button>' : '<span></span>') + '</div></div>';
    body.querySelectorAll('.gs-back').forEach((bt) => bt.onclick = toList);
    body.querySelectorAll('[data-go]').forEach((bt) => bt.onclick = () => openLesson(+bt.dataset.go, false, 'book'));
    body.querySelectorAll('[data-rt]').forEach((bt) => bt.onclick = () => openLesson(no, false, bt.dataset.rt));
    const on = body.querySelector('.gs-rtabs .on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    top();
    const view = body.querySelector('.gs-view');
    if (G.tab === 'quiz') return quizView(no, x, view);
    if (G.tab === 'book') return bookView(no, x, view);
    seriesView(no, G.tab, view);
  }
  function bookView(no, x, view) {
    fetch(appPath('/assets/gospel/' + x.file), { cache: 'no-cache' }).then((r) => r.ok ? r.text() : Promise.reject()).then((h) => {
      if (G.cur !== no || G.tab !== 'book') return;
      const rel = x.related || [];
      const aside = rel.length ? '<aside class="gs-rel"><b>📚 연관 교재</b>' + rel.map((r, k) => '<button type="button" data-rel="' + k + '"><small>' + ea(r.label) + '</small><span>' + ea(r.title) + '</span><i>›</i></button>').join('') + '</aside>' : '';
      view.innerHTML = '<div class="gs-bk' + (aside ? ' has-rel' : '') + '">' + aside + '<div class="gs-bkmain">' + h + (x.quizN ? '<div class="gs-readok"><button type="button" class="q">✅ 확인 문제 ' + x.quizN + '개 ›</button></div>' : '') + '</div></div>';
      const qb = view.querySelector('.gs-readok .q'); if (qb) qb.onclick = () => openLesson(no, false, 'quiz');
      view.querySelectorAll('[data-rel]').forEach((bt) => bt.onclick = () => openRel(no, rel[+bt.dataset.rel], view));
    }).catch(() => { if (G.cur === no) view.textContent = '불러오지 못했어요. 다시 눌러 주세요.'; });
  }
  // 연관 교재: course = 교재 코너의 그 단원으로 이동(뒤로가기 = 이 과 방), gospel = 이 방 안에서 이전 교재 보기
  function openRel(no, r, view) {
    if (!r) return;
    if (r.type === 'course') {
      const open = openCourse || window.tbOpenUnit;
      if (typeof open !== 'function') return;
      const back = () => { G.cur = no; G.tab = 'book'; if (showGospel) showGospel(); else if (window.tbShowGospel) window.tbShowGospel(); openLesson(no, false, 'book'); };
      if (!open(r.id)) { toast('교재 목록을 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.', true); return; }
      if (typeof Back !== 'undefined') Back.open('gsrel', back);
      return;
    }
    G.tab = 'relfile';
    view.innerHTML = '<div class="gs-relbar"><button type="button">← 제' + no + '과 본 교재로</button><span>연관 교재 · ' + ea(r.title) + '</span></div><div class="gs-relbody">불러오는 중...</div>';
    view.querySelector('.gs-relbar button').onclick = () => openLesson(no, false, 'book');
    top();
    fetch(appPath('/assets/gospel/' + r.file), { cache: 'no-cache' }).then((res) => res.ok ? res.text() : Promise.reject()).then((h) => {
      if (G.cur === no && G.tab === 'relfile') view.querySelector('.gs-relbody').innerHTML = h;
    }).catch(() => { const b = view.querySelector('.gs-relbody'); if (b) b.textContent = '불러오지 못했어요. 다시 눌러 주세요.'; });
  }
  function quizView(no, x, view) {
    if (!x.quiz) { view.innerHTML = '<div class="gs-empty">확인 문제를 준비 중이에요.</div>'; return; }
    fetch(appPath('/assets/gospel/' + x.quiz), { cache: 'no-cache' }).then((r) => r.json()).then((qs) => {
      if (G.cur !== no || G.tab !== 'quiz') return;
      const known = new Set();
      const paint = () => {
        view.innerHTML = '<div class="gs-quiz"><div class="gs-qhd"><b>✅ 확인 문제</b><span>답을 떠올려 본 뒤 [답 보기]를 눌러 확인하세요</span></div>'
          + qs.map((q, k) => '<div class="gs-q' + (known.has(k) ? ' ok' : '') + '" data-k="' + k + '"><p><span>Q' + (k + 1) + '</span>' + ea(q.q) + '</p><div class="gs-a"><b>' + ea(q.a) + '</b>' + (q.hint ? '<small>📍 ' + ea(q.hint) + '</small>' : '') + '</div><div class="gs-qb"><button type="button" data-show>답 보기</button></div></div>').join('')
          + '<div class="gs-readok"><button type="button" class="bk">📖 본 교재로</button></div></div>';
        view.querySelector('.bk').onclick = () => openLesson(no, false, 'book');
        view.querySelectorAll('.gs-q').forEach((el) => {
          const k = +el.dataset.k;
          el.querySelector('[data-show]').onclick = () => el.classList.add('open');
        });
      };
      paint();
    }).catch(() => { view.textContent = '문제를 불러오지 못했어요.'; });
  }
  function seriesView(no, kind, view) {
    if (!G.items) { view.innerHTML = '<div class="cal-hint">자료를 불러오는 중...</div>'; loadItems().then(() => G.cur === no && G.tab === kind && openLesson(no, false, kind)); return; }
    const its = itemsOf(no, kind), adm = G.approver;
    const addBtn = adm ? '<button type="button" class="gs-add" data-add>＋ ' + KN[kind] + (kind === 'guide' && its.length ? ' 한 편 더' : '') + ' 올리기</button>' : '';
    if (G.itemErr && !its.length) { view.innerHTML = '<div class="gs-empty">' + ea(G.itemErr) + '</div>'; return; }
    view.innerHTML = (adm ? '<div class="gs-admbar"><span>교육부·전도부 관리 · 올린 순서대로 1편, 2편…</span>' + addBtn + '</div><div class="gs-form-host"></div>' : '')
      + (its.length ? '<div class="gs-series' + (kind === 'guide' ? ' one' : '') + '">' + its.map((it, k) => card(it, k + 1, adm)).join('') + '</div>'
        : '<div class="gs-empty">' + EMPTY[kind] + (adm ? '' : '<br><button type="button" class="gs-gob" data-rt2="' + (kind === 'ment' ? 'guide' : 'book') + '">' + (kind === 'ment' ? '🧭 교육 가이드 보기' : '📖 본 교재로 가기') + '</button>') + '</div>');
    const ab = view.querySelector('[data-add]'); if (ab) ab.onclick = () => form(no, kind, null, view);
    const g2 = view.querySelector('[data-rt2]'); if (g2) g2.onclick = () => openLesson(no, false, g2.dataset.rt2);
    view.querySelectorAll('.gs-it').forEach((el) => {
      const it = its.find((v) => v.itemId === el.dataset.id); if (!it) return;
      const dl = el.querySelector('[data-dl]'); if (dl) dl.onclick = () => download(it, dl);
      const pl = el.querySelector('[data-play]'); if (pl) pl.onclick = () => { const id = ytId(it.link); el.querySelector('.gs-yt-host').innerHTML = '<div class="gs-yt"><iframe src="https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="' + ea(it.title) + '"></iframe></div>'; pl.remove(); };
      const cp = el.querySelector('[data-copy]'); if (cp) cp.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(it.body).then(() => toast('멘트를 복사했어요.')); };
      const ed = el.querySelector('[data-edit]'); if (ed) ed.onclick = () => form(no, kind, it, view);
      const del = el.querySelector('[data-del]'); if (del) del.onclick = async () => {
        if (!confirm('「' + it.title + '」을(를) 지울까요?')) return;
        const r = await callApi({ action: 'deleteGospelItem', memberId: App.memberId, itemId: it.itemId });
        if (r && r.error) return toast(r.error, true);
        await loadItems(); openLesson(no, false, kind);
      };
    });
  }
  function card(it, n, adm) {
    const id = LINK[it.kind] ? ytId(it.link) : '', file = !!it.fileName;
    const type = LINK[it.kind] ? (id ? 'YouTube' : '영상 링크') : file ? extTx(it.fileName) : '글';
    const meta = [it.at.replace(/-/g, '.'), it.by, file ? extTx(it.fileName) + ' ' + sizeTx(it.fileSize) : ''].filter(Boolean).join(' · ');
    const long = it.kind === 'ment' || it.kind === 'guide';
    const bodyHtml = !it.body ? '' : it.kind === 'guide' ? '<div class="gs-txt">' + ea(it.body) + '</div>'
      : it.kind === 'ment' ? '<details class="gs-more"' + (it.body.length < 160 ? ' open' : '') + '><summary>글 펼쳐 보기</summary><div class="gs-txt">' + ea(it.body) + '</div></details>' : '<p class="gs-desc">' + ea(it.body) + '</p>';
    return '<div class="gs-it' + (long ? ' long' : '') + '" data-id="' + ea(it.itemId) + '"><div class="h"><span class="ep">' + n + '편</span>' + (isFresh(it) ? '<b class="nw">NEW</b>' : '') + '<span class="ty">' + ea(type) + '</span></div>'
      + '<div class="ti">' + ea(it.title) + '</div>' + (id ? '<div class="gs-yt-host"><img class="gs-th" loading="lazy" alt="" src="https://i.ytimg.com/vi/' + id + '/mqdefault.jpg"></div>' : '') + bodyHtml + '<div class="mt">' + ea(meta) + '</div>'
      + '<div class="ac">' + (id ? '<button type="button" class="pri" data-play>▶ 여기서 재생</button>' : '') + (it.link ? '<a class="' + (id ? '' : 'pri') + '" href="' + ea(it.link) + '" target="_blank" rel="noopener">' + (LINK[it.kind] ? '영상 열기 ↗' : '링크 열기 ↗') + '</a>' : '')
      + (file ? '<button type="button" class="pri" data-dl>⬇ 내려받기</button>' : '') + (it.kind === 'ment' && it.body ? '<button type="button" data-copy>📋 복사</button>' : '')
      + (adm ? '<button type="button" class="ad" data-edit>고치기</button><button type="button" class="ad" data-del>지우기</button>' : '') + '</div></div>';
  }
  async function download(it, bt) {
    const was = bt.textContent; bt.disabled = true; bt.textContent = '준비 중...';
    try {
      const r = await callApi({ action: 'gospelFileUrl', memberId: App.memberId, itemId: it.itemId });
      if (!r || r.error || !r.url) throw new Error((r && r.error) || '파일을 받지 못했어요.');
      location.href = r.url;   // 서명 주소(5분) — 원래 파일 이름으로 내려받음
    } catch (e) { toast(e.message, true); } finally { bt.disabled = false; bt.textContent = was; }
  }
  function form(no, kind, it, view) {
    const host = view.querySelector('.gs-form-host'); if (!host) return;
    const link = !!LINK[kind], fileOk = !link;
    const bodyLabel = kind === 'guide' ? '강의 안내 글 (표준 틀)' : kind === 'ment' ? '멘트 글 (도입·전환·마무리 등)' : '한 줄 설명 (선택)';
    host.innerHTML = '<form class="gs-form"><b>' + (it ? '고치기' : '새 ' + KN[kind] + ' 올리기 · ' + (itemsOf(no, kind).length + 1) + '편') + '</b>'
      + '<label>제목 *<input name="title" maxlength="100" required value="' + ea(it ? it.title : '') + '" placeholder="예: ' + (kind === 'guide' ? '제' + no + '과 강의 안내' : KN[kind] + ' 1편') + '"></label>'
      + (link ? '<label>영상 링크 *<input name="link" type="url" required inputmode="url" value="' + ea(it ? it.link : '') + '" placeholder="https://youtu.be/..."></label>' : '')
      + '<label>' + bodyLabel + '<textarea name="body" rows="' + (kind === 'guide' ? 16 : kind === 'ment' ? 8 : 2) + '">' + ea(it ? it.body : kind === 'guide' ? GUIDE_TPL : '') + '</textarea></label>'
      + (fileOk ? '<label>파일 ' + (kind === 'ppt' || kind === 'plan' ? '*' : '(선택)') + ' <small>' + ACCEPT[kind].replace(/\./g, '').replace(/,/g, ' · ').toUpperCase() + ' · 300MB까지</small><input name="file" type="file" accept="' + ACCEPT[kind] + '"></label>'
        + (it && it.fileName ? '<p class="cur">지금 파일: ' + ea(it.fileName) + ' <label class="inl"><input type="checkbox" name="drop"> 파일 빼기</label></p>' : '') : '')
      + '<div class="bt"><button type="button" data-x>취소</button><button type="submit" class="pri">' + (it ? '저장' : '올리기') + '</button></div><p class="st"></p></form>';
    const f = host.querySelector('form'), st = f.querySelector('.st');
    f.querySelector('[data-x]').onclick = () => { host.innerHTML = ''; };
    host.scrollIntoView({ block: 'start', behavior: 'smooth' });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(f), file = fileOk ? f.file.files[0] : null, sub = f.querySelector('[type=submit]');
      if (!it && (kind === 'ppt' || kind === 'plan') && !file) { st.textContent = '파일을 골라 주세요.'; return; }
      sub.disabled = true;
      try {
        const item = { itemId: it ? it.itemId : '', lesson: no, kind, title: fd.get('title'), body: fd.get('body') || '', link: fd.get('link') || '', dropFile: !!fd.get('drop') };
        if (file) {
          st.textContent = '파일 올리는 중... (' + sizeTx(file.size) + ')';
          const u = await callApi({ action: 'gospelUploadUrl', memberId: App.memberId, lesson: no, fileName: file.name, size: file.size });
          if (!u || u.error) throw new Error((u && u.error) || '파일을 올리지 못했어요.');
          let r; try { r = await fetch(u.put, { method: 'PUT', headers: u.headers, body: file }); } catch (er) { throw new Error('파일을 올리지 못했어요. 인터넷을 확인해 주세요.'); }
          if (!r.ok) throw new Error('파일을 올리지 못했어요(' + r.status + ').');
          item.fileKey = u.fileKey; item.fileName = u.fileName;
        }
        st.textContent = '저장 중...';
        const r = await callApi({ action: 'saveGospelItem', memberId: App.memberId, name: App.name, item });
        if (!r || r.error) throw new Error((r && r.error) || '저장하지 못했어요.');
        toast(it ? '고쳤어요.' : KN[kind] + '을(를) 올렸어요.');
        await loadItems(); openLesson(no, false, kind);
      } catch (er) { st.textContent = er.message; sub.disabled = false; }
    };
  }
  const render = (body) => {
    if (!body) return;
    G.body = body; try{appStorage(localStorage).setItem('nw_seen_gospel','1');}catch{}
    const go = () => (G.cur ? openLesson(G.cur, false) : showList());
    if (G.list) { go(); loadItems().then(() => { if (G.body === body && !G.form && document.body.contains(body) && !body.querySelector('.gs-form')) go(); }); return; }
    body.innerHTML = '<div class="gs-list"><div class="cal-hint">불러오는 중...</div></div>';
    Promise.all([fetch(appPath('/assets/gospel/index.json'), { cache: 'no-cache' }).then((r) => r.json()), loadItems()]).then(([list]) => { G.list = list; go(); })
      .catch(() => { body.innerHTML = '<div class="cal-hint">목록을 불러오지 못했어요.</div>'; });
  };
  render(root);
  return () => { live = false; G.body = null; root.replaceChildren(); };
}
