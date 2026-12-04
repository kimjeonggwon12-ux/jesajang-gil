import { parseRef, searchVerses, findHighlightRanges } from './search.mjs';

const OT_COUNT = 39;
const PAGE_SIZE = 50;
const MAX_QUERY_LEN = 50;
const SVG_NS = 'http://www.w3.org/2000/svg';

const backBtn = document.getElementById('backBtn');
const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const clearBtn = document.getElementById('clearBtn');
const searchNotice = document.getElementById('searchNotice');
const appMain = document.getElementById('appMain');

let books = null;
let keyVerses = {};   // 중요 성구(복음방·상담 교재에 나온 절): { '책/장': [절…] } — 중요성구추출.py 로 만듦
let selectedTestament = 'ot';
let currentRoute = null;
let bookWord = '';   // 책 이름으로 찾은 검색어(다니엘) — 그 낱말을 본문에서도 찾을 수 있게
const embedded = window.self !== window.top;   // 교사광장 성경 탭 안
let isRestoringScroll = false;
const hashTrail = [];

const searchState = {
  query: '',
  results: [],
  testament: 'all',
  bookFilter: null,
  shown: PAGE_SIZE,
  scrollY: 0,
};

if ('scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

function createSvgIcon(pathD, size = 18) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', pathD);
  svg.appendChild(path);
  return svg;
}

function showSearchError(message) {
  searchNotice.textContent = message;
  searchNotice.hidden = false;
}

function clearSearchError() {
  searchNotice.textContent = '';
  searchNotice.hidden = true;
}

function syncClearButton() {
  clearBtn.hidden = searchInput.value.length === 0;
}

function groupVerses(verses) {
  const groups = [];
  let i = 0;
  while (i < verses.length) {
    if (!verses[i]) {
      i++;
      continue;
    }
    let end = i;
    while (end + 1 < verses.length && verses[end + 1] === '') {
      end++;
    }
    const startNum = i + 1;
    const endNum = end + 1;
    groups.push({
      start: startNum,
      end: endNum,
      label: startNum === endNum ? String(startNum) : `${startNum}-${endNum}`,
      text: verses[i],
    });
    i = end + 1;
  }
  return groups;
}

function getVerseLabel(verses, verseNum) {
  let end = verseNum;
  while (end < verses.length && verses[end] === '') {
    end++;
  }
  return verseNum === end ? String(verseNum) : `${verseNum}-${end}`;
}

function isKeyVerse(bookIdx, ch, start, end = start) {
  return (keyVerses[`${bookIdx + 1}/${ch}`] || []).some((v) => v >= start && v <= end);
}

function createKeyBadge() {
  const badge = document.createElement('span');
  badge.className = 'key-badge';
  badge.textContent = '중요 성구';
  return badge;
}

function appendHighlightedText(parent, text, terms) {
  const ranges = findHighlightRanges(text, terms);
  if (!ranges.length) {
    parent.appendChild(document.createTextNode(text));
    return;
  }
  let cursor = 0;
  for (let i = 0; i < ranges.length; i++) {
    const [start, end] = ranges[i];
    if (start > cursor) {
      parent.appendChild(document.createTextNode(text.slice(cursor, start)));
    }
    const mark = document.createElement('mark');
    mark.textContent = text.slice(start, end);
    parent.appendChild(mark);
    cursor = end;
  }
  if (cursor < text.length) {
    parent.appendChild(document.createTextNode(text.slice(cursor)));
  }
}

function getPrevChapter(bookIdx, ch) {
  if (ch > 1) return { book: bookIdx, ch: ch - 1 };
  if (bookIdx > 0) {
    return { book: bookIdx - 1, ch: books[bookIdx - 1].c.length };
  }
  return null;
}

function getNextChapter(bookIdx, ch) {
  if (ch < books[bookIdx].c.length) return { book: bookIdx, ch: ch + 1 };
  if (bookIdx < books.length - 1) {
    return { book: bookIdx + 1, ch: 1 };
  }
  return null;
}

function navigateTo(hash) {
  if ((location.hash || '#/') === hash) {
    route();
  } else {
    location.hash = hash;
  }
}

function parseHash(rawHash) {
  const hash = rawHash || '#/';
  if (hash === '#' || hash === '#/') {
    return { view: 'books' };
  }
  if (!hash.startsWith('#/')) {
    return { view: 'books', invalid: true };
  }

  const path = hash.slice(2);
  if (path.startsWith('q/')) {
    try {
      const query = decodeURIComponent(path.slice(2)).trim().slice(0, MAX_QUERY_LEN);
      if (!query) return { view: 'books', invalid: true };
      return { view: 'search', query };
    } catch {
      return { view: 'books', invalid: true };
    }
  }

  const bookOnly = path.match(/^(\d+)$/);
  if (bookOnly) {
    const bookNum = Number(bookOnly[1]);
    if (bookNum < 1 || bookNum > books.length) {
      return { view: 'books', invalid: true };
    }
    const bookIdx = bookNum - 1;
    if (books[bookIdx].c.length === 1) {
      return { view: 'read', book: bookIdx, ch: 1, from: null, to: null };
    }
    return { view: 'chapters', book: bookIdx };
  }

  const bookCh = path.match(/^(\d+)\/(\d+)$/);
  if (bookCh) {
    const bookNum = Number(bookCh[1]);
    const ch = Number(bookCh[2]);
    if (bookNum < 1 || bookNum > books.length) {
      return { view: 'books', invalid: true };
    }
    const bookIdx = bookNum - 1;
    if (ch < 1 || ch > books[bookIdx].c.length) {
      return { view: 'books', invalid: true };
    }
    return { view: 'read', book: bookIdx, ch, from: null, to: null };
  }

  const bookChVerse = path.match(/^(\d+)\/(\d+)\/(\d+)(?:-(\d+))?$/);
  if (bookChVerse) {
    const bookNum = Number(bookChVerse[1]);
    const ch = Number(bookChVerse[2]);
    const from = Number(bookChVerse[3]);
    const to = bookChVerse[4] ? Number(bookChVerse[4]) : from;
    if (bookNum < 1 || bookNum > books.length) {
      return { view: 'books', invalid: true };
    }
    const bookIdx = bookNum - 1;
    if (ch < 1 || ch > books[bookIdx].c.length) {
      return { view: 'books', invalid: true };
    }
    const maxV = books[bookIdx].c[ch - 1].length;
    if (from < 1 || from > maxV || to < 1 || to > maxV || from > to) {
      return { view: 'books', invalid: true };
    }
    return { view: 'read', book: bookIdx, ch, from, to };
  }

  return { view: 'books', invalid: true };
}

function renderLoading() {
  appMain.replaceChildren();
  appMain.setAttribute('aria-busy', 'true');

  const sr = document.createElement('p');
  sr.className = 'sr-only';
  sr.textContent = '성경 본문을 불러오는 중입니다.';
  appMain.appendChild(sr);

  const tabs = document.createElement('div');
  tabs.className = 'skeleton-tabs';
  tabs.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 2; i++) {
    const bar = document.createElement('div');
    bar.className = 'skeleton-bar';
    tabs.appendChild(bar);
  }
  appMain.appendChild(tabs);

  const grid = document.createElement('div');
  grid.className = 'skeleton-grid';
  grid.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 18; i++) {
    const cell = document.createElement('div');
    cell.className = 'skeleton-cell';
    grid.appendChild(cell);
  }
  appMain.appendChild(grid);
}

function renderError() {
  appMain.replaceChildren();
  appMain.removeAttribute('aria-busy');

  const box = document.createElement('section');
  box.className = 'state-box';

  const icon = createSvgIcon('M12 8v5m0 4h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 36);
  box.appendChild(icon);

  const title = document.createElement('h1');
  title.className = 'state-title';
  title.textContent = '성경 본문을 불러오지 못했어요';
  box.appendChild(title);

  const desc = document.createElement('p');
  desc.className = 'state-desc';
  desc.textContent = '연결 상태를 확인한 뒤 다시 눌러 주세요.';
  box.appendChild(desc);

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'primary-btn';
  retryBtn.textContent = '다시 받기';
  retryBtn.addEventListener('click', loadBible);
  box.appendChild(retryBtn);

  appMain.appendChild(box);
}

function renderBooks() {
  document.title = '성경 - 교사광장';
  appMain.replaceChildren();
  appMain.removeAttribute('aria-busy');

  const tabs = document.createElement('div');
  tabs.className = 'tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', '구약과 신약 선택');

  const tabDefs = [
    { id: 'ot', label: '구약 (39)' },
    { id: 'nt', label: '신약 (27)' },
  ];

  for (const def of tabDefs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tab-btn';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(selectedTestament === def.id));
    btn.textContent = def.label;
    btn.addEventListener('click', () => {
      if (selectedTestament === def.id) return;
      selectedTestament = def.id;
      renderBooks();
    });
    tabs.appendChild(btn);
  }
  appMain.appendChild(tabs);

  const grid = document.createElement('div');
  grid.className = 'book-grid';
  grid.setAttribute('role', 'tabpanel');

  const start = selectedTestament === 'ot' ? 0 : OT_COUNT;
  const end = selectedTestament === 'ot' ? OT_COUNT : books.length;

  for (let i = start; i < end; i++) {
    const book = books[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'book-btn';
    btn.textContent = book.n;
    btn.addEventListener('click', () => {
      const target = book.c.length === 1 ? `#/${i + 1}/1` : `#/${i + 1}`;
      navigateTo(target);
    });
    grid.appendChild(btn);
  }

  appMain.appendChild(grid);
  window.scrollTo(0, 0);
}

function renderChapters(bookIdx) {
  const book = books[bookIdx];
  selectedTestament = bookIdx < OT_COUNT ? 'ot' : 'nt';
  document.title = `${book.n} - 성경 - 교사광장`;
  appMain.replaceChildren();
  appMain.removeAttribute('aria-busy');

  const header = document.createElement('div');
  header.className = 'section-header';

  const titleGroup = document.createElement('div');
  titleGroup.className = 'section-title-group';

  const h1 = document.createElement('h1');
  h1.className = 'section-title';
  h1.textContent = book.n;
  titleGroup.appendChild(h1);

  const sub = document.createElement('p');
  sub.className = 'section-sub';
  sub.textContent = `총 ${book.c.length}장`;
  titleGroup.appendChild(sub);

  const booksLink = document.createElement('button');
  booksLink.type = 'button';
  booksLink.className = 'secondary-btn';
  booksLink.textContent = '다른 책';
  booksLink.addEventListener('click', () => navigateTo('#/'));

  header.appendChild(titleGroup);
  header.appendChild(booksLink);
  appMain.appendChild(header);

  if (bookWord) {
    const word = bookWord;
    const wordBtn = document.createElement('button');
    wordBtn.type = 'button';
    wordBtn.className = 'secondary-btn word-btn';
    wordBtn.textContent = `본문에서 '${word}' 찾기`;
    wordBtn.addEventListener('click', () => navigateTo(`#/q/${encodeURIComponent(word)}`));
    appMain.appendChild(wordBtn);
  }

  const grid = document.createElement('div');
  grid.className = 'chapter-grid';

  for (let ch = 1; ch <= book.c.length; ch++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter-btn';
    btn.textContent = String(ch);
    btn.setAttribute('aria-label', `${book.n} ${ch}장`);
    btn.addEventListener('click', () => navigateTo(`#/${bookIdx + 1}/${ch}`));
    grid.appendChild(btn);
  }

  appMain.appendChild(grid);
  window.scrollTo(0, 0);
}

function renderRead(bookIdx, ch, from, to) {
  const book = books[bookIdx];
  selectedTestament = bookIdx < OT_COUNT ? 'ot' : 'nt';
  document.title = `${book.n} ${ch}장 - 성경 - 교사광장`;
  appMain.replaceChildren();
  appMain.removeAttribute('aria-busy');

  const header = document.createElement('div');
  header.className = 'read-header';

  const pickerBtn = document.createElement('button');
  pickerBtn.type = 'button';
  pickerBtn.className = 'chapter-picker-btn';
  pickerBtn.setAttribute('aria-label', `${book.n} ${ch}장, 책과 장 고르기`);

  const titleSpan = document.createElement('span');
  titleSpan.textContent = `${book.n} ${ch}장`;
  pickerBtn.appendChild(titleSpan);
  pickerBtn.appendChild(createSvgIcon('M6 9l6 6 6-6', 18));

  pickerBtn.addEventListener('click', () => {
    navigateTo(book.c.length === 1 ? '#/' : `#/${bookIdx + 1}`);
  });
  header.appendChild(pickerBtn);
  appMain.appendChild(header);

  const verses = book.c[ch - 1];
  const groups = groupVerses(verses);
  const keyCount = (keyVerses[`${bookIdx + 1}/${ch}`] || []).length;
  if (keyCount) {
    const note = document.createElement('p');
    note.className = 'key-note';
    note.append(createKeyBadge(), `복음방 필수 암송 ${keyCount}절`);
    appMain.appendChild(note);
  }

  const list = document.createElement('ol');
  list.className = 'verse-list';

  let firstHighlighted = null;
  let prevKey = false;
  const hasRange = from !== null;
  const rangeEnd = to !== null ? to : from;

  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    const li = document.createElement('li');
    li.className = 'verse-item';

    if (hasRange && group.end >= from && group.start <= rangeEnd) {
      li.classList.add('is-highlighted');
      if (!firstHighlighted) firstHighlighted = li;
    }

    const num = document.createElement('span');
    num.className = 'verse-num';
    num.textContent = group.label;

    const text = document.createElement('span');
    text.className = 'verse-text';
    const key = isKeyVerse(bookIdx, ch, group.start, group.end);
    if (key) {
      if (!prevKey) text.appendChild(createKeyBadge());   // 이어진 절은 첫 절에만 이름표
      const pen = document.createElement('span');
      pen.className = 'key-text';
      pen.textContent = group.text;
      text.appendChild(pen);
    } else {
      text.textContent = group.text;
    }
    prevKey = key;

    li.appendChild(num);
    li.appendChild(text);
    list.appendChild(li);
  }
  appMain.appendChild(list);

  const prevTarget = getPrevChapter(bookIdx, ch);
  const nextTarget = getNextChapter(bookIdx, ch);

  const nav = document.createElement('nav');
  nav.className = 'chapter-nav';
  nav.setAttribute('aria-label', '장 이동');

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'chapter-nav-btn';
  prevBtn.appendChild(createSvgIcon('M15 18l-6-6 6-6', 18));
  const prevLabel = document.createElement('span');
  prevLabel.textContent = '이전 장';
  prevBtn.appendChild(prevLabel);
  if (prevTarget) {
    prevBtn.setAttribute('aria-label', `이전 장, ${books[prevTarget.book].n} ${prevTarget.ch}장`);
    prevBtn.addEventListener('click', () => navigateTo(`#/${prevTarget.book + 1}/${prevTarget.ch}`));
  } else {
    prevBtn.disabled = true;
    prevBtn.setAttribute('aria-label', '이전 장 없음');
  }

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'chapter-nav-btn';
  const nextLabel = document.createElement('span');
  nextLabel.textContent = '다음 장';
  nextBtn.appendChild(nextLabel);
  nextBtn.appendChild(createSvgIcon('M9 6l6 6-6 6', 18));
  if (nextTarget) {
    nextBtn.setAttribute('aria-label', `다음 장, ${books[nextTarget.book].n} ${nextTarget.ch}장`);
    nextBtn.addEventListener('click', () => navigateTo(`#/${nextTarget.book + 1}/${nextTarget.ch}`));
  } else {
    nextBtn.disabled = true;
    nextBtn.setAttribute('aria-label', '다음 장 없음');
  }

  nav.appendChild(prevBtn);
  nav.appendChild(nextBtn);
  appMain.appendChild(nav);

  if (firstHighlighted) {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => {
      firstHighlighted.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'center',
      });
    });
  } else {
    window.scrollTo(0, 0);
  }
}

function renderSearch(query, shouldRestoreScroll = false) {
  document.title = `'${query}' 검색 - 성경 - 교사광장`;
  appMain.removeAttribute('aria-busy');

  const isSameQuery = searchState.query === query;
  if (!isSameQuery) {
    searchState.query = query;
    searchState.results = searchVerses(books, query);
    searchState.testament = 'all';
    searchState.bookFilter = null;
    searchState.shown = PAGE_SIZE;
    searchState.scrollY = 0;
  }

  const allResults = searchState.results;
  let otCount = 0;
  let ntCount = 0;
  for (let i = 0; i < allResults.length; i++) {
    if (allResults[i].b < OT_COUNT) otCount++;
    else ntCount++;
  }

  const testamentFiltered = allResults.filter((item) => {
    if (searchState.testament === 'ot') return item.b < OT_COUNT;
    if (searchState.testament === 'nt') return item.b >= OT_COUNT;
    return true;
  });

  const bookCountMap = new Map();
  for (let i = 0; i < testamentFiltered.length; i++) {
    const b = testamentFiltered[i].b;
    bookCountMap.set(b, (bookCountMap.get(b) || 0) + 1);
  }
  const bookCounts = [...bookCountMap.entries()];

  const visibleResults =
    searchState.bookFilter === null
      ? testamentFiltered
      : testamentFiltered.filter((item) => item.b === searchState.bookFilter);

  appMain.replaceChildren();

  const summary = document.createElement('p');
  summary.className = 'search-summary';
  const qStrong = document.createElement('strong');
  qStrong.textContent = `'${query}'`;
  summary.appendChild(qStrong);
  summary.appendChild(document.createTextNode(` 검색 결과 ${allResults.length}절`));
  appMain.appendChild(summary);

  if (allResults.length === 0) {
    const empty = document.createElement('section');
    empty.className = 'state-box';
    const title = document.createElement('p');
    title.className = 'state-title';
    title.textContent = '찾는 말씀이 없어요';
    const desc = document.createElement('p');
    desc.className = 'state-desc';
    desc.textContent = '다른 낱말이나 장절(예: 요 15:5)로 찾아보세요.';
    empty.appendChild(title);
    empty.appendChild(desc);
    appMain.appendChild(empty);
    window.scrollTo(0, 0);
    return;
  }

  const tabs = document.createElement('div');
  tabs.className = 'tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', '검색 범위');

  const tabDefs = [
    { id: 'all', label: `전체 ${allResults.length}` },
    { id: 'ot', label: `구약 ${otCount}` },
    { id: 'nt', label: `신약 ${ntCount}` },
  ];

  for (const def of tabDefs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tab-btn';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(searchState.testament === def.id));
    btn.textContent = def.label;
    btn.addEventListener('click', () => {
      if (searchState.testament === def.id) return;
      searchState.testament = def.id;
      searchState.bookFilter = null;
      searchState.shown = PAGE_SIZE;
      searchState.scrollY = 0;
      renderSearch(query, false);
    });
    tabs.appendChild(btn);
  }
  appMain.appendChild(tabs);

  if (bookCounts.length > 0) {
    const details = document.createElement('details');
    details.className = 'book-counts';
    if (bookCounts.length <= 8 || searchState.bookFilter !== null) {
      details.open = true;
    }

    const summaryEl = document.createElement('summary');
    const summaryText = document.createElement('span');
    summaryText.textContent = `책별 개수 (${bookCounts.length}권)`;
    summaryEl.appendChild(summaryText);
    const chevron = createSvgIcon('M6 9l6 6 6-6', 16);
    chevron.classList.add('book-counts-chevron');
    summaryEl.appendChild(chevron);
    details.appendChild(summaryEl);

    const chipList = document.createElement('div');
    chipList.className = 'book-chip-list';

    if (bookCounts.length > 1) {
      const allChip = document.createElement('button');
      allChip.type = 'button';
      allChip.className = 'book-chip';
      if (searchState.bookFilter === null) allChip.classList.add('is-active');
      allChip.textContent = '전체 책';
      allChip.addEventListener('click', () => {
        if (searchState.bookFilter === null) return;
        searchState.bookFilter = null;
        searchState.shown = PAGE_SIZE;
        searchState.scrollY = 0;
        renderSearch(query, false);
      });
      chipList.appendChild(allChip);
    }

    for (let i = 0; i < bookCounts.length; i++) {
      const [bookIdx, count] = bookCounts[i];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'book-chip';
      if (searchState.bookFilter === bookIdx) chip.classList.add('is-active');

      chip.appendChild(document.createTextNode(`${books[bookIdx].n} `));
      const countSpan = document.createElement('span');
      countSpan.className = 'book-chip-count';
      countSpan.textContent = String(count);
      chip.appendChild(countSpan);

      chip.addEventListener('click', () => {
        searchState.bookFilter = searchState.bookFilter === bookIdx ? null : bookIdx;
        searchState.shown = PAGE_SIZE;
        searchState.scrollY = 0;
        renderSearch(query, false);
      });
      chipList.appendChild(chip);
    }

    details.appendChild(chipList);
    appMain.appendChild(details);
  }

  if (visibleResults.length === 0) {
    const empty = document.createElement('section');
    empty.className = 'state-box';
    const title = document.createElement('p');
    title.className = 'state-title';
    title.textContent = '이 범위에는 찾는 말씀이 없어요';
    empty.appendChild(title);
    appMain.appendChild(empty);
    return;
  }

  const terms = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))];
  const limit = Math.min(searchState.shown, visibleResults.length);

  const list = document.createElement('ul');
  list.className = 'search-list';

  for (let i = 0; i < limit; i++) {
    const item = visibleResults[i];
    const book = books[item.b];
    const chapterVerses = book.c[item.c - 1];
    const verseText = chapterVerses[item.v - 1];
    const verseLabel = getVerseLabel(chapterVerses, item.v);

    const li = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'search-item-link';
    link.href = `#/${item.b + 1}/${item.c}/${item.v}`;
    link.addEventListener('click', () => {
      searchState.scrollY = window.scrollY;
    });

    const refEl = document.createElement('span');
    refEl.className = 'search-item-ref';
    refEl.textContent = `${book.n} ${item.c}:${verseLabel}`;
    if (isKeyVerse(item.b, item.c, item.v, Number(verseLabel.split('-').pop()))) refEl.appendChild(createKeyBadge());

    const textEl = document.createElement('span');
    textEl.className = 'search-item-text';
    appendHighlightedText(textEl, verseText, terms);

    link.appendChild(refEl);
    link.appendChild(textEl);
    li.appendChild(link);
    list.appendChild(li);
  }
  appMain.appendChild(list);

  if (limit < visibleResults.length) {
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'load-more-btn';
    moreBtn.textContent = `더 보기 (${limit} / ${visibleResults.length})`;
    moreBtn.addEventListener('click', () => {
      searchState.scrollY = window.scrollY;
      searchState.shown += PAGE_SIZE;
      renderSearch(query, true);
    });
    appMain.appendChild(moreBtn);
  }

  if (shouldRestoreScroll && isSameQuery) {
    const targetY = searchState.scrollY;
    isRestoringScroll = true;
    requestAnimationFrame(() => {
      window.scrollTo(0, targetY);
      isRestoringScroll = false;
    });
  } else {
    window.scrollTo(0, 0);
  }
}

function updateHeader(nextRoute) {
  backBtn.hidden = embedded && nextRoute.view === 'books';
  if (nextRoute.view === 'books') {
    backBtn.setAttribute('aria-label', '활동 화면으로 돌아가기');
  } else if (nextRoute.view === 'chapters') {
    backBtn.setAttribute('aria-label', '책 목록으로 돌아가기');
  } else {
    backBtn.setAttribute('aria-label', '이전 화면으로 돌아가기');
  }

  if (nextRoute.view === 'search') {
    searchInput.value = nextRoute.query;
  } else {
    searchInput.value = '';
  }
  syncClearButton();
}

function route() {
  if (!books) return;

  if (currentRoute && currentRoute.view === 'search' && !isRestoringScroll) {
    searchState.scrollY = window.scrollY;
  }

  clearSearchError();
  const nextRoute = parseHash(location.hash);

  if (nextRoute.invalid) {
    history.replaceState(null, '', '#/');
  }

  const normalizedHash = location.hash || '#/';
  if (hashTrail.length >= 2 && hashTrail[hashTrail.length - 2] === normalizedHash) {
    hashTrail.pop();
  } else if (hashTrail[hashTrail.length - 1] !== normalizedHash) {
    hashTrail.push(normalizedHash);
  }

  const returningToSearch =
    nextRoute.view === 'search' && searchState.query === nextRoute.query;

  currentRoute = nextRoute;
  updateHeader(nextRoute);

  if (nextRoute.view === 'books') {
    renderBooks();
  } else if (nextRoute.view === 'chapters') {
    renderChapters(nextRoute.book);
    bookWord = '';
  } else if (nextRoute.view === 'read') {
    renderRead(nextRoute.book, nextRoute.ch, nextRoute.from, nextRoute.to);
  } else if (nextRoute.view === 'search') {
    renderSearch(nextRoute.query, returningToSearch);
  }
}

function handleBack() {
  if (!books || !currentRoute || currentRoute.view === 'books') {
    window.location.href = '/app.html#activity';
    return;
  }

  const prevHash = hashTrail.length >= 2 ? hashTrail[hashTrail.length - 2] : null;

  if (currentRoute.view === 'read') {
    if (prevHash && prevHash.startsWith('#/q/')) {
      history.back();
      return;
    }
    const book = books[currentRoute.book];
    const parentHash = book.c.length === 1 ? '#/' : `#/${currentRoute.book + 1}`;
    if (prevHash === parentHash) {
      history.back();
    } else {
      navigateTo(parentHash);
    }
    return;
  }

  if (currentRoute.view === 'chapters') {
    if (prevHash === '#/') {
      history.back();
    } else {
      navigateTo('#/');
    }
    return;
  }

  if (currentRoute.view === 'search') {
    if (prevHash && prevHash !== (location.hash || '#/')) {
      history.back();
    } else {
      navigateTo('#/');
    }
  }
}

function handleSearchSubmit(event) {
  event.preventDefault();
  if (!books) return;

  const query = searchInput.value.trim().slice(0, MAX_QUERY_LEN);
  if (!query) {
    clearSearchError();
    searchInput.focus();
    return;
  }

  const ref = parseRef(books, query);
  if (ref && ref.error) {
    showSearchError(ref.error);
    return;
  }

  clearSearchError();
  searchInput.blur();

  if (ref) {
    const bookNum = ref.book + 1;
    if (ref.ch === null) {
      bookWord = query;
      const target = books[ref.book].c.length === 1 ? `#/${bookNum}/1` : `#/${bookNum}`;
      navigateTo(target);
    } else if (ref.from === null) {
      navigateTo(`#/${bookNum}/${ref.ch}`);
    } else if (ref.to === null || ref.to === ref.from) {
      navigateTo(`#/${bookNum}/${ref.ch}/${ref.from}`);
    } else {
      navigateTo(`#/${bookNum}/${ref.ch}/${ref.from}-${ref.to}`);
    }
    return;
  }

  navigateTo(`#/q/${encodeURIComponent(query)}`);
}

async function loadBible() {
  searchInput.disabled = true;
  renderLoading();
  try {
    const keyLoad = fetch('key-verses.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));   // 못 받아도 본문은 보임
    const response = await fetch('krv.json');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error('Invalid Bible data');
    }
    keyVerses = await keyLoad;
    books = data;
    searchInput.disabled = false;
    route();
  } catch {
    searchInput.disabled = true;
    renderError();
  }
}

backBtn.addEventListener('click', handleBack);
searchForm.addEventListener('submit', handleSearchSubmit);
searchInput.addEventListener('input', () => {
  clearSearchError();
  syncClearButton();
});
clearBtn.addEventListener('click', () => {
  searchInput.value = '';
  clearSearchError();
  syncClearButton();
  searchInput.focus();
});

window.addEventListener('hashchange', route);
window.addEventListener(
  'scroll',
  () => {
    if (currentRoute && currentRoute.view === 'search' && !isRestoringScroll) {
      searchState.scrollY = window.scrollY;
    }
  },
  { passive: true }
);

loadBible();
