import { LESSON_FIELDS, EVANGELISM_FIELDS, PLAN_FIELDS, LESSON_WEEKDAYS, lessonMonth, lessonToday, planWordFor } from './lesson-plan.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
let nextFormId = 0;

export function mountLessonPlan(root, { targetId, view, word, stage, request, onSaved }) {
  const planWord = word || (stage !== undefined ? planWordFor(stage) : '수업 계획');   // 11/30: 상담 아래 = 전도 계획
  const FIELDS = planWord === '전도 계획' ? EVANGELISM_FIELDS : LESSON_FIELDS;   // 12/2: 전도 계획은 칸이 따로
  if (!document.querySelector('link[data-lesson-plan]')) {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/shared/lesson-plan.css';
    style.dataset.lessonPlan = '';
    document.head.append(style);
  }
  const formId = `lesson-plan-${++nextFormId}`;
  const today = lessonToday();
  let month = today.slice(0, 7), date = '', items = new Map(), draft = null;
  let active = true, loaded = false, canEdit = false, working = true, confirmRemove = false, error = '', notice = '';

  function render() {
    if (!active) return;
    if (!loaded) {
      root.innerHTML = error
        ? `<p role="alert">${escape(error)}</p><button type="button" data-lp-retry>다시 불러오기</button>`
        : `<p role="status">${planWord}표 불러오는 중…</p>`;
      return;
    }
    const { year, number, first, length } = lessonMonth(month);
    const blanks = '<span aria-hidden="true"></span>'.repeat(first);
    const days = Array.from({ length }, (_, index) => {
      const key = `${month}-${String(index + 1).padStart(2, '0')}`, item = items.get(key);
      const kind = [key === today ? 'today' : '', item ? 'has' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="lp-d ${kind}" data-lp-date="${key}" aria-pressed="${date === key}" aria-label="${key}${item ? ' · 계획 있음' : ''}" ${working ? 'disabled' : ''}>
        <strong>${index + 1}</strong>${item ? `<i>${escape(item.title || item.goal || '계획')}</i>` : ''}</button>`;
    }).join('');
    const item = items.get(date);
    // 12/1: 칸 묶음(공통 학습 목표 등)이 바뀌는 곳에 묶음 제목
    const groupHead = (group, index, list) => group && group !== list[index - 1]?.[3] ? `<div class="lp-grp">${escape(group)}</div>` : '';
    const inputs = FIELDS.map(([key, label, max, group, hint], index, list) => {
      const value = escape(draft?.[key] ?? item?.[key]);
      const id = `${formId}-${key}`;
      const attributes = `id="${id}" name="${key}" maxlength="${max}"${hint ? ` placeholder="${escape(hint)}"` : ''} ${working ? 'disabled' : ''}`;
      return groupHead(group, index, list) + `<label for="${id}">${label}</label>${key === 'title' ? `<input type="text" ${attributes} value="${value}">`
        : `<textarea ${attributes}>${value}</textarea>`}`;
    }).join('');
    const details = item
      ? [...FIELDS, ...PLAN_FIELDS.filter(field => !FIELDS.includes(field))].filter(([key]) => item[key]).map(([key, label, , group], index, list) =>
          groupHead(group, index, list) + `<div class="lp-kv"><dt>${label}</dt><dd>${escape(item[key])}</dd></div>`).join('')
      : '<p>이날은 아직 계획이 없어요.</p>';
    const selected = date ? `<div class="lp-day"><h4>📅 ${Number(date.slice(5, 7))}/${Number(date.slice(8))} ${planWord}</h4>
      ${canEdit ? `<form>${inputs}<div class="lp-btns">
        <button class="save" type="submit" ${working ? 'disabled' : ''}>${working ? '처리 중…' : '저장'}</button>
        ${item ? `<button class="del" type="button" data-lp-remove ${working ? 'disabled' : ''}>지우기</button>` : ''}</div>
        ${confirmRemove ? '<div role="group" aria-label="계획 삭제 확인"><p>이날 계획을 지울까요?</p><div class="lp-btns"><button type="button" data-lp-cancel>취소</button><button type="button" class="del" data-lp-confirm>계획 지우기</button></div></div>' : ''}
      </form>` : item ? `<dl>${details}</dl><p class="lp-note">${escape(item.by)} · ${escape(item.at)}</p>` : details}
    </div>` : `<p class="lp-note">${canEdit ? `날짜를 누르면 ${planWord}을 작성하거나 수정할 수 있어요. 저장한 계획은 피드백방에서 볼 수 있어요.` : `날짜를 누르면 그날 ${planWord}을 볼 수 있어요.`}</p>`;
    const monthItems = [...items.values()].filter(item => item.date.startsWith(month + '-'));
    // 11/30(사용자): 달마다 목록 대신 모든 달을 모은 '누적 활동 내용'(날짜순)
    const allItems = [...items.values()].sort((a, b) => a.date.localeCompare(b.date));
    const list = allItems.length ? `<div class="lp-list"><h5>📚 누적 활동 내용 ${allItems.length}건</h5>${allItems.map(item =>
      `<button type="button" class="lp-row" data-lp-date="${escape(item.date)}" data-lp-go="${escape(item.date.slice(0, 7))}" ${working ? 'disabled' : ''}>
        <b>${Number(item.date.slice(5, 7))}/${Number(item.date.slice(8))}</b> ${escape(item.title || '(제목 없음)')}${item.goal ? `<small>${escape(item.goal)}</small>` : ''}</button>`).join('')}</div>` : '';
    root.innerHTML = `<section class="lp" aria-label="${planWord}표">
      <div class="lp-hd"><button type="button" data-lp-month="-1" aria-label="이전 달" ${working ? 'disabled' : ''}>‹</button>
        <b>${number}월 ${planWord}표</b><button type="button" data-lp-month="1" aria-label="다음 달" ${working ? 'disabled' : ''}>›</button></div>
      <div class="lp-grid">${LESSON_WEEKDAYS.map(day => `<span class="lp-wd">${day}</span>`).join('')}${blanks}${days}</div>
      ${selected}${error ? `<p class="lp-error" role="alert">${escape(error)}</p>` : ''}${notice ? `<p class="lp-note" role="status">${notice}</p>` : ''}${list}</section>`;
  }

  function receive(result) {
    if (result.error) throw Error(result.error);
    items = new Map(result.items.map(item => [item.date, item]));
    canEdit = view === 'detail' && result.canEdit;
  }

  async function load() {
    working = true;
    error = '';
    render();
    try {
      receive(await request('getLessonPlan', { targetId, view }));
      loaded = true;
    } catch (failure) {
      error = failure.message || `${planWord}표를 불러오지 못했어요.`;
    } finally {
      working = false;
      render();
    }
  }

  async function save(remove = false) {
    if (working || !canEdit || !date) return;
    working = true;
    confirmRemove = false;
    error = notice = '';
    render();
    try {
      const fields = Object.fromEntries(FIELDS.map(([key]) => [key, draft?.[key] ?? items.get(date)?.[key] ?? '']));
      receive(await request('saveLessonPlan', { ...fields, targetId, date, remove }));
      draft = null;
      notice = remove ? '이날 계획을 지웠어요.' : `${planWord}을 저장했어요.`;
      if (active) onSaved?.(items.size);
    } catch (failure) {
      error = failure.message || '저장하지 못했어요.';
    } finally {
      working = false;
      render();
    }
  }

  function click(event) {
    const button = event.target.closest('button');
    if (!button || working) return;
    if (button.hasAttribute('data-lp-retry')) return void load();
    if (button.hasAttribute('data-lp-confirm')) return void save(true);
    if (button.hasAttribute('data-lp-remove') || button.hasAttribute('data-lp-cancel')) {
      confirmRemove = button.hasAttribute('data-lp-remove');
    } else if (button.dataset.lpMonth || button.dataset.lpDate) {
      if (button.dataset.lpMonth) {
        month = lessonMonth(month, Number(button.dataset.lpMonth));
        date = '';
      } else if (button.dataset.lpDate !== date) {
        date = button.dataset.lpDate;
        if (button.dataset.lpGo && button.dataset.lpGo !== month) month = button.dataset.lpGo;
      } else return;
      draft = null;
      confirmRemove = false;
      error = notice = '';
    } else return;
    render();
    const selector = button.dataset.lpDate ? `.lp-d[data-lp-date="${date}"]` :
      button.dataset.lpMonth ? `[data-lp-month="${button.dataset.lpMonth}"]` :
      confirmRemove ? '[data-lp-cancel]' : '[data-lp-remove]';
    root.querySelector(selector)?.focus();
  }

  function input(event) {
    if (!event.target.name || !canEdit) return;
    draft = { ...draft, [event.target.name]: event.target.value };
  }

  function submit(event) {
    event.preventDefault();
    void save();
  }

  root.addEventListener('click', click);
  root.addEventListener('input', input);
  root.addEventListener('submit', submit);
  void load();
  return () => {
    active = false;
    root.removeEventListener('click', click);
    root.removeEventListener('input', input);
    root.removeEventListener('submit', submit);
    root.replaceChildren();
  };
}
