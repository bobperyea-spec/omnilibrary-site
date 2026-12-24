/* Brings a visitor's stack and settings over from the library's first address, bnbperyea.com/library.
   The old page sends them after the # in the link, which browsers never send to a server. Runs before the rest of the library. */
(() => {
'use strict';
const m = /^#moved=([^~]*)~?(.*)$/.exec(location.hash);
if (!m) return;
try {
  const old = JSON.parse(decodeURIComponent(m[1])), read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const mine = Array.isArray(read('library.stack')) ? read('library.stack') : [], have = new Set(mine.map(b => b.isbn)), text = (v, n) => String(v == null ? '' : v).slice(0, n);
  for (const b of (Array.isArray(old.stack) ? old.stack.slice(0, 2000) : [])) {
    if (!b || !/^\d{9,13}[\dXx]?$/.test(b.isbn) || have.has(b.isbn)) continue;
    have.add(b.isbn); mine.push({ isbn: String(b.isbn), title: text(b.title, 300), author: text(b.author, 200), chunk: text(b.chunk, 80) });
  }
  if (mine.length) localStorage.setItem('library.stack', JSON.stringify(mine));
  if (typeof old.big === 'boolean' && localStorage.getItem('library.big') == null) localStorage.setItem('library.big', String(old.big));
  if (typeof old.sounds === 'boolean' && localStorage.getItem('library.sounds') == null) localStorage.setItem('library.sounds', String(old.sounds));
} catch (e) { /* a damaged link just opens the library */ }
history.replaceState(null, '', location.pathname + location.search + (/^[\w%.-]+$/.test(m[2]) ? '#' + m[2] : ''));
})();
