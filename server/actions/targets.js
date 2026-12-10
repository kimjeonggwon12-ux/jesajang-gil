// 전도 대상자 — 활동 등록의 부산물로 자동 생성·갱신되고, 단계가 바뀔 때마다 이력이 남는다.
import { randomUUID } from 'node:crypto';
import { LESSON_KIND } from '../../shared/lesson-plan.mjs';
import { db, run, selectAll, isDuplicate } from '../lib/db.js';
import { normId, str, kstDate, kstDateTime, fmtTs } from '../lib/util.js';
import { notifyActivityChannel } from '../lib/telegram.js';
import { onStageReached } from '../lib/events.js';
import { findTeacher, findCoaches } from './roster.js';
import { askAiModels } from '../lib/gemini.js';
import { explicitlyInvited, roomScopes, roomTeachers, isRoomManager } from '../lib/room-scope.js';
import { isSystemOwner } from '../lib/system-owner.js';
import { currentActor } from '../lib/request-context.js';
import { targetNamesOf, scrubDeep } from '../lib/name-scrub.js';

export const TARGET_STAGES = ['섭외', '친분', '만남1', '만남2', '상담1', '상담2', '복음방', '센터소개', '센터수강'];

/** 내가 담당(최초 등록·인도자·섬김이 중 하나)인 대상자만 고르는 조건. */
const ownedBy = (nid) => `creator_nid.eq.${nid},leader_nid.eq.${nid},helper_nid.eq.${nid}`;
export const owns = (t, nid) => t.creator_nid === nid || t.leader_nid === nid || t.helper_nid === nid;

export async function findTarget(targetId) {
  const rows = await run(db().from('targets').select('*').eq('target_id', targetId).limit(1));
  return rows[0] || null;
}

async function appendHistory(memberId, targetId, fromStage, toStage, memo) {
  await run(db().from('target_history').insert({
    member_id: memberId, target_id: targetId, changed_at: kstDateTime(),
    from_stage: fromStage || '', to_stage: toStage || '', memo: memo || '',
  }));
  await onStageReached(memberId, targetId, fromStage, toStage);
}

/** 복음방 단계에 도달하면 담당 교관에게 알린다. */
async function notifyGospelRoom(memberId, teacherName, targetName) {
  try {
    const teacher = await findTeacher(memberId);
    const region = teacher?.region || '';
    const coaches = teacher ? await findCoaches(teacher.dept, region) : [];
    const names = coaches.map((c) => c.name).join(', ') || '(담당 교관 미등록)';
    await notifyActivityChannel(`🌱 [복음방 도달] ${region} 지역 담당 교관님(${names}) — ` +
      `${teacherName || memberId}교사님의 전도 대상자 ${targetName}님이 복음방 단계에 도달했습니다.`);
  } catch { /* 알림 실패는 무시 */ }
}

/** 활동에 적힌 역할대로 담당 인도자·섬김이를 이 교사로 배정한다(바뀌면 변경 이력에 한 줄). */
function roleAssignment(target, roles, memberId) {
  const patch = {};
  const log = [];
  const today = kstDate();
  const assign = (role, column, label) => {
    if (!roles.includes(role)) return;
    const old = str(target[column]);
    if (normId(old) === normId(memberId)) return;
    patch[column] = memberId;
    if (old) log.push(`${today} ${label} 변경: ${old} → ${memberId}`);
  };
  assign('인도자', 'leader_id', '담당인도자');
  assign('섬김이', 'helper_id', '담당섬김이');
  if (log.length) patch.teacher_change_log = [target.teacher_change_log, ...log].filter(Boolean).join('; ');
  return patch;
}

/** 활동 등록 때: 같은 이름의 내 담당 대상자가 있으면 갱신, 없으면 새로 만든다. */
export async function upsertTargetFromActivity(activity) {
  try {
    await upsertTargetOnce(activity);
  } catch (e) {
    // 같은 활동 등록이 동시에 두 번 들어와 둘 다 "새 대상자"로 만들려 한 경우: 두 번째는 방금 생긴 대상자를 고친다.
    if (!isDuplicate(e)) throw e;
    await upsertTargetOnce(activity);
  }
}

// 10/30(사용자): "센터수강을 기록했는데 단계 게이지는 그대로 만남" — 단계는 고른 단계·기록한 활동·지금 단계 중 가장 높은 것(자동으로 내리지 않음)
const stageRank = (s) => TARGET_STAGES.indexOf(String(s || '').trim());
export const highestStage = (...list) => list.flat().reduce((best, s) => (stageRank(s) > stageRank(best) ? String(s).trim() : best), '');

async function upsertTargetOnce({ memberId, name, roles, targetName, gender, ageGroup, stage: picked, activities, note, report, date }) {
  const mid = str(memberId);
  if (!mid || !targetName) return;
  const now = kstDateTime();
  const mine = await run(db().from('targets').select('*').or(ownedBy(normId(mid))).order('id'));
  const existing = mine.find((t) => t.target_name.trim() === targetName);
  const stage = highestStage(picked, activities || [], existing ? existing.stage : '') || picked;

  if (existing) {
    const patch = { ...roleAssignment(existing, roles, mid), updated_at: now };
    const stageChanged = stage && stage !== existing.stage;
    if (stageChanged) patch.stage = stage;
    if (gender) patch.gender = gender;
    if (ageGroup) patch.age_group = ageGroup;
    if (report) patch.report_profile = mergeProfile(existing.report_profile, report, date);
    await run(db().from('targets').update(patch).eq('id', existing.id));
    if (stageChanged) {
      await appendHistory(mid, existing.target_id, existing.stage, stage, note);
      if (stage === '복음방') await notifyGospelRoom(mid, name, targetName);
    }
    return;
  }

  const firstStage = stage || TARGET_STAGES[0];
  const fresh = {
    target_id: randomUUID(), creator_id: mid, teacher_name: String(name || ''), target_name: targetName,
    stage: firstStage, memo: note || '', created_at: now, updated_at: now, gender: gender || '', age_group: ageGroup || '',
    leader_id: '', helper_id: '', teacher_change_log: '',
    report_profile: report ? mergeProfile(null, report, date) : null,
  };
  await run(db().from('targets').insert({ ...fresh, ...roleAssignment(fresh, roles, mid) }));
  await appendHistory(mid, fresh.target_id, '', firstStage, '활동 등록으로 자동 생성');
  if (stage === '복음방') await notifyGospelRoom(mid, name, targetName);
}

async function addTarget(body) {
  const mid = str(body.memberId);
  const targetName = str(body.targetName);
  if (!mid || !targetName) return { error: 'memberId, targetName 이 필요합니다.' };
  const stage = TARGET_STAGES.includes(str(body.stage)) ? str(body.stage) : TARGET_STAGES[0];
  const targetId = randomUUID();
  const now = kstDateTime();
  const name = String(body.name || '');
  try {
    await run(db().from('targets').insert({
      target_id: targetId, creator_id: mid, teacher_name: name, target_name: targetName, stage,
      next_meeting_date: String(body.nextMeetingDate || ''), memo: String(body.memo || ''), created_at: now, updated_at: now,
    }));
  } catch (e) {
    if (isDuplicate(e)) return { error: '이미 같은 이름으로 등록한 대상자가 있습니다.' };
    throw e;
  }
  await appendHistory(mid, targetId, '', stage, '대상자 등록');
  if (stage === '복음방') await notifyGospelRoom(mid, name, targetName);
  return { ok: true, targetId };
}

const toTarget = (t) => ({
  targetId: t.target_id, targetName: t.target_name, stage: t.stage,
  nextMeetingDate: t.next_meeting_date, memo: t.memo,
  createdAt: fmtTs(t.created_at), updatedAt: fmtTs(t.updated_at),
  completed: t.completed, gender: t.gender, ageGroup: t.age_group,
  leaderId: t.leader_id, helperId: t.helper_id, teacherChangeLog: t.teacher_change_log,
  goalCohort: t.goal_cohort || '', goalPlan: t.goal_plan || '', goalPlanAt: fmtTs(t.goal_plan_at), goalPlanBasis: t.goal_plan_basis || '',
  swot: t.swot || null, swotAt: fmtTs(t.swot_at), swotAi: t.swot_ai || '', swotAiAt: fmtTs(t.swot_ai_at),
  reportProfile: t.report_profile || null,
});

const toHistory = (h) => ({ changedAt: fmtTs(h.changed_at), fromStage: h.from_stage, toStage: h.to_stage, memo: h.memo });
const newestFirst = (a, b) => (a.changedAt < b.changedAt ? 1 : -1);

/** 내 담당 대상자 목록(다음 만남이 가까운 순, 날짜 없는 것은 뒤) + 내가 남긴 단계 이력. */
async function getTargets(body) {
  const mid = str(body.memberId);
  if (!mid) return { error: 'memberId 가 필요합니다.' };
  const nid = normId(mid);
  const targets = await selectAll(() => db().from('targets').select('*').or(ownedBy(nid)).order('id'));
  const rows = targets.map((t) => ({ ...toTarget(t), history: [] }));
  const byId = new Map(rows.map((t) => [t.targetId, t]));

  // 목록 화면은 단계 이력을 쓰지 않는다. 이전 클라이언트의 기본 응답은 유지한다.
  const history = rows.length && body.includeHistory !== false
    ? await selectAll(() => db().from('target_history').select('target_id, changed_at, from_stage, to_stage, memo').eq('nid', nid).order('id')) : [];
  for (const h of history) byId.get(h.target_id.trim())?.history.push(toHistory(h));
  for (const t of rows) t.history.sort(newestFirst);
  // 11/18(사용자): 섭외자 그리드 지시어 — 피드백방을 만들었는지(담당 교사가 방 멤버인지), 수업 계획표를 한 번이라도 적었는지
  const ids = rows.map((t) => t.targetId).filter(Boolean);
  for (let i = 0; i < ids.length; i += 80) {
    const part = ids.slice(i, i + 80);
    const [mem, lp] = await Promise.all([
      run(db().from('target_room_members').select('target_id').eq('nid', nid).in('target_id', part)).catch(() => []),
      run(db().from('target_ai_notes').select('target_id').eq('kind', LESSON_KIND).in('target_id', part)).catch(() => []),
    ]);
    for (const m of mem) { const t = byId.get(String(m.target_id).trim()); if (t) t.hasRoom = true; }
    for (const n of lp) { const t = byId.get(String(n.target_id).trim()); if (t) t.lessonN = (t.lessonN || 0) + 1; }
  }

  rows.sort((a, b) => {
    if (!a.nextMeetingDate && !b.nextMeetingDate) return 0;
    if (!a.nextMeetingDate) return 1;
    if (!b.nextMeetingDate) return -1;
    return a.nextMeetingDate < b.nextMeetingDate ? -1 : 1;
  });
  return { rows, stages: TARGET_STAGES };
}

// ── 활동 보고 틀 (2026-10-23) ── app.html rpPayload 와 같은 칸. 섭외자마다 잘 안 바뀌는 칸은 targets.report_profile 에 모은다.
// 10/30(사용자): 센터 수강생은 "○월 개강 ○○센터 ○○○기" + 수강 과정(course: 초등·중등·고등·수료)
const RP_TEXT = { tier: 10, title: 60, center: 60, enroll: 4, cohortNo: 12, course: 10, age: 3, faith: 30, recruitType: 30, phone4: 4, time: 30, nextDate: 10, request: 500, eduTotal: 3, eduWeekly: 10, lesson: 120, stageMark: 4 };
const RP_MAPS = { team: ['leader', 'mentor', 'teacher', 'counselor', 'helper', 'leaf', 'comm'], checks: ['affil', 'mapal', 'bible', 'record'], plan: ['mapal', 'teacherIntro', 'bibleRoom', 'centerIntro', 'interview'] };
const RP_PROFILE_KEYS = ['center', 'enroll', 'cohortNo', 'course', 'age', 'faith', 'recruitType', 'phone4', 'eduWeekly', 'stageMark', 'team', 'checks', 'plan'];
/** 앱이 보낸 보고 칸 → 정해진 칸만, 길이 제한. 보내지 않은 칸은 빠진다(프로필의 기존 값을 지우지 않게). */
export function cleanReport(v) {
  if (!v || typeof v !== 'object') return null;
  const o = {};
  for (const [k, n] of Object.entries(RP_TEXT)) if (v[k] !== undefined) o[k] = String(v[k] == null ? '' : v[k]).trim().slice(0, n);
  for (const [k, keys] of Object.entries(RP_MAPS)) {
    if (!v[k] || typeof v[k] !== 'object') continue;
    o[k] = Object.fromEntries(keys.map((x) => [x, str(v[k][x]).slice(0, 60)]));
  }
  if (Array.isArray(v.lessons)) o.lessons = v.lessons.slice(-60).map((l) => ({ date: str(l && l.date).slice(0, 10), title: str(l && l.title).slice(0, 120) })).filter((l) => l.title);
  return o;
}
function mergeProfile(prev, report, date) {
  const p = { ...(prev || {}) };
  for (const k of RP_PROFILE_KEYS) {
    if (report[k] === undefined) continue;
    p[k] = typeof report[k] === 'object' ? { ...(p[k] || {}), ...report[k] } : report[k];
  }
  // 10/30: 앱에서 누적 교육 제목을 한 줄씩 고쳤으면(report.lessons) 그 목록으로 바꾼 뒤 오늘 제목을 붙인다
  const lessons = Array.isArray(report.lessons) ? report.lessons.slice(-60) : Array.isArray(p.lessons) ? p.lessons.slice(-60) : [];
  const last = lessons[lessons.length - 1];
  // 11/10: 앱이 오늘 제목을 제자리에 넣어 보냈으면 다시 붙이지 않음
  const placed = Array.isArray(report.lessons) && lessons.some((l) => l.title === report.lesson && l.date === date);
  if (report.lesson && !placed && !(last && last.title === report.lesson)) lessons.push({ date, title: report.lesson });
  p.lessons = lessons;
  return p;
}

/**
 * 10/30(사용자): 수정·재보고에서 섭외자 이름을 고치면 — 내 담당 섭외자 이름과, 내가 그 이름으로 남긴 다른 기록 이름도 함께 바꾼다.
 * 새 이름의 섭외자가 이미 따로 있으면 섭외자 행은 건드리지 않는다(둘이 섞이지 않게) — 이 기록 이름만 바뀐다.
 */
export async function renameTargetForOwner(memberId, oldName, newName) {
  const mid = str(memberId), from = str(oldName), to = str(newName);
  if (!mid || !from || !to || from === to) return;
  const mine = await run(db().from('targets').select('id, target_name').or(ownedBy(normId(mid))).order('id'));
  const src = mine.find((x) => x.target_name.trim() === from);
  if (!src || mine.some((x) => x.target_name.trim() === to)) return;
  await run(db().from('targets').update({ target_name: to, updated_at: kstDateTime() }).eq('id', src.id));
  await run(db().from('activities').update({ target_name: to }).eq('nid', normId(mid)).eq('target_name', from));
}

/** 고친 기록의 활동이 지금 단계보다 높으면 섭외자 단계를 올린다(10/30). */
export async function raiseStageFromActivity(memberId, targetName, activities, note) {
  const mid = str(memberId);
  const mine = await run(db().from('targets').select('id, target_id, stage, target_name').or(ownedBy(normId(mid))).order('id'));
  const t = mine.find((x) => x.target_name.trim() === String(targetName || '').trim());
  if (!t) return;
  const next = highestStage(activities || [], t.stage);
  if (!next || next === t.stage) return;
  await run(db().from('targets').update({ stage: next, updated_at: kstDateTime() }).eq('id', t.id));
  await appendHistory(mid, t.target_id, t.stage, next, note || '');
}

/** 고친 보고 기록 → 그 섭외자 프로필. 보낸 칸만 덮고, 누적 교육 제목은 이 기록(같은 날짜·옛 제목)의 제목만 바꾼다. */
export async function updateProfileFromEdit(memberId, targetName, report, date, oldLesson) {
  const mine = await run(db().from('targets').select('id, target_name, report_profile').or(ownedBy(normId(memberId))).order('id'));
  const target = mine.find((x) => x.target_name.trim() === targetName);
  if (!target) return;
  const { lesson, ...rest } = report;
  const p = mergeProfile(target.report_profile, rest, date);
  // 11/10: 앱이 누적 제목 목록을 통째로(이 기록 제목도 제자리에) 보냈으면 그대로 둔다
  if (lesson !== undefined && !Array.isArray(rest.lessons)) {
    const same = p.lessons.findIndex((l) => l.date === date && l.title === oldLesson);
    const at = same >= 0 ? same : p.lessons.findIndex((l) => l.title === oldLesson);
    if (oldLesson && at >= 0) { if (lesson) p.lessons[at] = { ...p.lessons[at], date, title: lesson }; else p.lessons.splice(at, 1); }
    else if (lesson && !p.lessons.some((l) => l.title === lesson)) p.lessons.push({ date, title: lesson });
  }
  await run(db().from('targets').update({ report_profile: p }).eq('id', target.id));
}

const SWOT_TEXT = ['s', 'w', 'o', 't', 'so', 'st', 'wo', 'wt'];
const SWOT_CELLS = ['so', 'st', 'wo', 'wt'];
/** 앱이 보낸 SWOT → 정해진 칸만, 길이 제한. 내용이 하나도 없으면 null. */
function cleanSwot(v) {
  if (!v || typeof v !== 'object') return null;
  const o = {};
  for (const k of SWOT_TEXT) o[k] = String(v[k] == null ? '' : v[k]).trim().slice(0, 1500);
  const n = v.next && typeof v.next === 'object' ? v.next : {};
  o.next = {
    cell: SWOT_CELLS.includes(str(n.cell)) ? str(n.cell) : '',
    text: str(n.text).slice(0, 300),
    date: /^\d{4}-\d{2}-\d{2}$/.test(str(n.date)) ? str(n.date) : '',
  };
  return SWOT_TEXT.some((k) => o[k]) || o.next.text ? o : null;
}

async function updateTarget(body) {
  const mid = str(body.memberId);
  const targetId = str(body.targetId);
  if (!mid || !targetId) return { error: 'memberId, targetId 가 필요합니다.' };
  const target = await findTarget(targetId);
  if (!target) return { error: '해당 대상자를 찾을 수 없습니다.' };
  if (!owns(target, normId(mid))) return { error: '본인 소유의 전도 대상자가 아닙니다.' };

  const patch = { updated_at: kstDateTime() };
  const newStage = body.stage !== undefined && TARGET_STAGES.includes(String(body.stage)) && String(body.stage) !== target.stage
    ? String(body.stage) : null;
  if (newStage) patch.stage = newStage;
  if (body.nextMeetingDate !== undefined) patch.next_meeting_date = String(body.nextMeetingDate);
  if (body.memo !== undefined) patch.memo = String(body.memo);
  if (body.completed !== undefined) patch.completed = !!body.completed;
  // 2026-10-20: '○월 개강 인도 목표'('2026-11', 빈 값 = 목표 없음). 목표 달이 바뀌면 예전 AI 계획은 지운다.
  if (body.goalCohort !== undefined) {
    const goal = GOAL_RE.test(str(body.goalCohort)) ? str(body.goalCohort) : '';
    patch.goal_cohort = goal;
    if (goal !== (target.goal_cohort || '')) { patch.goal_plan = ''; patch.goal_plan_at = null; patch.goal_plan_basis = ''; }   // 지난 계획은 target_ai_notes에 남아 다음 설계 때 읽힌다
  }
  // 2026-10-22: SWOT 분석(섭외자 한 명당 한 장). 모두 비우면 지운다.
  if (body.swot !== undefined) {
    patch.swot = cleanSwot(body.swot);
    patch.swot_at = patch.swot ? patch.updated_at : null;
  }
  await run(db().from('targets').update(patch).eq('id', target.id));

  if (newStage) {
    await appendHistory(mid, targetId, target.stage, newStage, String(body.memo || ''));
    if (newStage === '복음방') await notifyGospelRoom(mid, target.teacher_name, target.target_name);
  }
  return { ok: true };
}

/** 대상자와 이름이 같고, 담당자(등록·인도·섬김) 중 한 명이 쓴 활동 기록. */
export async function activitiesAbout(target) {
  const owners = new Set([target.creator_id, target.leader_id, target.helper_id].filter((id) => str(id)).map(normId));
  if (!target.target_name.trim() || !owners.size) return [];
  const rows = await selectAll(() => db().from('activities').select('*').in('nid', [...owners]).order('id'));
  return rows.filter((a) => a.target_name.trim() === target.target_name.trim());
}

/** 대상자 한 명의 누적 일지: 단계 이력 + 담당자들이 남긴 활동 기록. */
async function getTargetJournal(body) {
  const mid = str(body.memberId);
  const targetId = str(body.targetId);
  if (!mid || !targetId) return { error: 'memberId, targetId 가 필요합니다.' };
  const row = await findTarget(targetId);
  if (!row) return { error: '해당 대상자를 찾을 수 없습니다.' };
  if (!owns(row, normId(mid))) return { error: '본인 담당의 전도 대상자가 아닙니다.' };

  const [history, activities] = await Promise.all([
    run(db().from('target_history').select('*').eq('target_id', targetId).order('id')),
    activitiesAbout(row),
  ]);
  const journal = activities.map((a) => ({
    submittedAt: fmtTs(a.submitted_at), writerName: a.name, writerId: a.member_id,
    roles: a.roles, activityItem: a.activities.join(', '),
    stage: a.target_stage, note: a.special_note, todayWork: a.today_work, nextWork: a.next_work,
  })).sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1));

  return {
    target: { ...toTarget(row), targetId, creatorId: row.creator_id },
    stageHistory: history.map(toHistory).sort(newestFirst),
    journal,
    stages: TARGET_STAGES,
  };
}

// ── 개강 인도 계획 (2026-10-20) ── 목표 개강 달까지 친분 → … → 센터 인도를 단계별 '흐름'으로.
// 구체적인 대화·상황 피드백은 AI 상담 코너, 최종 계획은 담당 교관과 상의하도록 화면이 안내한다.

const GOAL_RE = /^\d{4}-\d{2}$/;
const FLOW = '친분 → 만남(1·2) → 상담(1·2) → 복음방 → 센터 소개 → 센터 인도';

async function planCohortLead(body) {
  const mid = str(body.memberId);
  const targetId = str(body.targetId);
  if (!mid || !targetId) return { error: 'memberId, targetId 가 필요합니다.' };
  const target = await findTarget(targetId);
  if (!target) return { error: '해당 대상자를 찾을 수 없습니다.' };
  if (!owns(target, normId(mid))) return { error: '본인 담당의 전도 대상자가 아닙니다.' };
  const goal = str(target.goal_cohort);
  if (!GOAL_RE.test(goal)) return { error: '먼저 몇 월 개강으로 인도할지 체크해 주세요.' };

  const today = kstDate();
  const [gy, gm] = goal.split('-').map(Number);
  const op = openingOf(target);
  const openAt = op ? Date.parse(op.date + 'T00:00:00Z') : Date.UTC(gy, gm - 1, 1);
  const weeks = Math.max(0, Math.round((openAt - Date.parse(today + 'T00:00:00Z')) / (7 * 864e5)));
  const d = await targetDossier(target, mid);

  const prompt = [
    `당신은 교회 전도 교사를 돕는 전도 코치입니다. 아래 대상자를 ${gm}월 개강 때 센터에 인도하도록 '흐름' 위주의 인도 계획을 설계하세요.`,
    '',
    op ? `- 오늘: ${today} / 목표: ${gy}년 ${gm}월 개강 — ${op.center || '다른 지역 센터'}, 개강일 ${op.date}(남은 기간 약 ${weeks}주). 전주 전도부의 개강 일정·계획이 아니라 이 센터 일정에 맞춰 인도하는 경우입니다.${op.note ? ' 센터 일정: ' + cut(op.note, 600) : ''}` : `- 오늘: ${today} / 목표: ${gy}년 ${gm}월 개강(개강일은 그 달 초로 보고, 남은 기간 약 ${weeks}주)`,
    `- 대상자: ${[target.gender, target.age_group].filter(Boolean).join(' ') || '정보 없음'} / 지금 단계: ${target.stage || '섭외'} / 처음 등록: ${fmtTs(target.created_at).slice(0, 10) || '모름'}`,
    target.memo ? `- 대상자 메모: ${cut(target.memo, 1000)}` : '',
    `- 단계 순서: ${FLOW}`,
    '',
    '[지금까지의 기록 전부 — 오래된 것부터]',
    '■ 활동 기록', ...d.acts,
    '■ 교사가 파악한 정보(가족·직장·관심사·고민 등)', ...(d.info.length ? d.info : ['(없음)']),
    '■ 단계 변경 이력', ...d.history,
    '■ AI 상담·교관 답변', ...d.coaching,
    '■ 이전에 받은 AI 계획·피드백', ...d.notes,
    '',
    '규칙:',
    '1. 위 기록을 처음부터 끝까지 모두 종합하세요. 이 사람이 어떤 반응을 보였고 어디서 막혔는지, 교관·AI가 앞서 한 조언을 반영해 계획을 세우세요. 이전 계획이 있으면 무엇이 달라졌는지 "전체 흐름"에 한 줄로 쓰세요.',
    '2. 지금 단계부터 센터 인도까지 단계마다 "언제까지(날짜 또는 몇째 주)", "이 단계의 목표", "흐름 한두 줄"을 짧게 쓰세요. 이미 지난 단계는 쓰지 마세요.',
    '3. 구체적인 대화 멘트나 세부 전술은 쓰지 마세요(그건 따로 상담합니다). 전체 흐름과 시기 배분에 집중하세요.',
    '4. 남은 기간이 빠듯하면 솔직하게 말하고, 다음 개강으로 미루는 선택지도 한 줄로 알려 주세요.',
    '5. 한국어, 1000자 안팎. 반드시 아래 3개 마크다운 제목만 정확히 그대로 쓰세요:',
    '## 🗺️ 전체 흐름', '## 📅 단계별 계획', '## ⚠️ 놓치기 쉬운 점',
    '"단계별 계획" 안에서는 단계마다 "### 친분 — ~10/26" 처럼 소제목을 달고 그 아래 "- " 줄로 쓰세요.',
  ].filter((l) => l !== '').join('\n');

  const text = await askAiModels(prompt, PLAN_MODELS);
  const at = kstDateTime();
  if (!text.startsWith('⚠️')) {
    await run(db().from('targets').update({ goal_plan: text, goal_plan_at: at, goal_plan_basis: d.basis }).eq('id', target.id));
    await addTargetAiNote(target.target_id, mid, '개강 인도 계획', `${gm}월 개강 목표 · ${target.stage || '섭외'} 단계 · ${d.basis}`, text);
  }
  return { text, goalPlanAt: at, basis: d.basis };
}

// ── 섭외자 한 사람 화면(2026-10-25, 내 활동 보고) ── HEARTS(AI상담·교관 답) 누적 + 지금까지 받은 AI 개강 계획 누적. 새것부터.
// 11/18(사용자): 섭외자마다 '다른 지역 센터 개강'을 따로 둘 수 있게 — report_profile.opening = { center, date(YYYY-MM-DD), note }.
//   있으면 AI가 전주 전도부 개강(그 달 초) 대신 이 센터·개강일 기준으로 계획한다. 없으면(다른 교사 전부) 예전 그대로.
function openingOf(target) {
  const o = (target && target.report_profile && target.report_profile.opening) || null;
  return o && /^d{4}-d{2}-d{2}$/.test(String(o.date || '')) ? o : null;
}
function goalText(target, empty) {
  if (!target.goal_cohort) return empty;
  const o = openingOf(target), base = `${Number(target.goal_cohort.slice(5))}월 개강 센터 인도`;
  return o ? `${base}(${o.center || '다른 지역 센터'}, 개강일 ${Number(o.date.slice(5, 7))}/${Number(o.date.slice(8))} — 전주 전도부 개강 일정이 아님)` : base;
}

async function getTargetFile(body) {
  const mid = str(body.memberId);
  const target = await roomEditableTarget(mid, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  const owner = isOwnerOf(target, mid);   // 11/30(2차): HEARTS 상담 원문은 담당 교사만
  const [coach, plans] = await Promise.all([
    owner ? coachingAbout(target, mid) : Promise.resolve([]),
    run(db().from('target_ai_notes').select('*').eq('target_id', target.target_id).eq('kind', '개강 인도 계획').order('id', { ascending: false })).catch(() => []),
  ]);
  return viewerSafe(target, mid, {
    hearts: coach.reverse().map((f) => ({ at: fmtTs(f.submitted_at), source: f.source, situation: f.situation, ai: f.ai_coach_text, handler: f.handler, answer: f.handler_answer, status: f.status })),
    plans: plans.map((n) => ({ at: fmtTs(n.created_at), input: n.input, text: n.text })),
  });
}

// ── 사례로 남기기 (2026-10-25) ── 사용자: "센터를 보내면 성공 사례를 써야 하는데 이것도 일이잖아 — 사례 서식에 맞추어 사례 글이 나오도록".
// 그 사람의 누적 기록 전부 → 사례 틀 7항목 초안. 앱은 이 초안으로 사례 글쓰기 화면을 열고, 교사가 다듬어 올린다(바로 올리지 않음).
// ⚠️ 항목 제목은 app.html CASE_SECTIONS 와 같아야 틀로 다시 열린다.
const CASE_SECTIONS = [
  ['마음 사기 · 친분', '첫 만남 · 공감 · 소망 심기'],
  ['단계 향상 방법', '섭외 → 친분 → 만남 → 상담 → 복음방'],
  ['경계 낮추기 · 방해 극복', '신뢰 쌓기 · 방해 요소와 이겨 낸 방법'],
  ['교사 연결', '연결 방법 · 교사 컨셉'],
  ['성경 띄우기', '기간 띄우기 · 동기 부여'],
  ['센터 소개', '시기 · 방법 · 소개 멘트'],
  ['깨달은 점', '감사 · 배운 점'],
];
const CASE_AI_DAILY = 5;
const CASE_AI_KIND = '사례 초안';

async function writeCaseDraft(body) {
  const mid = str(body.memberId);
  const target = await roomEditableTarget(mid, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  const today = kstDate();
  const used = await run(db().from('target_ai_notes').select('id').eq('member_id', mid).eq('kind', CASE_AI_KIND).gte('created_at', `${today} 00:00:00`));
  if (used.length >= CASE_AI_DAILY) return { error: `사례 초안은 하루 ${CASE_AI_DAILY}번까지예요. 내일 다시 만들어 보세요.` };
  const d = await targetDossier(target, mid);
  const who = `${target.gender || ''}${target.age_group ? ' ' + target.age_group : ''}`.trim() || '섭외자';
  const prompt = [
    '당신은 교회 전도 교사의 "센터 등록 성공 사례" 글을 대신 정리해 주는 편집자입니다. 아래 기록만 근거로, 교사 본인이 1인칭으로 쓴 사례 글 초안을 만드세요.',
    '',
    `- 섭외자: ${who} / 지금 단계: ${target.stage || '섭외'} / 처음 등록: ${day(target.created_at) || '모름'}`,
    '',
    '[지금까지의 기록 전부 — 오래된 것부터]',
    '■ 활동 기록', ...d.acts,
    '■ 교사가 파악한 정보(가족·직장·관심사·고민 등)', ...(d.info.length ? d.info : ['(없음)']),
    '■ 단계 변경 이력', ...d.history,
    '■ AI 상담·교관 답변', ...d.coaching,
    '■ 이전에 받은 AI 계획·피드백', ...d.notes,
    '',
    '규칙:',
    '1. 기록에 있는 사실만 쓰세요. 기록에 없는 일(날짜·멘트·사건)을 지어내지 마세요. 그 항목에 쓸 기록이 없으면 "(기록 없음 — 직접 채워 주세요)" 한 줄만 쓰세요.',
    '2. 섭외자 실명은 쓰지 말고 "그분", "○○님"처럼 쓰세요. 함께한 교사·섬김이 이름도 역할로만 쓰세요.',
    '3. 다른 교사가 읽고 따라 할 수 있게, 단계마다 무엇을 했고 상대가 어떻게 반응했는지 구체적으로 쓰세요. 항목마다 2~5문장.',
    '4. 맨 첫 줄은 "제목: " 다음에 30자 안쪽 제목(예: 세 번 거절당한 분이 센터에 오시기까지).',
    '5. 그 다음부터 아래 7개 항목 머리줄을 글자 하나 바꾸지 말고 이 순서대로 쓰고, 머리줄 바로 아래에 내용을 쓰세요. 마크다운 기호(#, *, -)는 쓰지 마세요.',
    ...CASE_SECTIONS.map(([t, s], i) => `${i + 1}. ${t} (${s})`),
  ].join('\n');
  const text = await askAiModels(prompt, PLAN_MODELS);
  if (text.startsWith('⚠️')) return { error: text.replace(/^⚠️\s*/, '') };
  // 머리줄을 틀 제목 그대로 맞춰 다시 짓는다(AI가 번호·괄호를 조금 바꿔도 앱 틀로 열리게)
  const lines = text.replace(/\*\*/g, '').split('\n');
  const tl = lines.find((l) => /^\s*제목\s*[:：]/.test(l));
  const title = tl ? tl.replace(/^\s*제목\s*[:：]\s*/, '').trim().slice(0, 80) : '';
  const sec = CASE_SECTIONS.map(() => []);
  let cur = -1;
  for (const l of lines) {
    if (l === tl) continue;
    const m = l.match(/^\s*#*\s*(\d)\s*[.)]\s*(.+)$/);
    const idx = m ? CASE_SECTIONS.findIndex(([t]) => m[2].replace(/\s/g, '').startsWith(t.replace(/\s/g, ''))) : -1;
    if (idx >= 0) { cur = idx; continue; }
    if (cur >= 0) sec[cur].push(l);
  }
  const bodyText = CASE_SECTIONS.map(([t, s], i) => `${i + 1}. ${t} (${s})\n${sec[i].join('\n').trim()}`).join('\n\n');
  if (!sec.some((x) => x.join('').trim())) return { error: 'AI가 사례 틀대로 쓰지 못했어요. 한 번 더 눌러 주세요.' };
  await addTargetAiNote(target.target_id, mid, CASE_AI_KIND, `${target.stage || '섭외'} 단계 · ${d.basis}`, text);
  return { title, body: bodyText, basis: d.basis };
}


// ── 대상자 한 사람의 누적 기록 (2026-10-20) ──
// 사용자: "최근 한 건 말고, 지금까지 그 사람에 대한 기록을 총합하여 — 과거 AI 코칭 기록 등을 누적 또 누적하여".
// 활동 기록 전부 + 단계 이력 + 그 사람 이야기가 든 AI 상담·교관 답 + 이전 AI 계획·활동 AI 피드백(target_ai_notes).

// 무료 등급 gemini-3-flash-preview(AI상담 기본 모델)는 하루 20회라 여기서는 쓰지 않는다(AI상담 한도를 지키려고).
const PLAN_MODELS = ['gemini-3.5-flash', 'gemini-3.8-flash'];
const cut = (s, n) => { const t = String(s == null ? '' : s).trim(); return t.length > n ? t.slice(0, n) + '…' : t; };
const maskName = (s) => { const t = String(s || '').trim(); return t.length <= 1 ? t : t.length === 2 ? t[0] + '*' : t[0] + '*'.repeat(t.length - 2) + t.at(-1); };
const day = (v) => fmtTs(v).slice(0, 10);

/** 새것부터 budget 글자까지만 남기고(넘치면 오래된 것을 줄인다) 다시 오래된 순으로. */
function keepNewest(lines, budget) {
  const out = [];
  let used = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    used += lines[i].length;
    if (used > budget) { out.unshift(`- (그 전 기록 ${i + 1}건은 길어서 생략)`); break; }
    out.unshift(lines[i]);
  }
  return out.length ? out : ['- 없음'];
}

export async function addTargetAiNote(targetId, memberId, kind, input, text) {
  try {
    await run(db().from('target_ai_notes').insert({ target_id: targetId, member_id: memberId, kind, input: cut(input, 2000), text, created_at: kstDateTime() }));
  } catch { /* 기록 실패가 AI 답을 막지는 않는다 */ }
}

/** 이 교사가 담당하는 대상자인지 확인한 뒤의 대상자 행(아니면 null). */
// 11/30(사용자·총무님): 피드백방 공동 편집 — 담당 교사뿐 아니라 그 방에 초대된 분(비교사 손님 포함)도
//   피드백 기록·수업 계획표·AI 기능(감동주기·컨셉 짜기·종합 피드백 등)을 함께 쓰고 고친다. 누가 썼는지는 member_id로 남는다.
export async function roomEditableTarget(memberId, targetId) {
  if (!str(targetId)) return null;
  const actor = currentActor();
  const nid = normId((actor && actor.nid) || memberId);
  if (!nid) return null;
  const t = await findTarget(str(targetId));
  if (!t) return null;
  if (actor && actor.guest) { if (actor.roomId !== t.target_id) return null; }
  else if (owns(t, nid) || isSystemOwner(nid)) return t;   // 11/30(사용자): 앱 관리자도 방에서 함께 씀
  const [m] = await run(db().from('target_room_members').select('*').eq('target_id', t.target_id).eq('nid', nid).limit(1));
  if (m && explicitlyInvited(m)) return t;
  if (actor && actor.guest) return null;
  // 11/30(사용자): 방을 볼 수 있는 담당 관리자(상담 이상 단계 방)도 함께 쓴다 — getTargetRoom 의 access() 와 같은 기준
  const [scopes, teachers] = await Promise.all([roomScopes(str(memberId) || nid), roomTeachers([t])]);
  return isRoomManager(t, scopes, teachers.get(t.creator_nid)) ? t : null;
}
// 11/30(2차): 담당 교사가 아닌 분에게 주는 응답은 피드백방 기록과 같이 섭외자·담당 교사 이름과 연락처를 지운다
async function viewerSafe(target, memberId, out) {
  const actor = currentActor();
  const nid = normId((actor && actor.nid) || memberId);
  if (!(actor && actor.guest) && owns(target, nid)) return out;
  return scrubDeep(out, await targetNamesOf([target.creator_id, target.leader_id, target.helper_id].filter(Boolean), [target.target_name]));
}
const isOwnerOf = (target, memberId) => { const actor = currentActor(); return !(actor && actor.guest) && owns(target, normId((actor && actor.nid) || memberId)); };
export async function ownedTarget(memberId, targetId) {
  if (!str(memberId) || !str(targetId)) return null;
  const t = await findTarget(str(targetId));
  return t && owns(t, normId(memberId)) ? t : null;
}

/** 이 대상자 이야기가 든 AI상담(HEARTS)·교관 요청 — 오래된 것부터. */
export async function coachingAbout(target, mid) {
  const name = target.target_name.trim();
  const owners = [...new Set([target.creator_id, target.leader_id, target.helper_id, mid].filter((id) => str(id)).map(normId))];
  const [mine, feedbacks] = await Promise.all([
    run(db().from('targets').select('target_name').or(ownedBy(normId(mid)))),
    selectAll(() => db().from('feedbacks').select('*').in('nid', owners).order('id')),
  ]);
  // AI상담·교관 요청의 '상황'에는 보통 "대상자: 홍*동"처럼 가린 이름이 들어간다 — 내 대상자 중 가린 이름이 겹치면 실명으로만 찾는다.
  const m = maskName(name);
  const maskUnique = mine.filter((t) => maskName(t.target_name) === m).length <= 1;
  const about = (s) => !!name && (s.includes(name) || (maskUnique && m.length > 1 && s.includes(m)));
  return feedbacks.filter((f) => about(String(f.situation || ''))).sort((a, b) => (String(a.submitted_at) < String(b.submitted_at) ? -1 : 1));
}

// 기존 keepNewest와 같은 UTF-16 문자 예산·생략 건수. 최신 본문이 충분하면 더 읽지 않는다.
async function dossierLines(loadPage, lineOf, budget) {
  const newest=[];let offset=0,used=0,total=0;
  while (true) {
    const page=await loadPage(offset); total=page.total;
    for (const row of page.rows) {
      const line=lineOf(row);used+=line.length;
      if(used>budget)return {lines:[`- (그 전 기록 ${total-newest.length}건은 길어서 생략)`,...newest.reverse()],total};
      newest.push(line);
    }
    offset+=page.rows.length;
    if(!page.rows.length || offset>=total)break;
  }
  return {lines:newest.length?newest.reverse():['- 없음'],total};
}
const dossierActLine=a=>'- '+[
  day(a.submitted_at),a.roles.length&&`[${a.roles.join('·')}]`,a.activities.join(', '),a.target_stage&&`(단계: ${a.target_stage})`,
  a.consult_title&&`상담 제목: ${a.consult_title}`,a.gospel_subject&&`과목: ${a.gospel_subject}`,
  a.reaction&&`반응: ${a.reaction}${a.reaction_note?` — ${a.reaction_note}`:''}`,
  a.today_work&&`한 일: ${cut(a.today_work,600)}`,a.next_work&&`다음: ${cut(a.next_work,300)}`,a.special_note&&`특이사항: ${cut(a.special_note,300)}`,
].filter(Boolean).join(' / ');
const dossierCoachLine=f=>[`- ${day(f.submitted_at)} [${f.source}] 상황: ${cut(f.situation,400)}`,
 f.ai_coach_text&&`  AI 답: ${cut(f.ai_coach_text,1500)}`,f.handler_answer&&`  교관 답(${f.handler||'교관'}): ${cut(f.handler_answer,1200)}`].filter(Boolean).join('\n');
async function dossierActivityLines(target,budget) {
  const owners=[...new Set([target.creator_id,target.leader_id,target.helper_id].filter(id=>str(id)).map(normId))];
  if(!target.target_name.trim() || !owners.length)return {lines:['- 없음'],total:0};
  const [last]=await run(db().from('target_dossier_activities').select('id').in('nid',owners).eq('target_key',target.target_name.trim()).order('id',{ascending:false}).limit(1));
  if(!last)return {lines:['- 없음'],total:0};
  return dossierLines(async offset=>{
    const {data,error,count}=await db().from('target_dossier_activities').select('*',{count:'exact'}).in('nid',owners)
      .eq('target_key',target.target_name.trim()).lte('id',last.id).order('submitted_at',{ascending:false,nullsFirst:true}).order('id',{ascending:false}).range(offset,offset+99);
    if(error)throw new Error(error.message);
    return {rows:data,total:count};
  },dossierActLine,budget);
}
async function dossierCoachingLines(target,mid,budget) {
  const name=target.target_name.trim(),mask=maskName(name);
  const owners=[...new Set([target.creator_id,target.leader_id,target.helper_id,mid].filter(id=>str(id)).map(normId))];
  const mine=await run(db().from('targets').select('target_name').or(ownedBy(normId(mid))));
  const unique=mine.filter(t=>maskName(t.target_name)===mask).length<=1;
  let through=null;
  return dossierLines(async offset=>{
    const page=await run(db().rpc('target_coaching_page',{p_owners:owners,p_name:name,p_mask:mask,p_unique:unique,p_offset:offset,p_limit:20,p_through:through}));
    through=page.through;return page;
  },dossierCoachLine,budget);
}
// 기존 단일 조회의 Data API 상한 범위는 ID 색인으로 보존하고 필요한 본문만 가져온다.
async function dossierIndexedLines(table,index,columns,lineOf,budget) {
  const ids=index.map(r=>r.id).reverse();
  return dossierLines(async offset=>({total:ids.length,rows:offset>=ids.length?[]:await run(db().from(table).select(columns).in('id',ids.slice(offset,offset+20)).order('id',{ascending:false}))}),lineOf,budget);
}
export async function targetDossier(target,mid,budget={}) {
  const B={acts:30000,history:4000,coaching:15000,notes:12000,info:20000,...budget};
  const [acts,history,notes,coach]=await Promise.all([
    dossierActivityLines(target,B.acts),
    (async()=>{
      const index=await run(db().from('target_history').select('id').eq('target_id',target.target_id).order('id'));
      return dossierIndexedLines('target_history',index,'changed_at,from_stage,to_stage,memo',h=>`- ${day(h.changed_at)} ${h.from_stage||'(처음)'} → ${h.to_stage}${h.memo?` (${cut(h.memo,200)})`:''}`,B.history);
    })(),
    (async()=>{
      const index=await run(db().from('target_ai_notes').select('id,kind').eq('target_id',target.target_id).order('id'));
      const [info,previous]=await Promise.all([
        dossierIndexedLines('target_ai_notes',index.filter(n=>n.kind===INFO_KIND),'created_at,input,text',n=>`- ${day(n.created_at)} [${n.input||'기타'}] ${cut(n.text,1500)}`,B.info),
        dossierIndexedLines('target_ai_notes',index.filter(n=>n.kind!==INFO_KIND&&n.kind!==MASTER_KIND&&n.kind!==LESSON_KIND),'created_at,kind,input,text',n=>`- ${day(n.created_at)} [${n.kind}] ${cut(n.input,300)}\n  ${cut(n.text,2500).replace(/\n/g,'\n  ')}`,B.notes),
      ]);return {info,previous};
    })().catch(()=>({info:{lines:['- 없음'],total:0},previous:{lines:['- 없음'],total:0}})),
    dossierCoachingLines(target,mid,B.coaching),
  ]);
  return {acts:acts.lines,history:history.lines,coaching:coach.lines,notes:notes.previous.lines,info:notes.info.lines,actN:acts.total,coachN:coach.total,
    basis:`활동 ${acts.total}건 · 파악 정보 ${notes.info.total}건 · 단계 이력 ${history.total}건 · AI상담·교관 ${coach.total}건 · 이전 AI 기록 ${notes.previous.total}건 종합`};
}

/**
 * 대상자를 영구 삭제한다 — 단계 이력, AI 기록(피드백·개강 계획·SWOT 제안), 그 대상자에 대한 담당자들의 활동 기록까지.
 * 2026-10-27: 내 활동 보고 그리드에서 지울 때는 대상자 행이 없을 수도 있어 이름(targetName)으로도 받는다 —
 *             내 담당 대상자 중 같은 이름을 찾고, 없으면 내가 그 이름으로 남긴 활동 기록만 지운다.
 */
async function deleteTarget(body) {
  const mid = str(body.memberId);
  const targetId = str(body.targetId);
  const targetName = str(body.targetName);
  if (!mid || (!targetId && !targetName)) return { error: 'memberId, targetId 가 필요합니다.' };
  return run(db().rpc('delete_activity_target_atomic', {
    p_nid: normId(mid),
    p_target_id: targetId,
    p_target_name: targetName,
  }));
}

// ── 관리자 현황: 진행 중인 대상자의 단계 분포 ──

const ROLES = ['인도자', '교사', '섬김이', '협력교사'];
// 협력교사는 대상자를 맡지 않으므로 올해 협력 활동을 항목별로 센다. ⚠️ app.html COOP_ACTIVITY_OPTIONS 와 같이 맞출 것.
const COOP_ITEMS = ['피드백', '동아리', '잎사귀', '만남 동행', '밭보기', '은사', '멘토교사', '동행교사', '식구 복음방', '전도 행사 지원', '교육 지원', '특강'];

/** 진행 중인 대상자마다 { stage, roles } — roles 는 담당자들이 그 대상자 활동에 적은 역할 + 담당 배정. */
async function getTargetStageDistribution(body) {
  let role = str(body.role);
  if (role === '협력') role = '협력교사';
  if (role && !ROLES.includes(role)) return { error: '알 수 없는 역할: ' + role };
  const coop = role === '협력교사', items = coop ? COOP_ITEMS : TARGET_STAGES;
  const rows = await run(coop ? db().rpc('activity_item_counts', {p_year:Number(kstDate().slice(0,4)),p_role:role,p_fold:{},p_raw:true})
    : db().rpc('target_stage_counts',{p_role:role}));
  const counts=Object.fromEntries(items.map(s=>[s,0])); let total=0,other=0;
  for(const r of rows) {const key=coop?r.item:r.stage;if(counts[key]===undefined){other+=r.n;continue;} counts[key]=Number(counts[key])+r.n;total+=r.n;}
  return {role,...(coop?{kind:'items'}:{}),total,other,stages:items.map(stage=>({stage,count:counts[stage]}))};
}

// 11/8(사용자): 관리자 전체 요약의 막대 그래프 = 활동 기록 화면의 항목 그대로, 올해 기록 건수.
//   ⚠️ app.html ROLE_ACTIVITY_OPTIONS·TEACHER_EXTRA_ACTIVITY·EXTRA_ACTIVITY_OPTIONS 와 같이 맞출 것.
const ROLE_ITEMS = ['피드백', '섭외', '만남1', '상담1', '상담2', '복음방', '센터수강'];
const EXTRA_ITEMS = ['동아리', '식구 복음방', '전도 행사 지원'];
// 11/3에 칩에서 뺀 옛 항목은 지금 칩으로 묶어 센다(친분·만남2 → 만남, 센터소개 → 복음방, 동행 복음방 → 동행교사)
const ITEM_FOLD = { '친분': '만남1', '만남2': '만남1', '센터소개': '복음방', '동행 복음방': '동행교사' };
async function getActivityItemDistribution(body) {
  let role = str(body.role);
  if (role === '협력') role = '협력교사';
  if (role && !ROLES.includes(role)) return { error: '알 수 없는 역할: ' + role };
  const items = role === '협력교사' ? COOP_ITEMS
    : [...ROLE_ITEMS, ...(role === '' || role === '교사' ? ['동행교사'] : []), ...EXTRA_ITEMS];
  const year = Number(kstDate().slice(0, 4));
  const rows = await run(db().rpc('activity_item_counts', {p_year:year,p_role:role,p_fold:ITEM_FOLD,p_raw:false}));
  const counts = Object.fromEntries(items.map(s => [s, 0])); let total = 0, other = 0;
  for (const {item,n} of rows) {
    if (counts[item] === undefined) { other += n; continue; }
    counts[item] = Number(counts[item]) + n; total += n;
  }
  return { role, kind: 'items', year, total, other, stages: items.map((stage) => ({ stage, count: counts[stage] })) };
}

/** 표지 숫자: 복음방·센터소개·센터수강 단계 대상자 수. */
async function getKeyStageCount() {
  const { stages } = await getTargetStageDistribution({});
  const by = Object.fromEntries(stages.map((s) => [s.stage, s.count]));
  return { gospel: by['복음방'] || 0, centerIntro: by['센터소개'] || 0, centerAttend: by['센터수강'] || 0 };
}

// ── 파악한 정보 (2026-10-30) ── 사용자: "파악한 정보를 기록하게, 무제한으로, 페이지를 잘 만들고, 그게 모여서 AI 피드백이 나오게".
//   target_ai_notes 에 kind '파악정보'(input = 분류, text = 내용)로 한 줄씩 — 개수 제한 없음. 모든 AI(단계향상·개강 계획·SWOT·사례)가 읽는다.
const INFO_KIND = '파악정보';
const INFO_FB_KIND = 'AI 파악정보 피드백';
// 11/17(사용자): 정보 기록에 '수업 반응' 소항목
const INFO_CATS = ['가족', '직장·학업', '관심사·취미', '고민·필요', '신앙 배경', '성격·성향', '수업 반응', '일정·연락', '기타'];
const infoRow = (n) => ({ id: n.id, cat: n.input || '기타', cats: String(n.input || '기타').split(',').map((c) => c.trim()).filter(Boolean), text: n.text, at: fmtTs(n.created_at), mine: true });

async function getTargetInfo(body) {
  const target = await roomEditableTarget(body.memberId, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  const rows = await run(db().from('target_ai_notes').select('*').eq('target_id', target.target_id).in('kind', [INFO_KIND, INFO_FB_KIND, MASTER_KIND]).order('id'));
  const fb = rows.filter((n) => n.kind === INFO_FB_KIND).pop();
  const ms = rows.filter((n) => n.kind === MASTER_KIND).pop();
  const mv = await run(db().from('target_ai_notes').select('*').eq('target_id', target.target_id).eq('kind', MOVING_KIND).order('id', { ascending: false })).catch(() => []);
  const cc = await run(db().from('target_ai_notes').select('*').eq('target_id', target.target_id).eq('kind', CONCEPT_KIND).order('id', { ascending: false })).catch(() => []);
  return viewerSafe(target, body.memberId, { ok: true, concept: cc.map((n) => ({ text: n.text, at: fmtTs(n.created_at), basis: n.input })), moving: mv.map((n) => ({ text: n.text, at: fmtTs(n.created_at), basis: n.input })), cats: INFO_CATS, items: rows.filter((n) => n.kind === INFO_KIND).map(infoRow).reverse(), feedback: fb ? { text: fb.text, at: fmtTs(fb.created_at), basis: fb.input } : null, master: ms ? { text: ms.text, at: fmtTs(ms.created_at), basis: ms.input } : null });
}
async function addTargetInfo(body) {
  const target = await roomEditableTarget(body.memberId, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  const text = str(body.text).slice(0, 2000);
  if (!text) return { error: '내용을 적어 주세요.' };
  // 10/30(사용자): 한 정보에 분류 여러 개(종합) — cats 배열(옛 앱은 cat 하나). 저장은 '가족, 고민·필요'처럼
  const picked = (Array.isArray(body.cats) ? body.cats : [body.cat]).map(str).filter((c) => INFO_CATS.includes(c));
  const cat = [...new Set(picked)].join(', ') || '기타';
  const [row] = await run(db().from('target_ai_notes').insert({ target_id: target.target_id, member_id: str(body.memberId), kind: INFO_KIND, input: cat, text, created_at: kstDateTime() }).select('*'));
  return { ok: true, item: infoRow(row) };
}
async function deleteTargetInfo(body) {
  const target = await roomEditableTarget(body.memberId, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  let q = db().from('target_ai_notes').delete().eq('id', Number(body.id)).eq('target_id', target.target_id).eq('kind', INFO_KIND);
  if (!isOwnerOf(target, body.memberId)) q = q.eq('member_id', str((currentActor() && currentActor().memberId) || body.memberId));   // 11/30(2차): 초대받은 분은 자기가 쓴 것만
  await run(q);
  return { ok: true };
}
// ── 종합 피드백 (2026-10-30) ── 사용자: "파악 정보·단계 향상·SWOT·HEARTS·개강 계획 피드백을 모두 취합해 받을 수 있게, 쌓일수록 모두 취합되게".
//   부를 때마다 그 사람에 대해 쌓인 것 전부(targetDossier + SWOT 표·SWOT AI·지금 개강 계획)를 다시 읽어 한 번에 정리. 결과는 kind 'AI 종합 피드백'.
const MASTER_KIND = 'AI 종합 피드백';
async function targetMasterFeedback(body) {
  const mid = str(body.memberId);
  const target = await roomEditableTarget(mid, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  const [d, notes] = await Promise.all([
    targetDossier(target, mid),
    run(db().from('target_ai_notes').select('kind').eq('target_id', target.target_id)).catch(() => []),
  ]);
  const n = (k) => notes.filter((x) => x.kind === k).length;
  const src = { info: n(INFO_KIND), stage: n('AI 단계향상 피드백'), swot: target.swot ? 1 : 0, hearts: d.coachN || 0, plan: n('개강 인도 계획') };
  if (!d.acts.length && !src.info) return { error: '아직 모을 기록이 없어요. 활동 기록이나 정보 기록을 먼저 남겨 주세요.' };
  const goal = goalText(target, '아직 정하지 않음');
  const prompt = [
    '당신은 교회 전도 교사를 돕는 베테랑 전도 코치입니다. 한 섭외자에 대해 지금까지 쌓인 모든 기록과 여러 AI·교관 피드백을 하나로 취합해, 교사가 이것 하나만 보면 되는 종합 피드백을 주세요.',
    `- 섭외자: ${target.gender || ''} ${target.age_group || ''} / 지금 단계: ${target.stage || '섭외'} / 목표: ${goal}`,
    '',
    '■ 교사가 파악한 정보', ...(d.info.length ? d.info : ['(없음)']),
    '■ 활동 기록', ...d.acts,
    '■ 단계 변경 이력', ...d.history,
    '■ 지금 개강 인도 계획', target.goal_plan ? cut(target.goal_plan, 4000) : '(없음)',
    '■ HEARTS(AI상담)·교관 답변', ...d.coaching,
    '■ 이전에 받은 AI 피드백(단계향상·개강 계획·파악 정보 등)', ...d.notes,
    '',
    '규칙: 여러 피드백이 겹치는 핵심은 하나로 묶고, 서로 다른 조언은 지금 단계에 맞는 쪽으로 정리하세요. 기록에 있는 사실만 근거로, 이 사람에게만 맞는 말로 짧고 구체적으로. 실명 대신 "그분".',
    '반드시 아래 6개 마크다운 제목을 그대로 쓰고 다른 제목은 추가하지 마세요:',
    '## 🧭 한눈에 보는 지금', '## 🧩 지금까지의 피드백 종합', '## 🎯 다음 단계로 가는 통합 전략', '## ✅ 이번 주 할 일 (3가지, 언제까지)', '## 🗓 개강까지 로드맵', '## ⚠️ 조심할 점',
  ].join('\n');
  const text = await askAiModels(prompt, PLAN_MODELS);
  if (text.startsWith('⚠️')) return { error: text.replace(/^⚠️\s*/, '') };
  const basis = `활동 ${d.actN || 0}건 · 정보 기록 ${src.info}건 · 단계향상 ${src.stage}회 · HEARTS·교관 ${src.hearts}건 · 개강 계획 ${src.plan}회 취합`;
  await addTargetAiNote(target.target_id, mid, MASTER_KIND, basis, text);
  return { ok: true, text, at: fmtTs(kstDateTime()), basis, src };
}
// ── 감동주기 방법 (2026-11-17) ── 사용자: "감동주기 방법도 하나 — 단계향상 피드백 옆 탭, 지금까지의 기록을 총합하는 것은 그대로".
//   부를 때마다 그 사람에 대해 쌓인 것 전부(정보 기록·수업 반응·활동·단계·HEARTS·교관·이전 AI)를 읽어 '마음을 움직이는 방법'을 정리. kind 'AI 감동주기 방법'.
const MOVING_KIND = 'AI 감동주기 방법';
async function targetMovingFeedback(body) {
  const mid = str(body.memberId);
  const target = await roomEditableTarget(mid, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  const d = await targetDossier(target, mid);
  if (!d.acts.length && !d.info.length) return { error: '아직 모을 기록이 없어요. 활동 기록이나 정보 기록을 먼저 남겨 주세요.' };
  const goal = goalText(target, '아직 정하지 않음');
  const prompt = [
    '당신은 교회 전도 교사를 돕는 베테랑 전도 코치입니다. 한 섭외자에 대해 지금까지 쌓인 모든 기록을 읽고, 교사가 이 사람에게 진심으로 "감동"을 줄 수 있는 구체적인 방법을 알려 주세요.',
    '감동 = 그 사람이 "나를 이렇게까지 알아주고 챙겨 주는구나" 하고 마음이 열리는 순간. 말 한마디·기억해 주기·작은 배려·때 맞춘 연락 등, 기록에 근거한 맞춤 방법이어야 합니다.',
    `- 섭외자: ${target.gender || ''} ${target.age_group || ''} / 지금 단계: ${target.stage || '섭외'} / 목표: ${goal}`,
    '',
    '■ 교사가 파악한 정보(수업 반응 포함 — 가장 중요)', ...(d.info.length ? d.info : ['(없음)']),
    '■ 활동 기록', ...d.acts,
    '■ 단계 변경 이력', ...d.history,
    '■ HEARTS(AI상담)·교관 답변', ...d.coaching,
    '■ 이전에 받은 AI 피드백', ...d.notes,
    '',
    '규칙: 기록에 있는 사실(가족·고민·관심사·일정·수업 반응 등)을 콕 집어 근거로 대고, 이 사람에게만 맞는 말로 짧고 구체적으로. 일반론·지어낸 사실·과한 선물 금지. 실명 대신 "그분".',
    '반드시 아래 5개 마크다운 제목을 그대로 쓰고 다른 제목은 추가하지 마세요:',
    '## 💝 이분이 감동받는 포인트', '## 🎁 감동주기 방법 (3가지, 근거와 함께)', '## 💬 건넬 한마디 (문자·대면 예시)', '## 🗓 언제 하면 좋을까', '## ⚠️ 오히려 부담 주는 것',
  ].join(String.fromCharCode(10));
  const text = await askAiModels(prompt, PLAN_MODELS);
  if (text.startsWith('⚠️')) return { error: text.replace(/^⚠️\s*/, '') };
  await addTargetAiNote(target.target_id, mid, MOVING_KIND, d.basis, text);
  return { ok: true, text, at: fmtTs(kstDateTime()), basis: d.basis };
}
// ── 컨셉 짜기 (2026-11-30) ── 사용자: "컨셉 짜기 AI 기능도 같은 등급으로". 쌓인 기록 전부로 다음 만남(상담 아래 = 전도 만남, 상담 이상 = 수업)의
//   컨셉(주제·분위기·흐름·소품·마무리)을 짜 준다. kind 'AI 컨셉 짜기'.
const CONCEPT_KIND = 'AI 컨셉 짜기';
const DEEP_STAGES = ['상담', '복음방', '센터소개', '센터수강'];
async function targetConceptFeedback(body) {
  const mid = str(body.memberId);
  const target = await roomEditableTarget(mid, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  const d = await targetDossier(target, mid);
  if (!d.acts.length && !d.info.length) return { error: '아직 모을 기록이 없어요. 활동 기록이나 피드백 기록을 먼저 남겨 주세요.' };
  const deep = DEEP_STAGES.some((x) => String(target.stage || '').startsWith(x));
  const goal = goalText(target, '아직 정하지 않음');
  // 11/30(2차, 사용자): 컨셉이 필요한 사람(인도자·교사·섬김이·협력자)의 기능과 전도 멤버 안에서의 역할을 받아, 이 섭외자에게 맞춘 그 사람의 컨셉
  const ROLES = ['인도자', '교사', '섬김이', '협력자'];
  const role = ROLES.includes(str(body.role)) ? str(body.role) : '';
  const skill = str(body.skill).slice(0, 300), part = str(body.part).slice(0, 300), ask = str(body.ask).slice(0, 500);
  if (!role) return { error: '컨셉이 필요한 분의 역할(인도자·교사·섬김이·협력자)을 골라 주세요.' };
  const roleDetail = role === '협력자' ? str(body.roleDetail).slice(0, 200) : '';   // 11/30(3차): 협력자는 구체적인 역할 필수
  if (role === '협력자' && !roleDetail) return { error: '협력자의 구체적인 역할을 적어 주세요.' };
  if (!part) return { error: '전도 멤버 안에서의 역할을 적어 주세요.' };
  const roleText = roleDetail ? `${role}(${roleDetail})` : role;
  const prompt = [
    '당신은 교회 전도 팀을 돕는 베테랑 전도 코치입니다. 한 섭외자에게 다가가는 전도 멤버 한 사람의 "컨셉"을 짜 주세요.',
    '컨셉 = 그 멤버가 섭외자에게 어떤 사람으로, 어떤 결로 다가가고 무엇을 맡는지에 대한 일관된 큰 그림(관계 설정·말투·대화 주제·맡을 일). 섭외자의 성향·관심사·고민·반응에 딱 맞아야 하고, 멤버의 실제 기능·특기를 살려야 합니다.',
    `- 섭외자: ${target.gender || ''} ${target.age_group || ''} / 지금 단계: ${target.stage || '섭외'}(${deep ? '수업 단계' : '전도 만남 단계'}) / 목표: ${goal}`,
    `- 컨셉이 필요한 멤버: 역할 ${roleText}${skill ? ` / 기능·특기: ${skill}` : ''} / 전도 멤버 안에서의 역할: ${part}`,
    ask ? `- 교사가 덧붙인 요청: ${ask}` : '',
    '',
    '■ 섭외자에 대해 교사가 파악한 정보(수업 반응 포함 — 가장 중요)', ...(d.info.length ? d.info : ['(없음)']),
    '■ 활동 기록', ...d.acts,
    '■ 단계 변경 이력', ...d.history,
    '■ HEARTS(AI상담)·교관 답변', ...d.coaching,
    '■ 이전에 받은 AI 피드백', ...d.notes,
    '',
    '규칙: 기록에 근거해 이 섭외자에게만 맞게, 이 멤버의 기능을 살려 짧고 바로 쓸 수 있게. 지어낸 사실·일반론·거짓 신분 꾸며내기 금지(실제 기능 안에서 강조점을 잡을 것). 실명 대신 "그분".',
    '반드시 아래 6개 마크다운 제목을 그대로 쓰고 다른 제목은 추가하지 마세요:',
    `## 🎯 ${role} 컨셉 한 줄`, '## 🧭 왜 이 컨셉인가 (섭외자 기록 근거)', '## 🤝 섭외자에게 보일 모습과 관계 설정', '## 🛠 기능을 살려 맡을 일', '## 💬 첫만남·대화 예시', '## ⚠️ 지켜야 할 것 (다른 멤버와 겹치지 않게)',
  ].join(String.fromCharCode(10));
  const text = await askAiModels(prompt, PLAN_MODELS);
  if (text.startsWith('⚠️')) return { error: text.replace(/^⚠️\s*/, '') };
  const basis = [`${roleText}`, skill && `기능 ${skill}`, `멤버 역할 ${part}`].filter(Boolean).join(' · ').slice(0, 200) + ' / ' + d.basis;
  await addTargetAiNote(target.target_id, mid, CONCEPT_KIND, basis, text);
  return { ok: true, text, at: fmtTs(kstDateTime()), basis };
}
// ── HEARTS 섭외자 불러오기 (2026-11-05) ── 사용자: "하츠에서 섭외자·수강생 이름을 불러오면 지금까지의 모든 데이터를 총합해
//   하츠를 자동으로 돌려주게 — 단타성 한 번의 사실·사건으로만 하는 구조가 아쉽다". AI는 부르지 않고 쌓인 기록만 묶어 준다.
//   앱이 이 글(context)을 HEARTS 프롬프트 뒤에 붙여 aiCoach 로 보낸다(aiCoach 의 withPrivacy 가 이름·연락처를 가림).
const RP_LABEL = { center: '수강 센터', enroll: '개강', cohortNo: '기수', course: '수강 과정', age: '나이', faith: '신앙', recruitType: '섭외 유형', eduWeekly: '주 교육 횟수' };
async function heartsDossier(body) {
  const mid = str(body.memberId);
  const target = await ownedTarget(mid, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  const d = await targetDossier(target, mid, { acts: 14000, history: 2000, coaching: 8000, notes: 6000, info: 8000 });
  const p = target.report_profile || {};
  const prof = Object.entries(RP_LABEL).filter(([k]) => str(p[k])).map(([k, l]) => `${l}: ${str(p[k])}${k === 'enroll' && /^\d+$/.test(str(p[k])) ? '월' : ''}`);
  const lessons = Array.isArray(p.lessons) ? p.lessons.map((l) => l.title).filter(Boolean) : [];
  const goal = goalText(target, '');
  const context = [
    `■ 기본: ${[target.gender, target.age_group].filter(Boolean).join(' ') || '-'} / 지금 단계: ${target.stage || '섭외'}${goal ? ` / 목표: ${goal}` : ''}${prof.length ? ' / ' + prof.join(' · ') : ''}`,
    lessons.length ? `■ 지금까지 받은 교육(${lessons.length}과): ${cut(lessons.join(', '), 1500)}` : '',
    '■ 교사가 파악한 정보', ...(d.info.length ? d.info : ['- 없음']),
    '■ 활동 기록(만남·교육, 오래된 것부터)', ...d.acts,
    '■ 단계 변경 이력', ...d.history,
    target.goal_plan ? '■ 지금 개강 인도 계획(요약)\n' + cut(target.goal_plan, 2000) : '',
    '■ 이전 HEARTS 상담·교관 답변', ...d.coaching,
    '■ 이전에 받은 AI 피드백', ...d.notes,
  ].filter(Boolean).join('\n');
  // 이전 '심리상담' 결과 — 앱이 하츠 유형(추천 세부 유형)을 다시 뽑아 연동한다
  const coach = await coachingAbout(target, mid);
  const lastAnalyze = coach.filter((f) => String(f.situation || '').startsWith('[심리상담')).map((f) => f.ai_coach_text).filter(Boolean).at(-1) || '';
  return {
    ok: true,
    target: { targetId: target.target_id, name: target.target_name, stage: target.stage || '섭외', gender: target.gender || '', ageGroup: target.age_group || '', goalCohort: target.goal_cohort || '', course: str(p.course) },
    context, basis: d.basis, actN: d.actN, coachN: d.coachN, lastAnalyze,
  };
}
/** 10/30(사용자: "누적 교육 제목이 밖에 안 보인다"): 사람 화면에서 바로 누적 교육 제목 목록을 고친다(추가·빼기). */
async function setTargetLessons(body) {
  const target = await roomEditableTarget(body.memberId, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  const lessons = (Array.isArray(body.lessons) ? body.lessons : []).slice(-60)
    .map((l) => ({ date: str(l && l.date).slice(0, 10) || kstDate(), title: str(l && l.title).slice(0, 120) })).filter((l) => l.title);
  const p = { ...(target.report_profile || {}), lessons };
  await run(db().from('targets').update({ report_profile: p, updated_at: kstDateTime() }).eq('target_id', target.target_id));
  return { ok: true, lessons };
}
/** 모은 정보 + 그 사람 기록 전부로 AI 피드백: 이 사람은 어떤 사람인가 / 마음을 여는 열쇠 / 다음 만남 대화 주제 / 조심할 점 / 더 알아볼 것. */
async function targetInfoFeedback(body) {
  const mid = str(body.memberId);
  const target = await roomEditableTarget(mid, body.targetId);
  if (!target) return { error: '담당 교사이거나 이 섭외자 피드백방에 초대된 분만 쓸 수 있어요.' };
  const d = await targetDossier(target, mid);
  if (!d.info.length) return { error: '파악한 정보를 한 줄 이상 적어 주세요.' };
  const prompt = [
    '당신은 교회 전도 교사를 돕는 베테랑 전도 코치입니다. 교사가 한 사람(섭외자)에 대해 파악한 정보를 모아 이 사람을 깊이 이해하고 다음 단계로 이끌 피드백을 주세요.',
    `- 섭외자: ${target.gender || ''} ${target.age_group || ''} / 지금 단계: ${target.stage || '섭외'}${target.goal_cohort ? ` / 목표: ${goalText(target, '')}` : ''}`,
    '',
    '■ 교사가 파악한 정보(가장 중요)', ...d.info,
    '■ 활동 기록', ...d.acts,
    '■ 단계 변경 이력', ...d.history,
    '■ AI 상담·교관 답변', ...d.coaching,
    '',
    '규칙: 파악한 정보에 적힌 사실을 근거로, 이 사람에게만 맞는 말로 짧고 구체적으로. 일반론·지어낸 사실 금지. 실명 대신 "그분".',
    '반드시 아래 5개 마크다운 제목을 그대로 쓰고 다른 제목은 추가하지 마세요:',
    '## 🧑 이 사람은 이런 분이에요', '## 🔑 마음을 여는 열쇠', '## 💬 다음 만남 대화 주제 (3가지)', '## ⚠️ 조심할 점', '## 🔍 더 알아보면 좋을 것',
  ].join('\n');
  const text = await askAiModels(prompt, PLAN_MODELS);
  if (text.startsWith('⚠️')) return { error: text.replace(/^⚠️\s*/, '') };
  const basis = `파악 정보 ${d.info.length}건 종합`;
  await addTargetAiNote(target.target_id, mid, INFO_FB_KIND, basis, text);
  return { ok: true, text, at: fmtTs(kstDateTime()), basis };
}

export default {
  getTargetStageDistribution, getActivityItemDistribution, getKeyStageCount,
  addTarget, getTargets, getMyTargets: getTargets, updateTarget, updateTargetStage: updateTarget,
  getTargetJournal, deleteTarget, planCohortLead, writeCaseDraft, getTargetFile,
  getTargetInfo, addTargetInfo, deleteTargetInfo, targetInfoFeedback, setTargetLessons, targetMasterFeedback, targetMovingFeedback, targetConceptFeedback, heartsDossier,
};
