const labels={
  healthy:'백업 완료 기록 확인', missing:'확인된 백업이 없어요', unverified:'백업 완료 확인이 필요해요',
  failed:'최근 백업이 실패했어요', running:'백업이 진행 중이에요', interrupted:'백업이 끝났는지 확인이 필요해요',
  stale:'최근 백업이 오래되었어요', overdue:'이번 주 백업 완료가 늦어지고 있어요',
  file_missing:'완료된 백업 파일을 찾지 못했어요', file_invalid:'백업 파일 확인이 필요해요',
};
const formatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function backupTime(value){const date=value?new Date(value):null;return date&&!Number.isNaN(date.getTime())?formatter.format(date):'아직 확인되지 않음';}
export function backupSummaryView(summary){
  const known=Object.hasOwn(labels,summary.state)&&summary.verification==='completion-record-and-size'&&Number.isFinite(Date.parse(summary.checkedAt));
  const state=known?summary.state:'unknown';
  return {title:labels[state]||'백업 상태를 확인해 주세요',warning:!['healthy','running'].includes(state)};
}

// A와 B의 경고 문구, 확인 시각, 재시도 동작을 한곳에서 관리한다.
export function mountBackupCard(host, readSummary, manage) {
  const section = document.createElement('section');
  section.className = 'ts-owner-backup';
  section.setAttribute('aria-label', '백업 상태');
  section.innerHTML = `<h2>백업 상태</h2><p data-message></p>
    <div data-times><p>최근 백업 완료: <strong></strong></p>
    <p><small>기록 확인: <span></span> · 한국 시간</small></p>
    <p>완료 기록 기준입니다. 파일 내용은 백업 관리에서 확인할 수 있어요.</p></div>
    <div class="ts-backup-buttons"><button type="button" data-refresh>상태 다시 확인</button>
    <button type="button" data-manage>백업 관리로 이동</button></div>`;
  const message = section.querySelector('[data-message]');
  const times = section.querySelector('[data-times]');
  const refresh = section.querySelector('[data-refresh]');
  const management = section.querySelector('[data-manage]');
  let active = true;
  async function load() {
    if (!active || refresh.disabled) return;
    refresh.disabled = true;
    section.setAttribute('aria-busy', 'true');
    times.hidden = true;
    message.setAttribute('role', 'status');
    message.textContent = '백업 기록을 확인하고 있어요.';
    try {
      const summary = await readSummary();
      if (!active) return;
      if (!summary || summary.error || summary.ok === false) throw Error('백업 조회 실패');
      const view = backupSummaryView(summary);
      message.setAttribute('role', view.warning ? 'alert' : 'status');
      message.textContent = view.title;
      times.querySelector('strong').textContent = backupTime(summary.lastSuccessAt);
      times.querySelector('span').textContent = backupTime(summary.checkedAt);
      times.hidden = false;
    } catch {
      if (!active) return;
      message.setAttribute('role', 'alert');
      message.textContent = '백업 상태를 불러오지 못했어요. 다시 확인해 주세요.';
    } finally {
      if (active) {
        refresh.disabled = false;
        section.setAttribute('aria-busy', 'false');
      }
    }
  }
  refresh.addEventListener('click', load);
  management.addEventListener('click', manage);
  host.append(section);
  void load();
  return () => {
    active = false;
    refresh.removeEventListener('click', load);
    management.removeEventListener('click', manage);
    section.remove();
  };
}
