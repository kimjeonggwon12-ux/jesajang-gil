// 활동 기록 · 격려 메시지 · 인도 실적
import { db, run, selectAll } from '../lib/db.js';
import { normId, str, kstDate, kstDateTime, fmtTs, byDesc } from '../lib/util.js';
import { notifyActivityChannel } from '../lib/telegram.js';
import { afterAction } from '../lib/events.js';
import { upsertTargetFromActivity, updateProfileFromEdit, raiseStageFromActivity, renameTargetForOwner, TARGET_STAGES, cleanReport } from './targets.js';
import { findTeacher, findTeacherLoose } from './roster.js';
import { roomForTeacher, roomsForReport, postReport, reportRooms, reportRoomsAdmin } from '../lib/report-room.js';
import { storeImage } from '../lib/images.js';
import { AccessError, requireActor } from '../lib/request-context.js';

// ⚠️ app.html 의 같은 이름 상수와 같이 맞출 것.
export const ROLE_OPTIONS = ['인도자', '교사', '섬김이', '협력교사'];
const GENDER_OPTIONS = ['남', '여'];
const AGE_GROUP_OPTIONS = ['10대', '20대', '30대', '40대', '50대', '60대', '70대이상'];
const REACTION_OPTIONS = ['긍정적', '중립', '부정적'];

const oneOf = (options, v) => (options.includes(v) ? v : '');

/** 대상자 연령대×성별 → 부서. app.html 의 ageGenderToOrg() 와 같은 규칙. */
function ageGenderToOrg(ageGroup, gender) {
  if (ageGroup === '70대이상') return '자문';
  if (['40대', '50대', '60대'].includes(ageGroup)) return gender === '여' ? '부녀' : '장년';
  if (['10대', '20대', '30대'].includes(ageGroup)) return '청년';
  return '';
}

export const emptyRoleCounts = () => Object.fromEntries(ROLE_OPTIONS.map((r) => [r, 0]));

/** 앱이 보낸 기록 → activities 행의 칸들(새 기록·고친 기록이 같이 쓴다). 날짜를 지정하면 그 날짜 + timeOfDay('HH:MM:SS'). */
function activityFields(body, timeOfDay) {
  const recordedAt = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) && !isNaN(new Date(body.date).getTime())
    ? `${body.date} ${timeOfDay}`
    : `${kstDate()} ${timeOfDay}`;
  // 10/25: 활동을 여러 개 고를 수 있다(맨 앞 = 보고 기준 활동). 옛 앱은 activityItem 하나만 보낸다.
  const list = Array.isArray(body.activities) ? body.activities.map(String).filter(Boolean) : (body.activities ? String(body.activities).split(/,\s*/) : []);
  const activities = [...new Set(body.activityItem ? [String(body.activityItem), ...list] : list)].slice(0, 12);
  const t = body.target || {};
  const gender = oneOf(GENDER_OPTIONS, t.gender);
  const ageGroup = oneOf(AGE_GROUP_OPTIONS, t.ageGroup);
  return {
    submitted_at: recordedAt, activities, note: String(body.note || ''),
    roles: Array.isArray(body.roles) ? body.roles.filter((r) => ROLE_OPTIONS.includes(r)) : [],
    target_name: str(t.name), target_gender: gender, target_age_group: ageGroup, target_stage: oneOf(TARGET_STAGES, t.stage),
    special_note: String(t.note || ''), today_work: String(t.todayWork || ''), next_work: String(t.nextWork || ''),
    target_dept: ageGroup ? ageGenderToOrg(ageGroup, gender) : '',
    consult_title: String(body.consultTitle || ''), gospel_subject: String(body.gospelSubject || ''),
    reaction: oneOf(REACTION_OPTIONS, body.reaction), reaction_note: String(body.reactionNote || ''),
    report: cleanReport(body.report),   // 2026-10-23 보고방 문자 틀 칸
    report_text: String(body.reportText || '').slice(0, 6000),
  };
}

/** 10/25 보고 사진(최대 3장): data:image → R2 주소, 이미 올린 주소는 그대로. report.photos 에 둔다(보고방에 사진 묶음으로). */
async function withPhotos(fields, photos) {
  if (!Array.isArray(photos)) return fields;
  const urls = [];
  try {
    for (const v of photos.slice(0, 3)) {
      const url = await storeImage(v, 'report');
      if (url) urls.push(url);
    }
  } catch (error) {
    if (error instanceof AccessError) throw error;
    logActivitySaveFailure('photo', error);
    throw new AccessError('첨부 사진을 저장하지 못했어요. 작성 내용과 사진은 이 화면에 남아 있어요. 잠시 후 다시 저장해 주세요.', 503);
  }
  return { ...fields, report: { ...(fields.report || {}), photos: urls } };
}

function logActivitySaveFailure(stage, error) {
  const code = String(error?.code || '');
  const upload = /^R2 업로드 실패 HTTP ([45]\d{2})$/.exec(String(error?.message || ''));
  // 로그에 명단, 보고 본문, 사진 주소, 연결 설정을 남기지 않는다.
  console.error('[activity-save]', stage, upload ? `R2_${upload[1]}` : /^[A-Z0-9_]{1,40}$/.test(code) ? code : 'unexpected');
}

/**
 * 12/1(사용자): "실수로 재보고 해도 그 날짜의 그 과목으로 보고하면 카운팅이 안 되고, 제목이나 날짜가 새로우면 누적".
 *   같은 교사 · 같은 섭외자 · 같은 날짜 · 같은 교육 제목(제목이 없으면 같은 활동 묶음)인 기록이 이미 있으면 그 기록을 고친다(새 줄을 만들지 않음).
 */
const titleKey = (r) => String((r.report && r.report.lesson) || r.consult_title || r.gospel_subject || '').replace(/\s+/g, '');
const actsKey = (a) => [...new Set((a || []).map(String))].sort().join('|');
async function sameDayActivity(memberId, fields) {
  const target = String(fields.target_name || '').trim();
  const nid = normId(memberId);
  if (!target || !nid) return null;
  const day = fields.submitted_at.slice(0, 10);
  const rows = await run(db().from('activities').select('id, nid, target_name, activities, report, consult_title, gospel_subject, submitted_at')
    .eq('nid', nid).eq('target_name', target).gte('submitted_at', `${day} 00:00:00`).lte('submitted_at', `${day} 23:59:59`).order('id', { ascending: false })).catch(() => []);
  const key = titleKey(fields);
  return rows.find((r) => String(r.submitted_at).slice(0, 10) === day && titleKey(r) === key && (key || actsKey(r.activities) === actsKey(fields.activities))) || null;
}

async function submitActivity(body) {
  // 같은 날 같은 과목 보고가 이미 있으면 그 기록을 고친다(횟수·누적 그대로, 보고방엔 수정본)
  const same = await sameDayActivity(body.memberId, activityFields(body, '00:00:00'));
  if (same) {
    // 재보고의 빈 첨부 목록은 새로 붙인 사진이 없다는 뜻이다.
    const photos = Array.isArray(body.photos) && body.photos.length === 0 ? undefined : body.photos;
    const r = await updateActivity({ ...body, id: same.id, photos });
    return r && r.error ? r : { ...r, ok: true, id: same.id, merged: true };
  }
  const fields = await withPhotos(activityFields(body, kstDateTime().slice(11)), body.photos);
  const memberId = String(body.memberId || '');
  const name = String(body.name || '');
  const { roles, activities, target_name: targetName, target_gender: gender, target_age_group: ageGroup, target_stage: stage, special_note: note, report } = fields;

  let row;
  try {
    [row] = await run(db().from('activities').insert({ member_id: memberId, name, ...fields }).select('*'));
    if (!row?.id) throw new Error('Activity insert did not return a record');
  } catch (error) {
    logActivitySaveFailure('insert', error);
    throw new AccessError('활동 기록의 저장 완료를 확인하지 못했어요. 다시 등록하기 전에 내 활동 기록에서 저장 여부를 확인해 주세요.', 503);
  }

  let targetSyncPending = false;
  if (targetName) {
    try {
      await upsertTargetFromActivity({ memberId, name, roles, targetName, gender, ageGroup, stage, activities, note, report, date: fields.submitted_at.slice(0, 10) });
    } catch (error) {
      targetSyncPending = true;
      logActivitySaveFailure('target-after-insert', error);
    }
  }

  const label = activities.join(', ');
  await notifyActivityChannel(`[활동등록] ${name || '이름미상'}님이 ${label}을(를) 등록했습니다${roles.length ? ` (${roles.join('/')})` : ''}`);

  const sent = await autoReport(row, 'post');   // 10/23: 기록을 남기면 보고방에 바로 올림
  // 11/2(사용자): 휴교사는 최근 한 달 기록 4회 이상이면 활동교사(한 달 기록 없으면 tiers.js autoRestTick 이 휴교사로)
  let tier = null;
  try { tier = await (await import('./tiers.js')).promoteOnRecord(memberId); } catch (e) { tier={tierUpdatePending:true}; console.log('활동교사 전환 오류: ' + e); }
  return afterAction('submitActivity', body, { ok: true, id: row.id, submittedAt: fields.submitted_at, ...sent, ...(tier || {}), ...(targetSyncPending && { targetSyncPending }) });
}

/**
 * 2026-10-23(사용자): "보고방에 보고는 갱신할 때마다, 수정할 때마다 항시 올라가게" — 단추 없이 저장하면 자동으로 올린다.
 *   처음 저장 = 보고 글, 고쳐 저장 = 처음 글에 답장으로 "✏️ [수정본]"(처음 글이 없으면 그냥 보고 글).
 *   교사명단에 없는 번호(시험 계정 등)는 올리지 않는다. 올리기에 실패해도 기록 저장은 그대로 — 카드에서 [다시 올리기].
 */
async function autoReport(row, kind) {
  if (!row || !row.report_text) return { reported: false };
  try {
    const teacher = await findTeacherLoose(row.member_id, row.name);
    if (!teacher) return { reported: false };
    const rooms = await roomsForReport(teacher, row);   // 10/25: 지역 방 + 상담 이상 건이면 부서 전체 방
    if (!rooms.length) return { reported: false, reportError: '내 지역·부서 보고방이 아직 연결되지 않았어요.' };
    return await postToRooms(row, rooms, kind);
  } catch (e) {
    return { reported: false, reportError: e.message };
  }
}

/** 방마다 차례로 올린다(postReport 가 방별로 처음 글/수정본을 가림). 첫 방(내 방)이 실패하면 오류, 뒤 방만 실패하면 알림 글만. */
async function postToRooms(row, rooms, kind) {
  let posts = row.tg_posts || [];
  const fails = [];
  for (const [i, room] of rooms.entries()) {
    try { posts = await postReport({ ...row, tg_posts: posts }, room, kind); }
    catch (e) { if (i === 0) throw e; fails.push(`${room.title || room.dept}: ${e.message}`); }
  }
  return { reported: true, room: rooms.map((r) => r.title).join(' · '), tgPosts: posts, ...(fails.length ? { reportError: fails.join(' / ') } : {}) };
}

/** 내 보고 기록 한 줄(남의 것이면 null). */
async function myActivity(memberId, id) {
  const rows = await run(db().from('activities').select('*').eq('id', Number(id) || 0).limit(1));
  return rows[0] && rows[0].nid === normId(memberId) ? rows[0] : null;
}
async function myRoom(memberId) {
  return roomForTeacher(await findTeacher(memberId));
}

/**
 * 2026-10-23 보고 기록 고치기 — 사용자: "보고 내용 기록을 케이스별로 수정할 수 있게, 수정해서 올리면 텔레봇에 수정한 것으로 다시 올라가게".
 * 같은 행을 고치고(시각은 그대로, 날짜만 바뀔 수 있음), 보고방에 이미 올린 기록이면 수정본을 처음 글에 답장으로 다시 올린다.
 * 섭외자 프로필은 보낸 칸만 덮고, 누적 교육 제목은 이 기록의 제목만 바꾼다. 단계 이력은 건드리지 않는다.
 */
async function updateActivity(body) {
  const mid = str(body.memberId);
  const old = mid && await myActivity(mid, body.id);
  if (!old) return { error: '고칠 기록을 찾을 수 없습니다.' };
  let fields = activityFields(body, fmtTs(old.submitted_at).slice(11) || '00:00:00');
  // 사진을 안 보내는 옛 앱이면 전에 올린 사진을 그대로 둔다
  fields = body.photos === undefined
    ? { ...fields, report: fields.report && { ...fields.report, photos: (old.report && old.report.photos) || [] } }
    : await withPhotos(fields, body.photos);
  const editedAt = kstDateTime();
  // 10/30: 섭외자 이름을 고쳤으면 섭외자·내 다른 기록 이름도 함께(이 기록 저장 전에 — 아래 프로필·단계는 새 이름으로 찾는다)
  const oldName = String(old.target_name || '').trim();
  if (oldName && fields.target_name && fields.target_name.trim() !== oldName) await renameTargetForOwner(mid, oldName, fields.target_name.trim()).catch(() => {});
  await run(db().from('activities').update({ ...fields, edited_at: editedAt }).eq('id', old.id));
  let targetSyncPending = false;
  if (fields.target_name && fields.report) {
    try {
      await updateProfileFromEdit(mid, fields.target_name, fields.report, fields.submitted_at.slice(0, 10), old.report && old.report.lesson);
    } catch (error) {
      targetSyncPending = true;
      logActivitySaveFailure('target-after-update', error);
    }
  }
  if (fields.target_name) await raiseStageFromActivity(mid, fields.target_name, [...(fields.activities || []), fields.target_stage], '').catch(() => {});
  const sent = await autoReport({ ...old, ...fields }, 'edit');   // 고칠 때마다 보고방에 수정본
  return { ok: true, editedAt, reposted: sent.reported, repostError: sent.reportError || '', room: sent.room, ...(targetSyncPending && { targetSyncPending }) };
}

/** 자동 올리기가 실패했거나 예전 기록일 때 카드에서 [다시 올리기]로 부른다. 이미 올린 기록은 고치면 수정본이 자동으로 올라간다. */
async function postActivityReport(body) {
  const mid = str(body.memberId);
  const row = mid && await myActivity(mid, body.id);
  if (!row) return { error: '올릴 기록을 찾을 수 없습니다.' };
  if (!row.report_text) return { error: '보고 문자가 없는 예전 기록이에요. 수정해서 저장하면 보고 문자가 생겨요.' };
  if ((row.tg_posts || []).some((p) => p.kind === 'post')) return { error: '이미 보고방에 올린 기록이에요. 고치면 수정본이 다시 올라가요.' };
  const rooms = await roomsForReport(await findTeacherLoose(mid, row.name), row);
  if (!rooms.length) return { error: '아직 내 지역·부서 보고방이 연결되지 않았어요.' };
  const sent = await postToRooms(row, rooms, 'post');
  return { ok: true, tgPosts: sent.tgPosts, room: sent.room };
}

const toActivityRow = (a) => ({
  id: a.id,
  memberId: a.member_id,
  name: a.name,
  submittedAt: fmtTs(a.submitted_at),
  activities: a.activities,
  note: a.note,
  roles: a.roles,
  targetName: a.target_name, targetGender: a.target_gender, targetAgeGroup: a.target_age_group,
  targetStage: a.target_stage, specialNote: a.special_note, todayWork: a.today_work, nextWork: a.next_work,
  targetDept: a.target_dept,
  consultTitle: a.consult_title, gospelSubject: a.gospel_subject, reaction: a.reaction, reactionNote: a.reaction_note,
  report: a.report || null, reportTitle: (a.report && a.report.title) || '', reportText: a.report_text || '',
  editedAt: fmtTs(a.edited_at), tgPosts: a.tg_posts || [],
  aiFeedback: a.ai_feedback || '', aiFeedbackAt: fmtTs(a.ai_feedback_at),
});

/** 내 활동 기록 + 올해 역할별·항목별 건수. */
async function getMyActivities(body) {
  if (body.summary === true && body.aggregate === true) {
    const actor = requireActor();
    const [overview, recent, room] = await Promise.all([
      run(db().rpc('my_activity_overview', { p_nid: actor.nid, p_year: Number(kstDate().slice(0, 4)), p_edu: ['상담1', '상담2', '복음방'] })),
      body.includeRecent === false ? null : getMyActivityPage({ limit: 3 }), myRoom(actor.nid).catch(() => null),
    ]);
    return { overview, rows: recent?.rows || [], ...(recent ? { recent } : {}),
      roleCounts: Object.fromEntries(ROLE_OPTIONS.map(r => [r, overview.roleCounts[r] || 0])),
      roleItemCounts: Object.fromEntries(ROLE_OPTIONS.map(r => [r, overview.roleItemCounts[r] || {}])),
      reportRoom: room ? { title: room.title || '보고방' } : null };
  }
  const summary = body.summary === true;
  const data = await selectAll(() => db().from(summary ? 'activity_list_index' : 'activities').select('*').eq('nid', normId(body.memberId)).order('id'));
  const rows = data.map(a => ({ ...toActivityRow(a), ...(summary ? { _summary: true, hasReportText: a.has_report_text } : {}) })).sort(byDesc('submittedAt'));

  const year = kstDate().slice(0, 4);
  const roleCounts = emptyRoleCounts();
  const roleItemCounts = Object.fromEntries(ROLE_OPTIONS.map((r) => [r, {}]));
  for (const row of rows) {
    if (row.submittedAt.slice(0, 4) !== year) continue;
    for (const role of row.roles) {
      if (roleCounts[role] === undefined) continue;
      roleCounts[role]++;
      for (const item of row.activities) {
        if (item) roleItemCounts[role][item] = (roleItemCounts[role][item] || 0) + 1;
      }
    }
  }
  // 2026-10-23: 내 부서 보고방(없으면 기본 방) — 있으면 기록 카드에 [보고방에 올리기]
  const room = await myRoom(body.memberId).catch(() => null);
  const recent = summary ? await getMyActivityPage({ limit: 3 }) : undefined;
  return { rows, roleCounts, roleItemCounts, reportRoom: room ? { title: room.title || '보고방' } : null, ...(summary ? { recent } : {}) };
}

// 본문 조회에는 요청 본문의 memberId 대신 검증된 로그인 신원을 사용한다.
async function getMyActivityPage(body = {}) {
  const actor = requireActor();
  const query = String(body.query || '').trim(), target = body.targetName == null ? null : String(body.targetName).trim();
  const page = Number(body.page ?? 1), limit = Number(body.limit ?? 20);
  const through = body.through == null ? null : Number(body.through);
  if (query.length > 120 || (target && target.length > 200) || !Number.isSafeInteger(page) || page < 1 || page > 10_000_000
    || ![3, 20, 50].includes(limit) || (through != null && (!Number.isSafeInteger(through) || through < 0)))
    throw new AccessError('검색·페이지 정보를 확인해 주세요.', 400);
  const cards = body.cards === true;
  const detail = cards || body.withSequence === true || body.feedbackOnly === true;
  const result = await run(db().rpc(cards ? 'my_activity_card_page' : detail ? 'my_activity_detail_page' : 'my_activity_page', {
    p_nid: actor.nid, p_query: query, p_target: target, p_page: page, p_limit: limit, p_through: through,
    ...(detail ? { p_feedback: body.feedbackOnly === true } : {}),
  }));
  // 목록은 표시 필드만 반환한다. 원문·사진·피드백은 기존 본인 상세에서 읽는다.
  // 현재 페이지의 보고 여부와, 저장된 사진 주소에 대한 개수만 보낸다. 사진 주소는 상세에서만 반환한다.
  const display = cards && body.reportStatus === true && result.rows.length
    ? await run(db().from('activities').select('id,tg_posts,photos:report->photos').eq('nid', actor.nid).in('id', result.rows.map(a => a.id))) : [];
  const byId = new Map(display.map(a => [a.id, {
    reported: (a.tg_posts || []).some(p => p.kind === 'post'),
    photoCount: Array.isArray(a.photos) ? a.photos.length : 0,
  }]));
  if (cards) return { ...result, rows: result.rows.map(a => ({
    id: a.id, submittedAt: fmtTs(a.submitted_at), activities: a.activities, roles: a.roles,
    targetName: a.target_name, targetStage: a.target_stage, sequence: a.sequence,
    preview: a.lesson || a.gospel_subject || a.consult_title || a.today_work?.slice(0, 160).replace(/[\uD800-\uDBFF]$/, '') || '',
    hasAiFeedback: a.has_ai_feedback,
    ...(body.reportStatus === true ? {
      reported: byId.get(a.id)?.reported || false,
      photoCount: byId.get(a.id)?.photoCount || 0,
      reportTitle: a.lesson || a.gospel_subject || a.consult_title || '',
      reportExcerpt: a.today_work?.split('\n', 1)[0]?.slice(0, 160).replace(/[\uD800-\uDBFF]$/, '') || '',
    } : {}),
  })) };
  return { ...result, rows: result.rows.map(a => ({ ...toActivityRow(a), ...(detail ? { sequence: a.sequence } : {}) })) };
}
async function getMyActivity(body = {}) {
  const actor = requireActor(), id = Number(body.id);
  if (!Number.isSafeInteger(id) || id < 1) throw new AccessError('기록 번호를 확인해 주세요.', 400);
  const [row] = await run(db().from('activities').select('*').eq('nid', actor.nid).eq('id', id).limit(1));
  if (!row) throw new AccessError('기록을 찾을 수 없어요.', 404);
  return { row: toActivityRow(row) };
}

async function getAllActivities() {
  const data = await selectAll(() => db().from('activities')
    .select('member_id, name, submitted_at, activities, note, roles, target_name, target_stage')
    .neq('member_id', '').order('id'));
  const rows = data.map((a) => ({
    memberId: a.member_id, name: a.name, submittedAt: fmtTs(a.submitted_at), activities: a.activities,
    note: a.note, roles: a.roles, targetName: a.target_name, targetStage: a.target_stage,
  })).sort(byDesc('submittedAt'));
  return { rows };
}

// ── 격려 메시지 ── 새 화면은 행 번호, 기존 화면은 "받는 사람 번호::보낸 시각" 호환.

async function sendEncouragement(body) {
  const toId = str(body.toId);
  const message = str(body.message);
  if (!toId || !message) return { error: 'toId, message 가 필요합니다.' };
  const now = kstDateTime();
  await run(db().from('encouragements').insert({
    from_id: String(body.fromId || ''), from_name: String(body.fromName || ''), to_id: toId, message, sent_at: now,
  }));
  return { ok: true, sentAt: now };
}

async function getMyEncouragements(body) {
  const nid = normId(body.memberId);
  const data = await selectAll(() => db().from('encouragements').select('*').eq('to_nid', nid).eq('is_read', false).order('id'));
  const rows = data.map((e) => {
    const sentAt = fmtTs(e.sent_at);
    return { id: `${nid}::${sentAt}`, messageKey: e.id, fromName: e.from_name, message: e.message, sentAt };
  }).sort(byDesc('sentAt'));
  return { rows };
}

async function markEncouragementRead(body) {
  if (body.messageKey != null) {
    if (!Number.isSafeInteger(body.messageKey) || body.messageKey <= 0) return {error:'메시지를 찾을 수 없습니다.'};
    const rows = await run(db().from('encouragements').update({is_read:true}).eq('id',body.messageKey).eq('to_nid',requireActor().nid).select('id'));
    if (!rows.length) throw new AccessError('본인이 받은 격려 메시지만 읽음으로 바꿀 수 있어요.');
    return {ok:true};
  }
  const messageId = String(body.messageId || '');
  const sep = messageId.indexOf('::');
  if (sep === -1) return { error: 'messageId 형식이 올바르지 않습니다.' };
  const nid = normId(messageId.slice(0, sep));
  if (nid !== requireActor().nid) throw new AccessError('본인이 받은 격려 메시지만 읽음으로 바꿀 수 있어요.');
  const sentAt = messageId.slice(sep + 2);
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(sentAt)) return { error: '메시지를 찾을 수 없습니다.' };
  const found = await run(db().from('encouragements').select('id').eq('to_nid', nid).eq('sent_at', sentAt).order('id').limit(1));
  if (!found.length) return { error: '메시지를 찾을 수 없습니다.' };
  await run(db().from('encouragements').update({ is_read: true }).eq('id', found[0].id).eq('to_nid', nid));
  return { ok: true };
}

// ── 인도 실적 ──

async function addLead(table, body) {
  const today = kstDate();
  const name = String(body.name || '');
  await run(db().from(table).insert({
    member_id: String(body.memberId || ''), name, lead_date: today,
    lead_name: String(body.leadName || ''), registered_by: name,
  }));
  return { ok: true, date: today };
}

const submitCenterLead = async (body) => afterAction('submitCenterLead', body, await addLead('center_leads', body));
const submitGospelLead = (body) => addLead('gospel_leads', body);

async function getMyGospelLeads(body) {
  const mid = str(body.memberId);
  if (!mid) return { error: 'memberId 가 필요합니다.' };
  const data = await run(db().from('gospel_leads').select('*').eq('nid', normId(mid)).order('id'));
  const rows = data.map((l) => ({ date: l.lead_date || '', leadName: l.lead_name, registeredBy: l.registered_by }))
    .sort(byDesc('date'));
  return { rows };
}

export default {
  getMyActivityPage, getMyActivity, submitActivity, updateActivity, postActivityReport, reportRooms, reportRoomsAdmin, getMyActivities, getAllActivities,
  sendEncouragement, getMyEncouragements, markEncouragementRead,
  submitCenterLead, submitGospelLead, getMyGospelLeads,
};
