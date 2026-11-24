// ── 교육별 재적 출석 서머리 (2026-11-12) ── 사용자: "목요 사명자 교육은 교사 재적이 아니라 부구역장 이상 사명자 재적으로 참석률을.
//   각 방마다 그 지역 사명자 대상 기준 새 데이터, 오전·저녁 따로 + 통합, 오전·저녁 참석자 명단, 교역자는 교회 교역자와 신학부
//   (센터 강사·센터 전도사·신학부장·원장 등) 분리, 지각자·불참자 명단까지 텔레방에."
//   정기 교육(attend_series)에 roster_key 가 걸려 있으면 room-attendance.js postRoomAttendance 가 이쪽으로 넘긴다.
//   재적 = edu_roster(roster_key). 엑셀 부서: 교회교역·신학교역 → 교역자 방(둘로 나눠), 자문·장년·부녀·청년 → '부서/지역' 방,
//   장로회·24부서 → 방 없음(교육 방 통합에만). 교육 방 = report_rooms '#교육:<정기 교육 번호>'(도우미연결에서 연결).
//   summary_to='test' 면 실제 방 대신 나만의 교사광장 시험 방으로(어느 방에 갈 글인지 머리에 적어서).
import { db, run, selectAll } from './db.js';
import { kstDateTime, normId } from './util.js';
import { sendRoomText, sendRoomBoard, sendRoomCardText, topicPending, orgLabel, BOARD_THEME, EDU_STAT_ROOMS, eduStatDeptOff } from './report-room.js';
import { tablePng } from './table-image.js';
import { workbookFiles } from './xlsx-multi.js';
import { zip } from './zip.js';
import { eduCardPng, REASONS } from './edu-card.js';

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const MY_TEST_CHAT = '-1004460094453';
const DEPTS = ['자문회', '장년회', '부녀회', '청년회'];
// 엑셀 오른쪽 집계 표 순서
const GROUPS = ['교회교역', '신학교역', '협력교회', '장로회', '자문회', '장년회', '부녀회', '청년회', '24부서'];
const GROUP_LABEL = { 교회교역: '교회 교역자', 신학교역: '신학부 교역자', 협력교회: '협력 교회', '24부서': '24부서' };
const ALIAS = { '청년회/새신자': '청년회/기타' };
const regionKey = (r) => { const s = String(r || '').trim(); const m = s.match(/^0*(\d+)지역$/); return m ? m[1].padStart(2, '0') + '지역' : (s || '기타'); };
const roomKeyOf = (dept, region) => { const k = `${dept}/${regionKey(region)}`; return ALIAS[k] || k; };
const regionShow = (r) => { const m = String(r).match(/^0*(\d+)지역$/); return m ? Number(m[1]) + '지역' : r; };
const SKIP = (dept) => dept === '*' || dept === '부녀회/기타' || dept.includes('#출결') || dept.includes(':활동현황') || dept.includes(':회장단');
const ICON = { 오전: '🌅', 오후: '☀️', 저녁: '🌙' };
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const LINE = '━━━━━━━━━━━━';
const slotName = (start) => (start < '12:00' ? '오전' : start < '17:00' ? '오후' : '저녁');
const dayOf = (m) => { const [y, mo, d] = m.date.split('-').map(Number); return `${mo}/${d}(${WD[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]})`; };
const pct = (a, b) => (b ? (Math.round((a / b) * 1000) / 10).toFixed(1) + '%' : '-');
const isLate = (r) => !!r && /지각/.test(r.late || '');
const lateMin = (r) => (String(r.late || '').match(/(\d+)분/) || [])[1] || '';
// 11/12(사용자): "교역자에서 이용우·김양주는 무조건 참석으로, 앞으로도 계속" — 지파장·지파총무. 모든 타임 정상 참석으로 센다.
const ALWAYS_PRESENT = ['00060830-00001', '00200202-00001'].map(normId);
// 11/20(사용자): 화요 전도단·목요 사명자 교육·금요 교사 교육 모두 '항상 참석(오전 정상)'으로 셈 — 오봉림(요청엔 '오봉임')·탁미경·고병희(부녀회), 채희성(청년회 구역장)
export const ALWAYS_ATTEND = [
  { id: '00301128-00192', name: '오봉림', dept: '부녀회', region: '10지역', teacher: true },
  { id: '00230526-00057', name: '탁미경', dept: '부녀회', region: '11지역', teacher: true },
  { id: '00231119-00262', name: '고병희', dept: '부녀회', region: '기타', teacher: true },
  { id: '00220123-00109', name: '채희성', dept: '청년회', region: '02지역', teacher: false },
].map((p) => ({ ...p, nid: normId(p.id) }));
const comma = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const groupOfKey = (key) => (key === '교역자' ? '교역자' : key.split('/')[0]);

/** 이 모임이 교육별 재적을 쓰면 { series, roster } */
export async function eduFor(m) {
  if (!m || !m.seriesId) return null;
  const [x] = await run(db().from('attend_series').select('series_id, title, roster_key, summary_to').eq('series_id', m.seriesId).limit(1)).catch(() => []);
  if (!x || !x.roster_key) return null;
  const roster = await selectAll(() => db().from('edu_roster').select('nid, member_id, name, dept, region, district, affiliation, position, sort_order').eq('roster_key', x.roster_key).order('sort_order'));
  if (!roster.length) return null;
  return { series: x, roster };
}

/** 사명자 한 명 → 방 열쇠(교역자 / 부서/지역 / '' = 방 없음) */
// 11/12(사용자): 강지원·김강민 = 무진장·순창 사명자 → 오늘은 '협력 교회'로만 따로(나중에 정확히 정함, 추후 QR 따로)
const DEPT_OVERRIDE = Object.fromEntries([['00120521-00001', '협력교회'], ['00210620-00049', '협력교회']].map(([id, d]) => [normId(id), d]));
// 11/19 밤(사용자): 협력 교회(위 두 분)는 앞으로 목사교·화요 교육 출석 체크에서 아예 뺌 — 카드·글·재적 모두(COOP_EXCLUDED)
export const COOP_NIDS = Object.keys(DEPT_OVERRIDE).filter((k) => DEPT_OVERRIDE[k] === '협력교회');
export const isCoop = (p) => COOP_NIDS.includes(normId(String(p.nid || p.id || '')));
const personRoom = (p) => (p.dept === '교회교역' || p.dept === '신학교역' || p.dept === '협력교회' ? '교역자' : DEPTS.includes(p.dept) ? roomKeyOf(p.dept, p.region) : '');

const SPLIT_OTHER_DEPTS = ['청년회'];
// 11/23(사용자): 교육 날 장년회·부녀회 전체 방·청년회 교육 통계 방 = 이름 명단 먼저, 부서 전체 카드는 맨 아래
const CARD_LAST_ROOMS = ['장년회', '부녀회'];
const cardLast = (parts) => (parts.length > 1 ? [...parts.slice(1), parts[0]] : parts);
async function prepare(m, phase, edu) {
  const { closingData } = await import('../actions/attendance-closing.js');
  const data = await closingData(m);
  const rows = data.rows.filter((r) => r.meetingId === m.meetingId && !r.dup);
  const order = [...new Set([...(m.slots || []).map((s) => slotName(s.start)), ...rows.map((r) => r.session)])];
  if (!order.length) order.push('오전', '저녁');
  const sessions = phase === '최종' ? order : [phase];
  const byNid = new Map();
  for (const r of rows) {
    if (!sessions.includes(r.session)) continue;
    const nid = normId(r.id);
    if (!byNid.has(nid)) byNid.set(nid, {});
    byNid.get(nid)[r.session] ||= r;
  }
  for (const nid of ALWAYS_PRESENT) {
    const att = byNid.get(nid) || {};
    // 11/17(사용자): 지파장·지파총무는 '항상 오전 교육 참석자'로(저녁까지 채우지 않음). 오전 타임이 없는 모임이면 첫 타임에
    const s0 = sessions.includes('오전') ? '오전' : order.includes('오전') ? null : sessions[0];
    if (s0) att[s0] = { ...(att[s0] || {}), late: '정상 출석' };
    byNid.set(nid, att);
  }
  // 11/20: ALWAYS_ATTEND — 재적에 있는 분만(재적 밖이면 이 교육 집계 대상 아님) 오전(없으면 첫 타임) 정상 참석
  const rosterNids = new Set(edu.roster.map((p) => p.nid));
  for (const a of ALWAYS_ATTEND) {
    if (!rosterNids.has(a.nid)) continue;
    const s0 = sessions.includes('오전') ? '오전' : order.includes('오전') ? null : sessions[0];
    if (!s0) continue;
    const att = byNid.get(a.nid) || {};
    if (!att[s0]) att[s0] = { id: a.id, name: a.name, dept: a.dept, region: a.region, late: '정상 출석' };
    byNid.set(a.nid, att);
  }
  // 11/12(사용자): 원장님들은 계수·참석·불참 명단에서 계속 뺀다(재적 밖 참석에도 안 나오게)
  const EXCLUDED = (p) => String(p.position || '').trim() === '원장';
  for (const nid of COOP_NIDS) byNid.delete(nid);   // 협력 교회 = 재적 밖 참석으로도 안 잡히게
  const people = edu.roster.filter((p) => !EXCLUDED(p) && !isCoop(p)).map((p) => ({ ...p, dept: (!edu.noOverride && DEPT_OVERRIDE[p.nid]) || p.dept })).map((p) => ({ ...p, key: personRoom(p), att: byNid.get(p.nid) || {} }));
  // 11/23(사용자): 사명자 엑셀은 숫자 지역이 아니면 모두 '기타' — 청년회는 교사 명단 지역(회장단·문화부·기타…)으로 나눠 화전단과 같은 줄로.
  //   교사 명단에 없는 분은 그대로 '기타'.
  const others = people.filter((p) => SPLIT_OTHER_DEPTS.includes(p.dept) && p.key === roomKeyOf(p.dept, '기타'));
  if (others.length) {
    const ts = await run(db().from('teachers').select('nid, dept, region').in('nid', others.map((p) => p.nid))).catch(() => []);
    const reg = new Map(ts.map((t) => [t.nid, t]));
    for (const p of others) { const t = reg.get(p.nid); if (t && t.dept === p.dept && t.region && !/^0*\d+지역$/.test(String(t.region).trim())) p.key = roomKeyOf(p.dept, t.region); }
  }
  const inRoster = new Set(edu.roster.map((p) => p.nid));
  // 재적 밖 참석(교사·일반) — 교사면 등록 지역 방, 아니면 적은 부서
  const outside = [];
  for (const [nid, att] of byNid) {
    if (inRoster.has(nid)) continue;
    const r = Object.values(att)[0];
    const td = r.teacherDept || (/교역자|중진/.test(r.dept || '') ? '교역자' : '');
    outside.push({ name: r.name, key: td === '교역자' ? '교역자' : td ? roomKeyOf(td, r.region) : '', att });
  }
  return { people, outside, sessions, order };
}

/** 한 묶음 숫자 */
function statOf(list, sessions) {
  const st = { n: list.length, by: {}, came: 0, late: 0, absent: 0, excused: 0 };
  for (const s of sessions) st.by[s] = list.filter((p) => p.att[s]).length;
  for (const p of list) {
    const came = sessions.some((s) => p.att[s]);
    // 11/20(사용자): 공무 사전보고(본인 신고·관리자 등록)는 불참에서 빼고 '공무'로 — p.excused 는 buildEduAttendance 에서 표시
    if (came) st.came++; else if (p.excused) st.excused++; else st.absent++;
    if (sessions.some((s) => isLate(p.att[s]))) st.late++;
  }
  return st;
}
const nameRows = (names, per = 5) => {
  const out = [];
  for (let i = 0; i < names.length; i += per) out.push('   ' + names.slice(i, i + per).join(' · '));
  return out;
};
const headLine = (phase, sessions) => (phase === '최종' ? (sessions.length > 1 ? `${sessions.map((s) => ICON[s] + ' ' + s).join(' · ')} 교육 마감 · 하루 통합` : '교육 마감') : `${ICON[phase] || '🙋'} ${phase} 교육 마감`);

/** 한 묶음(지역·교회 교역자·신학부)의 숫자 + 명단 줄 */
function sectionLines(label, list, outside, phase, sessions) {
  const st = statOf(list, sessions);
  const L = [`📍 <b>${esc(label)}</b> · 사명자 재적 ${st.n}명`, LINE];
  if (phase === '최종' && sessions.length > 1) {
    L.push(sessions.map((s) => `${ICON[s] || '🙋'} ${s} ${st.by[s]}명`).join(' · '));
    L.push(`👥 합계 <b>${st.came}명</b> / ${st.n}명 (${pct(st.came, st.n)})`);
  } else {
    L.push(`${ICON[sessions[0]] || '👥'} ${sessions[0]} 참석 <b>${st.came}명</b> / ${st.n}명 (${pct(st.came, st.n)})`);
  }
  L.push(`⏰ 지각 ${st.late}명 · 📋 공무 ${st.excused}명 · ❌ ${phase === '최종' ? '불참' : '미참석'} ${st.absent}명`, LINE);
  for (const s of sessions) {
    const came = list.filter((p) => p.att[s]);
    L.push(`${ICON[s] || '🙋'} <b>${s} 참석자 ${came.length}명</b>`);
    if (came.length) L.push(...nameRows(came.map((p) => esc(p.name))));
    else L.push('   없음');
  }
  const late = list.filter((p) => sessions.some((s) => isLate(p.att[s])));
  if (late.length) {
    L.push(`⏰ <b>지각자 ${late.length}명</b>`);
    L.push(...nameRows(late.map((p) => esc(p.name) + '(' + sessions.filter((s) => isLate(p.att[s])).map((s) => (sessions.length > 1 ? s : '') + lateMin(p.att[s]) + '분').join('·') + ')'), 4));
  }
  const exs = list.filter((p) => p.excused && !sessions.some((s) => p.att[s]));
  if (exs.length) { L.push(`📋 <b>공무(사전보고자) ${exs.length}명</b>`); L.push(...nameRows(exs.map((p) => esc(p.name)))); }
  const absent = list.filter((p) => !p.excused && !sessions.some((s) => p.att[s]));
  L.push(`❌ <b>${phase === '최종' ? '불참자' : sessions[0] + ' 미참석자'} ${absent.length}명</b>`);
  L.push(...(absent.length ? nameRows(absent.map((p) => esc(p.name))) : ['   없음 🎉']));
  if (outside.length) {
    L.push(`🙋 사명자 재적 밖 참석 ${outside.length}명 (참석률에 안 셈)`);
    L.push(...nameRows(outside.map((o) => esc(o.name))));
  }
  return L;
}
const top = (m, phase, sessions) => [`📋 <b>${esc(m.title)}</b> (사명자 재적 기준)`, `🗓 ${dayOf(m)} · ${headLine(phase, sessions)}`];

/** 표(지역·조직 × 숫자) 사진 + 요약 글 */
function board({ m, title, firstHead, groups, phase, sessions, theme, sumLabel }) {
  const T = BOARD_THEME[theme] || BOARD_THEME.yellow;
  const split = sessions.length > 1;
  const head = [firstHead, '인원', ...sessions, ...(split ? ['합계'] : []), '출석률', '지각', phase === '최종' ? '불참' : '미참석'];
  const cell = (v) => (v ? comma(v) : '-');
  const all = groups.flatMap(([, list]) => list);
  const row = (label, st) => [label, comma(st.n), ...sessions.map((s) => cell(st.by[s])), ...(split ? [cell(st.came)] : []), pct(st.came, st.n), cell(st.late), cell(st.absent)];
  const stats = groups.map(([label, list]) => [label, statOf(list, sessions)]);
  const sum = statOf(all, sessions);
  const rows = [...stats.map(([l, st]) => row(l, st)), row(sumLabel, sum)];
  const last = rows.length - 1, totalCol = 1 + sessions.length + (split ? 1 : 0);
  let png = null;
  try {
    png = tablePng({
      title, sub: `${m.title} · ${dayOf(m)} · ${headLine(phase, sessions)}`,
      foot: '※ 인원 = 사명자 재적(교사 재적 아님) · 출석률 = 참석 ÷ 인원 · 오전·저녁 두 번 온 분은 합계에 한 번',
      head, rows, align: ['left'], headColor: T.head, stripe: T.stripe,
      style: (r, c, v) => {
        if (r === last) return { fill: c ? T.sumFill : T.sumFill0, bold: true, color: T.sumText };
        if (v === '-') return { color: T.dash };
        if (c === 0) return { bold: true };
        if (c === totalCol) return { bold: true, color: T.sumCol };
        return null;
      },
    });
  } catch (e) { console.log('사명자 출석 표 이미지 오류: ' + e.message); }
  const caption = [`📊 <b>${esc(title)}</b> (사명자 재적 기준)`, `📌 ${esc(m.title)} · ${dayOf(m)} · ${headLine(phase, sessions)}`, '',
    `👥 인원 ${comma(sum.n)}명 · ${sessions.map((s) => `${ICON[s] || ''}${s} ${comma(sum.by[s])}`).join(' · ')}${split ? ` · 합계 <b>${comma(sum.came)}</b>` : ''} (${pct(sum.came, sum.n)})`,
    `⏰ 지각 ${sum.late}명 · ❌ ${phase === '최종' ? '불참' : '미참석'} ${comma(sum.absent)}명`].join('\n');
  const text = [caption, '', ...stats.map(([l, st]) => ` ▸ ${esc(l)} <b>${st.came}</b>/${st.n} (${pct(st.came, st.n)})${st.late ? ` · 지각 ${st.late}` : ''}`)].join('\n');
  return { png, caption, text };
}

const regionOrder = (k) => (/\/\d+지역$/.test(k) ? Number(k.replace(/\D/g, '')) : k.endsWith('/기타') ? 200 : k.endsWith('/새신자') ? 100 : 150);
function deptBoard(m, dept, P) {
  const keys = [...new Set(P.people.filter((p) => p.dept === dept).map((p) => p.key))].sort((a, b) => regionOrder(a) - regionOrder(b) || (a < b ? -1 : 1));
  return board({ m, title: `${dept} 지역별 사명자 출석`, firstHead: dept, theme: 'yellow', sumLabel: '합계', phase: P.phase, sessions: P.sessions,
    groups: keys.map((k) => [orgLabel(dept, regionShow(k.split('/')[1])), P.people.filter((p) => p.key === k)]) });
}
function orgBoard(m, P) {
  const groups = GROUPS.map((g) => [GROUP_LABEL[g] || g, P.people.filter((p) => p.dept === g)]).filter(([, l]) => l.length);
  return board({ m, title: '목사교 사명자 출석 현황', firstHead: '부서', theme: 'blue', sumLabel: '사명자 전체', phase: P.phase, sessions: P.sessions, groups });
}

/** 지각자·불참자 전체 명단(교육 방) — 부서 → 지역 */
function nameListTexts(m, P, kind) {
  const pick = kind === '지각' ? (p) => P.sessions.some((s) => isLate(p.att[s])) : (p) => !p.excused && !P.sessions.some((s) => p.att[s]);
  const label = kind === '지각' ? '⏰ 지각자 명단' : P.phase === '최종' ? '❌ 불참자 명단' : `❌ ${P.phase} 미참석자 명단`;
  const shown = (p) => esc(p.name) + (kind === '지각' ? '(' + P.sessions.filter((s) => isLate(p.att[s])).map((s) => (P.sessions.length > 1 ? s : '') + lateMin(p.att[s]) + '분').join('·') + ')' : '');
  const lines = [...top(m, P.phase, P.sessions), `${label} (사명자 재적 기준)`, ''];
  let total = 0;
  for (const g of GROUPS) {
    const list = P.people.filter((p) => p.dept === g && pick(p));
    if (!list.length) continue;
    total += list.length;
    lines.push(`🏢 <b>${GROUP_LABEL[g] || g}</b> ${list.length}명`);
    const regs = [...new Set(list.map((p) => p.region))];
    if (DEPTS.includes(g)) {
      regs.sort((a, b) => regionOrder(roomKeyOf(g, a)) - regionOrder(roomKeyOf(g, b)));
      for (const r of regs) lines.push(`  ▸ ${esc(regionShow(regionKey(r)))}: ${list.filter((p) => p.region === r).map(shown).join(', ')}`);
    } else lines.push('  ' + list.map(shown).join(', '));
    lines.push('');
  }
  lines.push(total ? `합계 ${total}명` : '없음 🎉');
  const parts = [];
  let cur = '';
  for (const l of lines) { if (cur && cur.length + l.length + 1 > 3900) { parts.push(cur); cur = ''; } cur += (cur ? '\n' : '') + l; }
  if (cur) parts.push(cur);
  return parts;
}

// ── 집계 엑셀(11/12 사용자: "오전 집계 엑셀, 저녁 끝나면 오전·저녁 총합 집계 파일 — 매주 자동") ──
const XS = { plain: 0, head: 1, cell: 2, title: 3, session: 4, warn: 6, total: 7, text: 8 };
const xc = (v, st = XS.cell) => ({ v, s: st });
// 카드·총합 시트 줄(사용자 9/10 표 순서 + 교역자 둘을 맨 위에)
export const CARD_ROWS = [['교회 교역자', ['교회교역']], ['신학부 교역자', ['신학교역']], ['24부서', ['24부서']], ['장로, 자문회', ['장로회', '자문회']], ['장년회', ['장년회']], ['부녀회', ['부녀회']], ['청년회', ['청년회']]];
/** 같은 정기 교육의 바로 앞 모임(지난주) 부서별 참석률 { label: 숫자% } — 없으면 null */
const ORG_DEFS = CARD_ROWS.map(([l, d]) => [l, (p) => d.includes(p.dept)]);
async function prevRates(m, edu, defs = ORG_DEFS) {
  if (!m.seriesId) return null;
  const [row] = await run(db().from('attend_meetings').select('meeting_id').eq('series_id', m.seriesId).lt('date', m.date).neq('status', '삭제').order('date', { ascending: false }).limit(1)).catch(() => []);
  if (!row) return null;
  const { findMeeting } = await import('../actions/attendance.js');
  const pm = await findMeeting(row.meeting_id);
  if (!pm) return null;
  const Q = await prepare(pm, '최종', edu);
  const out = {};
  for (const [label, fn] of [...defs, ['종합', null]]) {
    const l = fn ? Q.people.filter(fn) : Q.people.filter((p) => !defs.scope || defs.scope(p));
    const t = statOf(l, Q.sessions);
    out[label] = t.n ? (t.came / t.n) * 100 : null;
  }
  return out;
}
const pctNum = (a, b) => (b ? (a / b) * 100 : 0);
function cardData(m, P, prev, defs = ORG_DEFS, scope = null, head = '', firstHead = scope ? '지역' : '부서') {
  const one = (label, list) => {
    const t = statOf(list, P.sessions);
    const pv = prev && prev[label] != null ? prev[label].toFixed(1) + '%' : '-';
    return { label, n: t.n, came: t.came, rate: pct(t.came, t.n), prev: pv, excused: t.excused, absent: t.absent, absentRate: pct(t.absent, t.n), late: t.late, by: t.by, rateNum: pctNum(t.came, t.n), prevNum: prev ? prev[label] : null };
  };
  const all = scope ? P.people.filter(scope) : P.people;
  const rows = defs.map(([l, fn]) => one(l, all.filter(fn))).filter((r) => r.n);
  const total = one('종합', all);
  const [mo, d] = m.date.slice(5).split('-').map(Number);
  const title = `${mo}/${d} ${head}${m.title} ${P.phase === '최종' ? '' : P.phase + ' '}출석현황`;
  return { title, rows, total, reasonTotal: total.absent, firstHead };
}
/** 결론 줄(글자) */
function conclusion(C, P) {
  const T = C.total;
  const L = [];
  const diff = T.prevNum != null ? ` · 지난주 ${T.prevNum.toFixed(1)}% 대비 ${T.rateNum - T.prevNum >= 0 ? '▲' : '▼'}${Math.abs(T.rateNum - T.prevNum).toFixed(1)}%p` : '';
  L.push(`전체 참석률 ${T.rate} (대상 ${comma(T.n)}명 중 ${comma(T.came)}명 참석)${diff}`);
  if (P.sessions.length > 1) L.push(P.sessions.map((s) => `${s} ${comma(T.by[s])}명`).join(' · ') + ' (두 번 온 분은 한 번)');
  const sorted = [...C.rows].sort((a, b) => b.rateNum - a.rateNum);
  if (sorted.length > 1) L.push(`가장 높은 곳 ${sorted[0].label} ${sorted[0].rate} · 가장 낮은 곳 ${sorted.at(-1).label} ${sorted.at(-1).rate}`);
  const low = sorted.filter((r) => r.rateNum < 50).map((r) => r.label);
  if (low.length) L.push(`참석률 50% 아래: ${low.join(' · ')} — 집중 독려 필요`);
  L.push(`${T.excused ? `공무(사전보고) ${comma(T.excused)}명 · ` : ''}불참 ${comma(T.absent)}명(${T.absentRate}) · 지각 ${comma(T.late)}명 · 불참 사유는 아직 받지 않아 칸이 비어 있음`);
  return L;
}
// 11/19(사용자): "장년회 청년회 관련 카드 뉴스에는 다 — 출석 대책회의 필요!" 빨간 큰 글씨 + 정사각형 카드
export const ALERT_DEPTS = ['장년회', '청년회'];
function cardAlert(C) {
  const hit = C.firstHead === '지역' ? ALERT_DEPTS.filter((d) => String(C.title).includes(' ' + d + ' ')) : ALERT_DEPTS.filter((d) => C.rows.some((r) => r.label === d));
  return hit.length ? hit.join('와 ') + '는 출석 대책회의 필요!' : '';
}
function eduCard(m, P, C) {
  if (C.alert == null) C.alert = cardAlert(C);
  if (C.alert) C.square = true;
  let png = null;
  try { png = eduCardPng(C); } catch (e) { console.log('출석현황 카드 오류: ' + e.message); }
  const caption = [`📊 <b>${esc(C.title)}</b> (사명자 재적 기준)`, '', ...conclusion(C, P).map((l) => '▸ ' + esc(l))].join(String.fromCharCode(10));
  const text = [caption, '', ...C.rows.map((r) => ` ▸ ${esc(r.label)} ${r.came}/${r.n} (${r.rate})${r.excused ? ` · 공무 ${r.excused}` : ''} · 불참 ${r.absent}`)].join(String.fromCharCode(10));
  return { png, caption, text };
}

function eduExcel(m, P, C, deptSheets = []) {
  const both = P.sessions.length > 1;
  const kind = both ? '오전·저녁 총합' : P.sessions[0] + ' 집계';
  const title = `${m.date} ${m.title} ${kind} (사명자 재적 기준)`;
  // 11/12(사용자): 총합 시트 = 9/10 출석현황 표 서식 + 결론
  const H = (v) => xc(v, XS.head), E = () => xc('', XS.head);
  const rows1 = [[xc(C.title, XS.title)], [xc(`만든 시각 ${kstDateTime().slice(0, 16)} · 대상 = 사명자 재적(교사 재적 아님)`, XS.plain)],
    [H('부서'), H('대상'), H('참석'), H('참석률'), H('이전 참석률'), H('불참'), H('불참률'), H(`불참자 사유 (${C.reasonTotal}명)`), E(), E(), E()],
    [E(), E(), E(), E(), E(), E(), E(), ...REASONS.map(H)]];
  const cardRow = (r, st) => [xc(r.label, st), xc(r.n, st), xc(r.came, st), xc(r.rate, st), xc(r.prev, st), xc(r.absent, st), xc(r.absentRate, st), ...REASONS.map(() => xc('', st))];
  for (const r of C.rows) rows1.push(cardRow(r, XS.cell));
  rows1.push(cardRow(C.total, XS.total));
  if (both) {
    rows1.push([], [H('타임'), ...C.rows.map((r) => H(r.label)), H('종합')]);
    for (const x of P.sessions) rows1.push([xc(x, XS.session), ...C.rows.map((r) => xc(r.by[x])), xc(C.total.by[x], XS.total)]);
  }
  rows1.push([], [xc('결론', XS.title)], ...conclusion(C, P).map((l) => [xc('▸ ' + l, XS.text)]));
  const head = { length: 11 };
  // 명단(전원) — 결과: 참석/지각/불참
  const rows2 = [[xc(title + ' — 명단', XS.title)], [],
    ['번호', '부서', '지역', '이름', '고유번호', '직책', ...P.sessions.flatMap((x) => [x + ' 시각', x + ' 상태']), '결과'].map((h) => xc(h, XS.head))];
  P.people.forEach((p, i) => {
    const came = P.sessions.some((x) => p.att[x]), late = P.sessions.some((x) => isLate(p.att[x]));
    rows2.push([xc(i + 1), xc(GROUP_LABEL[p.dept] || p.dept), xc(regionShow(regionKey(p.region))), xc(p.name), xc(p.member_id), xc(p.position),
      ...P.sessions.flatMap((x) => [xc(p.att[x]?.at ? String(p.att[x].at).slice(11, 16) : ''), xc(p.att[x] ? p.att[x].late || '참석' : '', isLate(p.att[x]) ? XS.warn : XS.cell)]),
      xc(!came ? '불참' : late ? '지각' : '참석', !came || late ? XS.warn : XS.cell)]);
  });
  const rows3 = [[xc('사명자 재적 밖 참석(참석률에 안 셈)', XS.title)], [], ['번호', '이름', ...P.sessions.map((x) => x + ' 상태')].map((h) => xc(h, XS.head)),
    ...P.outside.map((o, i) => [xc(i + 1), xc(o.name), ...P.sessions.map((x) => xc(o.att[x] ? o.att[x].late || '참석' : ''))])];
  const n = head.length;
  const col = (k) => String.fromCharCode(64 + k);
  const sheets = [
    { name: '총합', rows: rows1, opts: { widths: [16, 9, 9, 10, 11, 9, 10, 9, 9, 9, 9], merges: ['A1:K1', 'A2:K2', 'H3:K3', ...'ABCDEFG'.split('').map((k) => `${k}3:${k}4`)], heights: { 0: 30 } } },
    ...deptSheets,
    { name: '명단', rows: rows2, opts: { widths: [6, 14, 9, 10, 17, 22, ...P.sessions.flatMap(() => [9, 11]), 8], freezeRow: 3, heights: { 0: 26 } } },
    { name: '재적 밖 참석', rows: rows3, opts: { widths: [6, 12, ...P.sessions.map(() => 12)] } },
  ];
  const fileName = `${m.title.replace(/[\/:*?"<>|]/g, ' ')}_${m.date}_${both ? '오전저녁총합' : P.sessions[0]}.xlsx`;
  const t = statOf(P.people, P.sessions);
  const docCaption = `📎 <b>${esc(m.title)} ${kind}</b> 엑셀
🗓 ${dayOf(m)} · 사명자 재적 ${comma(t.n)}명 · 참석 ${comma(t.came)}명 (${pct(t.came, t.n)}) · 지각 ${t.late} · ${P.phase === '최종' ? '불참' : '미참석'} ${t.absent}
시트: 총합(출석현황·결론)${deptSheets.length ? ' · ' + deptSheets.map((x) => x.name).join(' · ') + '(지역·부서별 숫자+참석/지각/불참 이름)' : ''} · 명단(전원, 참석/지각/불참) · 재적 밖 참석`;
  return { doc: zip(workbookFiles(sheets), fileName), fileName, docCaption };
}
async function sendRoomDoc(chat, bytes, fileName, caption) {
  const [id, th] = String(chat).split('/');
  let last = '';
  for (const token of [process.env.ATT_BOT_TOKEN, process.env.TEACHERSQUARE_BOT_TOKEN].filter(Boolean)) {
    const form = new FormData();
    form.set('chat_id', id);
    if (th) form.set('message_thread_id', th);
    form.set('caption', String(caption).slice(0, 1000));
    form.set('parse_mode', 'HTML');
    form.set('document', new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fileName);
    const j = await (await fetch(`https://api.telegram.org/bot${token}/sendDocument`, { method: 'POST', body: form })).json().catch((e) => ({ description: String(e) }));
    if (j.ok) return;
    last = j.description || '';
  }
  throw new Error('엑셀 전송 실패: ' + last);
}

// 11/19(사용자): 교역자 글에서 휴직·근신(교사 명단 표시)·원장 제외 명단(hwaExcluded) 빼기 — leave = onLeaveNids()
function kyoTexts(m, phase, P, leave = new Set()) {
  P = { ...P, people: P.people.filter((p) => !hwaExcluded(p) && !leave.has(p.nid)) };
  const outside = P.outside.filter((o) => o.key === '교역자');
  // 11/12 밤(사용자): 교역자 방엔 협력 교회 두 분을 교회 교역자 명단에 넣고 이름 옆에 '협력 교회'만
  const church = P.people.filter((p) => p.dept === '교회교역' || p.dept === '협력교회').map((p) => (p.dept === '협력교회' ? { ...p, name: p.name + '(협력 교회)' } : p));
  return [['교회 교역자', church, outside], ['신학부 교역자 (센터 강사·센터 전도사 등)', P.people.filter((p) => p.dept === '신학교역'), []]]
    .filter(([, list]) => list.length)
    .map(([label, list, out]) => [...top(m, phase, P.sessions), ...sectionLines(label, list, out, phase, P.sessions)].join(String.fromCharCode(10)));
}

// 11/12: 교육 방에 손으로 다시 올리기 { action:'tsEduAttSend', key, meetingId, phase, part?:'교역자' } — 기록(한 번만) 안 남김
async function tsEduAttSend(body) {
  if (!process.env.TEACHERSQUARE_CRON_KEY || body.key !== process.env.TEACHERSQUARE_CRON_KEY) return { error: 'unauthorized' };
  if (body.botStatus) {   // 그 방에서 봇들의 권한(지우기 전에 확인)
    const out = {};
    for (const [k, t] of [['att', process.env.ATT_BOT_TOKEN], ['ts', process.env.TEACHERSQUARE_BOT_TOKEN]].filter(([, t]) => t)) {
      const me = await (await fetch(`https://api.telegram.org/bot${t}/getMe`)).json();
      const j = await (await fetch(`https://api.telegram.org/bot${t}/getChatMember?chat_id=${encodeURIComponent(body.botStatus)}&user_id=${me.result.id}`)).json();
      out[k] = { bot: me.result.username, status: j.result?.status, canDelete: j.result?.can_delete_messages, error: j.description };
    }
    return out;
  }
  if (body.jungjin) {   // 11/13: 중진 방 묶음 손 발송 — test 면 나만의 시험 방으로
    const { findMeeting } = await import('../actions/attendance.js');
    const m = await findMeeting(String(body.meetingId || ''));
    if (!m) return { error: '모임 없음' };
    const to = body.test ? { dept: JUNGJIN_KEY, chat_id: MY_TEST_CHAT } : null;
    return { ok: true, sent: await postJungjin(m, String(body.phase || '최종'), { to, force: true }) };
  }
  // 11/23(사용자): 부서 교육 통계 방(드림런메이커 '교육' 주제) 테스트 — { statSample:'청년회#교육', kind:'목사교'|'화전단', meetingId?, phase?, dry? }
  //   meetingId 가 없으면 그 교육의 가장 최근 지난 모임. 글마다 맨 위에 테스트 표시. 기록(한 번만)은 남기지 않는다.
  if (body.statSample) {
    const { findMeeting } = await import('../actions/attendance.js');
    const key = String(body.statSample), kind = String(body.kind || '목사교');
    if (!EDU_STAT_ROOMS[key]) return { error: '교육 통계 방 열쇠가 아니에요' };
    let id = String(body.meetingId || '');
    if (!id) {
      const rows = await run(db().from('attend_meetings').select('meeting_id, title, date, series_id').neq('status', '삭제').lt('date', kstDateTime().slice(0, 10)).order('date', { ascending: false }).limit(80));
      const hit = rows.find((r) => (kind === '화전단' ? /화요전도단|화전단/.test(r.title || '') && !String(r.title).startsWith('[TEST]') : /목요\s*사명자|목사교/.test(r.title || '') || r.series_id === 'RS261112175202426'));
      if (!hit) return { error: kind + ' 모임을 못 찾았어요' };
      id = hit.meeting_id;
    }
    const m = await findMeeting(id);
    if (!m) return { error: '모임 없음' };
    const phase = String(body.phase || '최종');
    const edu = await eduFor(m);
    const list = edu ? await buildEduAttendance(m, phase, edu) : await (await import('./room-attendance.js')).buildRoomAttendance(m, phase);
    const mine = list.filter((p) => p.room.dept === key);
    const pre = `🧪 <b>[테스트] ${esc(kind)} 출석 현황</b> — ${esc(m.title)} (${esc(m.date)}) 기록으로 만든 샘플이에요\n`;
    if (body.dry) return { ok: true, meetingId: id, title: m.title, date: m.date, count: mine.length, texts: mine.map((p) => p.caption || p.text) };
    const sent = [];
    for (const p of mine) {
      try {
        if (p.cardText) await sendRoomCardText(p.room, p.png, pre + p.text);
        else if (p.caption) await sendRoomBoard(p.room, p.png, pre + p.caption, pre + p.text);
        else await sendRoomText(p.room.chat_id, pre + p.text);
        sent.push('성공');
      } catch (e) { sent.push('실패 ' + e.message); }
      await new Promise((r) => setTimeout(r, 1500));
    }
    return { ok: sent.every((x) => x === '성공'), meetingId: id, title: m.title, date: m.date, sent };
  }
  // 11/24(사용자): 특전대 출석을 화전단에 합친 뒤 부녀회 전체 방에 오전 마감 수정본 다시 — { roomResend:['부녀회','부녀회#총합:전체'], meetingId, phase, note?, dry? }
  //   교사 재적 방 서머리(room-attendance)에서 그 방 글만 골라 같은 순서로. 기록(한 번만)은 남기지 않는다.
  if (body.roomResend) {
    const { findMeeting } = await import('../actions/attendance.js');
    const m = await findMeeting(String(body.meetingId || ''), { fresh: true });
    if (!m) return { error: '모임 없음' };
    const keys = [].concat(body.roomResend).map(String);
    const phase = String(body.phase || '최종');
    const list = (await (await import('./room-attendance.js')).buildRoomAttendance(m, phase)).filter((p) => keys.includes(p.room.dept));
    const pre = body.note ? String(body.note) + String.fromCharCode(10) : '';
    if (body.dry) return { ok: true, count: list.length, rooms: list.map((p) => p.room.dept), texts: list.map((p) => (p.kyo ? p.kyo.texts[0] : p.caption || p.text)) };
    const sent = [];
    for (const [i, p] of list.entries()) {
      const head = i === 0 ? pre : '';
      try {
        if (p.kyo) { await sendRoomCardText(p.room, p.kyo.png, head + p.kyo.texts[0]); for (const t of p.kyo.texts.slice(1)) await sendRoomText(p.room.chat_id, t); }
        else if (p.caption) await sendRoomBoard(p.room, p.png, head + p.caption, head + p.text);
        else await sendRoomText(p.room.chat_id, head + p.text);
        sent.push('성공 ' + p.room.dept);
      } catch (e) { sent.push('실패 ' + p.room.dept + ' ' + e.message); }
      await new Promise((r) => setTimeout(r, 1500));
    }
    return { ok: sent.every((x) => x.startsWith('성공')), sent };
  }
  if (body.alertCard) {   // 11/19(사용자): 목사교 총합 카드 + 표 아래 빨간 대책회의 문구 — 시험 방(나만의 교사광장)에만
    const { findMeeting } = await import('../actions/attendance.js');
    const m = await findMeeting(String(body.meetingId || ''));
    const edu = m && await eduFor(m);
    if (!edu) return { error: '모임 없음' };
    const P = { ...(await prepare(m, String(body.phase || '최종'), edu)), phase: String(body.phase || '최종') };
    // 11/19 2차: 총합 카드 + 장년회·청년회 부서 카드(빨간 문구는 eduCard 가 자동) — 카드만, 시험 방(나만의 교사광장)에만
    const cards = [eduCard(m, P, cardData(m, P, await prevRates(m, edu).catch(() => null)))];
    for (const d of ALERT_DEPTS) if (P.people.some((x) => x.dept === d)) cards.push((await deptWhole(m, P.phase, P, edu, d))[0]);
    const room = { dept: '#test', chat_id: MY_TEST_CHAT };
    if (!body.dry) for (const c of cards) { await sendRoomBoard(room, c.png, c.caption, c.text); await new Promise((r) => setTimeout(r, 1500)); }
    return { ok: true, cards: cards.length, titles: cards.map((c) => c.caption.split(String.fromCharCode(10))[0]), sent: !body.dry, png: body.dry && body.png ? cards.map((c) => c.png.toString('base64')) : undefined };
  }
  if (body.excel) {   // 11/13: 부서 시트를 넣은 엑셀만 목사교 방에 다시(dry 면 파일 내용 base64)
    const { findMeeting } = await import('../actions/attendance.js');
    const m = await findMeeting(String(body.meetingId || ''));
    const edu = m && await eduFor(m);
    if (!edu) return { error: '재적이 걸린 정기 교육 모임이 아니에요' };
    const phase = String(body.phase || '최종');
    const P = { ...(await prepare(m, phase, edu)), phase };
    const C = cardData(m, P, await prevRates(m, edu).catch(() => null));
    const x = eduExcel(m, P, C, await deptSheetsOf(m, P, edu));
    if (body.dry) return { ok: true, fileName: x.fileName, b64: Buffer.from(x.doc).toString('base64') };
    const [room] = await run(db().from('report_rooms').select('*').eq('dept', '#교육:' + edu.series.series_id).eq('active', true));
    if (!room) return { error: '교육 방 연결 없음' };
    await sendRoomDoc(room.chat_id, x.doc, x.fileName, x.docCaption);
    return { ok: true, fileName: x.fileName };
  }
  if (body.wholeDept) {   // 11/13: 부서 묶음(카드+전체 명단)만 목사교 방에 정식으로 다시 올림 — 예: 24부서
    const { findMeeting } = await import('../actions/attendance.js');
    const m = await findMeeting(String(body.meetingId || ''));
    const edu = m && await eduFor(m);
    if (!edu) return { error: '재적이 걸린 정기 교육 모임이 아니에요' };
    const phase = String(body.phase || '최종');
    const P = { ...(await prepare(m, phase, edu)), phase };
    const [room] = await run(db().from('report_rooms').select('*').eq('dept', '#교육:' + edu.series.series_id).eq('active', true));
    if (!room) return { error: '교육 방 연결 없음' };
    const sent = [];
    for (const p of await deptWhole(m, phase, P, edu, String(body.wholeDept))) {
      if (body.dry) { sent.push(p.caption ? '[카드] ' + p.text : p.text); continue; }
      try { if (p.caption) await sendRoomBoard(room, p.png, p.caption, p.text); else await sendRoomText(room.chat_id, p.text); sent.push('성공'); }
      catch (e) { sent.push('실패 ' + e.message); }
      await new Promise((r) => setTimeout(r, 1500));
    }
    return { ok: sent.every((x) => x === '성공' || body.dry), sent };
  }
  if (body.previewDept) {   // 부서 대표 방용 묶음을 목사교 방에 시험 표시로
    const { findMeeting } = await import('../actions/attendance.js');
    const m = await findMeeting(String(body.meetingId || ''));
    const edu = m && await eduFor(m);
    if (!edu) return { error: '재적이 걸린 정기 교육 모임이 아니에요' };
    const phase = String(body.phase || '오전');
    const P = { ...(await prepare(m, phase, edu)), phase };
    const [room] = await run(db().from('report_rooms').select('*').eq('dept', '#교육:' + edu.series.series_id).eq('active', true));
    if (!room) return { error: '교육 방 연결 없음' };
    const dept = String(body.previewDept);
    const pre = `🧪 <b>[시험]</b> ${esc(dept)} 대표 방용 미리 보기 — 실제 ${esc(dept)} 방엔 안 올림
`;
    const sent = [];
    for (const p of await deptParts(m, phase, P, edu, dept)) {
      try { if (p.caption) await sendRoomBoard(room, p.png, pre + p.caption, pre + p.text); else await sendRoomText(room.chat_id, pre + p.text); sent.push('성공'); }
      catch (e) { sent.push('실패 ' + e.message); }
    }
    return { ok: sent.every((x) => x === '성공'), sent };
  }
  const { findMeeting } = await import('../actions/attendance.js');
  const m = await findMeeting(String(body.meetingId || ''));
  const edu = m && await eduFor(m);
  if (!edu) return { error: '재적이 걸린 정기 교육 모임이 아니에요' };
  const list = (await buildEduAttendance(m, String(body.phase || '오전'), edu, { eduOnly: true }))
    .filter((p) => !body.part || p.part === body.part);
  const sent = [];
  for (const p of list) {
    try {
      if (p.doc) await sendRoomDoc(p.room.chat_id, p.doc, p.fileName, p.docCaption);
      else if (p.caption) await sendRoomBoard(p.room, p.png, p.caption, p.text);
      else await sendRoomText(p.room.chat_id, p.text);
      sent.push('성공');
    } catch (e) { sent.push('실패 ' + e.message); }
  }
  return { ok: sent.every((x) => x === '성공'), sent };
}

// 11/12(사용자): 부서 대표 방(지역 없이 연결한 부서 전체 방) = 지역별 출석현황 카드 + 지역마다 참석자·지각자·불참자 글. 먼저 청년회.
// 11/12(사용자): "목사교 방에 테스트로만 올렸어야" — 부서 대표 방으로는 확인 전까지 안 보냄(빈 목록). 미리 보기는 tsEduAttSend previewDept 로 목사교 방에.
// 11/12 밤(사용자): "오늘 교육 마감 시 정상적으로 전체 방 다 보내" — 부서 전체 방(장년·부녀·청년) + 교역자 방
const DEPT_ROOMS_ON = ['장년회', '부녀회', '청년회'];
function deptDefs(P, dept) {
  // 11/13(사용자): 24부서도 목사교 방에 같은 서식 — 지역 대신 소속 부서(행서부·기획부 …), 부서 번호(구역 칸) 순
  if (dept === '24부서') {
    const list = P.people.filter((p) => p.dept === dept);
    const num = (a) => Number(list.find((p) => (p.affiliation || '기타') === a)?.district) || 99;
    const affs = [...new Set(list.map((p) => p.affiliation || '기타'))].sort((a, b) => num(a) - num(b) || (a < b ? -1 : 1));
    const defs = affs.map((a) => [a, (p) => p.dept === dept && (p.affiliation || '기타') === a, '24부서/' + a]);
    defs.scope = (p) => p.dept === dept;
    defs.keyOf = (p) => '24부서/' + (p.affiliation || '기타');
    return defs;
  }
  const keys = [...new Set(P.people.filter((p) => p.dept === dept).map((p) => p.key))].sort((a, b) => regionOrder(a) - regionOrder(b) || (a < b ? -1 : 1));
  const defs = keys.map((k) => [orgLabel(dept, regionShow(k.split('/')[1])), (p) => p.key === k, k]);
  defs.scope = (p) => p.dept === dept;
  return defs;
}
async function deptParts(m, phase, P, edu, dept) {
  const defs = deptDefs(P, dept);
  const C = cardData(m, P, await prevRates(m, edu, defs).catch(() => null), defs, defs.scope, dept + ' ', dept === '24부서' ? '부서' : undefined);
  const parts = [{ ...eduCard(m, P, C) }];
  for (const [label, fn, k] of defs) {
    parts.push({ text: [...top(m, phase, P.sessions), ...sectionLines(`${dept} ${label}`, P.people.filter(fn), P.outside.filter((o) => o.key === k), phase, P.sessions)].join(String.fromCharCode(10)) });
  }
  return parts;
}

// 목사교 방 부서 묶음 순서. 24부서는 부서 방이 없어 목사교 방에만(11/13 사용자: "목사교 방에만")
const WHOLE_DEPTS = ['장년회', '부녀회', '청년회', '24부서'];
/** 부서 전체 명단 한 통(넘치면 여러 통): 숫자 + 타임별 참석자·지각자·불참자를 지역별 줄로 모음 */
function deptListTexts(m, phase, P, label, list, groupOf, intro = []) {
  const st = statOf(list, P.sessions);
  const L = [...intro, ...top(m, phase, P.sessions), `📍 <b>${esc(label)} 전체</b> · 사명자 재적 ${st.n}명`, LINE];
  if (P.sessions.length > 1) { L.push(P.sessions.map((s) => `${ICON[s] || '🙋'} ${s} ${st.by[s]}명`).join(' · ')); L.push(`👥 합계 <b>${st.came}명</b> / ${st.n}명 (${pct(st.came, st.n)})`); }
  else L.push(`${ICON[P.sessions[0]] || '👥'} ${P.sessions[0]} 참석 <b>${st.came}명</b> / ${st.n}명 (${pct(st.came, st.n)})`);
  L.push(`⏰ 지각 ${st.late}명 · 📋 공무 ${st.excused}명 · ❌ ${phase === '최종' ? '불참' : '미참석'} ${st.absent}명`, LINE);
  const groups = [...new Set(list.map(groupOf))];
  const byGroup = (arr, fmt) => groups.map((g) => [g, arr.filter((p) => groupOf(p) === g)]).filter(([, a]) => a.length).map(([g, a]) => ` ▸ ${esc(g)}(${a.length}): ${a.map(fmt).join(', ')}`);
  for (const s of P.sessions) { const c = list.filter((p) => p.att[s]); L.push(`${ICON[s] || '🙋'} <b>${s} 참석자 ${c.length}명</b>`, ...(c.length ? byGroup(c, (p) => esc(p.name)) : ['   없음'])); }
  const late = list.filter((p) => P.sessions.some((s) => isLate(p.att[s])));
  if (late.length) L.push(`⏰ <b>지각자 ${late.length}명</b>`, ...byGroup(late, (p) => esc(p.name) + '(' + P.sessions.filter((s) => isLate(p.att[s])).map((s) => (P.sessions.length > 1 ? s : '') + lateMin(p.att[s]) + '분').join('·') + ')'));
  const exs = list.filter((p) => p.excused && !P.sessions.some((s) => p.att[s]));
  if (exs.length) L.push(`📋 <b>공무(사전보고자) ${exs.length}명</b>`, ...byGroup(exs, (p) => esc(p.name)));
  const absent = list.filter((p) => !p.excused && !P.sessions.some((s) => p.att[s]));
  L.push(`❌ <b>${phase === '최종' ? '불참자' : '미참석자'} ${absent.length}명</b>`, ...(absent.length ? byGroup(absent, (p) => esc(p.name)) : ['   없음 🎉']));
  const parts = [];
  let cur = '';
  for (const l of L) { if (cur && cur.length + l.length + 1 > 3900) { parts.push(cur); cur = ''; } cur += (cur ? String.fromCharCode(10) : '') + l; }
  if (cur) parts.push(cur);
  return parts;
}
/** 부서 카드 1장(지역 줄) + 부서 전체 명단 */
async function deptWhole(m, phase, P, edu, dept) {
  const defs = deptDefs(P, dept);
  const C = cardData(m, P, await prevRates(m, edu, defs).catch(() => null), defs, defs.scope, dept + ' ', dept === '24부서' ? '부서' : undefined);
  const labelOf = new Map(defs.map(([l, , k]) => [k, l]));
  const keyOf = defs.keyOf || ((p) => p.key);
  // 11/13(사용자): 카드 아래 요약 글과 부서 전체 명단을 한 통으로 합침 — 카드 사진엔 제목만, 다음 글 = 요약(결론) + 참석·지각·불참 명단
  const card = eduCard(m, P, C);
  // 11/13(사용자): 24부서도 장년회 전체 방 글과 똑같이 — 카드(설명에 요약) + 부서 전체 참석·지각·불참 명단
  return [{ ...card }, ...deptListTexts(m, phase, P, dept, P.people.filter(defs.scope), (p) => labelOf.get(keyOf(p)) || p.region).map((text) => ({ text }))];
}
// 11/13(사용자): 엑셀에 부서별(장·부·청·24부서) 시트 — 출석현황 숫자 줄마다 실제 참석자·지각자·불참자 이름 + 결론
async function deptSheet(m, P, edu, dept) {
  const defs = deptDefs(P, dept);
  const C = cardData(m, P, await prevRates(m, edu, defs).catch(() => null), defs, defs.scope, dept + ' ', dept === '24부서' ? '부서' : undefined);
  const lateName = (p) => p.name + '(' + P.sessions.filter((x) => isLate(p.att[x])).map((x) => (P.sessions.length > 1 ? x : '') + lateMin(p.att[x]) + '분').join('·') + ')';
  const H = (v) => xc(v, XS.head);
  const both = P.sessions.length > 1;
  const head = [H(C.firstHead), H('대상'), H('참석'), ...(both ? P.sessions.map((x) => H(x)) : []), H('참석률'), H('이전 참석률'), H('지각'), H('불참'), H('불참률'), H('참석자'), H('지각자'), H('불참자')];
  const rows = [[xc(C.title, XS.title)], [xc(`대상 = 사명자 재적(교사 재적 아님) · 오전·저녁 두 번 온 분은 참석에 한 번`, XS.plain)], head];
  const heights = { 0: 30, 2: 22 };
  const nameCols = [38, 26, 46];
  const hOf = (arr) => Math.max(20, ...arr.map((t, i) => Math.ceil((String(t).length * 1.9) / nameCols[i] || 1) * 14 + 6));
  defs.forEach(([label, fn]) => {
    const list = P.people.filter(fn);
    const r = C.rows.find((x) => x.label === label);
    if (!r) return;
    const came = list.filter((p) => P.sessions.some((x) => p.att[x]));
    const late = list.filter((p) => P.sessions.some((x) => isLate(p.att[x])));
    const absent = list.filter((p) => !p.excused && !P.sessions.some((x) => p.att[x]));
    const names = [came.map((p) => p.name + (both ? '(' + P.sessions.filter((x) => p.att[x]).join('·') + ')' : '')).join(', '), late.map(lateName).join(', '), absent.map((p) => p.name).join(', ')];
    heights[rows.length] = hOf(names);
    rows.push([xc(label), xc(r.n), xc(r.came), ...(both ? P.sessions.map((x) => xc(r.by[x])) : []), xc(r.rate), xc(r.prev), xc(r.late), xc(r.absent, XS.warn), xc(r.absentRate), ...names.map((t) => xc(t, XS.text))]);
  });
  const T = C.total;
  rows.push([xc('종합', XS.total), xc(T.n, XS.total), xc(T.came, XS.total), ...(both ? P.sessions.map((x) => xc(T.by[x], XS.total)) : []), xc(T.rate, XS.total), xc(T.prev, XS.total), xc(T.late, XS.total), xc(T.absent, XS.total), xc(T.absentRate, XS.total), xc(`${T.came}명`, XS.total), xc(`${T.late}명`, XS.total), xc(`${T.absent}명`, XS.total)]);
  rows.push([], [xc('결론', XS.title)], ...conclusion(C, P).map((l) => [xc('▸ ' + l, XS.text)]));
  const nNum = 9 + (both ? P.sessions.length : 0);
  const last = String.fromCharCode(64 + nNum);
  return { name: dept, rows, opts: { widths: [14, 7, 7, ...(both ? P.sessions.map(() => 7) : []), 9, 10, 7, 7, 9, ...nameCols], merges: [`A1:${last}1`, `A2:${last}2`], freezeRow: 3, heights } };
}
const deptSheetsOf = async (m, P, edu) => { const out = []; for (const d of ['24부서']) if (P.people.some((p) => p.dept === d)) out.push(await deptSheet(m, P, edu, d)); return out; };   // 다른 부서 시트는 안 넣음(사용자 11/13)

/** 교역자 카드 1장(교회 교역자·신학부·협력 교회) + 명단(교역자 방과 같은 것) */
async function kyoWhole(m, phase, P, edu) {
  const defs = [['교회 교역자', (p) => p.dept === '교회교역'], ['신학부 교역자', (p) => p.dept === '신학교역']];
  defs.scope = (p) => ['교회교역', '신학교역', '협력교회'].includes(p.dept);
  const C = cardData(m, P, await prevRates(m, edu, defs).catch(() => null), defs, defs.scope, '교역자 ', '부서');
  return [{ ...eduCard(m, P, C) }, ...kyoTexts(m, phase, P, await (await import('./room-attendance.js')).onLeaveNids()).map((text) => ({ text }))];
}

// 11/18(사용자): 목사교 행정 방도 화전단과 같은 서식으로 — 24부서 = '24부서 장부청 소속' 카드+실명 명단(중진 방과 같은 것),
//   교역자 = 교역자회 카드+실명 명단(교회 교역자/신학부 사명자, 교역자 방 서식)인데 대상은 목사교 재적(원장·이경옥 님·휴직자 제외).
//   견본 확인 뒤 MOK_V2_LIVE=true 로 실제 목사교 방에 적용.
export const MOK_V2_LIVE = false;
export async function kyoEduParts(m, phase, P) {
  const { kyoRoomText, onLeaveNids } = await import('./room-attendance.js');
  const leave = await onLeaveNids();
  const people = P.people.filter((p) => ['교회교역', '신학교역', '협력교회'].includes(p.dept) && !hwaExcluded(p) && !leave.has(p.nid))
    .map((p) => ({ nid: p.nid, name: p.name, region: p.dept === '신학교역' ? '신학' : '교회', affiliation: p.dept === '협력교회' ? '협력 교회' : p.affiliation, position: p.position, att: p.att }));
  const guests = P.outside.filter((x) => x.key === '교역자').map((x) => ({ name: x.name, att: x.att }));
  const k = await kyoRoomText(m, phase, {}, P.order, { people, guests, sessions: P.sessions, basis: '목사교 사명자 재적 기준', exclude: true });
  return [{ png: k.png, text: k.texts[0], cardText: true }, ...k.texts.slice(1).map((text) => ({ text }))];
}
export async function jungjin24Merged(m, phase, kind) {
  const parts = await jungjinParts(m, phase, kind);
  return parts[0]?.png && parts[1] ? [{ png: parts[0].png, text: parts[1].text, cardText: true }, ...parts.slice(2).map((p) => ({ text: p.text }))] : parts;
}

// 11/20(사용자): 청년회 1·3·5지역 — 나의 교실 '공무 결석 보고'를 했는데 부서·지역 글에 불참으로 나옴.
//   목사교 부서·지역 글·카드·명단도 공무(관리자 등록 '#excused' ∪ 본인 신고)를 불참에서 빼고 '공무'로 따로.
export const eduKindOf = (m, edu) => { const t = String(edu?.series?.title || m.title || ''); return /화요전도단|화전단/.test(t) ? '화전단' : /금요\s*교사/.test(t) ? '금요교사' : '목사교'; };
async function markExcused(m, P, edu) {
  const kind = eduKindOf(m, edu);
  const ex = await excusedOf(kind, m.date).catch(() => new Set());
  try { const { selfExcusedOf } = await import('../actions/edu-excused-self.js'); for (const n of (await selfExcusedOf(kind, m.date)).keys()) ex.add(n); } catch (e) { console.log('본인 공무 신고 읽기 실패: ' + e.message); }
  for (const p of P.people) if (ex.has(p.nid) && !P.sessions.some((s) => p.att[s])) p.excused = true;
  return ex;
}
/** 보낼 것 목록 [{ room, text } | { room, png, caption, text }] */
export async function buildEduAttendance(m, phase, edu, { test = false, allRegions = false, eduOnly = false, v2 = MOK_V2_LIVE } = {}) {
  const P = { ...(await prepare(m, phase, edu)), phase };
  await markExcused(m, P, edu);
  const rooms = await run(db().from('report_rooms').select('*').eq('active', true));
  const out = [], seen = new Set();
  const once = (k) => (seen.has(k) ? false : (seen.add(k), true));
  const eduKey = '#교육:' + edu.series.series_id;
  // 시험: 교육 방이 아직 연결 전이어도 보여 주고, 같은 표 사본(부서 총합 방·전체 방)은 한 번, 지역 방은 견본 3곳만
  if (test && !rooms.some((r) => r.dept === eduKey)) rooms.unshift({ dept: eduKey, chat_id: MY_TEST_CHAT, title: `${edu.series.title} 방(도우미연결에서 연결 전)` });
  let samples = 0;
  // 11/12 밤 최종(사용자): 목사교 방 = 부서 총합 카드+부서 명단(장·부·청) → 교역자 총합 카드+명단 → 오전·저녁 총합 엑셀 → 교회 총합 최종 카드(맨 끝)
  //   교역자 방 = 교회 교역자(협력 교회 이름 옆 표시만)·신학부 명단 / 장부청 전체 방 = 그 부서 카드 1장 + 부서 전체 참석·지각·불참 모음
  //   지역 방 = 그 지역 글만. 총합 방(#총합)·회장단 등엔 안 보냄 — 같은 것이 두 번 들어가지 않게.
  for (const room of rooms) {
    if (SKIP(room.dept) || topicPending(room)) continue;
    const chat = String(room.chat_id).split('/')[0];
    if (room.dept === eduKey) {
      if (!once('edu|' + chat)) continue;
      const C = cardData(m, P, await prevRates(m, edu).catch(() => null));
      for (const d of WHOLE_DEPTS) if (P.people.some((p) => p.dept === d)) for (const x of (v2 && d === '24부서' ? await jungjin24Merged(m, phase, '목사교') : await deptWhole(m, phase, P, edu, d))) out.push({ room, ...x });
      for (const x of (v2 ? await kyoEduParts(m, phase, P) : await kyoWhole(m, phase, P, edu))) out.push({ room, ...x });
      out.push({ room, ...eduExcel(m, P, C, await deptSheetsOf(m, P, edu)) });
      out.push({ room, ...eduCard(m, P, C) });
      continue;
    }
    // 11/23(사용자): 청년회 = 교사 방엔 목사교 내용 끊고 드림런메이커 '교육' 주제에만(부서 카드 + 부서 전체 참석·지각·공무·불참 명단)
    const statDept = EDU_STAT_ROOMS[room.dept];
    if (statDept) {
      // 11/23(사용자): 이름 명단 먼저 → 맨 아래 부서 카드(청년회 = '출석 대책회의 필요!')
      if (eduKindOf(m, edu) === '목사교' && once('stat|' + room.dept) && P.people.some((p) => p.dept === statDept)) for (const x of cardLast(await deptWhole(m, phase, P, edu, statDept))) out.push({ room, ...x });
      continue;
    }
    if (eduStatDeptOff(room.dept)) continue;
    if (eduOnly || room.dept.startsWith('#') || room.dept.includes('#')) continue;
    if (room.dept === '교역자') {
      // 11/19 밤(사용자): 교역자 방(교역자 전도 보고및소통)도 옛 2통 대신 중진 방과 같은 새 형식(교역자회 카드+실명 명단, 휴직·근신·협력 교회 제외)
      if (once('교역자|' + chat)) { const k = await (await import('./room-attendance.js')).kyoPreview(m, phase); out.push({ room, png: k.png, text: k.texts[0], cardText: true }, ...k.texts.slice(1).map((text) => ({ room, text }))); }
      continue;
    }
    if (DEPTS.includes(room.dept)) {   // 부서 전체 방
      if (once('whole|' + room.dept) && P.people.some((p) => p.dept === room.dept)) {
        const parts = await deptWhole(m, phase, P, edu, room.dept);
        for (const x of (CARD_LAST_ROOMS.includes(room.dept) ? cardLast(parts) : parts)) out.push({ room, ...x });   // 11/23: 장년회·부녀회 전체 방 = 명단 → 맨 아래 카드
      }
      continue;
    }
    const list = P.people.filter((p) => p.key === room.dept);   // 지역 방
    if (!list.length || !once('region|' + room.dept) || (test && !allRegions && ++samples > 3)) continue;
    const [d, r] = room.dept.split('/');
    out.push({ room, text: [...top(m, phase, P.sessions), ...sectionLines(`${d} ${orgLabel(d, regionShow(r))}`, list, P.outside.filter((o) => o.key === room.dept), phase, P.sessions)].join(String.fromCharCode(10)) });
  }
  return out;
}

/** 실제로 올림(방·모임·단계마다 한 번). summary_to='test' 면 시험 방으로만(어느 방 글인지 머리에). */
export async function postEduAttendance(m, phase, edu, prefix = '') {
  const test = edu.series.summary_to === 'test';
  // summary_to: 'room' = 교육 방에만(11/12 사용자: 지역별은 필요 없어), 'live' = 교역자·부서·지역 방까지, 'test' = 시험 방
  const list = await buildEduAttendance(m, phase, edu, { test, eduOnly: edu.series.summary_to === 'room' });
  if (!test && !prefix) await (await import('./room-attendance.js')).earlyNewsFirst(m, phase);   // 11/23: 교육 날 마감 = 10시 뉴스 먼저, 출석은 그 밑에
  const sent = [];
  const done = new Set();
  // 한 방에 1분 20통 제한 — 방마다 3.2초 간격, 'retry after N' 이면 기다렸다 한 번 더. 방들을 번갈아 보내 기다림을 줄인다(방 안 순서는 그대로).
  const byChat = new Map();
  for (const p of list) { const k = String(p.room.chat_id); if (!byChat.has(k)) byChat.set(k, []); byChat.get(k).push(p); }
  const queues = [...byChat.values()], ordered = [];
  for (let i = 0; queues.some((q) => i < q.length); i++) for (const q of queues) if (i < q.length) ordered.push(q[i]);
  const lastAt = new Map();
  const pace = async (chat) => { const w = (lastAt.get(chat) || 0) + 3200 - Date.now(); if (w > 0) await new Promise((r) => setTimeout(r, w)); lastAt.set(chat, Date.now()); };
  const withRetry = async (fn) => { try { return await fn(); } catch (e) { const s2 = Number((String(e.message).match(/retry after (\d+)/i) || [])[1]); if (!s2 || s2 > 45) throw e; await new Promise((r) => setTimeout(r, (s2 + 1) * 1000)); return fn(); } };
  for (const p of ordered) {
    const { room } = p;
    const logRef = (test ? 'test:' : '') + `${room.dept}|${m.meetingId}`;
    if (!prefix && !done.has(logRef)) {
      const { error } = await db().from('cohort_summary_log').insert({ cohort_id: '#edu-att', kind: phase, ref_id: logRef, date: m.date, sent_at: kstDateTime() });
      if (error) continue;   // 이미 보냄
      done.add(logRef);
    }
    const to = test ? { ...room, chat_id: MY_TEST_CHAT } : room;
    const pre = prefix + (test ? `🧪 <b>[시험]</b> 실제로는 → ${esc(room.title || room.dept)} (${esc(room.dept)})\n` : '');
    try {
      await pace(String(to.chat_id));
      await withRetry(async () => {
        if (p.doc) await sendRoomDoc(to.chat_id, p.doc, p.fileName, pre + p.docCaption);
        else if (p.cardText) await sendRoomCardText(to, p.png, pre + p.text);
        else if (p.caption) await sendRoomBoard(to, p.png, pre + p.caption, pre + p.text);
        else await sendRoomText(to.chat_id, pre + p.text);
      });
      sent.push(room.dept);
    } catch (e) { console.log(`사명자 출석 서머리 실패 ${room.dept}: ${e.message}`); }
  }
  return sent;
}

// 11/12: 시험 발송 — DB에 재적을 넣기 전에도 엑셀 명단을 실어 보내 나만의 교사광장 방에서 미리 본다.
//   { action:'tsEduAttTest', key, meetingId, phase:'오전'|'최종', title?, roster:[{member_id,name,dept,region,position}] }
async function tsEduAttTest(body) {
  if (!process.env.TEACHERSQUARE_CRON_KEY || body.key !== process.env.TEACHERSQUARE_CRON_KEY) return { error: 'unauthorized' };
  const { findMeeting } = await import('../actions/attendance.js');
  const m = await findMeeting(String(body.meetingId || ''));
  if (!m) return { error: '모임 없음' };
  let edu = await eduFor(m);
  if (!edu) {
    const roster = (Array.isArray(body.roster) ? body.roster : []).map((p, i) => ({ ...p, nid: normId(p.member_id), sort_order: i }));
    if (!roster.length) return { error: '재적 없음' };
    edu = { series: { series_id: m.seriesId || 'PREVIEW', title: body.title || m.title }, roster };
  }
  edu = { ...edu, series: { ...edu.series, summary_to: 'test' } };
  const phase = String(body.phase || '오전');
  const list = await buildEduAttendance(m, phase, edu, { test: true, allRegions: body.all !== false });
  if (body.dry) return { ok: true, phase, list: list.map((p) => ({ dept: p.room.dept, text: p.text || p.caption || p.docCaption || '' })) };   // 보내지 않고 확인
  const sent = [];
  const skip = new Set(Array.isArray(body.skip) ? body.skip.map(String) : []);
  for (const p of list) {
    if (skip.has(p.room.dept)) continue;
    const pre = `🧪 <b>[시험]</b> 실제로는 → ${esc(p.room.title || p.room.dept)} (${esc(p.room.dept)})\n`;
    const to = { ...p.room, chat_id: MY_TEST_CHAT };
    try {
      if (p.doc) await sendRoomDoc(to.chat_id, p.doc, p.fileName, pre + p.docCaption);
      else if (p.cardText) await sendRoomCardText(to, p.png, pre + p.text);
      else if (p.caption) await sendRoomBoard(to, p.png, pre + p.caption, pre + p.text);
      else await sendRoomText(MY_TEST_CHAT, pre + p.text);
      sent.push([p.room.dept, '성공']);
    } catch (e) { sent.push([p.room.dept, '실패 ' + e.message]); }
  }
  return { ok: sent.every(([, r]) => r === '성공'), phase, sent };
}
export default { tsEduAttTest, tsEduAttSend };

// ── 중진 대화방 (2026-11-13) ── 사용자: "중진 대화방에 올라갈 것 — 화전단·목사교 24부서 출석 현황: 참석/지각/불참/공무(사전보고자),
//   오전 교육 후 = 오전 교육 관련, 저녁 교육 후 = 하루 총 관련." 방 열쇠 '#중진'(도우미연결). 24부서 명단 = edu_roster 목요사명자의 24부서.
//   공무(사전보고자) = cohort_summary_log cohort_id '#excused', kind '화전단'|'목사교', ref_id = nid, date = 교육 날짜(도우미연결 화면에서 체크).
//   화전단 = 제목에 '화요전도단'·'화전단'이 든 출석 모임, 목사교 = roster_key '목요사명자' 정기 교육.
export const JUNGJIN_KEY = '#중진';
export const JUNGJIN_ROOM_KEYS = [JUNGJIN_KEY, '#24부서'];
export const jungjinKind = (m) => (/화요전도단|화전단/.test(String(m.title || '')) ? '화전단' : null);
// 11/17(사용자): 화요 전도단 출석 집계에서 이경옥 님은 명단에서 아예 제외, 휴직자도 안 뜨게(직책·소속·구역·지역·이름에 '휴직')
export const HWA_EXCLUDED_NAMES = ['이경옥'];
// 11/18(사용자): 근신(교사 명단 소속 '근신')도 집계·명단에서 빼고, 김영미 님(내무, 특전대 — 동명이인 있어 고유번호로)도 제외
export const HWA_EXCLUDED_NIDS = ['24072200028'];
export const isOnLeave = (p) => /휴직|근신/.test([p.position, p.affiliation, p.district, p.region, p.name].join(' '));
export const hwaExcluded = (p) => isCoop(p) || HWA_EXCLUDED_NAMES.includes(String(p.name || '').trim()) || HWA_EXCLUDED_NIDS.includes(String(p.nid || '')) || isOnLeave(p);
export async function roster24(kind) {
  const list = await roster24All();
  return kind === '화전단' ? list.filter((p) => !hwaExcluded(p)) : list;
}
async function roster24All() {
  return selectAll(() => db().from('edu_roster').select('nid, member_id, name, dept, region, district, affiliation, position, sort_order').eq('roster_key', '목요사명자').eq('dept', '24부서').order('sort_order'));
}
export async function excusedOf(kind, date) {
  return new Set((await run(db().from('cohort_summary_log').select('ref_id').eq('cohort_id', '#excused').eq('kind', kind).eq('date', date)).catch(() => [])).map((x) => x.ref_id));
}
/** 중진 방 묶음: 카드(공무 칸) + 참석·지각·공무·불참 명단 */
// 11/17: o = { roster, title, place, basisWord } — 24부서 월요모임(명단 따로)도 같은 틀로
export async function jungjinParts(m, phase, kind, o = {}) {
  const roster = o.roster || await roster24(kind);
  if (!roster.length) return [];
  const edu = { series: { series_id: m.seriesId || '', title: m.title }, roster, noOverride: !!o.roster };
  const P = { ...(await prepare(m, phase, edu)), phase };
  // 11/17: 본인 신고(나의 교실 '공무 결석 보고')도 공무로
  const ex = await excusedOf(kind, m.date);
  try { const { selfExcusedOf } = await import('../actions/edu-excused-self.js'); for (const n of (await selfExcusedOf(kind, m.date)).keys()) ex.add(n); } catch (e) { console.log('본인 공무 신고 읽기 실패: ' + e.message); }
  const came = (p) => P.sessions.some((x) => p.att[x]);
  const isEx = (p) => !came(p) && ex.has(p.nid);
  const defs = deptDefs(P, '24부서');
  const one = (label, list) => {
    const t = statOf(list, P.sessions), e = list.filter(isEx).length, a = t.absent - e;
    return { label, n: t.n, came: t.came, rate: pct(t.came, t.n), excused: e, absent: a, absentRate: pct(a, t.n), late: t.late, by: t.by, r: t.n ? t.came / t.n : 0 };
  };
  const all = P.people.filter(defs.scope);
  const rows = defs.map(([l, fn]) => one(l, all.filter(fn))).filter((r) => r.n);
  const total = one('종합', all);
  const [mo, d] = m.date.slice(5).split('-').map(Number);
  const absentWord = o.absentWord || (phase === '최종' ? '불참' : '미참석');
  const title = o.title ? `${mo}/${d} ${o.title}` : `${mo}/${d} 24부서 ${kind === '화전단' ? '화요전도단' : '목요 사명자 교육'} ${phase === '최종' ? '' : phase + ' '}출석현황 (장부청 소속)`;   // 11/19(사용자): 카드 제목에 (장부청 소속) — 화전단·목사교 둘 다
  const C = { title, rows, total, reasonTotal: total.absent, firstHead: '부서', excusedCol: true };
  let png = null;
  try { png = eduCardPng(C); } catch (e) { console.log('중진 카드 오류: ' + e.message); }
  const sorted = [...rows].sort((a, b) => b.r - a.r);
  const NL = String.fromCharCode(10);
  const sum = [`📊 <b>${esc(title)}</b> (${o.title ? '명단 기준' : '24부서 사명자 기준'})`, '',
    `▸ 전체 참석률 ${total.rate} (대상 ${total.n}명 중 ${total.came}명 참석)`,
    ...(P.sessions.length > 1 ? [`▸ ${P.sessions.map((x) => `${x} ${total.by[x]}명`).join(' · ')} (두 번 온 분은 한 번)`] : []),
    ...(sorted.length > 1 ? [`▸ 가장 높은 곳 ${esc(sorted[0].label)} ${sorted[0].rate} · 가장 낮은 곳 ${esc(sorted.at(-1).label)} ${sorted.at(-1).rate}`] : []),
    `▸ 지각 ${total.late}명 · 공무(사전보고) ${total.excused}명 · ${absentWord} ${total.absent}명(${total.absentRate})`].join(NL);
  // 명단 글 — 장년회 전체 방 글과 같은 틀 + 공무(사전보고자)
  const labelOf = new Map(defs.map(([l, , k]) => [k, l]));
  const g = (p) => labelOf.get(defs.keyOf(p)) || p.affiliation;
  const groups = [...new Set(all.map(g))];
  const byGroup = (arr, fmt) => groups.map((x) => [x, arr.filter((p) => g(p) === x)]).filter(([, a]) => a.length).map(([x, a]) => ` ▸ ${esc(x)}(${a.length}): ${a.map(fmt).join(', ')}`);
  const L = [...(o.title ? [`📋 <b>${esc(o.title)}</b> (월요모임 명단 기준)`, `🗓 ${dayOf(m)} · ${headLine(phase, P.sessions)}`] : top(m, phase, P.sessions)), `📍 <b>${esc(o.place || '【 24부서 장부청 소속 】')}</b> · ${esc(o.basisWord || '사명자 재적')} ${total.n}명`, LINE];
  if (P.sessions.length > 1) L.push(P.sessions.map((x) => `${ICON[x] || '🙋'} ${x} ${total.by[x]}명`).join(' · '), `👥 합계 <b>${total.came}명</b> / ${total.n}명 (${total.rate})`);
  else L.push(`${ICON[P.sessions[0]] || '👥'} ${P.sessions[0]} 참석 <b>${total.came}명</b> / ${total.n}명 (${total.rate})`);
  L.push(`⏰ 지각 ${total.late}명 · 📋 공무 ${total.excused}명 · ❌ ${absentWord} ${total.absent}명`, LINE);
  for (const x of P.sessions) { const c = all.filter((p) => p.att[x]); L.push(`${ICON[x] || '🙋'} <b>${x} 참석자 ${c.length}명</b>`, ...(c.length ? byGroup(c, (p) => esc(p.name)) : ['   없음'])); }
  const late = all.filter((p) => P.sessions.some((x) => isLate(p.att[x])));
  if (late.length) L.push(`⏰ <b>지각자 ${late.length}명</b>`, ...byGroup(late, (p) => esc(p.name) + '(' + P.sessions.filter((x) => isLate(p.att[x])).map((x) => (P.sessions.length > 1 ? x : '') + lateMin(p.att[x]) + '분').join('·') + ')'));
  const exs = all.filter(isEx);
  L.push(`📋 <b>공무(사전보고자) ${exs.length}명</b>`, ...(exs.length ? byGroup(exs, (p) => esc(p.name)) : ['   없음']));
  const absent = all.filter((p) => !came(p) && !isEx(p));
  L.push(`❌ <b>${o.absentWord ? o.absentWord + '자' : phase === '최종' ? '불참자' : '미참석자'} ${absent.length}명</b>`, ...(absent.length ? byGroup(absent, (p) => esc(p.name)) : ['   없음 🎉']));
  const texts = [];
  let cur = '';
  for (const l of L) { if (cur && cur.length + l.length + 1 > 3900) { texts.push(cur); cur = ''; } cur += (cur ? NL : '') + l; }
  if (cur) texts.push(cur);
  return [{ png, caption: sum, text: sum }, ...texts.map((text) => ({ text }))];
}
/** 출석 마감(오전 타임 끝 / 최종)마다: 화전단·목사교 모임이면 중진 방에 한 번 */
export async function postJungjin(m, phase, { to = null, force = false } = {}) {
  let kind = jungjinKind(m);
  if (!kind) { const e = await eduFor(m); if (e && e.series.roster_key === '목요사명자') kind = '목사교'; }
  if (!kind) return [];
  // 11/17(사용자): '24부서 사랑(전도)하자!' 방 General(-1001973166667, 방 열쇠 '#24부서')에도 같은 24부서 장부청 소속 출석 — 화·목 오전 마감·최종마다
  const rooms = to ? [to] : await run(db().from('report_rooms').select('*').in('dept', JUNGJIN_ROOM_KEYS).eq('active', true)).catch(() => []);
  if (!rooms.length) return [];
  let parts = null;
  const sent = [];
  for (const room of rooms) {
    if (!force) {
      const { error } = await db().from('cohort_summary_log').insert({ cohort_id: room.dept === JUNGJIN_KEY ? '#jungjin' : '#jungjin:' + room.dept, kind: phase, ref_id: m.meetingId, date: m.date, sent_at: kstDateTime() });
      if (error) continue;   // 이 방엔 이미 보냄
    }
    parts ||= await jungjinParts(m, phase, kind);
    // 11/17(사용자): 카드 + 첫 명단 글을 한 통으로(카드 아래 요약 글은 없음)
    const list = parts[0]?.png && parts[1] ? [{ png: parts[0].png, text: parts[1].text, merged: true }, ...parts.slice(2)] : parts;
    for (const p of list) {
      try { if (p.merged) await sendRoomCardText(room, p.png, p.text); else if (p.png) await sendRoomBoard(room, p.png, p.caption, p.text); else await sendRoomText(room.chat_id, p.text); sent.push(room.dept); }
      catch (e) { console.log(room.dept + ' 방 전송 실패: ' + e.message); }
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  // 11/17(사용자): 중진 대화방('#중진')에는 교역자 출석 현황도 — 교역자 방(교사 앱 기본)과 같은 카드+실명 명단. 오전 마감·최종마다 한 번
  for (const room of rooms.filter((r) => r.dept === JUNGJIN_KEY)) {
    if (!force) {
      const { error } = await db().from('cohort_summary_log').insert({ cohort_id: '#jungjin:kyo', kind: phase, ref_id: m.meetingId, date: m.date, sent_at: kstDateTime() });
      if (error) continue;
    }
    try {
      const { kyoPreview } = await import('./room-attendance.js');
      const k = await kyoPreview(m, phase);
      await sendRoomCardText(room, k.png, k.texts[0]);
      for (const t of k.texts.slice(1)) { await new Promise((r) => setTimeout(r, 1500)); await sendRoomText(room.chat_id, t); }
      sent.push(room.dept + ':교역자');
    } catch (e) { console.log('중진 방 교역자 전송 실패: ' + e.message); }
  }
  return sent;
}
// ── 24부서 월요모임 (2026-11-17) ── 사용자: "월요 모임 사명자 명단(엑셀) 대상, '24부서 월요모임 참석자 현황' 타이틀로 화·목과 같은 형식 —
//   출석·지각·공무·결석 카드 + 실명 명단. 매주 월 09:00~10:00 교육(QR 08:30~10:20). 올리는 방 = 24부서 General('#24부서'), 샘플은 목사교 행정 방."
//   재적 = edu_roster roster_key '월요모임'(dept 24부서, affiliation 부서, district 부번, region 소속 회). 정기 교육 roster_key '월요모임'.
//   summary_to 'live' = '#24부서' 방, 그 밖(test) = 목사교 행정 방('#교육:…')에만. 한 번만(cohort_summary_log '#monday').
export const MONDAY_KEY = '월요모임';
export const mondayParts = (m, phase, edu) => jungjinParts(m, phase, '월요모임', { roster: edu.roster, title: '24부서 월요모임 참석자 현황', place: '【 24부서 월요모임 】', basisWord: '대상', absentWord: '결석' });
export async function postMonday(m, phase, edu, { to = null, force = false } = {}) {
  const live = edu.series.summary_to === 'live';
  const rooms = to ? [to] : live ? await run(db().from('report_rooms').select('*').eq('dept', '#24부서').eq('active', true)).catch(() => [])
    : await run(db().from('report_rooms').select('*').like('dept', '#교육:%').eq('active', true).limit(1)).catch(() => []);
  if (!rooms.length) return [];
  if (!force) {
    const { error } = await db().from('cohort_summary_log').insert({ cohort_id: '#monday', kind: phase, ref_id: m.meetingId, date: m.date, sent_at: kstDateTime() });
    if (error) return [];   // 이미 보냄
  }
  const parts = await mondayParts(m, phase, edu);
  const list = parts[0]?.png && parts[1] ? [{ png: parts[0].png, text: parts[1].text, merged: true }, ...parts.slice(2)] : parts;
  const sent = [];
  for (const room of rooms) for (const p of list) {
    try { if (p.merged) await sendRoomCardText(room, p.png, p.text); else if (p.png) await sendRoomBoard(room, p.png, p.caption, p.text); else await sendRoomText(room.chat_id, p.text); sent.push(room.dept); }
    catch (e) { console.log('월요모임 전송 실패: ' + e.message); }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return sent;
}
// 2026-11-16 교육보고 탭(edu-mgmt.js)이 같은 재적·출석 판정(오전·저녁 중복 제거, 항상 출석·원장 제외)을 그대로 쓰도록 공개한다.
export const eduPeople = (m, phase, edu) => prepare(m, phase, edu);
