// 12/9(사용자): 복음방 필수 과목 6개 과 = 과목마다 방. 서브 탭(강의 영상·실전 PPT·실전 교안·멘트·관련 영상·교육 가이드)에 시리즈로 올리고 내려받는다.
// 올리기·고치기·지우기 = 교육부·전도부(isApprover). 보기·내려받기 = 교사명단 또는 관리자.
// 파일은 비공개 R2(R2_PRIVATE_*, 대화방 첨부와 같은 버킷)의 gospel/ 아래: 브라우저가 서명 주소로 바로 PUT, 받을 땐 5분짜리 서명 GET.
import { AwsClient } from 'aws4fetch';
import { randomUUID } from 'node:crypto';
import { db, run, selectAll } from '../lib/db.js';
import { kstDateTime } from '../lib/util.js';
import { clip, newId } from '../lib/input.js';
import { DOC_TYPES } from '../lib/images.js';
import { findTeacher, findAdmin, isAdmin, isApprover } from './roster.js';

const KINDS = ['video', 'ppt', 'plan', 'ment', 'rel', 'guide'];
const LINK_KINDS = new Set(['video', 'rel']);
const FILE_MAX = 300 * 1024 * 1024;
const TYPES = { ...DOC_TYPES, docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain; charset=utf-8' };
const extOf = (name) => { const m = String(name || '').toLowerCase().match(/\.([a-z0-9]{2,5})$/); return m && TYPES[m[1]] ? m[1] : ''; };
const KEY_RE = /^gospel\/L[1-6]\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/;

const cfg = () => {
  const e = { account: process.env.R2_PRIVATE_ACCOUNT_ID || process.env.R2_ACCOUNT_ID, bucket: process.env.R2_PRIVATE_BUCKET, key: process.env.R2_PRIVATE_ACCESS_KEY_ID, secret: process.env.R2_PRIVATE_SECRET_ACCESS_KEY };
  if (!e.account || !e.bucket || !e.key || !e.secret) throw new Error('비공개 저장소가 준비되지 않았어요. 담당자에게 알려 주세요.');
  return e;
};
let client = null;
const r2 = () => (client ||= new AwsClient({ accessKeyId: cfg().key, secretAccessKey: cfg().secret, service: 's3', region: 'auto', retries: 0 }));
const objUrl = (key) => { const e = cfg(); return `https://${e.account}.r2.cloudflarestorage.com/${e.bucket}/${key}`; };

const canView = async (mid) => !!mid && ((await isAdmin(mid)) || !!(await findTeacher(mid)));
const lessonOf = (v) => { const n = Math.round(Number(v)); return n >= 1 && n <= 6 ? n : 0; };
const cleanName = (name) => {
  const s = String(name || '').split(/[\\/]/).pop().replace(/[\u0000-\u001f"<>|*?:]/g, '').trim();
  const ext = extOf(s);
  return ext ? `${s.slice(0, -(ext.length + 1)).slice(0, 90) || '파일'}.${ext}` : '';
};
const okLink = (v) => { const s = clip(v, 500).trim(); return /^https?:\/\/[^\s]+$/i.test(s) ? s : ''; };

/** 6개 과 방의 자료 전부(많지 않음). 파일 열쇠는 내보내지 않는다. */
async function getGospelItems(body) {
  const mid = clip(body.memberId, 40);
  if (!(await canView(mid))) return { error: '교사명단에 있는 교사만 볼 수 있어요.' };
  const rows = await selectAll(() => db().from('gospel_items').select('*').eq('status', '').order('id'));
  const items = rows.map((r) => ({
    itemId: r.item_id, lesson: r.lesson, kind: r.kind, title: r.title, body: r.body, link: r.link,
    fileName: r.file_name, fileSize: Number(r.file_size) || 0, by: r.created_by, at: kstDateTime(new Date(r.created_at)).slice(0, 10),
  }));
  return { items, approver: await isApprover(mid) };
}

/** 파일 올리기 1단계: 서명된 PUT 주소(15분). 화면이 PUT 한 뒤 saveGospelItem 에 fileKey 를 넣는다. */
async function gospelUploadUrl(body) {
  const mid = clip(body.memberId, 40);
  if (!mid || !(await isApprover(mid))) return { error: '자료는 교육부·전도부만 올릴 수 있어요.' };
  const lesson = lessonOf(body.lesson), name = cleanName(body.fileName), size = Number(body.size);
  if (!lesson) return { error: '과를 확인해 주세요.' };
  if (!name) return { error: 'PPT·한글·PDF·워드·텍스트 파일만 올릴 수 있어요.' };
  if (!Number.isSafeInteger(size) || size <= 0 || size > FILE_MAX) return { error: '300MB 이하 파일만 올릴 수 있어요.' };
  const key = `gospel/L${lesson}/${randomUUID()}.${extOf(name)}`;
  const u = new URL(objUrl(key)); u.searchParams.set('X-Amz-Expires', '900');
  const headers = { 'Content-Type': TYPES[extOf(name)] };
  const signed = await r2().sign(u.toString(), { method: 'PUT', headers, aws: { signQuery: true } });
  return { ok: true, put: signed.url, headers, fileKey: key, fileName: name };
}

/** 자료 저장(새로·고치기). 파일은 R2 에 실제로 올라갔는지 크기로 확인한다. */
async function saveGospelItem(body) {
  const mid = clip(body.memberId, 40);
  if (!mid || !(await isApprover(mid))) return { error: '자료는 교육부·전도부만 올릴 수 있어요.' };
  const it = body.item || {};
  const lesson = lessonOf(it.lesson), kind = KINDS.includes(it.kind) ? it.kind : '';
  if (!lesson || !kind) return { error: '과와 탭을 확인해 주세요.' };
  const fields = { title: clip(it.title, 100).trim(), body: clip(it.body, 20000), link: okLink(it.link), updated_at: new Date().toISOString() };
  if (!fields.title) return { error: '제목을 적어 주세요.' };
  if (it.link && !fields.link) return { error: '링크는 https:// 로 시작하는 주소로 넣어 주세요.' };
  if (LINK_KINDS.has(kind) && !fields.link) return { error: '영상 링크를 넣어 주세요.' };
  const fileKey = clip(it.fileKey, 120);
  if (fileKey) {
    if (!KEY_RE.test(fileKey) || !fileKey.startsWith(`gospel/L${lesson}/`)) return { error: '파일을 다시 올려 주세요.' };
    const h = await r2().fetch(objUrl(fileKey), { method: 'HEAD' });
    if (!h.ok) return { error: '파일이 아직 다 올라가지 않았어요. 다시 올려 주세요.' };
    Object.assign(fields, { file_key: fileKey, file_name: cleanName(it.fileName) || `자료.${fileKey.split('.').pop()}`, file_size: Number(h.headers.get('content-length')) || 0 });
  }
  const id = clip(it.itemId, 40);
  if (id) {
    const [row] = await run(db().from('gospel_items').select('id').eq('item_id', id).eq('status', '').limit(1));
    if (!row) return { error: '자료를 찾을 수 없어요.' };
    if (it.dropFile && !fileKey) Object.assign(fields, { file_key: '', file_name: '', file_size: 0 });
    await run(db().from('gospel_items').update(fields).eq('id', row.id));
    return { ok: true, itemId: id };
  }
  if (!LINK_KINDS.has(kind) && !fields.file_key && !fields.body.trim() && !fields.link) return { error: '파일이나 내용을 넣어 주세요.' };
  const who = (await findAdmin(mid))?.name || (await findTeacher(mid))?.name || clip(body.name, 40);
  const itemId = newId('GS');
  await run(db().from('gospel_items').insert({ item_id: itemId, lesson, kind, ...fields, created_by: who }));
  return { ok: true, itemId };
}

// shortcut: 지운 자료의 R2 파일은 남겨 둔다(되살릴 수 있게) — 용량이 문제 되면 정리 작업 추가.
async function deleteGospelItem(body) {
  const mid = clip(body.memberId, 40);
  if (!mid || !(await isApprover(mid))) return { error: '자료는 교육부·전도부만 지울 수 있어요.' };
  await run(db().from('gospel_items').update({ status: '삭제', updated_at: new Date().toISOString() }).eq('item_id', clip(body.itemId, 40)));
  return { ok: true };
}

/** 내려받기: 원래 파일 이름으로 받게 하는 5분짜리 서명 주소. */
async function gospelFileUrl(body) {
  const mid = clip(body.memberId, 40);
  if (!(await canView(mid))) return { error: '교사명단에 있는 교사만 받을 수 있어요.' };
  const [row] = await run(db().from('gospel_items').select('file_key,file_name').eq('item_id', clip(body.itemId, 40)).eq('status', '').limit(1));
  if (!row?.file_key) return { error: '파일을 찾을 수 없어요.' };
  const u = new URL(objUrl(row.file_key));
  u.searchParams.set('X-Amz-Expires', '300');
  u.searchParams.set('response-content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(row.file_name)}`);
  const signed = await r2().sign(u.toString(), { method: 'GET', aws: { signQuery: true } });
  return { ok: true, url: signed.url };
}

export default { getGospelItems, gospelUploadUrl, saveGospelItem, deleteGospelItem, gospelFileUrl };
