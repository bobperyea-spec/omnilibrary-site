/* The front doors. They stand in front of the hall on the home page, and open once per visit. */
(() => {
'use strict';
const gate = document.getElementById('gate'), root = document.documentElement;
if (!gate || !root.classList.contains('hall-open')) return;      // someone followed a link straight to a shelf
const $ = s => gate.querySelector(s), stage = $('.gate-stage'), wall = $('.gate-wall'), body = $('.gate-body'), btn = $('#gateOpen');
const hall = document.getElementById('hall'), RATIO = 1024 / 1536;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let done = false, opening = false;
function size() {
  const w = innerWidth, h = innerHeight;
  let gh = w / h > 1 ? h * 1.2 : Math.min(h, w * 1.5 / RATIO), gw = gh * RATIO;      // on wide screens the doors tower past the bottom edge; on phones they fill the screen
  const x = (w - gw) / 2, y = w / h > 1 ? 0 : h - gh;
  body.style.cssText = `left:${x}px;top:${y}px;width:${gw}px;height:${gh}px`;
  // the doorway is a real hole in the wall, so the hall shows through
  const l = x + gw * .165, r = x + gw * .84, t = y + gh * .28, b = y + gh * .99;
  wall.style.clipPath = `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${l}px ${t}px,${l}px ${b}px,${r}px ${b}px,${r}px ${t}px,${l}px ${t}px)`;
  // the bronze pieces hang in the middle of whatever wall shows on each side
  gate.querySelectorAll('.gate-bronze').forEach(i => { const sign = i.classList.contains('sign'), bw = Math.min(x * (sign ? 1.06 : .86), gh * (sign ? .62 : .46)); i.style.cssText = x < 150 ? '' : `display:block;width:${bw}px;top:${h * .47}px;left:${sign ? x * .5 : w - x * .5}px`; });
  stage.style.transformOrigin = `50% ${(t + Math.min(b, h)) / 2}px`;
  gate.style.setProperty('--walk', Math.max(w / (r - l), h / (Math.min(b, h) - t)) * 1.35);
}
function finish() { if (done) return; done = true; gate.remove(); hall.inert = false; const h = hall.querySelector('h1'); if (h && root.classList.contains('hall-open')) h.focus({ preventScroll: true }); }
function open() {
  if (opening) return finish();       // a second tap skips the walk in
  opening = true; gate.classList.add('opening'); setTimeout(finish, calm() ? 420 : 3250);
}
if (/\/how\.html/.test(document.referrer) && !performance.getEntriesByType('navigation').some(n => n.type === 'reload')) { finish(); return; }   // back from the How it works page: already inside
gate.hidden = false; hall.inert = true; size();
addEventListener('resize', size); addEventListener('library:leave', finish);
gate.addEventListener('click', open);
addEventListener('library:ready', () => { if (!done) btn.focus({ preventScroll: true }); });
document.addEventListener('keydown', e => { if (!done && e.key === 'Escape') finish(); });
gate.querySelectorAll('img').forEach(i => i.addEventListener('error', finish));     // never leave anyone locked out
})();
