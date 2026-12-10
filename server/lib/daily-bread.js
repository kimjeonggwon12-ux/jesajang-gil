import {privateBreadChatId} from './private-policy.js';
// 11/19(사용자): '내일의양식' 텔레그램 방에 매일 오후 2시 한 번 — **다음 날** 것을 하루 전에 올린다(19일 14시 → 20일 글).
//   날짜와 잠언 장(그 다음 날의 일 = 장, 잠언 31장)만 바뀌고 나머지 글은 그대로.
//   봇 = 교사광장 도우미(ATT_BOT_TOKEN, 그 방에 들어가 있음). 하루 한 번은 cohort_summary_log '#daily-bread'로 지킨다.
//   늦게 돌아도 저녁 8시가 지나면 그날 것은 보내지 않는다(밤에 엉뚱하게 올라가지 않게).
// 11/19 2차(사용자): 미리캔버스 '생명의 어록' 카드가 server/assets/daily-bread/YYYY-MM-DD.jpg 에 있으면
//   그 사진에 글을 설명(caption)으로 붙여 한 메시지로 올린다. 사진이 없는 날은 예전처럼 글만.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import { kstDate, kstDateTime } from './util.js';

const CARD_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'daily-bread');
const cardPath = (date) => path.join(CARD_DIR, date + '.jpg');

export const BREAD_CHAT_ID = privateBreadChatId();   // 내일의양식
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

// 잠언 장마다 글에 인용할 한 절(개역한글). 순서 = 1~31장.
const VERSES = [
  ['1:7', '여호와를 경외하는 것이 지식의 근본이어늘 미련한 자는 지혜와 훈계를 멸시하느니라'],
  ['2:6', '대저 여호와는 지혜를 주시며 지식과 명철을 그 입에서 내심이며'],
  ['3:6', '너는 범사에 그를 인정하라 그리하면 네 길을 지도하시리라'],
  ['4:23', '무릇 지킬만한 것보다 더욱 네 마음을 지키라 생명의 근원이 이에서 남이니라'],
  ['5:21', '대저 사람의 길은 여호와의 눈 앞에 있나니 그가 그 모든 길을 평탄케 하시느니라'],
  ['6:6', '게으른 자여 개미에게로 가서 그 하는 것을 보고 지혜를 얻으라'],
  ['7:2', '내 명령을 지켜서 살며 내 법을 네 눈동자처럼 지키라'],
  ['8:17', '나를 사랑하는 자들이 나의 사랑을 입으며 나를 간절히 찾는 자가 나를 만날 것이니라'],
  ['9:10', '여호와를 경외하는 것이 지혜의 근본이요 거룩하신 자를 아는 것이 명철이니라'],
  ['10:12', '미움은 다툼을 일으켜도 사랑은 모든 허물을 가리우느니라'],
  ['11:25', '구제를 좋아하는 자는 풍족하여질 것이요 남을 윤택하게 하는 자는 윤택하여지리라'],
  ['12:18', '혹은 칼로 찌름 같이 함부로 말하거니와 지혜로운 자의 혀는 양약 같으니라'],
  ['13:20', '지혜로운 자와 동행하면 지혜를 얻고 미련한 자와 사귀면 해를 받느니라'],
  ['14:27', '여호와를 경외하는 것은 생명의 샘이라 사망의 그물에서 벗어나게 하느니라'],
  ['15:1', '유순한 대답은 분노를 쉬게 하여도 과격한 말은 노를 격동하느니라'],
  ['16:9', '사람이 마음으로 자기의 길을 계획할지라도 그 걸음을 인도하는 자는 여호와시니라'],
  ['17:22', '마음의 즐거움은 양약이라도 심령의 근심은 뼈로 마르게 하느니라'],
  ['18:10', '여호와의 이름은 견고한 망대라 의인은 그리로 달려가서 안전함을 얻느니라'],
  ['19:21', '사람의 마음에는 많은 계획이 있어도 오직 여호와의 뜻이 완전히 서리라'],
  ['20:24', '사람의 걸음은 여호와께로서 말미암나니 사람이 어찌 자기의 길을 알 수 있으랴'],
  ['21:2', '사람의 행위가 자기 보기에는 모두 정직하여도 여호와는 심령을 감찰하시느니라'],
  ['22:6', '마땅히 행할 길을 아이에게 가르치라 그리하면 늙어도 그것을 떠나지 아니하리라'],
  ['23:18', '정녕히 네 장래가 있겠고 네 소망이 끊어지지 아니하리라'],
  ['24:16', '대저 의인은 일곱번 넘어질찌라도 다시 일어나려니와 악인은 재앙으로 인하여 엎드러지느니라'],
  ['25:11', '경우에 합당한 말은 아로새긴 은쟁반에 금사과니라'],
  ['26:20', '나무가 다하면 불이 꺼지고 말장이가 없어지면 다툼이 쉬느니라'],
  ['27:17', '철이 철을 날카롭게 하는 것 같이 사람이 그 친구의 얼굴을 빛나게 하느니라'],
  ['28:13', '자기의 죄를 숨기는 자는 형통치 못하나 죄를 자복하고 버리는 자는 불쌍히 여김을 받으리라'],
  ['29:25', '사람을 두려워하면 올무에 걸리게 되거니와 여호와를 의지하는 자는 안전하리라'],
  ['30:5', '하나님의 말씀은 다 순전하며 하나님은 그를 의지하는 자의 방패시니라'],
  ['31:30', '고운 것도 거짓되고 아름다운 것도 헛되나 오직 여호와를 경외하는 여자는 칭찬을 받을 것이라'],
];
const STUDY_URL = 'https://zion-study-room.vercel.app/bread';
const proverbUrl = (d) => 'https://wordsquare.org/bible-forest/bible/' + encodeURIComponent('잠' + d);

/** 'YYYY-MM-DD' → 올릴 글(텔레그램 HTML — 글에 <,>,& 를 새로 넣으면 이스케이프할 것). 신(新)년 = 서기 - 1983 (2026 = 신 43). */
export function breadText(date) {
  const [y, m, d] = date.split('-').map(Number);
  const wd = WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const [ref, verse] = VERSES[d - 1];
  // 12/4(사용자): 번호 제목 + 인용 상자(표처럼 칸 나눔). 단추(inline_keyboard)는 전달하면 사라져서 안 쓰고 본문 링크만. /bread 는 암호를 넣은 적 없는 기기면 입장 화면으로 간다.
  return [
    `🌿 <b>오늘의 양식</b>  |  신 ${y - 1983}. ${m}. ${d}.(${wd})`,
    '',
    '1️⃣ <b>계시록 10문제 풀기</b> 🍒',
    `<blockquote>👉 <a href="${STUDY_URL}"><b>시온공부방에서 문제 풀기</b></a> 👈`,
    '📣 암호 : <b>144000-12000</b></blockquote>',
    '',
    `2️⃣ <b>잠언 ${d}장 읽기</b> 📖`,
    `<blockquote>👉 <a href="${proverbUrl(d)}"><b>말씀광장에서 잠언 ${d}장 읽기</b></a> 👈`,
    '',
    `<i>“${verse}”</i>`,
    `- 잠 ${ref} -</blockquote>`,
    '',
    '◽️ 도마지파 교육부',
  ].join('\n');
}

/** date = 글에 들어갈 날. 카드 사진이 있으면 사진+설명, 없으면 글만. */
async function send(text, date) {
  const token = process.env.ATT_BOT_TOKEN;
  if (!token) throw new Error('ATT_BOT_TOKEN 없음');
  const file = date && cardPath(date);
  let r;
  if (file && fs.existsSync(file)) {
    const fd = new FormData();
    fd.append('chat_id', BREAD_CHAT_ID);
    fd.append('caption', text);
    fd.append('parse_mode', 'HTML');
    fd.append('photo', new Blob([fs.readFileSync(file)], { type: 'image/jpeg' }), date + '.jpg');
    r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: 'POST', body: fd });
  } else {
    r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: BREAD_CHAT_ID, text, parse_mode: 'HTML' }),
    });
  }
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.description || String(r.status));
  return j.result.message_id;
}

// 11/19 4차(사용자): 매주 월요일 한 주치 카드를 한꺼번에 올리게 됨 → 글에 들어갈 날짜별로 '올림' 기록('#daily-bread-sent', date = 글의 날).
//   오후 2시 자동 글은 그 날짜가 이미 올라갔으면 건너뜀(같은 카드 두 번 방지).
async function alreadySent(date) {
  const { data } = await db().from('cohort_summary_log').select('id').eq('cohort_id', '#daily-bread-sent').eq('date', date).limit(1);
  return !!(data && data.length);
}
async function markSent(date, messageId) {
  await db().from('cohort_summary_log').insert({ cohort_id: '#daily-bread-sent', kind: '내일의양식', ref_id: String(messageId), date, sent_at: kstDateTime() });
}

/** 5분마다(attAutoSummary): 14:00~20:00 사이 첫 틱에 하루 한 번, 내일 날짜 글. 중복 기록 date = 올린 날. */
export async function dailyBreadTick() {
  const hm = kstDateTime().slice(11, 16);
  if (hm < '14:00' || hm >= '20:00') return null;
  const date = kstDate();
  const { error } = await db().from('cohort_summary_log').insert({ cohort_id: '#daily-bread', kind: '내일의양식', ref_id: BREAD_CHAT_ID, date, sent_at: kstDateTime() });
  if (error) return null;   // 오늘 이미 보냄
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);   // 내일 날짜(글에 들어갈 날)
  if (await alreadySent(next)) return { date, for: next, skipped: '이미 올림(주간 묶음 등)' };
  try { const messageId = await send(breadText(next), next); await markSent(next, messageId); return { date, for: next, messageId }; }
  catch (e) {
    await db().from('cohort_summary_log').delete().eq('cohort_id', '#daily-bread').eq('date', date);   // 다음 5분에 다시
    return { date, error: e.message };
  }
}

// 관리용(운영 키): { action:'dailyBread', key, op:'preview'|'edit'|'send', date:'YYYY-MM-DD'(글에 들어갈 날), messageId? }
//   edit = 이미 올린 메시지(messageId, 그 날 카드가 있으면 사진 설명)를 지금 양식으로 고침(새 글을 올리지 않음). send = 그 날 것을 지금 올림.
async function dailyBread(body) {
  if (!process.env.TEACHERSQUARE_CRON_KEY || body.key !== process.env.TEACHERSQUARE_CRON_KEY) return { error: '권한이 없습니다.' };
  const date = String(body.date || kstDate());
  const text = breadText(date);
  if (body.op === 'send') {   // 지금 바로 올림. 이미 올린 날은 force 없으면 막음
    if (!body.force && await alreadySent(date)) return { error: date + ' 은(는) 이미 올렸습니다(force:true 로 다시).' };
    const messageId = await send(text, date); await markSent(date, messageId);
    return { ok: true, photo: fs.existsSync(cardPath(date)), messageId };
  }
  if (body.op === 'mark') { await markSent(date, body.messageId || 'manual'); return { ok: true }; }   // 손으로 올린 날을 기록만
  if (body.op !== 'edit') return { text, photo: fs.existsSync(cardPath(date)), sent: await alreadySent(date) };
  const photo = fs.existsSync(cardPath(date));
  const r = await fetch(`https://api.telegram.org/bot${process.env.ATT_BOT_TOKEN}/${photo ? 'editMessageCaption' : 'editMessageText'}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: BREAD_CHAT_ID, message_id: Number(body.messageId), [photo ? 'caption' : 'text']: text, parse_mode: 'HTML' }),
  });
  const j = await r.json().catch(() => ({}));
  return j.ok ? { ok: true } : { error: j.description || String(r.status) };
}
export default { dailyBread };
