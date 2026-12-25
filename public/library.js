/* The Library: draws the bookcase from data/index.json and the shelf files it lists.
   No build step and no outside libraries. Works on ordinary web hosting. */
(() => {
'use strict';

// ---- settings ----
const AMAZON_TAG = '';            // Affiliate tag, for example 'bnbperyea-20'. Leave blank for none.
const DATA = 'data/';
const VER = '?v=33';                 // raise this number after every rebuild so browsers fetch the new shelves
const ROW_EST = 62;               // average spine width used to guess the height of shelves not drawn yet

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);
const TEST = Math.min(+params.get('test') || 0, 1000000);

// ---- saving in the browser, with a fallback when saving is blocked ----
const memory = {};
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? (k in memory ? memory[k] : d) : JSON.parse(v); } catch (e) { return k in memory ? memory[k] : d; } },
  set(k, v) { memory[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode or blocked: keep it for this visit */ } }
};

// ---- links ----
function amazonLink(b) {
  let url = b.amazon_url || ('https://www.amazon.com/s?i=stripbooks&k=' + b.isbn13);
  if (AMAZON_TAG) url += (url.includes('?') ? '&' : '?') + 'tag=' + encodeURIComponent(AMAZON_TAG);
  return url;
}
// Kindle editions have their own Amazon number, not the ISBN, so this opens the Kindle Store on the title and author.
function kindleLink(b) {
  const words = `${b.title} ${b.author}`.replace(/[^\p{L}\p{N}'&. -]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return 'https://www.amazon.com/s?i=digital-text&k=' + encodeURIComponent(words) + (AMAZON_TAG ? '&tag=' + encodeURIComponent(AMAZON_TAG) : '');
}
// Borrowing: opens the Libby app's own search in one library, no sign-in needed to look. 'wplc' is Wisconsin's Digital Library, shared by the public libraries in the state.
// Another library's code is the part after /library/ in its libbyapp.com address.
// Nobody is sent to a library that isn't theirs: the first tap on Libby asks, and the answer is kept in this browser. 'app' means open Libby itself, which knows their library.
const myLib = () => store.get('library.libby', '');
// Hoopla has a separate box for the title and for the author. Filled in on their own they show just this book, or say plainly that Hoopla doesn't have it. The author's last name is enough.
const HOOPLA_SPELLS = { Dostoyevsky: 'Dostoevsky' };
const plain = t => t.replace(/\S*\*\S*/g, ' ').replace(/[^\p{L}\p{N}'. -]+/gu, ' ').replace(/\s+/g, ' ').trim();
function borrowLink(b, where) {
  const first = b.author.split(/ and |, /)[0];
  if (where === 'libby') return myLib() === 'app' || !myLib() ? 'https://libbyapp.com/' : `https://libbyapp.com/search/${myLib()}/search/query-${encodeURIComponent(plain(b.title + ' ' + first))}/page-1`;
  const last = plain(first.replace(/[, ]+(Jr|Sr|II|III|IV|MD|PhD)\.?$/i, '')).split(' ').pop();
  return `https://www.hoopladigital.com/search?title=${encodeURIComponent(plain(b.title))}&artistName=${encodeURIComponent(HOOPLA_SPELLS[last] || last)}`;
}
// A free copy: a Project Gutenberg number, or "google" when Google Books shows the whole book.
const freeLink = b => !b.free ? '' : b.free.startsWith('https://') ? b.free : b.free === 'google' ? 'https://books.google.com/books?vid=ISBN' + b.isbn13 : 'https://www.gutenberg.org/ebooks/' + b.free;
const coverUrl = (b, size) => OmniCover.REAL && b.cover_id ? `https://covers.openlibrary.org/b/id/${b.cover_id}-${size}.jpg?default=false` : '';

// ---- call number pieces ----
const shelfOf = d => (index && (index.sections || []).find(x => x.id === String(d))) || {};
const tagLines = b => { const s = shelfOf(b.callId); return [s.pre || 'FIC', s.code || '', b.cutter || '']; };   // our own call numbers: room, shelf, author
const shownNum = d => { const s = shelfOf(d); return `${s.pre || 'FIC'} ${s.code || ''}`; };
const callNumber = b => `${shownNum(b.callId)} ${b.cutter}`;

// ---- state ----
let index = null;
const chunks = new Map();     // id -> {meta, el, rows, books, drawn, height}
const byIsbn = new Map();     // isbn -> {book, chunkId}
let stack = store.get('library.stack', []);
let soundOn = store.get('library.sound', false);
let bigText = store.get('library.big', false);

// ---- spine look ----
const FONTS = ['Georgia,"Times New Roman",serif', '"Palatino Linotype","Book Antiqua",Palatino,serif',
  '"Trebuchet MS","Gill Sans",sans-serif', 'Futura,"Century Gothic","Avenir Next",sans-serif',
  '"Baskerville","Libre Baskerville",Georgia,serif', 'Optima,Candara,"Segoe UI",sans-serif'];
const ruler = document.createElement('canvas').getContext('2d');
const looks = new Map();
// Measure the real words so no title or author ever loses a letter on its spine.
function fitTitle(title, font, size, room, deep) {
  ruler.font = `bold ${size}px ${font}`;
  const space = ruler.measureText(' ').width;
  let lines = 1, used = 0;
  for (const word of title.split(/\s+/)) {
    const w = ruler.measureText(word).width * 1.05 + 2;
    if (w > room) return false;
    if (used && used + space + w > room) { lines++; used = w; } else used += (used ? space : 0) + w;
  }
  return lines * size * 1.08 <= deep - 6;
}
function look(b) {
  const key = (b.isbn13 || b.title) + (bigText ? '+' : '');
  if (looks.has(key)) return looks.get(key);
  const h = hash(b.isbn13 || b.title);
  const pages = b.pages || 300, plus = bigText ? 2 : 0;
  let width = Math.max(46, Math.min(88, Math.round(28 + pages / 11)));
  let height = 212 + (h % 52);            // always shorter than the shelf
  const font = FONTS[(h >>> 3) % FONTS.length];
  const last = lastName(b);
  let asize = 12 + (bigText ? 1 : 0);
  const aWide = s => { ruler.font = `${s}px ${font}`; return ruler.measureText(last).width * 1.05 + last.length * s * 0.02 + 2; };
  while (asize > 9.5 && aWide(asize) > height * 0.36) asize -= 0.5;
  const aRoom = Math.ceil(aWide(asize));
  const room = () => height - 12 - (b.series_no ? 20 : 0) - (b.free ? 94 : 82) - 8 - aRoom;   // a Free sticker needs a little more room
  let upper = (h >>> 9) % 3 === 0, tsize = 0;
  while (!tsize) {
    const start = (width < 54 ? 13.5 : width < 66 ? 15 : 16.5) + plus;
    for (const up of upper ? [true, false] : [false]) {
      const floor = up ? 12 : 11;
      for (let s = start; s >= floor; s -= 0.5) if (fitTitle(up ? b.title.toUpperCase() : b.title, font, s, room(), width)) { tsize = s; upper = up; break; }
      if (tsize) break;
    }
    if (!tsize) {         // give a long title a bigger book instead of cutting it off
      if (height < 264) height = Math.min(264, height + 8); else if (width < 110) width += 4; else { tsize = 10; upper = false; }
    }
  }
  const band = (h >>> 7) % 4 === 0 && !b.series_no;   // a series book has its number up there instead
  const lk = { width, height, font, tsize, band, upper, aRoom, asize };
  if (looks.size > 5000) looks.clear();
  looks.set(key, lk);
  return lk;
}
function lastName(b) { return (b.author_sort || b.author || '').split(',')[0]; }
function paint(node, b) { node.style.setProperty('--bg', b.spine_color || '#5c4a2f'); node.style.setProperty('--fg', b.text_color || '#fbf3df'); }
function makeTag(b) { const t = el('span', 'tag'); if ((String(b.callId || '').split('.')[1] || '').length > 4) t.classList.add('long'); tagLines(b).forEach(x => t.append(el('span', '', x))); t.setAttribute('aria-hidden', 'true'); return t; }
function spineInner(node, b, lk) {
  const t = el('span', 't', lk.upper ? b.title.toUpperCase() : b.title);
  const a = el('span', 'a', lastName(b));
  a.style.fontSize = lk.asize + 'px';
  t.setAttribute('aria-hidden', 'true'); a.setAttribute('aria-hidden', 'true');
  node.append(t, a, makeTag(b));
  if (b.free) { const f = el('span', 'free', 'Free'); f.setAttribute('aria-hidden', 'true'); node.append(f); }
  if (b.series_no) node.append(numberBand(b));
}
function numberBand(b) { const n = el('span', 'num', b.series_no); n.setAttribute('aria-hidden', 'true'); return n; }
function seriesLine(b) { return !b.series ? '' : !b.series_no ? 'Part of ' + b.series : `Book ${b.series_no}${+b.series_total >= +b.series_no && +b.series_total > 1 ? ' of ' + b.series_total : ''} in ${b.series}`; }
function label(b) { return `${b.title}${b.subtitle ? ': ' + b.subtitle : ''}, by ${b.author}.${b.series ? ' ' + seriesLine(b) + '.' : ''} Call number ${callNumber(b)}.${b.free ? ' Free to read.' : ''}`; }

function makeSpine(b, chunkId, i) {
  const lk = look(b);
  const s = el('button', 'spine' + (b.free ? ' is-free' : '') + (b.series_no ? ' is-num' : ''));
  s.type = 'button'; s.tabIndex = -1; s.dataset.isbn = b.isbn13; s.dataset.i = i;
  paint(s, b);
  s.style.width = lk.width + 'px'; s.style.height = lk.height + 'px';
  s.style.setProperty('--font', lk.font); s.style.setProperty('--tsize', lk.tsize + 'px');
  if (lk.band) s.style.setProperty('--bands', 'linear-gradient(#0000 0 14px,#e3c47a 14px 17px,#0000 17px calc(100% - 92px),#e3c47a calc(100% - 92px) calc(100% - 89px),#0000 0)');
  s.setAttribute('aria-label', label(b));
  spineInner(s, b, lk);
  s.addEventListener('click', () => openBook(b, s));
  return s;
}
function makeFaceout(b, chunkId, i) {
  const f = el('button', 'faceout');
  f.type = 'button'; f.tabIndex = -1; f.dataset.isbn = b.isbn13; f.dataset.i = i;
  paint(f, b); f.setAttribute('aria-label', label(b) + ' Shown face out.');
  const cv = el('span', 'cv'); f.append(cv, el('span', 'stand'));
  drawnCover(cv, b, true);
  if (coverUrl(b, 'M')) {
    const im = new Image(); im.alt = ''; im.decoding = 'async';
    im.onload = () => { cv.replaceChildren(im); cv.append(makeTag(b)); };
    im.src = coverUrl(b, 'M');
  }
  cv.append(makeTag(b));
  if (b.series_no) f.append(numberBand(b));
  if (b.free) { const fr = el('span', 'free', 'Free'); fr.setAttribute('aria-hidden', 'true'); f.append(fr); }
  f.addEventListener('click', () => openBook(b, f));
  return f;
}
function drawnCover(node, b, top) {
  node.replaceChildren(OmniCover.svg(b, top));
}
const PLANT = '<svg viewBox="0 0 74 120" width="74" height="120" aria-hidden="true"><g fill="#3d6b3a"><path d="M37 70C20 60 8 40 12 22c12 10 22 26 25 48z"/><path d="M37 70c2-24 10-44 24-56 4 20-6 42-24 56z" fill="#4f8048"/><path d="M37 72C28 54 26 30 34 10c10 18 10 42 3 62z" fill="#5c9152"/></g><path d="M18 74h38l-6 44H24z" fill="#a4512d"/><path d="M15 70h44v8H15z" fill="#bf6a3c"/></svg>';

// ---- shelves ----
function mainWidth() { const m = $('#case'); return Math.max(200, m.clientWidth - 2 * 16 - 14); }
function rowWidth(c) { return c.rows && c.rows.isConnected ? Math.max(200, c.rows.clientWidth - 14) : mainWidth(); }
const SIGN_H = 96, CASE_GAP = 34;
function estimate(c) {
  const per = Math.max(1, Math.floor(rowWidth(c) / ROW_EST));
  const shelfH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shelf-h')) || 300;
  return Math.ceil(c.meta.count / per) * (shelfH + 20);
}
// Only the shelves near the screen are in the page. The rest are just numbers: how tall they'll be.
const order = [];            // chunk objects in call number order
let tops = [];               // where each case starts, from the top of the bookcase
let topPad, bottomPad, holder, tailPad;
function caseHeight(c) { return (c.height || (estimate(c) + SIGN_H + 14)) + CASE_GAP; }
function relayout() {
  tops = new Array(order.length + 1); tops[0] = 0;
  for (let i = 0; i < order.length; i++) tops[i + 1] = tops[i] + caseHeight(order[i]);
}
function findAt(y) { let lo = 0, hi = order.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tops[mid] <= y) lo = mid; else hi = mid - 1; } return lo; }
function makeCase(c) {
  const meta = c.meta;
  const sec = el('section', 'case'); sec.id = 'shelf-' + meta.id; sec.dataset.id = meta.id;
  sec.setAttribute('aria-label', meta.code ? meta.label : `${meta.label}, call numbers ${meta.from} to ${meta.to}`);
  const sign = el('h2', 'sign'); const plate = el('span', 'plate', meta.label); plate.append(el('small', '', shownNum(meta.id))); sign.append(plate);
  const rows = el('div', 'rows'); rows.setAttribute('role', 'group'); rows.setAttribute('aria-label', meta.label + ' shelf');
  rows.addEventListener('keydown', e => keyMove(e, c));
  sec.append(sign);
  if (meta.note) {   // a small brass card at the start of the shelf (note and note_link in sections.tsv)
    const card = el('p', 'shelf-note', meta.note + ' ');
    if (meta.note_link) { const a = el('a', '', meta.note_link_text || 'Find help'); a.href = meta.note_link; a.target = '_blank'; a.rel = 'noopener'; card.append(a); }
    sec.append(card);
  }
  if (meta.kinds && meta.kinds.length) sec.append(kindBar(c));
  sec.append(rows);
  c.el = sec; c.rows = rows;
  rows.style.minHeight = (c.rowsH || estimate(c)) + 'px';
}
let mounted = [];             // chunk objects in the page, in order
function windowShelves() {
  if (!order.length) return;
  const main = $('#case'), base = main.getBoundingClientRect().top + scrollY;
  const y0 = scrollY - base - innerHeight * 1.5, y1 = scrollY - base + innerHeight * 2.5;
  const a = findAt(Math.max(0, y0)), b = findAt(Math.max(0, y1));
  const keep = new Set();
  if (current && current.chunkId) keep.add(current.chunkId);
  if (jumpKeep) keep.add(jumpKeep);
  const act = document.activeElement && document.activeElement.closest && document.activeElement.closest('.case');
  if (act) keep.add(act.dataset.id);
  const want = [];
  for (let i = a; i <= b; i++) want.push(order[i]);
  for (const id of keep) { const c = chunks.get(id); if (c && !want.includes(c)) want.push(c); }
  want.sort((x, y) => x.pos - y.pos);
  const same = want.length === mounted.length && want.every((c, i) => c === mounted[i]);
  if (!same) {
    const wantSet = new Set(want);
    for (const c of mounted) if (!wantSet.has(c)) unmount(c);
    let prev = null;          // insert only what's new, leave the rest where it is
    for (const c of want) {
      if (!c.el) makeCase(c);
      const ref = prev ? prev.nextSibling : holder.firstChild;
      if (c.el !== ref) holder.insertBefore(c.el, ref);
      prev = c.el;
    }
    mounted = want;
  }
  setPads();
  for (const c of want) draw(c);
  roomBar();
}
function setPads() {
  if (!mounted.length) return;
  const first = mounted[0].pos, last = mounted[mounted.length - 1].pos;
  const t = tops[first] + 'px', bt = (tops[order.length] - tops[last + 1]) + 'px';
  if (topPad.style.height !== t) topPad.style.height = t;
  if (bottomPad.style.height !== bt) bottomPad.style.height = bt;
  // room under the last bookcase, so even a short last bookcase can come to rest just under the top bar
  const barH = (document.querySelector('.bar') || {}).offsetHeight || 0;
  const tail = Math.max(0, Math.round(innerHeight - barH - 16 - (tops[order.length] - tops[order.length - 1]))) + 'px';
  if (tailPad.style.height !== tail) tailPad.style.height = tail;
  mounted.forEach((c, i) => {   // a shelf kept for focus can leave a hole; hold its place so nothing jumps
    if (!c.el) return;
    const gap = i ? Math.max(0, tops[c.pos] - tops[mounted[i - 1].pos + 1]) : 0, m = gap ? gap + 'px' : '';
    if (c.el.style.marginTop !== m) c.el.style.marginTop = m;
  });
}
function unmount(c) {
  if (!c.el) return;
  c.el.remove(); c.el = null; c.rows = null; c.drawn = false;
  if (index.total > 5000) {   // big catalogs let go of far away shelves to save memory
    if (c.books && !(current && current.chunkId === c.meta.id)) c.books.forEach(b => { const o = byIsbn.get(b.isbn13); if (!inStack(b.isbn13) && o && o.chunkId === c.meta.id) byIsbn.delete(b.isbn13); });
    c.books = null; c.loading = null;
  }
}
function measured(c) {
  if (!c.el || !c.el.isConnected) return;
  const h = c.el.offsetHeight + CASE_GAP; c.rowsH = c.rows.offsetHeight;
  const old = caseHeight(c);
  if (!h || Math.abs(h - old) < 2) return;
  const ref = jumpKeep && chunks.get(jumpKeep);   // during a jump, shelves before the target count as "above"
  const above = ref && ref.el && ref !== c ? c.pos < ref.pos : c.el.getBoundingClientRect().bottom < 0;
  c.height = h - CASE_GAP; relayout(); setPads();
  if (above) scrollBy(0, h - old);
}
let wq = 0;
function windowSoon() { if (!wq) wq = requestAnimationFrame(() => { wq = 0; windowShelves(); }); }
function buildCases() {
  const main = $('#case'), nav = $('.bar .sections');
  topPad = el('div', 'pad'); holder = el('div', 'holder'); bottomPad = el('div', 'pad');
  topPad.setAttribute('aria-hidden', 'true'); bottomPad.setAttribute('aria-hidden', 'true');
  tailPad = el('div', 'pad'); tailPad.setAttribute('aria-hidden', 'true');
  main.append(topPad, holder, bottomPad, tailPad);
  index.chunks.forEach((meta, pos) => {
    const c = { meta, pos, el: null, rows: null, books: null, drawn: false, height: 0, rowsH: 0, focusI: 0 };
    chunks.set(meta.id, c); order.push(c);
  });
  relayout(); windowShelves();
  addEventListener('scroll', windowSoon, { passive: true });
}
async function load(c) {
  if (c.books) return c.books;
  if (!c.loading) c.loading = (TEST ? Promise.resolve(fakeBooks(c.meta)) : fetch(DATA + c.meta.file + VER).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }))
    .then(list => { c.books = list; list.forEach(b => byIsbn.set(b.isbn13, { book: b, chunkId: c.meta.id })); return list; });
  return c.loading;
}
async function draw(c) {
  if (!c || c.drawn) return;
  c.drawn = true;
  let books;
  try { books = await load(c); } catch (e) { c.drawn = false; if (c.rows) c.rows.replaceChildren(el('p', 'placeholder', 'This shelf could not be loaded. Please refresh the page.')); return; }
  if (!c.drawn || !c.rows) return;
  pack(c, books);
  measured(c);
}
function pack(c, books) {
  const W = rowWidth(c), h0 = hash(c.meta.id);
  const withCover = books.map((b, i) => b.cover_id ? i : -1).filter(i => i >= 0);
  // books marked face: yes in the catalog face out: one per shelf, or up to three on shelves of more than 100
  const chosen = books.map((b, i) => b.face === 'yes' ? i : -1).filter(i => i >= 0).slice(0, books.length > 100 ? 3 : 1);
  const faces = new Set(chosen.length ? chosen : withCover.length && !TEST ? [withCover[h0 % withCover.length]] : []);
  const frag = document.createDocumentFragment();
  let row = null, used = 1e9, rowN = 0;
  const rowsOut = [];
  books.forEach((b, i) => {
    const face = faces.has(i), w = (face ? 154 : look(b).width) + 2;
    if (used + w > W) { row = el('div', 'row'); rowsOut.push(row); frag.append(row); used = 0; rowN++; }
    const node = face ? makeFaceout(b, c.meta.id, i) : makeSpine(b, c.meta.id, i);
    if (c.kind && !hasKind(b, c.kind)) node.classList.add('dim');
    row.append(node);
    used += w; row.dataset.used = used;
  });
  // small touches, only where the row has room
  rowsOut.forEach((r, n) => {
    let room = W - (+r.dataset.used || 0);
    const last = r.lastElementChild;
    if (room > 26 && last && last.classList.contains('spine') && (hash(c.meta.id + n) % 3 === 0)) { last.classList.add('lean'); room -= 22; }
    if (n === rowsOut.length - 1 && room > 120 && h0 % 2 === 0) { const p = el('span', 'plant'); p.innerHTML = PLANT; r.append(p); room -= 82; }
    if (n === rowsOut.length - 1 && room > 34) { r.append(el('span', 'bookend')); }
  });
  c.rows.replaceChildren(frag);
  c.rows.style.minHeight = '';
  const items = c.rows.querySelectorAll('.spine,.faceout');
  const fi = Math.min(c.focusI, items.length - 1);
  if (items[fi]) items[fi].tabIndex = 0;
  if (current && current.chunkId === c.meta.id) { const s = spineFor(current.book.isbn13); if (s) s.classList.add('out'); }
}
function repackAll() {
  for (const c of chunks.values()) { if (c.rows && c.drawn && c.books) pack(c, c.books); else { c.height = 0; c.rowsH = 0; if (c.rows) c.rows.style.minHeight = estimate(c) + 'px'; } }
  for (const c of chunks.values()) if (c.el && c.el.isConnected) { c.height = c.el.offsetHeight; c.rowsH = c.rows.offsetHeight; }
  relayout(); windowShelves();
}
function spineFor(isbn) { return document.querySelector(`.spine[data-isbn="${isbn}"],.faceout[data-isbn="${isbn}"]`); }

function keyMove(e, c) {
  const items = [...c.rows.querySelectorAll('.spine,.faceout')];
  const i = items.indexOf(document.activeElement); if (i < 0) return;
  let j = null;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = Math.min(items.length - 1, i + 1);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = Math.max(0, i - 1);
  else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = items.length - 1;
  if (j == null) return;
  e.preventDefault();
  items[i].tabIndex = -1; items[j].tabIndex = 0; items[j].focus(); c.focusI = j;
}
let pin = null, jumpKeep = null;    // keeps a shelf lined up for a moment after a jump, until the reader scrolls
['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(ev => addEventListener(ev, () => { pin = null; }, { passive: true, capture: true }));
async function jumpTo(id, quiet) {
  const c = chunks.get(id); if (!c) return;
  dispatchEvent(new Event('library:leave'));   // the front hall (hall.js) steps aside
  jumpKeep = id;      // keep the target shelf in the page while we get there
  const main = $('#case'), base = main.getBoundingClientRect().top + scrollY;
  const barH = $('.bar').offsetHeight;
  for (let tries = 0; tries < 12; tries++) {    // if the page wasn't tall enough yet, lay it out and try again
    const want = $('#case').getBoundingClientRect().top + scrollY + tops[c.pos] - barH - 8;
    scrollTo({ top: want, behavior: 'instant' });
    windowShelves();
    if (Math.abs(scrollY - want) < 4) break;
  }
  await draw(c);
  if (!c.el) return;
  c.el.scrollIntoView({ block: 'start', behavior: 'instant' });
  scrollBy(0, -barH - 8);
  const line = () => {   // the bar can change height when the room changes, and shelves above can finish drawing
    if (!c.el || !c.el.isConnected) return;
    roomBar();
    const off = c.el.getBoundingClientRect().top - ($('.bar').offsetHeight + 8);
    if (Math.abs(off) > 2) scrollBy(0, off);
  };
  line();
  const mine = pin = {};
  for (const t of [250, 700, 1400]) setTimeout(() => { if (pin === mine) line(); if (t === 1400 && jumpKeep === id) jumpKeep = null; }, t);
  if (!quiet) { const f = c.rows.querySelector('[tabindex="0"]'); if (f) f.focus({ preventScroll: true }); }
}


// ---- sorting a big shelf by kind (the kind column in books.tsv) ----
const hasKind = (b, k) => String(b.kind || '').split('|').map(x => x.trim()).includes(k);
function kindBar(c) {
  const bar = el('div', 'kinds'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Show on this shelf');
  const say = el('p', 'sr-only'); say.setAttribute('role', 'status'); say.setAttribute('aria-live', 'polite');
  const all = ['', ...c.meta.kinds];
  for (const k of all) {
    const n = k ? (c.meta.kindCounts || {})[k] : c.meta.count;
    const b = el('button', 'kind', k || 'Everything'); b.type = 'button'; b.dataset.kind = k;
    if (n != null) b.append(el('small', '', String(n)));
    b.setAttribute('aria-pressed', String((c.kind || '') === k));
    b.setAttribute('aria-label', `${k || 'Everything'}, ${n} ${n === 1 ? 'book' : 'books'}`);
    b.addEventListener('click', () => chooseKind(c, k, say));
    bar.append(b);
  }
  bar.append(say);
  return bar;
}
async function chooseKind(c, k, say) {
  c.kind = k || null;
  if (!c.el) return;
  c.el.querySelectorAll('.kinds .kind').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === (k || ''))));
  const books = await load(c);
  const items = [...c.rows.querySelectorAll('.spine,.faceout')];
  let first = null;
  for (const node of items) {
    const b = books[+node.dataset.i]; const on = !k || hasKind(b, k);
    node.classList.toggle('dim', !on);
    if (on && !first) first = node;
  }
  const n = k ? books.filter(b => hasKind(b, k)).length : books.length;
  if (say) say.textContent = k ? `Showing ${n} ${n === 1 ? 'book' : 'books'} under ${k}. The others are dimmed. ${first ? 'First: ' + books[+first.dataset.i].title + '.' : ''}` : `Showing all ${n} books.`;
  if (k && first) {
    items.forEach(x => x.tabIndex = -1); first.tabIndex = 0; c.focusI = +first.dataset.i;
    const r = first.getBoundingClientRect(), barH = $('.bar').offsetHeight;
    if (r.top < barH + 10 || r.bottom > innerHeight - 10) scrollBy({ top: r.top - barH - 90, behavior: reduced() ? 'instant' : 'smooth' });
    first.classList.add('flash'); setTimeout(() => first.classList.remove('flash'), 1400);
  }
}

// ---- pulling a book out ----
let current = null;   // {book, chunkId, from, node, back}
const dlg = () => $('#bookView');
function bookNode(b) {
  const n = el('div', 'book3d'); paint(n, b);
  const lk = look(b); n.style.setProperty('--font', lk.font);
  const front = el('div', 'face front'); drawnCover(front, b);
  front.addEventListener('click', () => { if (current && !current.back) turn(); });   // click the cover to turn the book over
  if (coverUrl(b, 'M')) {
    const im = new Image(); im.alt = '';
    im.onload = () => front.replaceChildren(im);
    im.src = coverUrl(b, 'L');
  }
  const rear = el('div', 'face rear');
  // the summary scrolls inside the back cover when it's longer than the space (fitWords turns that on)
  const words = el('div', 'words'); words.append(el('p', '', b.about || 'No description yet for this book.'));
  const more = el('span', 'words-more', 'More below'); more.setAttribute('aria-hidden', 'true'); more.hidden = true;
  words.addEventListener('scroll', () => moreWords(rear), { passive: true });
  rear.append(words, more); dragWords(rear, words);
  const bot = el('div'); bot.style.cssText = 'display:flex;justify-content:space-between;align-items:flex-end;gap:10px';
  bot.append(el('span', 'call', callNumber(b)));
  const bc = el('span', 'barcode'); bc.append(el('i'), el('span', '', b.isbn13)); bot.append(bc);
  rear.append(bot);
  const side = el('div', 'face side'); spineInner(side, b, lk);
  const pages = el('div', 'face pages');
  n.append(front, rear, side, pages);
  return n;
}
function place(n, rect, W, H, rot, scale) {
  const x = rect.left + rect.width / 2 - W / 2, y = rect.top + rect.height / 2 - H / 2;
  n.style.transform = `perspective(1800px) translate3d(${x}px,${y}px,0) rotateY(${rot}deg) scale(${scale})`;
}
function geometry(from) {
  const st = $('.bv-stage').getBoundingClientRect();
  const W = st.width, H = st.height;
  const r = from.getBoundingClientRect();
  const face = /faceout|show-book/.test(from.className);
  const scale = Math.max(0.2, r.height / H);
  const depth = face ? Math.max(18, Math.round(W * 0.12)) : Math.max(14, r.width / scale);
  return { st, W, H, r, scale, depth, face };
}
function setFaces(n, W, H, depth) {
  n.style.width = W + 'px'; n.style.height = H + 'px';
  n.style.setProperty('--depth', depth + 'px');
  const [front, rear, side, pages] = n.children;
  front.style.transform = `translateZ(${depth / 2}px)`;
  rear.style.transform = `rotateY(180deg) translateZ(${depth / 2}px)`;
  side.style.width = depth + 'px'; side.style.left = (W - depth) / 2 + 'px'; side.style.transformOrigin = '50% 50%';
  side.style.transform = `rotateY(-90deg) translateZ(${W / 2}px)`;
  pages.style.width = depth * 0.96 + 'px'; pages.style.left = (W - depth * 0.96) / 2 + 'px'; pages.style.transformOrigin = '50% 50%';
  pages.style.transform = `rotateY(90deg) translateZ(${W / 2 - 3}px)`;
}
function fillInfo(b) {
  const d = dlg();
  $('#bvTitle').textContent = b.title;
  $('.bv-sub', d).textContent = b.subtitle || ''; $('.bv-sub', d).hidden = !b.subtitle;
  $('.bv-author', d).textContent = 'by ' + b.author;
  fillSeries(b);
  const facts = $('.bv-facts', d); facts.replaceChildren();
  const add = (k, v) => { if (v) { facts.append(el('dt', '', k), el('dd', '', v)); } };
  add('Call number', callNumber(b)); add('First published', b.year < 0 ? '' : String(b.year || ''));
  add('Pages', b.pages ? String(b.pages) : ''); add('ISBN', b.isbn13);
  $('[data-act="buy"]', d).href = kindleLink(b);
  $('[data-act="buy"]', d).setAttribute('aria-label', `Amazon Kindle: find ${b.title}`);
  const fr = $('[data-act="free"]', d), fn = $('.bv-free', d); fr.hidden = fn.hidden = !b.free;
  if (b.free) { fr.href = freeLink(b); fr.setAttribute('aria-label', `Read ${b.title} free`);
    fn.textContent = b.free.startsWith('https://') ? 'There is a free public domain translation online. It is a different translation from this edition.' : b.free === 'google' ? 'Google Books has the whole book. Look for Download on its page.' : 'Project Gutenberg has a free copy to read online, download or send to a Kindle. It may be an older edition or translation than this one.'; }
  $('[data-act="print"]', d).href = amazonLink(b);
  $('[data-act="print"]', d).setAttribute('aria-label', `Amazon print copy of ${b.title}`);
  for (const [act, name] of [['libby', 'Libby'], ['hoopla', 'Hoopla']]) { const a = $(`[data-act="${act}"]`, d); a.href = borrowLink(b, act); a.setAttribute('aria-label', `${name}: look for ${b.title}`); }
  $('[data-act="turn"]', d).textContent = 'Turn it over';
  const pb = $('[data-act="peek"]', d), gp = b.preview === 'yes'; pb.replaceChildren(gp ? Object.assign(new Image(), { src: 'https://books.google.com/intl/en/googlebooks/images/gbs_preview_button1.gif', alt: 'Google Preview' }) : 'Look inside'); pb.setAttribute('aria-label', gp ? 'Look inside with Google Preview' : 'Look inside');   // Google asks for its own button
  libLine(); fillLike(b);
  setStackBtn(b);
  $('.bv-note', d).textContent = '';
  const pk = $('.bv-peek', d); pk.hidden = true; pk.replaceChildren();
  $('[data-act="peek"]', d).disabled = false;
}
// "Book 3 of 25 in Kinsey Millhone", with a way to the books on either side of it and back to book one
let seriesList;
async function fillSeries(b) {
  const box = $('.bv-series', dlg()); box.replaceChildren(); box.hidden = !b.series; if (!b.series) return;
  box.append(el('span', '', seriesLine(b))); if (!b.series_no) return;
  const lists = await (seriesList = seriesList || fetch(`${DATA}series.json${VER}`).then(r => r.json()).catch(() => { seriesList = null; return []; }));
  if (!current || current.book !== b) return;
  const all = lists.find(l => l.some(x => x[1] === b.isbn13)); if (!all) return;
  const i = all.findIndex(x => x[1] === b.isbn13), one = all.findIndex(x => +x[0] === 1), add = (x, text) => {
    const go = el('button', 'btn'); go.type = 'button'; go.append(el('strong', '', text), el('i', '', x[3])); go.setAttribute('aria-label', `${text}: ${x[3]}`); go.addEventListener('click', () => walkTo(x[1], x[2])); box.append(go);
  };
  const [prev, next] = [all[i - 1], all[i + 1]];
  if (prev && i - 1 !== one) add(prev, `Previous: ${prev[0]}`);
  if (next) add(next, `Next: ${next[0]}`);
  if (one >= 0 && one < i) add(all[one], 'Book one');   // on book two this stands in for Previous
}
function libLine() {
  const m = myLib(), box = $('.my-lib'); box.hidden = !m;
  $('span', box).textContent = m === 'wplc' ? "Libby searches Wisconsin's Digital Library." : m === 'app' ? 'Libby opens on its own page. Search for the title there.' : `Libby searches your library (${m}).`;
}
function askLib(then) {
  const d = $('#libView'), note = $('.lv-note', d), box = $('#lvBox'); note.textContent = ''; box.value = '';
  const done = v => { store.set('library.libby', v); d.close(); libLine(); if (current) $('[data-act="libby"]', dlg()).href = borrowLink(current.book, 'libby'); if (then) then(); };
  d.onclick = e => { const b = e.target.closest('[data-lib]'); if (!b) return; if (b.dataset.lib) done(b.dataset.lib); else d.close(); };
  $('form', d).onsubmit = e => { e.preventDefault(); const m = box.value.trim().match(/libbyapp\.com\/(?:library|search)\/([a-z0-9-]{2,40})/i);
    if (m) done(m[1].toLowerCase()); else note.textContent = 'That link does not name a library. Open Libby, go to your library, and copy the address from the top of the page.'; };
  d.showModal();
}
// "If you like this one": up to four more, worked out ahead of time by the build
async function fillLike(b) {
  const box = $('.bv-like', dlg()), out = $('div', box); box.hidden = true; out.replaceChildren();
  const [got] = await Promise.all([fetch(`${DATA}like/${+b.isbn13.slice(-3) % 200}.json${VER}`).then(r => r.json()).then(d => d[b.isbn13]).catch(() => null), new Promise(r => setTimeout(r, 600))]);   // let the book finish sliding out first
  if (!got || !current || current.book !== b) return;
  for (const [isbn, shelf, title, author] of got) { const a = el('button', 'btn'); a.type = 'button'; a.append(el('strong', '', title), el('span', '', author)); a.addEventListener('click', () => walkTo(isbn, shelf)); out.append(a); }
  box.hidden = false;
}
async function walkTo(isbn, chunkId) {
  putBack();
  for (let t = 0; t < 30 && current; t++) await new Promise(r => setTimeout(r, 50));
  if (!current) findAndOpen(isbn, chunkId);
}
function openBook(b, from) {
  if (current) return;
  const hit = byIsbn.get(b.isbn13);
  current = { book: b, chunkId: hit ? hit.chunkId : null, from, back: false, node: null };
  fillInfo(b);
  const d = dlg();
  d.showModal();
  d.scrollTop = 0;
  const g = geometry(from);
  const n = bookNode(b); current.node = n; d.append(n);
  setFaces(n, g.W, g.H, g.depth);
  n.style.transition = 'none';
  place(n, g.r, g.W, g.H, g.face ? 0 : 90, g.scale);
  from.classList.add('out');
  n.getBoundingClientRect();
  n.style.transition = '';
  requestAnimationFrame(() => { place(n, g.st, g.W, g.H, 0, 1); });
  whoosh();
  $('[data-act="close"]', d).focus({ preventScroll: true });
}
function settleAt(back) { const b = current.back; current.back = back; settle(); current.back = b; current.node.getBoundingClientRect(); }
function settle() {
  if (!current || !current.node) return;
  const g = geometry(current.from);
  const n = current.node; n.style.transition = 'none';
  setFaces(n, g.W, g.H, current.depthKeep || g.depth);
  place(n, g.st, g.W, g.H, current.back ? 180 : 0, 1);
  n.getBoundingClientRect(); n.style.transition = '';
  if (current.back) fitWords(n);
}
// Phone browsers don't reliably scroll text on a turned (3D) page, so a finger drag moves the words here. A tap moves them down a page.
function dragWords(rear, w) {
  let y = 0, from = 0, last = 0, at = 0, speed = 0, moved = false, glide = 0;
  const long = () => w.scrollHeight > w.clientHeight + 2;
  rear.addEventListener('touchstart', e => { cancelAnimationFrame(glide); if (e.touches.length !== 1) return; y = last = e.touches[0].clientY; from = w.scrollTop; at = e.timeStamp; speed = 0; moved = false; }, { passive: true });
  rear.addEventListener('touchmove', e => {
    if (!long() || e.touches.length !== 1) return;
    const now = e.touches[0].clientY; if (e.cancelable) e.preventDefault();
    if (Math.abs(now - y) > 6) moved = true;
    speed = (last - now) / Math.max(1, e.timeStamp - at); last = now; at = e.timeStamp;
    w.scrollTop = from + (y - now);
  }, { passive: false });
  rear.addEventListener('touchend', () => {
    if (!moved || reduced()) return;
    let v = Math.max(-2, Math.min(2, speed)) * 16;
    const run = () => { if (Math.abs(v) < .5) return; w.scrollTop += v; v *= .94; glide = requestAnimationFrame(run); }; run();
  });
  rear.addEventListener('click', () => {
    if (String(getSelection())) return;
    const end = w.scrollTop + w.clientHeight >= w.scrollHeight - 4;
    if (!long() || end) { if (current && current.back) { w.scrollTop = 0; turn(); } return; }   // all read: turn it back to the front
    w.scrollTo({ top: w.scrollTop + w.clientHeight * .8, behavior: reduced() ? 'instant' : 'smooth' });
  });
}
function moreWords(rear) {
  const w = rear.querySelector('.words'), end = w.scrollTop + w.clientHeight >= w.scrollHeight - 4;
  w.classList.toggle('fade', !end); rear.querySelector('.words-more').classList.toggle('done', end);
}
function fitWords(n) {
  const rear = n.querySelector('.rear'), w = rear.querySelector('.words'), more = rear.querySelector('.words-more');
  more.hidden = true; const long = w.scrollHeight > w.clientHeight + 2; more.hidden = !long;
  if (long) { w.tabIndex = 0; w.setAttribute('role', 'region'); w.setAttribute('aria-label', 'Summary, scrolls'); }
  else { w.removeAttribute('tabindex'); w.removeAttribute('role'); w.removeAttribute('aria-label'); }
  moreWords(rear);
}
function turn() {
  if (!current || current.leaving) return;
  current.back = !current.back;
  const top = $('.bv-stage').getBoundingClientRect().top;   // bring the book into view if the page was scrolled down to the buttons
  if (top < 8) { dlg().scrollBy({ top: top - 16, behavior: 'instant' }); settleAt(!current.back); }
  const g = geometry(current.from);
  place(current.node, g.st, g.W, g.H, current.back ? 180 : 0, 1);
  current.node.classList.toggle('turned', current.back); if (current.back) fitWords(current.node);
  $('[data-act="turn"]').textContent = current.back ? 'See the front' : 'Turn it over';
  $('.bv-note').textContent = current.back ? 'Showing the back cover.' : 'Showing the front cover.';
}
function putBack() {
  if (!current) return;
  const { node, book } = current; current.leaving = true;
  let from = current.here ? current.from : spineFor(book.isbn13) || current.from;
  const d = dlg();
  $('.bv-peek', d).replaceChildren(); $('.bv-peek', d).hidden = true;
  const finish = () => {
    if (!current) return;
    node.remove(); from.classList.remove('out');
    current = null;
    d.close();
    if (from.isConnected) { from.focus({ preventScroll: true }); }
  };
  if (reduced() || !from.isConnected) { finish(); return; }
  const g = geometry(from);
  place(node, g.r, g.W, g.H, g.face ? 0 : 90, g.scale);
  whoosh(true);
  let done = false; const once = () => { if (!done) { done = true; finish(); } };
  node.addEventListener('transitionend', once, { once: true });
  setTimeout(once, 900);
}
function peek() {
  if (!current) return;
  const b = current.book, d = dlg(), pk = $('.bv-peek', d);
  pk.hidden = false; pk.replaceChildren();
  $('[data-act="peek"]', d).disabled = true;
  const amazon = el('a', '', 'the Amazon page'); amazon.href = amazonLink(b); amazon.rel = 'noopener'; amazon.dataset.act = 'out';
  if (b.preview === 'no') {
    const p = el('p', '', 'Google Books has no preview for this one. '); p.append('You can often read a sample on ', amazon, ' with "Look inside".');
    pk.append(p); settle(); pk.scrollIntoView({ block: 'nearest' }); return;
  }
  const p = el('p', '', 'Opening the book. If no pages appear, try a sample on '); p.append(amazon, '.'); pk.append(p);
  const fr = el('iframe'); fr.title = 'Preview of ' + b.title; fr.loading = 'lazy';
  fr.srcdoc = `<!doctype html><meta charset="utf-8"><body style="margin:0;font:18px Georgia,serif;color:#2a1f16;background:#fff">
<div id="v" style="height:100vh;display:flex;align-items:center;justify-content:center;padding:12px;text-align:center">Opening the book...</div>
<script src="https://www.google.com/books/jsapi.js"><\/script><script>
var v=document.getElementById('v');
function none(){v.textContent='There is no preview for this one. The Amazon page may have a sample.';}
try{google.books.load();google.books.setOnLoadCallback(function(){v.textContent='';v.style.display='block';new google.books.DefaultViewer(v).load('ISBN:${b.isbn13}',none);});}catch(e){none();}
<\/script>`;
  pk.append(fr); settle();
  pk.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
}

// ---- my stack ----
function inStack(isbn) { return stack.some(s => s.isbn === isbn); }
function setStackBtn(b) {
  const btn = $('[data-act="stack"]'); const on = inStack(b.isbn13);
  btn.setAttribute('aria-pressed', String(on)); btn.textContent = on ? 'In my stack' : 'Set it aside';
}
function toggleStack(b) {
  if (inStack(b.isbn13)) stack = stack.filter(s => s.isbn !== b.isbn13);
  else stack.push({ isbn: b.isbn13, title: b.title, author: b.author, chunk: (byIsbn.get(b.isbn13) || {}).chunkId });
  store.set('library.stack', stack); stackCount();
  if (current) { setStackBtn(b); $('.bv-note').textContent = inStack(b.isbn13) ? 'Set aside in your stack.' : 'Taken out of your stack.'; }
}
function stackCount() { $('#stackCount').textContent = stack.length; $('#stackBtn').setAttribute('aria-label', `My stack, ${stack.length} ${stack.length === 1 ? 'book' : 'books'}`); }
function showStack() {
  const d = $('#stackView'), list = $('.st-list', d); list.replaceChildren();
  $('.st-empty', d).hidden = stack.length > 0;
  for (const s of stack) {
    const li = el('li'); const who = el('span', 'who', s.title); who.append(el('small', '', s.author));
    const pull = el('button', 'btn', 'Pull it out'); pull.type = 'button'; pull.setAttribute('aria-label', 'Pull out ' + s.title);
    pull.addEventListener('click', () => { d.close(); findAndOpen(s.isbn, s.chunk); });
    const rm = el('button', 'btn', 'Remove'); rm.type = 'button'; rm.setAttribute('aria-label', 'Remove ' + s.title + ' from my stack');
    rm.addEventListener('click', () => { stack = stack.filter(x => x.isbn !== s.isbn); store.set('library.stack', stack); stackCount(); showStack(); });
    li.append(who, pull, rm); list.append(li);
  }
  let saved = true; try { localStorage.setItem('library.test', '1'); localStorage.removeItem('library.test'); } catch (e) { saved = false; }
  $('.st-note', d).textContent = saved ? 'Your stack is saved in this browser.' : 'This browser is not letting the page save, so your stack lasts until you close the page.';
  if (!d.open) d.showModal();
}
async function findAndOpen(isbn, chunkId) {
  let c = chunkId && chunks.get(chunkId);
  if (!c) { for (const x of order) { const bs = await load(x); if (bs.some(b => b.isbn13 === isbn)) { c = x; break; } } }
  if (!c) return;
  await jumpTo(c.meta.id, true);
  const mine = pin = {};   // from here on, stay with the book instead of the start of its shelf
  for (const t of [250, 700, 1400]) setTimeout(() => { const now = pin === mine && spineFor(isbn); if (now) now.scrollIntoView({ block: 'center', behavior: 'instant' }); if (t === 1400 && jumpKeep === c.meta.id) jumpKeep = null; }, t);
  for (let tries = 0; tries < 6 && !current; tries++) {   // the shelf can redraw while we get there, so find the book again each time
    const s = spineFor(isbn);
    if (s) s.scrollIntoView({ block: 'center', behavior: 'instant' });
    await new Promise(r => setTimeout(r, tries ? 150 : 40));
    const now = spineFor(isbn); if (now) now.click();
  }
}
// Open a book right where it stands in a hall bookcase, without walking to its own shelf.
async function openHere(isbn, chunkId, from) {
  const c = chunks.get(chunkId); if (!c || current) return;
  let bs; try { bs = await load(c); } catch (e) { return; }
  const b = bs.find(x => x.isbn13 === isbn); if (!b || current || !from.isConnected) return;
  if (!byIsbn.get(isbn)) byIsbn.set(isbn, { book: b, chunkId });
  openBook(b, from); if (current) { current.here = true; current.chunkId = chunkId; }
}
async function surprise() {
  if (current) return;
  const total = index.chunks.reduce((n, m) => n + m.count, 0);
  let r = Math.floor(Math.random() * total), meta = index.chunks[0];
  for (const m of index.chunks) { if (r < m.count) { meta = m; break; } r -= m.count; }
  const c = chunks.get(meta.id); const books = await load(c);
  const b = books[Math.floor(Math.random() * books.length)];
  findAndOpen(b.isbn13, meta.id);
}


// ---- finding your way: the room bar, the map list and the search box ----
const roomName = id => { const r = (index.rooms || []).find(x => x.id === id); return r ? r.name : (id ? id + 's' : 'Omni Library'); };
let shownRoom = null, hereId = null;
function hereChunk() {
  if (!order.length) return null;
  const main = $('#case'), base = main.getBoundingClientRect().top + scrollY;
  return order[findAt(Math.max(0, scrollY - base + $('.bar').offsetHeight + 40))];
}
function roomBar() {
  const c = hereChunk(); if (!c) return;
  hereId = c.meta.id;
  const room = c.meta.room || '';
  const box = $('#roomShelves');
  if (room !== shownRoom || !box.querySelector(`[data-id="${CSS.escape(hereId)}"]`) && box.querySelector('.more')) {
    shownRoom = room;
    $('#roomNow').textContent = roomName(room);
    box.replaceChildren();
    const here = order.filter(x => (x.meta.room || '') === room), MAXB = 10;
    let list = here;
    if (here.length > MAXB) { const i = Math.max(0, here.indexOf(c) - 4); list = here.slice(i, i + MAXB); }
    for (const x of list) {
      const j = el('button', '', x.meta.label); j.type = 'button'; j.dataset.id = x.meta.id;
      j.addEventListener('click', () => travel(x.meta.id)); box.append(j);
    }
    // a big room gets one line of nearby shelves and a button to the whole room, instead of a wall of buttons
    const m = el('button', 'more', `All ${here.length} shelves`); m.type = 'button';
    m.addEventListener('click', () => { const map = window.LibraryHall && LibraryHall.map; if (map) { map(); const r = document.querySelector(`.pl-room[data-room="${room}"]`); if (r) r.dispatchEvent(new MouseEvent('click', { bubbles: true })); } else { showMap(); zoomRoom(room); } });
    if (here.length > MAXB) box.append(m);
    const row = box.closest('.sections') || box, tall = () => row.offsetHeight > 90 || row.scrollHeight > 90;
    if (getComputedStyle(row).flexWrap !== 'nowrap') for (let t = 0; t < 12 && tall(); t++) {
      if (!m.isConnected) box.append(m);
      const bs = [...box.children].filter(x => x !== m), at = bs.findIndex(x => x.dataset.id === hereId);
      if (bs.length < 2) break;
      (at >= bs.length - 1 - at ? bs[0] : bs[bs.length - 1]).remove();
    }
  }
  for (const b of box.children) b.classList.toggle('here', b.dataset.id === hereId);
}
let barW = innerWidth; addEventListener('resize', () => { if (innerWidth !== barW) { barW = innerWidth; shownRoom = null; roomBar(); } });
function openDialog(d) { if (!d.open) d.showModal(); }
function sectionsList() { return index.sections || index.chunks; }
function mapList() {
  const nav = $('.mv-list'); nav.replaceChildren();
  const secs = sectionsList();
  const rooms = (index.rooms && index.rooms.length) ? index.rooms : [...new Set(secs.map(s => s.room || ''))].map(id => ({ id, name: roomName(id) }));
  for (const r of rooms) {
    const mine = secs.filter(s => (s.room || '') === r.id);
    const stocked = mine.filter(s => chunks.has(s.id));
    const box = el('section', 'mv-room' + (stocked.length ? '' : ' empty'));
    (mapList.byRoom = mapList.byRoom || {})[r.id] = box;
    box.append(el('h3', '', r.name));
    if (!stocked.length) { box.append(el('p', 'mv-note', 'Shelves being stocked.')); nav.append(box); continue; }
    const ul = el('ul');
    for (const s of mine) {
      const li = el('li');
      if (chunks.has(s.id)) {
        const b = el('button', 'mv-shelf'); b.type = 'button';
        b.append(el('b', '', s.label), el('span', '', `${s.range || s.from}, ${s.count} ${s.count === 1 ? 'book' : 'books'}`));
        if (s.id === hereId) { b.classList.add('here'); b.append(el('em', '', 'You are here')); b.setAttribute('aria-current', 'location'); }
        b.addEventListener('click', () => travel(s.id));
        li.append(b);
      } else { li.className = 'empty'; li.append(el('b', '', s.label), el('span', '', `${s.range}, shelves being stocked`)); }
      ul.append(li);
    }
    box.append(ul); nav.append(box);
  }
}

// The search desk: topics and books, all in the browser (search.js does the matching).
let desk = null;
const fold = s => window.LibrarySearch ? LibrarySearch.fold(s) : String(s || '').trim().toLowerCase();
function searchDesk() {
  if (!desk && window.LibrarySearch) desk = LibrarySearch.createSearch({ index, getJSON: f => fetch(DATA + f.replace(/^data\//, '') + VER).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), base: 'search/' });
  return desk;
}
function nearestShelf(num) {
  const k = callKey(num);
  for (const c of order) if (callKey(c.meta.to) >= k) return c.meta;
  return order[order.length - 1].meta;
}
function callKey(d) { const [w, f = ''] = String(d).split('.'); return (parseInt(w, 10) || 0) + parseFloat('0.' + (f.replace(/\D/g, '') || '0')); }
let searchSeq = 0;
async function runSearch(q) {
  const out = $('.sr-results'), seq = ++searchSeq;
  if (!fold(q)) { out.replaceChildren(); return; }
  const d = searchDesk(); if (!d) return;
  let r;
  try { r = await d.search(q); } catch (e) { out.replaceChildren(el('p', 'mv-note', 'The search desk could not be reached. Please refresh the page.')); return; }
  if (seq !== searchSeq) return;
  const shelves = el('div'), books = el('div');
  if (r.shelves.length) {
    shelves.append(el('h3', '', 'Take me to the shelf'));
    const offered = new Set(r.shelves.filter(s => s.stocked).map(s => s.section));
    for (const s of r.shelves) {
      if (s.stocked) {
        const b = el('button', 'sr-hit'); b.type = 'button';
        b.append(el('b', '', s.label), el('span', '', shownNum(s.callId) + (s.sectionLabel && s.sectionLabel.toLowerCase() !== s.label.toLowerCase() ? `, on the ${s.sectionLabel} shelf` : '')));
        b.addEventListener('click', () => { $('#searchView').close(); travel(s.section); });
        shelves.append(b);
      } else {
        const box = el('div', 'sr-away');
        box.append(el('p', '', `${s.label} lives at ${s.callId}. That shelf isn't stocked yet.`));
        if (s.nearest && !offered.size) {   // one way onward is plenty
          offered.add(s.nearest.id);
          const b = el('button', 'sr-hit'); b.type = 'button';
          b.append(el('b', '', 'Nearest stocked shelf: ' + s.nearest.label), el('span', '', s.nearest.range || s.nearest.id));
          b.addEventListener('click', () => { $('#searchView').close(); travel(s.nearest.id); });
          box.append(b);
        }
        shelves.append(box);
      }
    }
  }
  if (r.books.length) {
    books.append(el('h3', '', 'Books'));
    for (const b of r.books) {
      const btn = el('button', 'sr-hit'); btn.type = 'button';
      btn.append(el('b', '', b.title), el('span', '', `${b.author}, ${shownNum(b.callId)} ${b.cutter}`));
      btn.addEventListener('click', () => { $('#searchView').close(); findAndOpen(b.isbn13, b.shelf); });
      books.append(btn);
    }
  }
  out.replaceChildren(shelves, books);
  if (!r.shelves.length && !r.books.length) out.replaceChildren(el('p', 'mv-note', 'Nothing matches that yet. Try another word, a call number like FAI BUD, or open the map.'));
}
function showSearch() { openDialog($('#searchView')); $('#srBox').focus(); $('#srBox').select(); }


// ---- the map: a floor plan drawn from data/index.json (rooms.tsv and sections.tsv) ----
const SVGNS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs, parent) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
const svText = (parent, x, y, str, cls, size, anchor = 'middle') => { const t = sv('text', { x, y, class: cls, 'font-size': size, 'text-anchor': anchor }, parent); t.textContent = str; return t; };
function wrapWords(str, max) { const out = []; let line = ''; for (const w of String(str).split(/\s+/)) { if (line && (line + ' ' + w).length > max) { out.push(line); line = w; } else line = line ? line + ' ' + w : w; } if (line) out.push(line); return out; }
const TOUCH = {
  globe: g => { sv('circle', { cx: 0, cy: 0, r: 11, class: 'tc-globe' }, g); sv('path', { d: 'M-11 0h22M0-11c-6 6-6 16 0 22M0-11c6 6 6 16 0 22', class: 'tc-line' }, g); sv('path', { d: 'M-6 14h12M0 11v3', class: 'tc-line' }, g); },
  candles: g => { for (const [x, h] of [[-8, 14], [0, 20], [8, 11]]) { sv('circle', { cx: x, cy: -h / 2 - 5, r: 6, class: 'tc-glow' }, g); sv('rect', { x: x - 2.5, y: -h / 2, width: 5, height: h, class: 'tc-wax' }, g); sv('ellipse', { cx: x, cy: -h / 2 - 3, rx: 1.6, ry: 3, class: 'tc-flame' }, g); } },
  window: g => { sv('path', { d: 'M-10 14V-4a10 10 0 0 1 20 0V14z', class: 'tc-frame' }, g); [['#7c2b2b', 'M-9 13V-4h9V13z'], ['#28507a', 'M0 13V-4h9V13z'], ['#c9a43b', 'M-9-5a9 9 0 0 1 18 0z']].forEach(([f, d]) => sv('path', { d, fill: f, opacity: .9 }, g)); },
  table: g => { sv('ellipse', { cx: 0, cy: 0, rx: 15, ry: 8, class: 'tc-wood' }, g); for (const [x, y] of [[-18, 0], [18, 0], [-7, -11], [7, -11], [-7, 11], [7, 11]]) sv('circle', { cx: x, cy: y, r: 3, class: 'tc-chair' }, g); },
  desk: g => { sv('rect', { x: -14, y: -6, width: 28, height: 12, rx: 1, class: 'tc-wood' }, g); sv('rect', { x: -5, y: -3, width: 9, height: 6, class: 'tc-paper' }, g); sv('path', { d: 'M7-10l6 8', class: 'tc-line' }, g); },
  telescope: g => { sv('rect', { x: -12, y: -5, width: 24, height: 6, rx: 2, class: 'tc-brass', transform: 'rotate(-28)' }, g); sv('path', { d: 'M0 0l-7 13M0 0l7 13M0 0v13', class: 'tc-line' }, g); },
  stove: g => { sv('rect', { x: -14, y: -10, width: 28, height: 20, rx: 2, class: 'tc-iron' }, g); for (const [x, y] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) sv('circle', { cx: x, cy: y, r: 3.2, class: 'tc-burner' }, g); },
  easel: g => { sv('path', { d: 'M-12 14l6-24M0 14V-12M-1 14l6-24', class: 'tc-line', transform: 'translate(-6 0)' }, g); sv('rect', { x: -17, y: -10, width: 14, height: 11, class: 'tc-paper' }, g); sv('rect', { x: 3, y: -4, width: 16, height: 9, class: 'tc-iron' }, g); for (let i = 0; i < 5; i++) sv('rect', { x: 4 + i * 3, y: 1, width: 2, height: 3.5, fill: '#f6efdf' }, g); },
  armchair: g => { sv('path', { d: 'M-12 10V-6a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v16', class: 'tc-chairbig' }, g); sv('rect', { x: -15, y: -2, width: 6, height: 13, rx: 2, class: 'tc-chairbig' }, g); sv('rect', { x: 9, y: -2, width: 6, height: 13, rx: 2, class: 'tc-chairbig' }, g); },
  wallmap: g => { sv('rect', { x: -16, y: -10, width: 32, height: 20, class: 'tc-paper' }, g); sv('path', { d: 'M-12-5c3-2 6 1 4 4s-5 0-4-4zM-2-6c4-1 7 0 6 3s-3 7-6 3 0-6 0-6zM6 3c2-1 5 0 4 3s-4 0-4-3z', fill: '#6f8a52' }, g); }
};
let mapState = null;   // {svg, layout, rooms:{id:{x,y,w,h}}, vb, zoom}
// How tall a room needs to be: three bookcases to a row, and each nook gets its own lit box.
const CASE_ROW = 56, NOOK_PAD = 26, ROOM_TOP = 82, ROOM_MIN = 235;
function roomParts(id) {
  const mine = sectionsList().filter(s => (s.room || '') === id);
  const plain = mine.filter(s => !s.nook), nooks = [];
  for (const s of mine) if (s.nook) { let n = nooks.find(x => x.name === s.nook); if (!n) nooks.push(n = { name: s.nook, list: [] }); n.list.push(s); }
  return { mine, plain, nooks };
}
function roomNeed(id) {
  const { plain, nooks } = roomParts(id);
  let h = ROOM_TOP + 14 + Math.ceil(plain.length / 3) * CASE_ROW;
  for (const n of nooks) h += NOOK_PAD + Math.ceil(n.list.length / 3) * CASE_ROW;
  return Math.max(ROOM_MIN, h);
}
function mapLayout(wide) {
  const rooms = (index.rooms && index.rooms.length) ? index.rooms : [...new Set(order.map(c => c.meta.room))].map(id => ({ id, name: roomName(id) }));
  const at = {}; let W, H, hall;
  if (wide) {
    const top = rooms.slice(0, 5), bot = rooms.slice(5, 10).reverse();
    const th = Math.max(ROOM_MIN, ...top.map(r => roomNeed(r.id))), bh = Math.max(ROOM_MIN, ...bot.map(r => roomNeed(r.id)));
    W = 1000; hall = { x: 0, y: th, w: W, h: 140 }; H = th + 140 + bh;
    top.forEach((r, i) => at[r.id] = { x: i * 200, y: 0, w: 200, h: th });
    bot.forEach((r, i) => at[r.id] = { x: i * 200, y: th + 140, w: 200, h: bh });
  } else {
    W = 400; let y = 0;
    for (let i = 0; i < rooms.length; i += 2) {
      if (i === 4) { hall = { x: 0, y, w: W, h: 110 }; y += 110; }
      const h = Math.max(roomNeed(rooms[i].id), rooms[i + 1] ? roomNeed(rooms[i + 1].id) : 0);
      at[rooms[i].id] = { x: 0, y, w: 200, h };
      if (rooms[i + 1]) at[rooms[i + 1].id] = { x: 200, y, w: 200, h };
      y += h;
    }
    if (!hall) { hall = { x: 0, y, w: W, h: 110 }; y += 110; }
    H = y;
  }
  return { rooms, at, W, H, hall, wide };
}
function placeGrid(list, r) {   // spread bookcases evenly in a box
  const n = list.length; if (!n) return [];
  const ratio = r.w / r.h; let cols = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * ratio * 1.6))));
  const rows = Math.ceil(n / cols), gap = 5;
  const w = (r.w - gap * (cols - 1)) / cols, h = Math.min(62, (r.h - gap * (rows - 1)) / rows);
  return list.map((s, i) => ({ s, x: r.x + (i % cols) * (w + gap), y: r.y + Math.floor(i / cols) * (h + gap), w, h }));
}
function drawMap() {
  const host = $('.mv-plan'); host.replaceChildren();
  const wide = host.clientWidth >= 600 || innerWidth >= 700;
  const L = mapLayout(wide);
  const svg = sv('svg', { viewBox: `0 0 ${L.W} ${L.H}`, preserveAspectRatio: 'xMidYMid meet', style: `aspect-ratio:${L.W}/${L.H}`, class: 'plan' + (wide ? ' wide' : ' tall'), role: 'group', 'aria-label': 'Floor plan of the library. The list below has the same places.' });
  const defs = sv('defs', {}, svg);
  const pat = sv('pattern', { id: 'floor', width: 24, height: 8, patternUnits: 'userSpaceOnUse' }, defs);
  sv('rect', { width: 24, height: 8, fill: '#8a5a33' }, pat); sv('path', { d: 'M0 7.5h24M12 0v8', stroke: '#6e4425', 'stroke-width': .8 }, pat);
  const lamp = sv('radialGradient', { id: 'lamp' }, defs); sv('stop', { offset: '0', 'stop-color': '#fff1cf', 'stop-opacity': '.32' }, lamp); sv('stop', { offset: '1', 'stop-color': '#fff1cf', 'stop-opacity': '0' }, lamp);
  const glow = sv('radialGradient', { id: 'candle' }, defs); sv('stop', { offset: '0', 'stop-color': '#ffd27a', 'stop-opacity': '.55' }, glow); sv('stop', { offset: '1', 'stop-color': '#ffd27a', 'stop-opacity': '0' }, glow);
  sv('rect', { x: 0, y: 0, width: L.W, height: L.H, fill: '#1d2b22' }, svg);
  // the hall with the search desk and the front door
  const hall = sv('g', { class: 'hall' }, svg);
  sv('rect', { x: L.hall.x + 3, y: L.hall.y + 3, width: L.hall.w - 6, height: L.hall.h - 6, fill: '#5b7a5f', class: 'hall-floor' }, hall);
  sv('rect', { x: L.hall.x + L.hall.w * .12, y: L.hall.y + L.hall.h * .38, width: L.hall.w * .76, height: L.hall.h * .24, rx: 6, fill: '#7c2b26', opacity: .55 }, hall);
  const desk = sv('g', { class: 'desk', tabindex: 0, role: 'button', 'aria-label': 'Search desk' }, hall);
  const dx = L.W / 2, dy = L.hall.y + L.hall.h / 2;
  sv('rect', { x: dx - 62, y: dy - 20, width: 124, height: 40, rx: 20, class: 'desk-top' }, desk);
  svText(desk, dx, dy + 6, 'Search desk', 'desk-label', 15);
  desk.addEventListener('click', () => { $('#mapView').close(); showSearch(); });
  desk.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); desk.dispatchEvent(new Event('click')); } });
  const doorY = L.hall.y + L.hall.h / 2;
  sv('rect', { x: 0, y: doorY - 22, width: 8, height: 44, fill: '#e3c47a' }, hall);
  svText(hall, 16, doorY - 28, 'Front door', 'hall-label', 12, 'start');
  const secs = sectionsList();
  const st = { svg, L, rooms: {}, cases: {} };
  for (const r of L.rooms) {
    const a = L.at[r.id]; if (!a) continue;
    const mine = secs.filter(s => (s.room || '') === r.id);
    const stocked = mine.some(s => chunks.has(s.id));
    const g = sv('g', { class: 'room' + (stocked ? '' : ' empty'), tabindex: 0, role: 'button', 'data-room': r.id, 'aria-label': `${r.id} ${r.name}${stocked ? '' : ', shelves being stocked'}` }, svg);
    sv('rect', { x: a.x + 3, y: a.y + 3, width: a.w - 6, height: a.h - 6, fill: 'url(#floor)', class: 'room-floor' }, g);
    sv('rect', { x: a.x + 3, y: a.y + 3, width: a.w - 6, height: a.h - 6, class: 'room-wall' }, g);
    // a doorway into the hall
    const dy2 = a.y < L.hall.y ? a.y + a.h - 4 : a.y - 2;
    if (wide || Math.abs((a.y < L.hall.y ? a.y + a.h : a.y) - (a.y < L.hall.y ? L.hall.y : L.hall.y + L.hall.h)) < 2) sv('rect', { x: a.x + a.w / 2 - 18, y: dy2, width: 36, height: 6, fill: '#5b7a5f' }, g);
    svText(g, a.x + 12, a.y + 24, r.id, 'room-num', 13, 'start');
    wrapWords(r.name, 20).forEach((ln, i) => svText(g, a.x + 12, a.y + 42 + i * 17, ln, 'room-name', 15, 'start'));
    const t = TOUCH[r.touch]; if (t) { const tg = sv('g', { transform: `translate(${a.x + a.w - 30} ${a.y + 30})`, class: 'touch' }, g); t(tg); }
    if (!stocked) svText(g, a.x + a.w / 2, a.y + a.h - 30, 'Shelves being stocked', 'room-empty', 12);
    // bookcases
    const inner = { x: a.x + 12, y: a.y + ROOM_TOP, w: a.w - 24, h: a.h - ROOM_TOP - 14 };
    const { mine: mine2, plain, nooks } = roomParts(r.id);
    let boxes = [], y0 = inner.y;
    if (plain.length) {
      const ph = Math.ceil(plain.length / 3) * CASE_ROW;
      boxes = placeGrid(plain, { x: inner.x, y: y0, w: inner.w, h: ph - 6 }); y0 += ph;
    }
    const spare = Math.max(0, inner.y + inner.h - y0 - nooks.reduce((t, n) => t + NOOK_PAD + Math.ceil(n.list.length / 3) * CASE_ROW, 0));
    for (const n of nooks) {
      const nh = NOOK_PAD + Math.ceil(n.list.length / 3) * CASE_ROW + spare / nooks.length;
      const al = { x: inner.x - 4, y: y0, w: inner.w + 8, h: nh - 4 }; y0 += nh;
      const style = /candle/i.test(n.name) ? 'candle' : /kitchen|bright/i.test(n.name) ? 'bright' : 'soft';   // candlelight, a bright kitchen, or soft lamplight
      sv('rect', { x: al.x, y: al.y, width: al.w, height: al.h, rx: 8, class: 'alcove ' + style }, g);
      sv('circle', { cx: al.x + al.w / 2, cy: al.y + al.h / 2, r: Math.max(al.w, al.h) * .7, fill: style === 'candle' ? 'url(#candle)' : 'url(#lamp)', class: 'alcove-glow' }, g);
      svText(g, al.x + 6, al.y + 10, n.name, 'alcove-label', 7.5, 'start');
      for (const [cx, cy] of [[al.x + 6, al.y + al.h - 6], [al.x + al.w - 6, al.y + al.h - 6]]) {
        if (style === 'candle') { sv('circle', { cx, cy, r: 5, class: 'tc-glow' }, g); sv('rect', { x: cx - 1.2, y: cy - 3, width: 2.4, height: 5, class: 'tc-wax' }, g); }
        else { sv('circle', { cx, cy, r: 6, fill: 'url(#lamp)' }, g); sv('path', { d: `M${cx - 3} ${cy - 1}h6l-1.5-4h-3z`, class: 'lamp-shade' }, g); sv('rect', { x: cx - .6, y: cy - 1, width: 1.2, height: 4, class: 'tc-line' }, g); }
      }
      boxes = boxes.concat(placeGrid(n.list, { x: al.x + 6, y: al.y + 14, w: al.w - 12, h: Math.ceil(n.list.length / 3) * CASE_ROW - 6 }));
    }
    void mine2;
    for (const b of boxes) {
      const s = b.s, ok = chunks.has(s.id);
      const cg = sv('g', { class: 'bookcase' + (ok ? '' : ' empty'), 'data-id': s.id }, g);
      sv('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 2, class: 'case-wood' }, cg);
      for (let k = 1; k < 4; k++) sv('rect', { x: b.x + 2, y: b.y + b.h * k / 4 - 1.5, width: b.w - 4, height: 1.2, class: 'case-shelf' }, cg);
      const det = sv('g', { class: 'case-detail' }, cg);
      sv('rect', { x: b.x + 1.5, y: b.y + 1.5, width: b.w - 3, height: b.h - 3, rx: 1.5, class: 'case-plate' }, det);
      let fs = Math.max(4.2, Math.min(6.5, b.w / 9)) * (wide ? 1 : 1.3), lines;
      for (;;) {   // shrink a long sign until it fits in three lines, so no word is cut off
        lines = wrapWords(s.label, Math.max(8, Math.floor(b.w / (fs * .55))));
        if (lines.length <= 3 || fs < 3.6) break;
        fs *= 0.9;
      }
      lines = lines.slice(0, 3);
      lines.forEach((ln, i) => svText(det, b.x + b.w / 2, b.y + 3 + fs * (i + 1.05), ln, 'case-sign', fs));
      const num = (s.range && s.range.length <= 14 ? s.range : s.id), cnt = ok ? `${s.count} ${s.count === 1 ? 'book' : 'books'}` : 'being stocked';
      if (b.h < fs * (lines.length + 3.2)) svText(det, b.x + b.w / 2, b.y + b.h - fs * .6, num + ', ' + cnt, 'case-num', fs * .8);   // a low, wide case: one line
      else {
        svText(det, b.x + b.w / 2, b.y + b.h - fs * 1.75, num, 'case-num', fs * .85);
        svText(det, b.x + b.w / 2, b.y + b.h - fs * .75, cnt, 'case-num', fs * .8);
      }
      st.cases[s.id] = b;
      if (ok) cg.addEventListener('click', e => { if (!mapState.zoom) return; e.stopPropagation(); travel(s.id); });
    }
    // doorway signs between connected shelves (the door column in sections.tsv)
    for (const s of mine.filter(s => s.door && chunks.has(s.door))) {
      const tgt = secs.find(x => x.id === s.door); const ta = tgt && L.at[tgt.room]; if (!ta) continue;
      const toLeft = ta.x < a.x, sameRow = Math.abs(ta.y - a.y) < 2;
      const sx = sameRow ? (toLeft ? a.x + 4 : a.x + a.w - 4) : a.x + a.w / 2;
      const sy = sameRow ? a.y + 66 : (ta.y < a.y ? a.y + 6 : a.y + a.h - 6);
      if (sameRow) sv('rect', { x: toLeft ? a.x - 2 : a.x + a.w - 4, y: a.y + 50, width: 6, height: 30, fill: '#8a5a33' }, g);
      const sg = sv('g', { class: 'door-sign', 'data-to': s.door }, g);
      const tw = Math.min(88, a.w * .44);
      const rx = sameRow ? (toLeft ? sx + 2 : sx - tw - 2) : sx - tw / 2;
      sv('rect', { x: rx, y: sy - 9, width: tw, height: 16, rx: 3, class: 'door-plate' }, sg);
      const words = wrapWords((toLeft ? '\u2190 ' : '') + (s.door_sign || ('To ' + tgt.label)) + (toLeft ? '' : ' \u2192'), 28).slice(0, 2);
      words.forEach((w, i) => svText(sg, rx + tw / 2, sy - 3 + i * 6, w, 'door-text', 4.6));
      sg.addEventListener('click', e => { if (!mapState.zoom) return; e.stopPropagation(); travel(s.door); });
    }
    st.rooms[r.id] = a;
    g.addEventListener('click', () => { if (mapState.zoom !== r.id) zoomRoom(r.id); });
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (mapState.zoom !== r.id) zoomRoom(r.id); } });
  }
  // you are here
  if (hereId && st.cases[hereId]) {
    const b = st.cases[hereId]; const hg = sv('g', { class: 'here-mark' }, svg);
    sv('rect', { x: b.x - 3, y: b.y - 3, width: b.w + 6, height: b.h + 6, rx: 4, class: 'here-ring' }, hg);
    const tx = Math.min(L.W - 40, Math.max(40, b.x + b.w / 2)), ty = b.y + b.h + 14;
    sv('rect', { x: tx - 34, y: ty - 11, width: 68, height: 14, rx: 7, class: 'here-tag' }, hg);
    svText(hg, tx, ty - 1, 'You are here', 'here-text', 8.5);
  }
  host.append(svg);
  st.vb = [0, 0, L.W, L.H]; st.zoom = null;
  mapState = st;
  const back = el('button', 'btn mv-whole', 'Whole library'); back.type = 'button'; back.hidden = true;
  back.addEventListener('click', () => zoomRoom(null));
  host.append(back);
}
function setVB(vb) { mapState.vb = vb; mapState.svg.setAttribute('viewBox', vb.map(v => v.toFixed(1)).join(' ')); }
let vbAnim = 0;
function animateVB(to) {
  cancelAnimationFrame(vbAnim);
  const from = mapState.vb.slice();
  if (reduced()) { setVB(to); return; }
  const t0 = performance.now(), dur = 420;
  const step = t => { const k = Math.min(1, (t - t0) / dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; setVB(from.map((v, i) => v + (to[i] - v) * e)); if (k < 1) vbAnim = requestAnimationFrame(step); };
  vbAnim = requestAnimationFrame(step);
}
function zoomRoom(id) {
  const st = mapState; if (!st) return;
  st.zoom = id;
  st.svg.classList.toggle('zoomed', !!id);
  st.svg.querySelectorAll('.room').forEach(g => g.classList.toggle('focus', g.dataset.room === id));
  $('.mv-whole').hidden = !id;
  const za = id && st.rooms[id];
  st.svg.style.aspectRatio = za && !st.L.wide ? `${za.w}/${za.h}` : `${st.L.W}/${st.L.H}`;   // on a phone the room fills the drawing
  if (!id) { animateVB([0, 0, st.L.W, st.L.H]); const r = st.svg.querySelector('.room'); return; }
  const a = st.rooms[id]; const pad = 6, asp = st.L.wide ? st.L.W / st.L.H : a.w / a.h;
  let w = a.w + pad * 2, h = a.h + pad * 2;
  if (w / h < asp) w = h * asp; else h = w / asp;     // keep the drawing's shape, centered on the room
  animateVB([a.x + a.w / 2 - w / 2, a.y + a.h / 2 - h / 2, w, h]);
  if (!st.L.wide) $('.mv-plan').scrollIntoView({ block: 'nearest' });
}
// Tap a bookcase: a soft fade, then you're standing in front of it.
async function travel(id, push = true) {
  const d = $('#mapView'); if (d.open) d.close();
  const main = $('#case');
  if (push) remember(id);
  if (reduced()) { await jumpTo(id); return; }
  main.classList.add('travel');
  await new Promise(r => setTimeout(r, 220));
  await jumpTo(id);
  requestAnimationFrame(() => main.classList.remove('travel'));
}
// ---- addresses: #133.1 goes to a shelf, #133.12 to the nearest book at or after that number ----
function remember(target) {
  const now = hereChunk();
  if (now && !document.documentElement.classList.contains('hall-open')) history.replaceState({ lib: now.meta.id }, '', '#' + now.meta.id);
  if (location.hash.slice(1) !== target) history.pushState({ lib: target }, '', '#' + target);
}
// "FAI BUD", "FAI BUD HAN" or just "BUD" all find the shelf. A third word lands on that author.
function findCall(q) {
  const w = String(q).toUpperCase().match(/[A-Z0-9]+/g) || []; if (!w.length || w.length > 3) return null;
  const has = [...chunks.values()].map(c => c.meta).filter(m => !m.az), pre = m => m.pre || 'FIC';
  const two = has.find(m => pre(m) === w[0] && m.code === w[1]); if (two) return { id: two.id, who: w[2] || '' };
  const one = has.filter(m => m.code === w[0]); return one.length && w.length < 3 ? { id: one[0].id, who: w[1] || '' } : null;
}
async function goCall(q, push = true) {
  const f = findCall(q); if (!f) return false;
  const c = chunks.get(f.id); if (push) remember(f.id); await travel(f.id, false);
  const b = f.who && (await load(c)).find(x => (x.cutter || '') >= f.who); if (!b) return true;
  const s = spineFor(b.isbn13); if (!s) return true;
  s.scrollIntoView({ block: 'center', behavior: 'instant' });
  c.rows.querySelectorAll('[tabindex="0"]').forEach(x => x.tabIndex = -1); s.tabIndex = 0; s.focus({ preventScroll: true });
  s.classList.add('flash'); setTimeout(() => s.classList.remove('flash'), 1600);
  return true;
}
function route(push) {
  const h = decodeURIComponent(location.hash.slice(1));
  if (!h) return;
  if (chunks.has(h)) travel(h, push);
  else if (!goCall(h, push)) return;
}
function showMap() {
  const c = hereChunk(); if (c) hereId = c.meta.id;
  mapList(); openDialog($('#mapView')); drawMap();
  const here = order.find(x => x.meta.id === hereId);
  const h = $('.mv-list .here') || $('.mv-list button');
  if (h) h.focus({ preventScroll: true });
  $('#mapView').scrollTop = 0;
  void here;
}

// ---- sound, off unless the reader turns it on ----
let ac = null;
function whoosh(back) {
  if (!soundOn) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const len = 0.35, buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2) * 0.5;
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = back ? 900 : 1500; f.Q.value = 0.7;
    const g = ac.createGain(); g.gain.value = 0.25;
    src.connect(f).connect(g).connect(ac.destination); src.start();
  } catch (e) { /* no sound available */ }
}

// ---- toggles ----
function applyToggles() {
  document.documentElement.classList.toggle('big', bigText);
  $('#bigText').setAttribute('aria-pressed', String(bigText));
  $('#sound').setAttribute('aria-pressed', String(soundOn));
  $('#sound').textContent = soundOn ? 'Sound on' : 'Sound off';
}

// ---- test data for the large catalog check (?test=250000) ----
function fakeIndex(n) {
  const per = 200, list = [];
  for (let i = 0; i * per < n; i++) {
    const whole = 100 + Math.floor(i * 800 / Math.ceil(n / per));
    list.push({ id: 't' + i, label: 'Test shelf ' + (i + 1), room: String(Math.floor(whole / 100) * 100), range: whole + '.' + (i % 10), from: whole + '.' + (i % 10), to: whole + '.' + (i % 10) + '9', count: Math.min(per, n - i * per), file: '' });
  }
  return { version: 1, total: n, chunks: list, test: true };
}
function fakeBooks(meta) {
  const out = [], base = parseInt(meta.id.slice(1), 10);
  const cols = ['#7b2d26', '#1f3a5f', '#2f5d50', '#3b2f4a', '#b5562c', '#22262b', '#5c4a2f', '#e3c27a', '#ece3cf'];
  for (let k = 0; k < meta.count; k++) {
    const h = hash(meta.id + ':' + k), bg = cols[h % cols.length];
    out.push({ title: 'Test Book ' + (base * 200 + k + 1), author: 'Author ' + (h % 997), author_sort: 'Author' + (h % 997), callId: meta.from + String(k).padStart(3, '0'),
      cutter: 'TST', isbn13: 'T' + base + '-' + k, pages: 120 + (h % 600), year: 1950 + (h % 70), cover_id: null,
      spine_color: bg, text_color: (bg === '#e3c27a' || bg === '#ece3cf') ? '#231a12' : '#fbf3df', about: 'A made up book for the speed test.', amazon_url: '', preview: 'no' });
  }
  return out;
}

// ---- start ----
// Amazon and the free books open in this same tab, so the browser's Back button is one click home.
// Most browsers bring the page back just as it was. If one has to load it again, the same book is pulled out again.
function keepPlace() {
  if (!current) return;
  try { sessionStorage.setItem('library.return', JSON.stringify({ isbn: current.book.isbn13, shelf: current.chunkId, back: current.back })); } catch (e) { return; }
  if (current.chunkId && !location.hash) history.replaceState(history.state, '', '#' + current.chunkId);
}
async function comeBack() {
  let r = null; try { r = JSON.parse(sessionStorage.getItem('library.return') || 'null'); sessionStorage.removeItem('library.return'); } catch (e) {}
  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (!r || !nav || nav.type !== 'back_forward') return;
  await findAndOpen(r.isbn, r.shelf);
  if (r.back && current) turn();
}
addEventListener('pageshow', e => { if (e.persisted) { try { sessionStorage.removeItem('library.return'); } catch (x) {} if (current && current.node) settle(); } });
async function start() {
  applyToggles(); stackCount();
  $('#bigText').addEventListener('click', () => { bigText = !bigText; store.set('library.big', bigText); applyToggles(); repackAll(); });
  $('#sound').addEventListener('click', () => { soundOn = !soundOn; store.set('library.sound', soundOn); applyToggles(); whoosh(); });
  $('#surprise').addEventListener('click', surprise);
  $('#stackBtn').addEventListener('click', showStack);
  $('#stackClose').addEventListener('click', () => $('#stackView').close());
  $('#mapBtn').addEventListener('click', () => window.LibraryHall ? LibraryHall.map() : showMap());
  $('#hallBtn').addEventListener('click', () => { if (window.LibraryHall) LibraryHall.show(); else scrollTo({ top: 0 }); });
  $('#searchBtn').addEventListener('click', showSearch);
  $('.mv-call').addEventListener('submit', async e => { e.preventDefault(); const v = $('#callBox').value; const note = $('.mv-call-note');
    if (!findCall(v)) { note.textContent = 'Type the letters from a tag, such as FAI BUD or KIT CKG.'; return; }
    note.textContent = ''; await goCall(v); });
  for (const d of [$('#mapView'), $('#searchView')]) {
    d.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === d) d.close(); });
  }
  let st;
  $('#srBox').addEventListener('input', () => { clearTimeout(st); st = setTimeout(() => runSearch($('#srBox').value), 120); });
  $('.sr-form').addEventListener('submit', e => { e.preventDefault(); runSearch($('#srBox').value).then(() => { const f = $('.sr-results button:not([disabled])'); if (f) f.focus(); }); });
  const d = dlg();
  d.addEventListener('cancel', e => { e.preventDefault(); putBack(); });
  d.addEventListener('scroll', () => { if (current && !current.leaving) settle(); }, { passive: true });
  d.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (a) { const act = a.dataset.act; if (act === 'turn') turn(); else if (act === 'peek') peek(); else if (act === 'close') putBack(); else if (a.href && !e.ctrlKey && !e.metaKey && !e.shiftKey) keepPlace(); else if (act === 'stack' && current) toggleStack(current.book); return; }
    if (e.target === d) putBack();
  });
  let rt, lastW = innerWidth;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (current) settle(); if (innerWidth !== lastW) { lastW = innerWidth; repackAll(); } }, 150); });
  try {
    index = TEST ? fakeIndex(TEST) : await fetch(DATA + 'index.json' + VER).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  } catch (e) {
    $('#case').append(el('p', 'placeholder', 'The shelves could not be loaded. If you opened this file straight from your computer, it needs to be on a web server to work.'));
    return;
  }
  if (TEST) $('.lede').textContent = `Speed test with ${TEST.toLocaleString()} made up books.`;
  buildCases();
  if (location.hash) route(false);
  dispatchEvent(new Event('library:ready'));
  await comeBack();
  addEventListener('popstate', () => { if (!current) route(false); });
}
start();
$('[data-act="libby"]').addEventListener('click', e => { if (!myLib()) { e.preventDefault(); e.stopPropagation(); askLib(() => { location.href = $('[data-act="libby"]').href; }); } });
$('[data-act="lib"]').addEventListener('click', e => { e.stopPropagation(); askLib(); });
window.__library = { ver: VER, get index() { return index; }, get hereId() { return hereId; }, travel, goCall, runSearch, showSearch, showStack, showMap, surprise, touch: TOUCH, stackSize: () => stack.length, chunks, order, byIsbn, openBook, putBack, findAndOpen, openHere, get current() { return current; } };
})();
