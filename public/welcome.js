/* The librarian offers to explain the library. The offer stays up 30 seconds, then shrinks to a small button.
   Nothing plays until someone says yes. The recording is welcome.mp3; each paragraph's data-t is when she starts reading it. */
(() => {
'use strict';
const $ = id => document.getElementById(id), ask = $('ask'), tour = $('tour'), hello = $('hello'), pause = $('tPause');
if (!ask || !tour) return;
const lines = [...tour.querySelectorAll('[data-t]')];
let sound = null, timer = 0, last = null;
const button = (text, cls, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.className = cls; b.addEventListener('click', f); return b; };
function small() { clearTimeout(timer); ask.className = 'ask small'; ask.replaceChildren(button('Explain how it works', '', start)); ask.hidden = false; }
function offer() {
  const p = document.createElement('p'); p.textContent = 'Would you like me to explain how the library works?';
  ask.replaceChildren(p, button('Yes, please', 'yes', start), ' ', button('No, thanks', '', small)); ask.hidden = false;
  const fade = () => { if (ask.contains(document.activeElement)) timer = setTimeout(fade, 5000); else small(); }; // don't pull it away from someone using the keyboard
  timer = setTimeout(fade, 30000);
}
function mark() { let now = null; for (const l of lines) if (sound.currentTime >= +l.dataset.t) now = l; for (const l of lines) if (l.classList.toggle('now', l === now) && l !== last) { last = l; const box = l.parentNode; box.scrollTop = l.offsetTop - 8; } }
function start() {
  clearTimeout(timer); ask.hidden = true; hello.hidden = true; tour.hidden = false; tour.focus({ preventScroll: true });
  if (tour.getBoundingClientRect().top < 0) tour.scrollIntoView();
  if (!sound) {
    sound = new Audio('welcome.mp3?v=34');
    sound.addEventListener('timeupdate', mark); sound.addEventListener('ended', () => { pause.textContent = 'Play again'; });
    sound.addEventListener('play', () => { pause.textContent = 'Pause'; }); sound.addEventListener('pause', () => { if (!sound.ended) pause.textContent = 'Keep going'; });
  }
  sound.currentTime = 0; play();
}
function play() { sound.play().catch(() => { pause.textContent = 'Play'; }); } // the words are on screen either way
pause.addEventListener('click', () => { if (sound.paused) play(); else sound.pause(); });
$('tStop').addEventListener('click', () => { sound.pause(); tour.hidden = true; hello.hidden = false; small(); ask.querySelector('button').focus({ preventScroll: true }); });
setTimeout(offer, 1000);
})();
