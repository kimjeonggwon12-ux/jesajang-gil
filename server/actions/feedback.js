import {isSystemOwner} from '../lib/system-owner.js';
// AI 상담 · 피드백 이력 · 교관 요청/답변
import { db, run, selectAll } from '../lib/db.js';
import { normId, str, isoTs, kstDateTime } from '../lib/util.js';
import { callAi, askAi, askAiModels, textOf } from '../lib/gemini.js';
import rosterActions, { findTeacher, isAdmin } from './roster.js';
import tierActions from './tiers.js';
import { buildOrgSnapshot } from '../lib/org-coaching.js';
import { maskOut } from '../lib/idref.js';
import { addTargetAiNote, ownedTarget, targetDossier, TARGET_STAGES } from './targets.js';

const SOURCE = { ai: 'AI셀프코칭', escalation: '사람에스컬레이션', coach: '교관요청' };
const COACH_VISIBLE = [SOURCE.coach, SOURCE.escalation];

// ── AI ──

const generateContent = (body) => callAi(body.payload, body.model);

/** 전도 대상자 한 명에 대한 다음 단계 전략·대화 멘트.
 * 2026-10-20: 대상자(targetId)를 주면 답을 그 사람 기록(target_ai_notes)에 쌓아 개강 인도 계획 때 다시 읽힌다.
 * 하루 20회인 AI상담 모델 대신 개강 인도 계획과 같은 모델을 쓴다. */
// 2026-10-23(사용자): 기록 카드의 'AI 피드백'이 약하다 → 'AI 다음 단계 피드백'. 이 기록만이 아니라 그 섭외자의
//   모든 기록·단계 이력·교관 답·이전 AI 기록(targetDossier)을 같이 주고, 다음 단계·이번 주 할 일·멘트·조심할 점으로 답하게 한다.
const COURSES = ['초등', '중등', '고등', '수료'];
async function getActivityFeedback(body) {
  const target = await ownedTarget(body.memberId, body.targetId);
  const stage = String(body.stage || (target && target.stage) || '미상');
  const i = TARGET_STAGES.indexOf(stage);
  let next = i >= 0 && i < TARGET_STAGES.length - 1 ? TARGET_STAGES[i + 1] : '';
  const d = target ? await targetDossier(target, str(body.memberId)) : null;
  let goal = target && target.goal_cohort ? `${Number(target.goal_cohort.slice(5))}월 개강 센터 인도` : '아직 정하지 않음';
  // 10/30(사용자): 센터 수강생은 단계 향상 = 수강 과정(초등→중등→고등→수료) 정착
  if (stage === '센터수강') {
    const p = (target && target.report_profile) || {};
    const k = COURSES.indexOf(p.course || '');
    next = k >= 0 && k < COURSES.length - 1 ? `${COURSES[k + 1]} 과정` : k < 0 ? '초등 과정 정착' : '';
    goal = `${p.enroll ? p.enroll + '월 개강 ' : ''}${p.center || '센터'}${p.cohortNo ? ' ' + p.cohortNo + '기' : ''} 수강 중${p.course ? '(' + p.course + ')' : ''} — 빠지지 않고 수료까지`;
  }
  const prompt = [
    '당신은 교회 전도 교사를 돕는 베테랑 전도 코치입니다. 아래 섭외자를 지금 단계에서 바로 다음 단계로 올리기 위한 피드백을 주세요.',
    `- 섭외자: ${String(body.targetName || '대상자')} / 지금 단계: ${stage}${next ? ` / 다음 단계: ${next}` : ''} / 목표: ${goal}`,
    `- 이번 기록: 한 일 — ${String(body.todayWork || '기록 없음')} / 다음 할 일 — ${String(body.nextWork || '기록 없음')}`,
    d ? `\n[이 섭외자의 활동 기록 전부]\n${d.acts || '(없음)'}\n\n[교사가 파악한 정보]\n${(d.info || []).join('\n') || '(없음)'}\n\n[단계 이력]\n${d.history || '(없음)'}\n\n[AI상담·교관 답]\n${d.coaching || '(없음)'}\n\n[이전 AI 기록]\n${d.notes || '(없음)'}` : '',
    '',
    '규칙: 기록에 나온 사실(반응·관심사·가족·일정)을 근거로 이 사람에게만 맞는 말로 쓰세요. 일반론·뻔한 말은 빼고 짧고 구체적으로.',
    '반드시 아래 4개 마크다운 제목을 정확히 그대로 쓰고 다른 제목은 추가하지 마세요:',
    `## 🎯 다음 단계${next ? `(${next})` : ''}로 가려면`, '## ✅ 이번 주 할 일 (3가지, 언제까지)', '## 💬 바로 쓸 대화 멘트', '## ⚠️ 조심할 점',
  ].join('\n');
  const text = await askAiModels(prompt, ['gemini-3.5-flash', 'gemini-3.8-flash']);
  if (text.startsWith('⚠️')) return { text };
  if (target) {
    await addTargetAiNote(target.target_id, String(body.memberId), 'AI 단계향상 피드백',
      `단계: ${String(body.stage || '')} / 한 일: ${String(body.todayWork || '')} / 다음: ${String(body.nextWork || '')}`, text);
  }
  // 기록 카드 관리 흐름: 그 기록(내 것일 때만)에 답을 남겨 새로고침해도 보이게
  const at = kstDateTime();
  if (Number(body.activityId)) {
    await run(db().from('activities').update({ ai_feedback: text, ai_feedback_at: at })
      .eq('id', Number(body.activityId)).eq('nid', normId(body.memberId)));
  }
  return { text, at };
}

/** 부서별 교사 관리 화면의 "AI 분석". */
async function analyzeDistrictData(body) {
  const d = body.data || body;
  const prompt = `다음은 "${d.부서 || ''}" 부서 ${d.지역필터 || '전체'}` +
    ' 교사 활동 데이터입니다(이번 달, 역할기반 활동 기록 기준 — 역할은 인도자/교사/섬김이/협력교사, ' +
    '활동 항목은 피드백/섭외/친분/만남1/만남2/상담1/상담2/복음방/동행교사/센터소개/센터수강 11종, 협력교사만 전용 항목 동아리/잎사귀/만남 동행/밭보기/육상담/부스담당/은사/멘토교사/동행교사/식구 복음방/전도 행사 지원 11종. 모든 역할이 동아리(동호회)·식구 복음방(내부 복음방)·전도 행사 지원도 고를 수 있음).\n\n' +
    JSON.stringify(d) +
    '\n\n다음 항목을 분석해주세요:\n1. 전체적으로 어떤 활동에 집중되어 있는지\n' +
    '2. 특별히 강세를 보이는 지역과 그 이유 추정\n3. 취약한 지역과 보완이 필요한 활동 항목\n' +
    '4. 센터 인도(센터소개/센터수강 단계) 결과와 연관된 활동 패턴\n5. 다음 달 집중해야 할 활동 제안\n\n' +
    '한국어로 간결하고 실용적으로 답변하되, 반드시 아래 4개 마크다운 제목을 정확히 그대로 사용하고 ' +
    '다른 제목은 추가하지 마세요:\n## 📊 전체 활동 패턴\n## 🏆 강세 지역/항목\n## ⚠️ 보완 필요 지역/항목\n## 💡 다음 달 제안';
  return { text: await askAi(prompt) };
}

// ── 피드백 이력 ──

/** 새 접수번호 F-000123. DB 번호표에서 뽑으므로 동시에 접수해도 겹치지 않는다. */
const nextReceiptNo = () => run(db().rpc('next_receipt_no'));

async function addFeedback(fields) {
  const receiptNo = await nextReceiptNo();
  await run(db().from('feedbacks').insert({ receipt_no: receiptNo, submitted_at: new Date().toISOString(), ...fields }));
  return receiptNo;
}

/** AI 셀프 코칭: 답을 받아 이력에 남긴다. */
async function aiCoach(body) {
  const result = await callAi(body.payload, body.model);
  const coachText = textOf(result);
  if (!coachText?.trim() || coachText.startsWith('⚠️')) return { error: coachText?.replace(/^⚠️\s*/, '') || 'AI 응답이 비어 있어요. 다시 시도해 주세요.' };
  const receiptNo = await addFeedback({
    member_id: String(body.memberId ?? ''), name: String(body.name ?? ''), source: SOURCE.ai,
    situation: String(body.situation ?? ''), ai_coach_text: coachText, status: '완료',
  });
  return { receiptNo, coachText };
}

/** AI 답으로 부족할 때 사람(교관)에게 넘긴다. */
async function escalate(body) {
  const receiptNo = await addFeedback({
    member_id: String(body.memberId ?? ''), name: String(body.name ?? ''), source: SOURCE.escalation,
    situation: String(body.situation ?? ''), ai_coach_text: String(body.aiCoachText ?? ''), status: '접수',
  });
  return { receiptNo, status: 'ok' };
}

async function getHistory(body) {
  const mid = str(body.memberId);
  if (!mid) return { rows: [] };
  const data = await selectAll(() => db().from('feedbacks').select('*').eq('nid', normId(mid)).order('id'));
  const rows = data.map((f) => ({
    receiptNo: f.receipt_no, source: f.source, situation: f.situation, aiCoachText: f.ai_coach_text,
    handlerAnswer: f.handler_answer, status: f.status, submittedAt: isoTs(f.submitted_at),
  }));
  return { rows };
}

async function getAllFeedback(body) {
  if (!(await isAdmin(body.memberId))) return { error: '관리자만 조회할 수 있습니다.' };
  const [data,coachRows]=await Promise.all([selectAll(() => db().from('feedbacks').select('id,member_id,nid,source').order('id')),coachRowsOf(body.memberId)]);
  const teacherOf=await teachersOf(data),nid=normId(body.memberId);
  // 전체 통계 권한은 상담 원문 열람이 아니다. 본인 기록과 담당 교관에게 전달된 요청만 반환한다.
  const visible=data.filter(f=>isSystemOwner(nid)||f.nid===nid||(COACH_VISIBLE.includes(f.source)&&covers(coachRows,teacherOf.get(f.nid))));
  const details=[];for(let i=0;i<visible.length;i+=200)details.push(...await run(db().from('feedbacks').select('*').in('id',visible.slice(i,i+200).map(f=>f.id)).order('id')));
  const rows = details.map((f) => ({
    receiptNo: f.receipt_no, memberId: f.member_id, name: f.name, source: f.source, situation: f.situation,
    aiCoachText: f.ai_coach_text, handlerAnswer: f.handler_answer, status: f.status,
    submittedAt: isoTs(f.submitted_at), handler: f.handler, answeredAt: isoTs(f.answered_at),
  }));
  return { rows };
}

// 기존 비교 HTML의 집계 계약. 상담 본문/접수번호/이름/담당자는 제외한다.
async function getFeedbackIndex(body){
  if(!(await isAdmin(body.memberId)))return {error:'관리자만 조회할 수 있습니다.'};
  const data=await selectAll(()=>db().from('feedbacks').select('id,member_id,source,status,submitted_at,answered_at').order('id'));
  return {rows:data.map(f=>({memberId:f.member_id,source:f.source,status:f.status,submittedAt:isoTs(f.submitted_at),answeredAt:isoTs(f.answered_at)}))};
}

// 상담 원문을 브라우저로 내려보내지 않고 기존 전체 현황 AI 입력의 집계만 반환한다.
async function getOrgAiSnapshot(body) {
  if (!(await isAdmin(body.memberId))) return { error: '관리자만 조회할 수 있습니다.' };
  const includeSettlement = body.includeSettlement === true || body.includeSettlement === 'summary';
  const [roster, feedbacks, settlement] = await Promise.all([
    rosterActions.getRoster({ indexOnly: true }),
    selectAll(() => db().from('feedbacks').select('id, member_id, source, status, submitted_at, answered_at').order('id')),
    includeSettlement ? tierActions.getSettlementReport({ memberId: body.memberId, summary: body.includeSettlement === 'summary' }) : null,
  ]);
  const rows = feedbacks.map(f => ({ memberId:f.member_id,source:f.source,status:f.status,submittedAt:isoTs(f.submitted_at),answeredAt:isoTs(f.answered_at) }));
  // 이전 브라우저는 이미 가려진 번호끼리 비교했다. 공백/별칭도 그 경계를 보존한다.
  const actorNid = normId(body.memberId);
  return { snapshot: buildOrgSnapshot(maskOut(roster.rows, actorNid), roster.tiers, maskOut(rows, actorNid), settlement), settlementIncluded: includeSettlement };
}

// ── 교관 ── 교관 = 관리자 명단에서 직책에 '교관'이 들어간 사람. 맡은 범위는 그 줄의 부서·지역(지역 공란에는 범위를 부여하지 않음).

const coachRowsOf = async (memberId) =>
  run(db().from('admins').select('*').eq('nid', normId(memberId)).like('position', '%교관%').order('id'));

const toCoach = (a) => ({ region: a.region, coachId: a.member_id, coachName: a.name, dept: a.dept, status: '활성' });

/** 이 교관이 그 교사를 맡는가. */
const covers = (coachRows, teacher) =>
  !!teacher && coachRows.some((c) => c.dept === teacher.dept && (!!c.region && c.region === teacher.region));

/** 내 담당 교관, 그리고 내가 교관인지. */
async function getMyCoach(body) {
  const mid = str(body.memberId);
  if (!mid) return { error: 'memberId 가 필요합니다.' };
  const [teacher, selfRows] = await Promise.all([findTeacher(mid), coachRowsOf(mid)]);
  const region = teacher?.region || '';
  let coach = null;
  if (teacher && region) {
    const candidates = await run(db().from('admins').select('*').eq('dept', teacher.dept).like('position', '%교관%').order('id'));
    const mine = candidates.find((c) => c.region === region);
    coach = mine ? toCoach(mine) : null;
  }
  return {
    memberId: teacher?.member_id || mid, region, coach, isCoach: isSystemOwner(mid)||selfRows.length > 0,
    myCoachInfo: selfRows.length ? {
      coachId: selfRows[0].member_id, coachName: selfRows[0].name,
      regions: selfRows.map((c) => c.region), depts: selfRows.map((c) => c.dept),
    } : null,
  };
}

async function requestCoach(body) {
  const mid = str(body.memberId);
  const content = str(body.content);
  if (!mid || !content) return { error: 'memberId, content 가 필요합니다.' };
  const receiptNo = await addFeedback({ member_id: mid, name: String(body.name || ''), source: SOURCE.coach, situation: content, status: '접수' });
  return { receiptNo, status: 'ok' };
}

async function getMyCoachRequests(body) {
  const mid = str(body.memberId);
  if (!mid) return { error: 'memberId 가 필요합니다.' };
  // 10/25: AI상담 '피드백 이력' 탭을 없애 AI 답을 교관에게 넘긴 것(사람에스컬레이션)의 답도 여기서 본다
  const data = await selectAll(() => db().from('feedbacks').select('*').eq('nid', normId(mid)).in('source', COACH_VISIBLE).order('id'));
  const rows = data.map((f) => ({
    receiptNo: f.receipt_no, situation: f.situation, handlerAnswer: f.handler_answer,
    status: f.status, submittedAt: isoTs(f.submitted_at), answeredAt: isoTs(f.answered_at),
  }));
  return { rows };
}

/** 요청을 낸 교사들의 명단 정보. */
async function teachersOf(feedbacks) {
  const nids = [...new Set(feedbacks.map((f) => f.nid))];
  if (!nids.length) return new Map();
  const byNid = new Map();
  // IN 길이와 1,000행 제한을 피하고 답변 권한의 findTeacher와 같은 첫 명단을 사용한다.
  for (let i = 0; i < nids.length; i += 100) {
    const teachers = await selectAll(() => db().from('teachers').select('member_id, nid, name, region, dept, tier, sort_order').in('nid', nids.slice(i, i + 100)).order('sort_order').order('member_id'));
    for (const t of teachers) if (!byNid.has(t.nid)) byNid.set(t.nid, t);
  }
  return byNid;
}

/** 교관 화면: 내가 맡은 교사들의 요청(대기 / 답변 완료). */
async function getCoachFeedbacks(body) {
  const coachId = str(body.coachId);
  if (!coachId) return { error: 'coachId 가 필요합니다.' };
  const coachRows = await coachRowsOf(coachId);
  if (!coachRows.length&&!isSystemOwner(coachId)) return { error: '활성 교관으로 등록되어 있지 않습니다.' };

  const requests = await selectAll(() => db().from('feedbacks').select('*').in('source', COACH_VISIBLE).order('id'));
  const teacherOf = await teachersOf(requests);
  const pending = [], answered = [];
  for (const f of requests) {
    const t = teacherOf.get(f.nid);
    if (!isSystemOwner(coachId)&&!covers(coachRows, t)) continue;
    const item = {
      receiptNo: f.receipt_no, memberId: f.member_id, name: t?.name || f.name, region: t?.region || '', dept: t?.dept || '', tier: t?.tier || '', source: f.source, aiCoachText: f.ai_coach_text,
      situation: f.situation, handlerAnswer: f.handler_answer, status: f.status,
      submittedAt: isoTs(f.submitted_at), answeredAt: isoTs(f.answered_at),
    };
    (f.status === '완료' ? answered : pending).push(item);
  }
  return { regions: [...new Set(coachRows.map((c) => c.region))], pending, answered };
}

async function submitCoachReply(body) {
  const feedbackId = str(body.feedbackId);
  const reply = str(body.reply);
  const coachId = str(body.coachId);
  if (!feedbackId || !reply || !coachId) return { error: 'feedbackId, reply, coachId 가 필요합니다.' };
  const coachRows = await coachRowsOf(coachId);
  if (!coachRows.length&&!isSystemOwner(coachId)) return { error: '활성 교관으로 등록되어 있지 않습니다.' };

  const [f] = await run(db().from('feedbacks').select('*').eq('receipt_no', feedbackId).order('id').limit(1));
  if (!f) return { error: '해당 요청을 찾을 수 없습니다.' };
  if (!COACH_VISIBLE.includes(f.source)) return { error: '답변 가능한 요청 유형이 아닙니다.' };
  if (!isSystemOwner(coachId)&&!covers(coachRows, await findTeacher(f.member_id))) return { error: '담당 지역의 요청이 아닙니다.' };

  const saved=await run(db().from('feedbacks').update({
    handler_answer: reply, status: '완료', handler: coachRows[0]?.name || body.name || coachId, answered_at: new Date().toISOString(),
  }).eq('id',f.id).neq('status','완료').select('id'));
  if(!saved.length)return {error:'이미 답변을 등록한 요청이에요. 답변완료에서 확인해 주세요.',alreadyAnswered:true};
  return { ok: true };
}

export default {
  generateContent, getActivityFeedback, analyzeDistrictData, aiCoach, escalate, getHistory, getAllFeedback, getFeedbackIndex, getOrgAiSnapshot,
  getMyCoach, requestCoach, getMyCoachRequests, getCoachFeedbacks, submitCoachReply,
};
