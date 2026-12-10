import {appStorage} from './app-path.mjs';
// 운영 A와 같은 계절 표시. 업무 데이터나 권한에는 관여하지 않는다.
let seasonDone = false;
    export function mountSeason(guest = false) {
      const ymd = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
      if (ymd > '2026-12-26') return;
      document.documentElement.classList.add('xm');
      if (seasonDone || guest) return; seasonDone = true;
      try { if (appStorage(sessionStorage).getItem('xm_snow')) return; appStorage(sessionStorage).setItem('xm_snow', '1'); } catch (e) {}
      // 12/02(총무님): 입장 인사 팝업(.xm-hi) 뺌 — 눈 내림·전구·달력 장식은 그대로
      if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const sn = document.createElement('div'); sn.className = 'xm-snow';
      const F = ['❄', '❅', '❆', '✦'];
      for (let i = 0; i < 46; i++) {
        const s = document.createElement('i'); s.textContent = F[i % 4];
        const dur = 4 + Math.random() * 3.5;
        s.style.cssText = 'left:' + (Math.random() * 100) + 'vw;font-size:' + (10 + Math.random() * 16) + 'px;opacity:' + (.6 + Math.random() * .4) + ';animation-duration:' + dur + 's;animation-delay:' + (Math.random() * 2.2) + 's;--dx:' + (Math.random() * 80 - 40) + 'px';
        sn.appendChild(s);
      }
      document.body.appendChild(sn);
      const fade = setTimeout(() => { sn.style.opacity = '0'; }, 7600); const remove = setTimeout(() => sn.remove(), 9000);
      return () => { clearTimeout(fade); clearTimeout(remove); sn.remove(); };
    }
