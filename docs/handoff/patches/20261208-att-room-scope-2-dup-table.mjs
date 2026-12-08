// 12/8 2차: 부서 전체 방·청년회#교육 방의 지역 글 표(regionTexts) 삭제 — 아래 노란 카드 표와 같은 내용
import fs from 'node:fs';
const p = process.argv[2] + '/server/lib/room-attendance.js';
let s = fs.readFileSync(p, 'utf8');
const cut = (a, b) => { if (s.split(a).length !== 2) throw new Error('못 찾음: ' + a.slice(0, 70)); s = s.replace(a, () => b); };
const start = s.indexOf('// 12/1(사용자): 부서 전체 방엔 지역마다 긴 글 대신 표 한 통');
const end = s.indexOf('/** 교자장부청: 부서 × 출석 보라 표. */');
if (start < 0 || end < start) throw new Error('regionTexts 범위 못 찾음');
s = s.slice(0, start) + '// 12/8(사용자): 부서 전체 방의 지역별 글 표(출석·지각·결석)는 아래 노란 카드 표와 같은 내용이라 뺌 — 카드만.\n' + s.slice(end);
cut(`      const texts = withRegionList ? regionTexts(m, statsDept, by, counts, phase, order) : [];
      if (!texts.length) continue;
      out.push(...texts.map(text => ({room, text})),
        {room, ...deptBoard(m, statsDept, by, counts, phase, order, attendanceAlert(statsDept))});`,
`      if (!withRegionList || ![...by.keys()].some((k) => k.startsWith(statsDept + '/'))) continue;
      out.push({room, ...deptBoard(m, statsDept, by, counts, phase, order, attendanceAlert(statsDept))});`);
cut(`      if (whole) out.push(...regionTexts(m, dept, by, counts, phase, order).map(text => ({room, text})));
`, '');
if (s.includes('regionTexts')) throw new Error('regionTexts 남음');
fs.writeFileSync(p, s);
console.log('patched');
