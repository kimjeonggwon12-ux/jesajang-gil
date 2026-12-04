const MAX_QUERY_LEN = 50;
const bookEntriesCache = new WeakMap();
const compactIndexCache = new WeakMap();

function hasBatchim(text) {
  if (!text) return false;
  const code = text.charCodeAt(text.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}

function topicParticle(text) {
  return hasBatchim(text) ? '은' : '는';
}

function getBookEntries(books) {
  let entries = bookEntriesCache.get(books);
  if (entries) return entries;
  entries = [];
  for (let i = 0; i < books.length; i++) {
    const book = books[i];
    if (book && book.n) entries.push({ idx: i, key: book.n });
    if (book && book.a && book.a !== book.n) entries.push({ idx: i, key: book.a });
    // 흔히 쓰는 이름: 마태 5:3, 계시록 22:2, 요한1서 4:8. '유다'처럼 본문 낱말이기도 해서 숫자가 따라올 때만 책으로 본다
    const short = book.n.replace(/(복음|서|기)$/, '');
    if (short.length > 1 && short !== book.n) entries.push({ idx: i, key: short, needNum: true });
    if (book.n === '요한계시록') entries.push({ idx: i, key: '계시록' });
    const john = { 요한일서: '요한1서', 요한이서: '요한2서', 요한삼서: '요한3서' }[book.n];
    if (john) entries.push({ idx: i, key: john });
  }
  entries.sort((a, b) => b.key.length - a.key.length);
  bookEntriesCache.set(books, entries);
  return entries;
}

function getCompactIndex(books) {
  let index = compactIndexCache.get(books);
  if (index) return index;
  index = [];
  for (let b = 0; b < books.length; b++) {
    const chapters = books[b]?.c;
    if (!Array.isArray(chapters)) continue;
    for (let c = 0; c < chapters.length; c++) {
      const verses = chapters[c];
      if (!Array.isArray(verses)) continue;
      for (let v = 0; v < verses.length; v++) {
        const verse = verses[v];
        if (!verse) continue;
        index.push({
          b,
          c: c + 1,
          v: v + 1,
          compact: verse.replace(/\s+/g, '').toLowerCase(),
        });
      }
    }
  }
  compactIndexCache.set(books, index);
  return index;
}

/**
 * Parse Korean Bible reference text.
 * @param {Array<{n:string,a:string,c:string[][]}>} books
 * @param {string} text
 * @returns {{book:number,ch:number|null,from:number|null,to:number|null}|{error:string}|null}
 */
export function parseRef(books, text) {
  if (!Array.isArray(books) || !books.length || typeof text !== 'string') {
    return null;
  }
  const raw = text.trim().slice(0, MAX_QUERY_LEN);
  if (!raw) return null;

  const entries = getBookEntries(books);

  for (let i = 0; i < entries.length; i++) {
    const { idx, key, needNum } = entries[i];
    if (!raw.startsWith(key)) continue;

    const rest = raw.slice(key.length).trim();
    const book = books[idx];
    const maxCh = Array.isArray(book.c) ? book.c.length : 0;

    if (!rest) {
      if (needNum) continue;
      return { book: idx, ch: null, from: null, to: null };
    }

    let ch = null;
    let from = null;
    let to = null;

    const chOnly = rest.match(/^(\d+)\s*[장편]?$/);
    if (chOnly) {
      ch = Number(chOnly[1]);
      if (maxCh === 1 && ch > 1 && !/[장편]$/.test(rest)) {   // 유 5 = 유다서 5절
        from = to = ch;
        ch = 1;
      }
    } else {
      const chVerse = rest.match(
        /^(\d+)\s*(?:[:장편]\s*|\s+)(\d+)\s*절?(?:\s*[-~–—]\s*(\d+)\s*절?)?$/
      );
      if (chVerse) {
        ch = Number(chVerse[1]);
        from = Number(chVerse[2]);
        to = chVerse[3] ? Number(chVerse[3]) : from;
      } else if (maxCh === 1) {
        const singleChVerse = rest.match(
          /^(\d+)\s*(?:절(?:\s*[-~–—]\s*(\d+)\s*절?)?|[-~–—]\s*(\d+)\s*절)$/
        );
        if (singleChVerse) {
          ch = 1;
          from = Number(singleChVerse[1]);
          to = singleChVerse[2]
            ? Number(singleChVerse[2])
            : singleChVerse[3]
              ? Number(singleChVerse[3])
              : from;
        }
      }
    }

    if (ch === null) continue;

    if (ch < 1 || ch > maxCh) {
      return { error: `${book.n}${topicParticle(book.n)} ${maxCh}장까지 있어요` };
    }

    if (from !== null) {
      const verses = book.c[ch - 1];
      const maxV = Array.isArray(verses) ? verses.length : 0;
      if (from < 1 || from > maxV || to < 1 || to > maxV) {
        return { error: `${book.n} ${ch}장은 ${maxV}절까지 있어요` };
      }
      if (from > to) {
        return { error: '시작 절이 끝 절보다 클 수 없어요' };
      }
    }

    return { book: idx, ch, from, to };
  }

  return null;
}

/**
 * Search verses by whitespace-separated AND terms, ignoring spaces inside verses.
 * @param {Array<{n:string,a:string,c:string[][]}>} books
 * @param {string} text
 * @returns {Array<{b:number,c:number,v:number}>}
 */
export function searchVerses(books, text) {
  if (!Array.isArray(books) || !books.length || typeof text !== 'string') {
    return [];
  }
  const query = text.trim().slice(0, MAX_QUERY_LEN);
  if (!query) return [];

  const terms = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))];
  if (!terms.length) return [];

  const index = getCompactIndex(books);
  const results = [];

  for (let i = 0; i < index.length; i++) {
    const item = index[i];
    let matched = true;
    for (let t = 0; t < terms.length; t++) {
      if (!item.compact.includes(terms[t])) {
        matched = false;
        break;
      }
    }
    if (matched) {
      results.push({ b: item.b, c: item.c, v: item.v });
    }
  }

  return results;
}

/**
 * Find merged [start, end] ranges in original verse text matching space-ignored terms.
 * @param {string} verse
 * @param {string[]} terms
 * @returns {Array<[number, number]>}
 */
export function findHighlightRanges(verse, terms) {
  if (!verse || !Array.isArray(terms) || !terms.length) return [];

  const map = [];
  let compact = '';
  for (let i = 0; i < verse.length; i++) {
    const ch = verse[i];
    if (!/\s/.test(ch)) {
      map.push(i);
      compact += ch.toLowerCase();
    }
  }

  const rawRanges = [];
  for (let t = 0; t < terms.length; t++) {
    const term = terms[t].replace(/\s+/g, '').toLowerCase();
    if (!term) continue;
    let pos = 0;
    while (pos <= compact.length - term.length) {
      const idx = compact.indexOf(term, pos);
      if (idx === -1) break;
      rawRanges.push([map[idx], map[idx + term.length - 1] + 1]);
      pos = idx + term.length;
    }
  }

  if (!rawRanges.length) return [];
  rawRanges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const merged = [rawRanges[0]];
  for (let i = 1; i < rawRanges.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = rawRanges[i];
    if (curr[0] <= prev[1]) {
      if (curr[1] > prev[1]) prev[1] = curr[1];
    } else {
      merged.push(curr);
    }
  }
  return merged;
}
