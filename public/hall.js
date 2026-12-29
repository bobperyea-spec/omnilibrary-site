/* The front hall: a New shelf, a Free Books shelf, the help desk, and doors to Nonfiction (ten rooms) and Fiction (genres and A to Z). It's the home page and the map.
   Everything comes from data/index.json (rooms.tsv and sections.tsv), so new rooms and shelves appear on their own. */
(() => {
'use strict';
const root = document.documentElement, hall = document.getElementById('hall');
if (!hall || new URLSearchParams(location.search).get('test')) return;
if (!location.hash) root.classList.add('hall-open');

const $ = (s, r = hall) => r.querySelector(s);
const view = $('.hall-view'), scene = $('.hall-scene'), roomBox = $('.hall-room'), mapBox = $('.hall-map'), deskForm = $('.hall-desk');
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const NS = 'http://www.w3.org/2000/svg';
const sv = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.append(e); return e; };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const lib = () => window.__library;
let wing = '', front = null;   // wing: '' is the front hall, 'non' is the nonfiction hall with its ten rooms
let ready = false, visited = false, inRoom = null, fromBay = null, place = 'hall', cameFrom = 'hall';
const scene2 = $('.hall-scene2');
function only(box) { for (const b of [view, mapBox, roomBox]) b.hidden = b !== box; }
// The two display bookcases: new and popular books, and free ones. Each opens on its own page. Every book also keeps its place on its own shelf.
async function fillShows() {
  let d; try { const r = await fetch('data/front.json' + lib().ver); if (!r.ok) return; d = await r.json(); } catch (e) { return; }
  front = d; draw(true);
}
const CASES = { new: ['New Books', 'From 2024 and later. Pull one out to see it.'], free: ['Free Books', 'Read any of these for nothing, right now.'] }, PER = 40;
function caseBook(b) {
  const c = el('button', 'show-book'); c.type = 'button'; c.setAttribute('aria-label', `${b.title}, by ${b.author}${b.free ? '. Free to read' : ''}`);
  const cv = el('span', 'show-cover'); cv.append(OmniCover.svg(b));
  if (OmniCover.REAL && b.cover_id) { const im = new Image(); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.onload = () => { if (im.naturalWidth > 20) cv.classList.add('has'); }; im.src = `https://covers.openlibrary.org/b/id/${b.cover_id}-M.jpg?default=false`; cv.append(im); }
  if (b.free) cv.append(el('span', 'show-sticker', 'Free'));
  c.append(cv); c.addEventListener('click', () => lib().openHere(b.isbn13, b.shelf, c)); return c;
}
function drawCase(key, page = 0) {
  const all = front && front[key]; if (!all || !all.length) return;
  const [name, note] = CASES[key], n = Math.ceil(all.length / PER); page = Math.max(0, Math.min(n - 1, page)); const other = key === 'new' ? 'free' : 'new';
  const nav = el('div', 'hr-nav'), btn = (box, t, f) => { const b = el('button', '', t); b.type = 'button'; b.addEventListener('click', f); box.append(b); return b; };
  btn(nav, 'Front hall', () => { wing = ''; fromBay = 'show-' + key; showView(); }); btn(nav, 'Map', () => drawMap()); if (front[other] && front[other].length) btn(nav, CASES[other][0], () => drawCase(other));
  const h2 = el('h2', '', name); h2.tabIndex = -1;
  const box = el('section', 'bcase'); box.setAttribute('aria-label', n > 1 ? `${name}, bookcase ${page + 1} of ${n}` : name);
  const sign = el('div', 'bc-sign'); sign.append(h2, el('p', '', note)); const grid = el('div', 'bc-shelves'); all.slice(page * PER, page * PER + PER).forEach(b => grid.append(caseBook(b)));
  box.append(sign, grid, el('div', 'bc-foot'));
  const out = [nav, box];
  if (n > 1) { const pg = el('nav', 'bc-pages'); pg.setAttribute('aria-label', 'More bookcases');
    const go = d => { drawCase(key, page + d); }; const p = btn(pg, 'Previous bookcase', () => go(-1)); p.disabled = !page; pg.append(el('span', '', `Bookcase ${page + 1} of ${n}`)); const x = btn(pg, 'Next bookcase', () => go(1)); x.disabled = page === n - 1; out.push(pg); }
  roomBox.replaceChildren(...out); wing = ''; root.classList.remove('in-wing'); if (place !== 'room') cameFrom = place; fromBay = 'show-' + key; only(roomBox); place = 'room'; inRoom = 'case-' + key; hall.scrollTop = 0; h2.focus({ preventScroll: true });
}

// ---- the librarian: say what you're in the mood for ----
function page(key, name, note, ...parts) {
  const nav = el('div', 'hr-nav'), add = (t, f) => { const b = el('button', '', t); b.type = 'button'; b.addEventListener('click', f); nav.append(b); };
  add('Front hall', () => { wing = ''; fromBay = null; showView(); }); if (key !== 'ask') add('Ask the librarian', () => drawAsk()); if (key !== 'tables') add(key.startsWith('t-') ? 'All the tables' : 'Display tables', () => drawTables());
  const h2 = el('h2', '', name); h2.tabIndex = -1; const head = el('div', 'dk-head'); head.append(h2, el('p', '', note));
  roomBox.replaceChildren(nav, head, ...parts); wing = ''; root.classList.remove('in-wing'); if (place !== 'room') cameFrom = place; fromBay = null; only(roomBox); place = 'room'; inRoom = key; hall.scrollTop = 0; h2.focus({ preventScroll: true });
}
// one book with a few words beside it
function noteBook(b, words, by) {
  const r = el('article', 'nb'), t = el('div', 'nb-words'); t.append(el('h3', '', b.title), el('p', 'nb-by', b.author), el('p', by ? 'nb-note' : '', words)); if (by) t.append(el('p', 'nb-who', 'Picked by ' + by));
  r.append(caseBook(b), t); return r;
}
const moodDeck = {};   // which books she has already offered, so "Three more" is always new ones
function drawAsk(key) {
  const M = front && front.moods || [], m = M.find(x => x.key === key);
  const top = el('div', 'dk-ask'), her = new Image(); her.src = 'librarian.svg?v=30'; her.alt = 'The librarian, smiling from behind the help desk'; her.width = her.height = 190;
  const row = el('div', 'dk-moods'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Moods');
  for (const x of M) { const b = el('button', '', x.name); b.type = 'button'; b.setAttribute('aria-pressed', String(x === m)); b.addEventListener('click', () => { drawAsk(x.key); const o = $('.dk-picks'); if (o) o.scrollIntoView({ block: 'start', behavior: calm() ? 'instant' : 'smooth' }); }); row.append(b); }
  top.append(her, row); const parts = [top];
  if (m) {
    let d = moodDeck[key]; if (!d || !d.length) { d = m.books.slice(); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } }
    const three = d.slice(0, 3); moodDeck[key] = d.slice(3);
    const box = el('section', 'dk-picks'); box.append(el('h3', 'dk-say', 'Try one of these. ' + m.note)); const g = el('div', 'nb-list'); three.forEach(b => g.append(noteBook(b, b.about))); box.append(g);
    const more = el('button', 'dk-more', 'Show me three more'); more.type = 'button'; more.addEventListener('click', () => { drawAsk(key); const o = $('.dk-picks'); o.scrollIntoView({ block: 'start', behavior: 'instant' }); $('.dk-more').focus({ preventScroll: true }); }); box.append(more); parts.push(box);
  }
  const how = el('p', 'dk-how'), a = el('a', '', 'How the library works'); a.href = 'how.html'; how.append(a); parts.push(how);
  page('ask', 'What are you in the mood for?', m ? '' : "Pick one and I'll pull a few books for you.", ...parts);
}
function drawTables(key) {
  const T = front && front.tables || [], t = T.find(x => x.key === key);
  if (t) {
    if (t.staff) { const g = el('div', 'nb-list wide'); t.books.forEach(b => g.append(noteBook(b, b.note || b.about, b.by))); page('t-' + key, t.name, t.note, g); }
    else { const g = el('div', 'dt-top'), picks = t.books.filter(b => b.by && b.note), parts = [g];   // a book somebody picked keeps their words beside it
      t.books.forEach(b => { if (!picks.includes(b)) g.append(caseBook(b)); });
      if (picks.length) { const n = el('div', 'nb-list wide'); n.style.marginBottom = '22px'; picks.forEach(b => n.append(noteBook(b, b.note, b.by))); parts.unshift(n); }
      page('t-' + key, t.name, t.note, ...parts); }
    return;
  }
  const g = el('div', 'dt-list');
  for (const x of T) { const b = el('button', 'dt'); b.type = 'button'; const f = el('span', 'dt-fan'); f.setAttribute('aria-hidden', 'true');
    x.books.slice(0, 4).forEach(k => { const c = caseBook(k).firstChild; f.append(c); }); b.append(f, el('strong', '', x.name), el('span', '', x.note)); b.addEventListener('click', () => drawTables(x.key)); g.append(b); }
  page('tables', 'Display tables', 'Books somebody set out for you to find.', g);
}

const BOOKS = ['#7b2d26', '#1f3a5f', '#2f5d50', '#3b2f4a', '#b5562c', '#22262b', '#5c4a2f', '#a98425', '#2c4a6b', '#6b2f3a', '#41553b', '#e3c27a', '#ece3cf', '#c9b18a'];
function rng(seed) { let h = 2166136261; for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; }; }
// Fill a box with shelves of little spines, one path per color.
function shelvesOfBooks(g, x, y, w, h, rows, seed, full = 1, unit = 1) {
  const r = rng(seed), d = {}, sh = h / rows; for (let i = 0; i < 9; i++) r();
  sv('rect', { x, y, width: w, height: h, fill: '#1d1008' }, g);
  for (let k = 0; k < rows; k++) {
    const base = y + sh * (k + 1) - 4 * unit; let cx = x + 2 * unit;
    while (cx < x + w - 6 * unit) {
      const bw = (5 + r() * 7) * unit, bh = (sh - 5 * unit) * (.62 + r() * .3);
      if (cx + bw > x + w - 1) break;
      if (r() < full && r() > .035) { const c = BOOKS[Math.floor(r() * BOOKS.length)]; (d[c] = d[c] || []).push(`M${cx.toFixed(1)} ${base.toFixed(1)}v${(-bh).toFixed(1)}h${(bw - .7 * unit).toFixed(1)}v${bh.toFixed(1)}z`); }
      cx += bw;
    }
    sv('rect', { x, y: base, width: w, height: 4 * unit, fill: '#8f592c' }, g);
  }
  for (const c in d) sv('path', { d: d[c].join(''), fill: c }, g);
}
function wrap(str, max) { const out = []; let l = ''; for (const w of str.split(/\s+/)) { if (l && (l + ' ' + w).length > max) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; } if (l) out.push(l); return out; }
function text(g, x, y, s, cls, size, anchor = 'middle') { const t = sv('text', { x, y, class: cls, 'font-size': size, 'text-anchor': anchor }, g); t.textContent = s; return t; }

const rooms = () => (lib().index.rooms || []).filter(r => !['F', 'FA', 'WRD'].includes(r.id));   // the nonfiction rooms. Words and Stories stands at the back of Fiction
const wordRoom = () => (lib().index.rooms || []).find(r => r.id === 'WRD')
const ficRoom = () => (lib().index.rooms || []).find(r => r.id === 'F'), hasFiction = () => !!ficRoom() && shelvesIn('F').some(isOpen);
const shelvesIn = id => (lib().index.sections || []).filter(s => s.room === id);
const isOpen = s => lib().chunks.has(s.id);
function hereRoom() { if (!visited) return null; const c = lib().chunks.get(lib().hereId); return c ? (c.meta.room === 'FA' || c.meta.room === 'WRD' ? 'F' : c.meta.room) : null; }

function sky() {   // the skylight follows the reader's own clock
  const h = new Date().getHours();
  if (h >= 8 && h < 16) return ['#2f628c', '#4a7c9c', false];
  if (h >= 5 && h < 8) return ['#46527f', '#8f5d4c', false];
  if (h >= 16 && h < 20) return ['#2c3160', '#96543a', false];
  return ['#0f1c38', '#33425e', true];
}
function bay(svg, room, x, y, w, h) {
  const secs = shelvesIn(room.id), stocked = secs.filter(isOpen), open = stocked.length > 0;
  const books = stocked.reduce((n, s) => n + s.count, 0);
  const g = sv('g', { class: 'bay' + (open ? '' : ' empty'), tabindex: 0, role: 'button', 'data-room': room.id,
    'aria-label': `${room.name}, call numbers starting ${room.id}. ${open ? `${stocked.length} ${stocked.length === 1 ? 'shelf' : 'shelves'}, ${books} books` : 'Shelves being stocked'}` }, svg);
  const a = Math.min(46, h * .17), ix = x + 13, iw = w - 26, top = y + 4;
  const arch = (px, py, pw, ph, r) => `M${px} ${py + ph}V${py + r}Q${px} ${py} ${px + pw / 2} ${py}Q${px + pw} ${py} ${px + pw} ${py + r}V${py + ph}z`;
  sv('path', { d: arch(x, y, w, h, a + 8), fill: 'url(#h-wood)', class: 'bay-ring', stroke: '#2b1609', 'stroke-width': 2 }, g);
  sv('path', { d: arch(ix, top + 8, iw, h - 12, a), fill: '#150c06' }, g);
  // the name over the door, then the bookcases behind it
  let max = Math.max(12, Math.floor((iw - 34) / 9.6)), lines = wrap(room.name, max); while (lines.length > 2) lines = wrap(room.name, ++max);
  const fs = Math.min(19, (iw - 30) / (Math.max(...lines.map(l => l.length)) * .53)), ph = fs * 1.18 * lines.length + 13, py = top + a * .52;
  const by = py + ph + 7, bh = y + h - by - 2;
  shelvesOfBooks(g, ix, by, iw, bh, Math.max(3, Math.round(bh / 46)), room.id + 'b', open ? 1 : .16);
  sv('rect', { x: ix, y: by, width: iw, height: bh, fill: 'url(#h-in)' }, g);
  if (!open) sv('rect', { x: ix, y: by, width: iw, height: bh, fill: '#0d0805', opacity: .42 }, g);
  sv('path', { d: arch(ix, top + 8, iw, h - 12, a), fill: '#ffd27a', opacity: .2, class: 'bay-lit', style: 'opacity:' }, g).removeAttribute('opacity');
  g.querySelector('.bay-lit').setAttribute('fill-opacity', .2);
  sv('rect', { x: ix + 9, y: py, width: iw - 18, height: ph, rx: 3, fill: 'url(#h-brass)', stroke: '#6d5321', 'stroke-width': 1.2 }, g);
  lines.forEach((l, i) => text(g, x + w / 2, py + 6 + fs * (.86 + i * 1.18), l, 'bay-name', fs));
  // something in the room that says what it's for
  const t = lib().touch[room.touch];
  if (t) { const cy = y + h - 34; sv('ellipse', { cx: x + w / 2, cy: y + h - 5, rx: 44, ry: 7, fill: '#000', opacity: .5 }, g); sv('circle', { cx: x + w / 2, cy, r: 46, fill: 'url(#h-glow)' }, g); t(sv('g', { transform: `translate(${x + w / 2} ${cy}) scale(2)`, class: 'touch' }, g)); }
  if (!open) text(g, x + w / 2, by + bh * .4, 'Shelves being stocked', 'bay-note', Math.max(14, Math.min(17, iw / 13)));
  if (hereRoom() === room.id) { const m = sv('g', { class: 'hall-here' }, g), my = by + 20; sv('rect', { x: x + w / 2 - 62, y: my - 14, width: 124, height: 27, rx: 13 }, m); text(m, x + w / 2, my + 5, 'You are here', '', 16); }
  const go = () => enter(room.id, g);
  g.addEventListener('click', go);
  g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
}
function defs(svg) {
  const d = sv('defs', {}, svg);
  const grad = (id, stops, a = {}, type = 'linearGradient') => { const g = sv(type, Object.assign({ id }, a), d); stops.forEach(([o, c, p]) => sv('stop', { offset: o, 'stop-color': c, 'stop-opacity': p == null ? 1 : p }, g)); };
  const [s1, s2] = sky();
  grad('h-wood', [[0, '#4a2811'], [.06, '#8a5429'], [.5, '#704020'], [.94, '#8a5429'], [1, '#4a2811']]);
  grad('h-brass', [[0, '#f3dc9f'], [1, '#c49a49']], { x2: 0, y2: 1 });
  grad('h-in', [[0, '#ffcf7a', .26], [.45, '#ffcf7a', .04], [1, '#000', .5]], { x2: 0, y2: 1 });
  grad('h-wall', [[0, '#1b2d23'], [1, '#2f4a3a']], { x2: 0, y2: 1 });
  grad('h-sky', [[0, s1], [1, s2]], { x2: 0, y2: 1 });
  grad('h-floor', [[0, '#6b3f20'], [1, '#2f1a0b']], { x2: 0, y2: 1 });
  grad('h-glow', [[0, '#ffd27a', .62], [1, '#ffd27a', 0]], {}, 'radialGradient');
}
const lamp = (g, x, y) => { sv('circle', { cx: x, cy: y, r: 58, fill: 'url(#h-glow)', 'pointer-events': 'none' }, g); sv('path', { d: `M${x - 9} ${y + 7}h18l-4-19h-10zM${x} ${y + 7}v15`, fill: '#ffe7ad', stroke: '#8f7234', 'stroke-width': 2, 'pointer-events': 'none' }, g); };

function shell(vw, vh, label) {
  const H = 900, W = Math.max(1230, Math.min(2300, H * vw / vh)), svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid slice', role: 'group', 'aria-label': label });
  defs(svg);
  sv('rect', { width: W, height: H, fill: 'url(#h-wall)' }, svg);
  // ceiling and skylight
  sv('rect', { width: W, height: 118, fill: '#2b180b' }, svg);
  for (let i = 0; i <= 14; i++) sv('path', { d: `M${W * i / 14} 0L${W / 2 + (W * i / 14 - W / 2) * .93} 118`, stroke: '#4a2a13', 'stroke-width': 9 }, svg);
  const cx = W / 2, rx = Math.min(430, W * .3);
  sv('path', { d: `M${cx - rx} 118Q${cx - rx} -40 ${cx} -40Q${cx + rx} -40 ${cx + rx} 118z`, fill: 'url(#h-sky)', stroke: '#c79d4d', 'stroke-width': 7 }, svg);
  if (sky()[2]) { const r = rng('stars'); for (let i = 0; i < 42; i++) sv('circle', { cx: cx + (r() - .5) * rx * 1.75, cy: 4 + r() * 104, r: .7 + r() * 1.4, fill: '#fff4d6', opacity: .5 + r() * .5 }, svg); sv('path', { d: `M${cx + rx * .72} 38a21 21 0 1 0 19 33a25 25 0 0 1 -19 -33z`, fill: '#fdeec2' }, svg); }
  for (const k of [-.5, .5]) sv('path', { d: `M${cx + rx * k} ${-18}V118`, stroke: '#c79d4d', 'stroke-width': 3, opacity: .55 }, svg);
  sv('rect', { y: 114, width: W, height: 13, fill: 'url(#h-brass)' }, svg);
  return { svg, W, H, cx };
}
function wideFloor(svg, W, cx) {
  sv('rect', { y: 762, width: W, height: 138, fill: 'url(#h-floor)' }, svg);
  for (let i = -14; i <= 14; i++) sv('path', { d: `M${cx + i * 78} 762L${cx + i * 150} 900`, stroke: '#1f1007', 'stroke-width': 1.6, opacity: .6 }, svg);
  sv('ellipse', { cx, cy: 868, rx: W * .4, ry: 60, fill: '#6b2424' }, svg); sv('ellipse', { cx, cy: 868, rx: W * .4 - 16, ry: 50, fill: 'none', stroke: '#c79d4d', 'stroke-width': 3 }, svg);
}
// on a short window the desk stands a little higher, so its search box stays in the picture
let deskFit = 0;
function deskLift(vw, vh, W, H) { const k = Math.max(vw / W, vh / H), y0 = (vh - H * k) / 2; return Math.max(0, (y0 + 716 * k + (deskFit = root.classList.contains('big') ? 126 : 112) - (vh - 6)) / k); }
function desk(svg, W, cx, lift = 0) {
  // the desk
  const dw = Math.min(590, W * .42), tall = Math.max(118 + lift, 10 + deskFit / Math.max(hall.clientWidth / W, (hall.clientHeight - $('.hall-links').offsetHeight) / 900)), dk = sv('g', { transform: `translate(0 ${-lift})` }, svg);
  sv('rect', { x: cx - dw / 2, y: 706, width: dw, height: tall, rx: 4, fill: 'url(#h-wood)', stroke: '#2b1609', 'stroke-width': 2 }, dk); sv('rect', { x: cx - dw / 2 - 14, y: 694, width: dw + 28, height: 15, rx: 4, fill: '#a4683a', stroke: '#2b1609' }, dk);
  sv('circle', { cx: cx - dw / 2 + 40, cy: 668, r: 64, fill: 'url(#h-glow)' }, dk); sv('path', { d: `M${cx - dw / 2 + 40} 694v-26M${cx - dw / 2 + 24} 694h32`, stroke: '#c79d4d', 'stroke-width': 5 }, dk); sv('path', { d: `M${cx - dw / 2 + 8} 670q32 -26 64 0z`, fill: '#2f7a55', stroke: '#c79d4d' }, dk);
  [['#7b2d26', 58, 0], ['#1f3a5f', 50, 3], ['#e3c27a', 54, -2]].forEach(([c, w, o], i) => sv('rect', { x: cx + dw / 2 - 86 + o, y: 683 - i * 11, width: w, height: 11, rx: 1, fill: c, stroke: '#0005' }, dk));
  return dw;
}
function drawWide(vw, vh) {
  const { svg, W, H, cx } = shell(vw, vh, 'The nonfiction hall, with nine rooms on two floors');
  const list = rooms(), left = 150, right = W - 118, gap = 26, n = 5, bw = (right - left - gap * (n - 1)) / n;
  wideFloor(svg, W, cx);   // the floor and rug first, so furniture stands on them
  list.slice(0, 5).forEach((r, i) => bay(svg, r, left + i * (bw + gap), 136, bw, 280));
  const low = list.slice(5, 10), bw2 = (right - left - gap * (low.length - 1)) / low.length; low.forEach((r, i) => bay(svg, r, left + i * (bw2 + gap), 474, bw2, 292));
  // the gallery: a walkway and a brass railing in front of the upstairs rooms
  const rail = sv('g', { 'pointer-events': 'none' }, svg);
  sv('rect', { y: 414, width: W, height: 46, fill: 'url(#h-floor)' }, rail); sv('rect', { y: 412, width: W, height: 6, fill: '#b98a4b' }, rail); sv('rect', { y: 456, width: W, height: 6, fill: '#1c0f06' }, rail);
  let bars = ''; for (let x = 160; x < W; x += 21) bars += `M${x} 374V414`; sv('path', { d: bars, stroke: '#b8934a', 'stroke-width': 3 }, rail);
  sv('rect', { x: 128, y: 367, width: W, height: 8, rx: 4, fill: 'url(#h-brass)' }, rail);
  for (let i = 0; i <= 5; i++) { const lx = left - gap / 2 + i * (bw + gap); lamp(rail, lx, 236); if (i <= low.length) lamp(rail, left - gap / 2 + i * (bw2 + gap), 566); }
  // spiral stair up to the gallery
  const st = sv('g', { 'pointer-events': 'none' }, svg); sv('rect', { x: 64, y: 352, width: 9, height: 440, fill: 'url(#h-brass)' }, st);
  const pts = [], steps = []; for (let i = 0; i <= 19; i++) { const a = i * .5 + .3; steps.push([784 - i * 19.4, Math.cos(a) * 56, Math.sin(a)]); }
  for (const [y, dx, near] of steps) { sv('path', { d: `M68 ${y}l${dx} ${near * 5}v7l${-dx} ${-near * 5}z`, fill: near > 0 ? '#a4683a' : '#5f371a', stroke: '#2b1609', 'stroke-width': .8 }, st); pts.push([68 + dx, y + near * 5 - 40]); }
  sv('path', { d: steps.map(([y, dx, near]) => near > 0 ? `M${68 + dx} ${y + near * 5}v-40` : '').join(''), stroke: '#b8934a', 'stroke-width': 2 }, st);
  sv('path', { d: pts.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const p = pts[i - 1]; return `Q${p[0]} ${p[1]} ${(p[0] + x) / 2} ${(p[1] + y) / 2}`; }).join(''), fill: 'none', stroke: '#d9b465', 'stroke-width': 4, 'stroke-linecap': 'round' }, st);
  // a tall clock that keeps the reader's time
  const ck = sv('g', { 'pointer-events': 'none' }, svg), kx = W - 60, now = new Date(), hr = (now.getHours() % 12 + now.getMinutes() / 60) * Math.PI / 6, mi = now.getMinutes() * Math.PI / 30;
  sv('path', { d: `M${kx - 34} 800V560q34 -44 68 0V800z`, fill: 'url(#h-wood)', stroke: '#2b1609', 'stroke-width': 2 }, ck); sv('circle', { cx: kx, cy: 588, r: 24, fill: '#fbeec9', stroke: '#c79d4d', 'stroke-width': 4 }, ck);
  sv('path', { d: `M${kx} 588l${Math.sin(hr) * 11} ${-Math.cos(hr) * 11}M${kx} 588l${Math.sin(mi) * 18} ${-Math.cos(mi) * 18}`, stroke: '#22160b', 'stroke-width': 3, 'stroke-linecap': 'round' }, ck);
  sv('rect', { x: kx - 16, y: 634, width: 32, height: 128, rx: 3, fill: '#1a0e06' }, ck); sv('path', { d: `M${kx} 634v92`, stroke: '#c79d4d', 'stroke-width': 2 }, ck); sv('circle', { cx: kx, cy: 732, r: 11, fill: 'url(#h-brass)' }, ck);
  const dw = desk(svg, W, cx, deskLift(vw, vh, W, H));
  settle(svg, vw, vh, W, H, dw);
}
function settle(svg, vw, vh, W, H, dw) {
  scene.replaceChildren(svg); scene2.replaceChildren();
  const k = Math.max(vw / W, vh / H), y0 = (vh - H * k) / 2;   // where the picture really sits in the window
  deskForm.style.cssText = `left:50%;top:${y0 + (716 - deskLift(vw, vh, W, H)) * k}px;width:${Math.max(330, (dw - 44) * k)}px`;
}
// ---- the front hall: New and Free Books at the sides, two doors, and the help desk in the middle ----
function press(g, go) { g.addEventListener('click', go); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); }
const archPath = (px, py, pw, ph, r) => `M${px} ${py + ph}V${py + r}Q${px} ${py} ${px + pw / 2} ${py}Q${px + pw} ${py} ${px + pw} ${py + r}V${py + ph}z`;
function plate(g, x, y, w, name, note, fs) {
  const f = Math.min(fs, (w - 22) / (name.length * .52)), nf = Math.max(12, Math.min(f * .74, (w - 14) / (note.length * .47))), h = f * 1.25 + nf * 1.4 + 10;
  sv('rect', { x, y, width: w, height: h, rx: 3, fill: 'url(#h-brass)', stroke: '#6d5321', 'stroke-width': 1.2 }, g);
  text(g, x + w / 2, y + f * 1.05 + 2, name, 'bay-name', f); text(g, x + w / 2, y + f * 1.25 + nf * 1.05 + 4, note, 'bay-name', nf); return h;
}
// a bookcase with real covers facing out
function displayCase(svg, x, y, w, h, name, note, key, cols, rows) {
  const list = (front && front[key] || []); OmniCover.defs();
  const g = sv('g', { class: 'bay', tabindex: 0, role: 'button', 'data-room': 'show-' + key, 'aria-label': `${name}. ${note}` }, svg), a = Math.min(46, h * .14), ix = x + 12, iw = w - 24;
  sv('path', { d: archPath(x, y, w, h, a + 8), fill: 'url(#h-wood)', class: 'bay-ring', stroke: '#2b1609', 'stroke-width': 2 }, g);
  sv('path', { d: archPath(ix, y + 12, iw, h - 16, a), fill: '#150c06' }, g);
  const ph = plate(g, ix + 8, y + a * .5 + 8, iw - 16, name, note, 27), top = y + a * .5 + ph + 18, sh = (y + h - 4 - top) / rows, r = rng(key);
  for (let k = 0; k < rows; k++) {
    const base = top + sh * (k + 1) - 9, ch = sh - 20, cw = Math.min(ch * .67, (iw - 16) / cols - 7), gap = (iw - cw * cols) / (cols + 1);
    for (let i = 0; i < cols; i++) {
      const b = list[k * cols + i], cx = ix + gap + i * (cw + gap), hh = cw / .67;
      if (!b) { sv('rect', { x: cx, y: base - hh, width: cw, height: hh, rx: 2, fill: BOOKS[Math.floor(r() * 13)] }, g); continue; }
      sv('svg', { x: cx, y: base - hh, width: cw, height: hh, viewBox: '0 0 200 300', preserveAspectRatio: 'none' }, g).innerHTML = OmniCover.markup(b);
      if (OmniCover.REAL && b.cover_id) { const im = sv('image', { x: cx, y: base - hh, width: cw, height: hh, preserveAspectRatio: 'xMidYMid slice', href: `https://covers.openlibrary.org/b/id/${b.cover_id}-M.jpg?default=false` }, g); im.addEventListener('error', () => im.remove()); }
    }
    sv('rect', { x: ix, y: base, width: iw, height: 9, fill: '#8f592c' }, g); sv('rect', { x: ix, y: base + 9, width: iw, height: 5, fill: '#000', opacity: .35 }, g);
  }
  sv('path', { d: archPath(ix, y + 12, iw, h - 16, a), fill: '#ffd27a', 'fill-opacity': .13, class: 'bay-lit', 'pointer-events': 'none' }, g);
  press(g, () => walk(g, () => drawCase(key)));
}
// double doors standing open on a lit room full of shelves
function doorway(svg, x, y, w, h, name, note, id, go) {
  const g = sv('g', { class: 'bay', tabindex: 0, role: 'button', 'data-room': id, 'aria-label': `${name}. ${note}` }, svg), a = Math.min(70, h * .16), ix = x + 16, iw = w - 32;
  sv('path', { d: archPath(x, y, w, h, a + 8), fill: 'url(#h-wood)', class: 'bay-ring', stroke: '#2b1609', 'stroke-width': 2 }, g);
  sv('path', { d: archPath(ix, y + 16, iw, h - 16, a), fill: '#150c06' }, g);
  const ph = plate(g, ix + 8, y + a * .42 + 12, iw - 16, name, note, 32), top = y + a * .42 + ph + 20, bh = y + h - top;
  shelvesOfBooks(g, ix, top, iw, bh, Math.max(4, Math.round(bh / 52)), id + 'door', 1, 1.1);
  sv('rect', { x: ix, y: top, width: iw, height: bh, fill: 'url(#h-in)' }, g); sv('ellipse', { cx: x + w / 2, cy: y + h - 40, rx: iw * .4, ry: bh * .5, fill: 'url(#h-glow)' }, g);
  const lw = iw * .27, dip = Math.min(26, bh * .06);
  for (const m of [0, 1]) {   // each leaf is swung in, so its far edge is a little shorter
    const x0 = m ? ix + iw : ix, d = m ? -1 : 1, x1 = x0 + d * lw, q = (u, v) => { const t = top + dip * u, b = y + h - dip * .7 * u; return `${(x0 + d * lw * u).toFixed(1)} ${(t + (b - t) * v).toFixed(1)}`; };
    sv('path', { d: `M${q(0, 0)}L${q(1, 0)}L${q(1, 1)}L${q(0, 1)}z`, fill: '#7d4a24', stroke: '#2b1609', 'stroke-width': 2 }, g);
    for (const [v0, v1] of [[.05, .3], [.35, .62], [.68, .95]]) sv('path', { d: `M${q(.17, v0)}L${q(.83, v0)}L${q(.83, v1)}L${q(.17, v1)}z`, fill: '#63381a', stroke: '#a8713c', 'stroke-width': 1.6 }, g);
    const kn = q(.9, .52).split(' '); sv('circle', { cx: kn[0], cy: kn[1], r: 5, fill: '#e7c677', stroke: '#6d5321' }, g);
  }
  sv('path', { d: archPath(ix, y + 16, iw, h - 16, a), fill: '#ffd27a', 'fill-opacity': .16, class: 'bay-lit', 'pointer-events': 'none' }, g);
  press(g, () => walk(g, go));
}
const nicely = n => n.toLocaleString('en-US');
function doorNotes() { const i = lib().index, f = (i.fiction || 0) + shelvesIn('WRD').reduce((n, s) => n + s.count, 0); return [`${nicely(i.total - f)} books`, hasFiction() ? `${nicely(f)} books` : 'Opening soon']; }
const goNon = () => openWing('non'), goFic = () => { fromBay = 'fiction'; hasFiction() ? drawRoom('F') : (cameFrom = 'hall', soon()); };
function openWing(w) { wing = w; fromBay = null; hallScroll = 0; root.classList.toggle('in-wing', !!w); labels(); only(view); draw(true); hall.scrollTop = 0; $('.hall-top h1').focus({ preventScroll: true }); }
function labels() {
  $('.hall-top h1').textContent = wing ? 'Nonfiction' : 'Omni Library'; $('.hall-top p').textContent = wing ? 'Nine rooms. Pick one and walk in.' : 'Pick a door, or ask at the help desk.';
  $('.hall-desk label').textContent = 'Help desk. What are you looking for?'; $('[data-hall=front]').hidden = !wing; $('.guide').hidden = !wing; for (const k of ['new', 'free']) $(`[data-hall=${k}]`).hidden = !!wing;
}
function soon() { const h2 = el('h2', '', 'Fiction'); h2.tabIndex = -1; const nav = el('div', 'hr-nav'), b = el('button', '', 'Front hall'); b.type = 'button'; b.addEventListener('click', () => { wing = ''; showView(); }); nav.append(b); const hd = el('div', 'hr-head'), w = el('div'); w.append(h2, el('p', '', 'These shelves are being stocked. Come back soon.')); hd.append(w); roomBox.replaceChildren(nav, hd); only(roomBox); place = 'room'; inRoom = 'F'; hall.scrollTop = 0; h2.focus({ preventScroll: true }); }
function drawFrontWide(vw, vh) {
  const { svg, W, H, cx } = shell(vw, vh, 'The front hall. New books, the nonfiction door, the help desk, the fiction door and free books'), [n1, n2] = doorNotes();
  wideFloor(svg, W, cx);
  const m = Math.max(34, W * .034), sw = W * .178, dw0 = W * .185, gap = W * .022, top = 150;
  const x1 = m, x2 = x1 + sw + gap, x4 = W - m - sw, x3 = x4 - gap - dw0;
  displayCase(svg, x1, 176, sw, 590, 'New', '2024 and later', 'new', 3, 4); displayCase(svg, x4, 176, sw, 590, 'Free Books', 'Read them right now', 'free', 3, 4);
  doorway(svg, x2, top, dw0, 616, 'Nonfiction', n1, 'nonfiction', goNon); doorway(svg, x3, top, dw0, 616, 'Fiction', n2, 'fiction', goFic);
  // between the doors: a clock that keeps the reader's time, and the help desk under its sign
  const now = new Date(), hr = (now.getHours() % 12 + now.getMinutes() / 60) * Math.PI / 6, mi = now.getMinutes() * Math.PI / 30, c = sv('g', { 'pointer-events': 'none' }, svg), R = Math.min(74, (x3 - x2 - dw0) * .22);
  sv('circle', { cx, cy: 262, r: R + 26, fill: 'url(#h-glow)' }, c); sv('circle', { cx, cy: 262, r: R, fill: '#fbeec9', stroke: '#c79d4d', 'stroke-width': 9 }, c);
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; sv('path', { d: `M${cx + Math.sin(a) * R * .74} ${262 - Math.cos(a) * R * .74}L${cx + Math.sin(a) * R * .86} ${262 - Math.cos(a) * R * .86}`, stroke: '#22160b', 'stroke-width': i % 3 ? 2 : 4 }, c); }
  sv('path', { d: `M${cx} 262l${Math.sin(hr) * R * .46} ${-Math.cos(hr) * R * .46}`, stroke: '#22160b', 'stroke-width': 6, 'stroke-linecap': 'round' }, c); sv('path', { d: `M${cx} 262l${Math.sin(mi) * R * .7} ${-Math.cos(mi) * R * .7}`, stroke: '#22160b', 'stroke-width': 4, 'stroke-linecap': 'round' }, c);
  const sgw = Math.min(300, x3 - x2 - dw0 - 26); sv('path', { d: `M${cx - sgw * .36} 400V452M${cx + sgw * .36} 400V452`, stroke: '#c79d4d', 'stroke-width': 4 }, c); sv('rect', { x: cx - sgw * .45, y: 394, width: sgw * .9, height: 8, rx: 4, fill: 'url(#h-brass)' }, c);
  sv('rect', { x: cx - sgw / 2, y: 450, width: sgw, height: 74, rx: 5, fill: '#1f3d2d', stroke: '#d9b465', 'stroke-width': 4 }, c); text(c, cx, 499, 'Help Desk', 'hall-sign', Math.min(38, sgw / 5.4));
  const lp = sv('g', { 'pointer-events': 'none' }, svg); for (const x of [x1 + sw + gap / 2, x4 - gap / 2, x2 + dw0 + gap, x3 - gap]) lamp(lp, x, 300);
  const lift = deskLift(vw, vh, W, H), lw = Math.min(158, sgw * .62, 166 - lift), her = sv('g', { class: 'hall-her', tabindex: 0, role: 'button', 'aria-label': 'Ask the librarian for a book' }, svg); press(her, () => drawAsk());
  if (lw > 80) { sv('title', {}, her).textContent = 'Ask the librarian'; sv('image', { href: 'librarian.svg?v=30', x: cx - lw / 2, y: 695 - lift - lw, width: lw, height: lw }, her); } else her.remove();
  settle(svg, vw, vh, W, H, desk(svg, W, cx, lift));
}
function drawFrontTall() {
  const W = 390, [n1, n2] = doorNotes(), one = (box, h, label, f) => { const svg = sv('svg', { viewBox: `0 0 ${W} ${h}`, role: 'group', 'aria-label': label }); defs(svg); f(svg); sv('rect', { y: h - 22, width: W, height: 22, fill: 'url(#h-floor)', 'pointer-events': 'none' }, svg); sv('rect', { y: h - 22, width: W, height: 4, fill: '#b98a4b', 'pointer-events': 'none' }, svg); box.replaceChildren(svg); };
  one(scene, 338, 'Doors to nonfiction and fiction', g => { doorway(g, 9, 10, 180, 308, 'Nonfiction', n1, 'nonfiction', goNon); doorway(g, 201, 10, 180, 308, 'Fiction', n2, 'fiction', goFic); });
  one(scene2, 358, 'New books and free books', g => { displayCase(g, 9, 10, 180, 328, 'New', '2024 and later', 'new', 2, 2); displayCase(g, 201, 10, 180, 328, 'Free Books', 'Read them right now', 'free', 2, 2); });
  const [a, b] = sky(); view.style.setProperty('--sky1', a); view.style.setProperty('--sky2', b);
}
function drawTall() {
  const list = rooms(), W = 390, rowH = 262, n = Math.ceil(list.length / 2), H = n * rowH + 26;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'The library, with nine rooms on five floors' });
  defs(svg); sv('rect', { width: W, height: H, fill: 'url(#h-wall)' }, svg);
  list.forEach((r, i) => { const row = Math.floor(i / 2); const solo = i === list.length - 1 && !(i % 2); bay(svg, r, solo ? 60 : i % 2 ? 201 : 9, 16 + row * rowH, solo ? 270 : 180, 222); });
  for (let k = 0; k < n; k++) { const y = 238 + k * rowH; sv('rect', { y, width: W, height: 22, fill: 'url(#h-floor)', 'pointer-events': 'none' }, svg); sv('rect', { y, width: W, height: 4, fill: '#b98a4b', 'pointer-events': 'none' }, svg); if (k * 2 + 1 < list.length) lamp(svg, 195, 92 + k * rowH); }
  scene.replaceChildren(svg); scene2.replaceChildren();
  const [a, b] = sky(); view.style.setProperty('--sky1', a); view.style.setProperty('--sky2', b);
}
let last = '';
function draw(force) {
  if (!ready || !root.classList.contains('hall-open')) return;
  const w = hall.clientWidth, h = hall.clientHeight, wide = w >= 1000 && w / h > 1.2 && h >= 560 && !(root.classList.contains('big') && h < 640);
  view.classList.toggle('wide', wide); view.classList.toggle('tall', !wide); view.classList.toggle('front', !wing); view.classList.toggle('wing', !!wing);
  const foot = wide ? $('.hall-links').offsetHeight : 0, room = h - foot;   // the buttons have a strip of their own, so the picture stops above them
  const key = [w, h, wide, wing, foot].join(); if (!force && key === last) return; last = key;
  view.style.setProperty('--foot', foot + 'px'); deskForm.style.cssText = '';
  if (wing) wide ? drawWide(w, room) : drawTall(); else wide ? drawFrontWide(w, room) : drawFrontTall();
}

// ---- going into a room ----
function caseButton(s, open) {
  const b = el(open ? 'button' : 'div', 'hr-case' + (open ? '' : ' empty')); if (open) { b.type = 'button'; b.dataset.id = s.id; }
  const pic = sv('svg', { viewBox: '0 0 196 180', 'aria-hidden': 'true' }); shelvesOfBooks(pic, 0, 0, 196, 180, 4, s.id + s.label, open ? Math.min(1, .5 + s.count / 80) : .12, 1.15);
  const num = el('span', 'hr-num'); num.append(el('b', '', s.range || s.id), open ? `${s.count} ${s.count === 1 ? 'book' : 'books'}` : 'Being stocked');
  b.append(el('span', 'hr-sign', s.label), pic, num);
  if (open) { if (visited && s.id === lib().hereId) { b.classList.add('here'); num.append(el('br'), 'You are here'); } b.addEventListener('click', () => lib().travel(s.id)); }
  return b;
}
function drawRoom(id) {
  const list = rooms(), i = list.findIndex(r => r.id === id), r = id === 'F' ? ficRoom() : list[i], secs = shelvesIn(id);
  if (id !== 'F' && place !== 'map') wing = 'non';
  const nav = el('div', 'hr-nav'), add = (t, f) => { const b = el('button', '', t); b.type = 'button'; b.addEventListener('click', f); nav.append(b); };
  add('Front hall', () => { wing = ''; fromBay = null; hallScroll = 0; showView(); }); if (id === 'F') add('Map', () => drawMap()); else { add('All nonfiction rooms', () => { wing = 'non'; showView(); }); add('Map', () => drawMap()); }
  if (id !== 'F') { const next = list[(i + 1) % list.length]; add('Next room: ' + next.name, () => { drawRoom(next.id); }); }
  const head = el('div', 'hr-head'), pic = sv('svg', { viewBox: '-24 -24 48 48', 'aria-hidden': 'true' }); if (lib().touch[r.touch]) lib().touch[r.touch](sv('g', { class: 'touch' }, pic));
  const words = el('div'), h2 = el('h2', '', r.name); h2.tabIndex = -1; words.append(h2, el('p', '', r.description || '')); head.append(pic, words);
  const out = [nav, head];
  if (!secs.some(isOpen)) {
    const near = list.map((x, k) => [Math.abs(k - i), x]).filter(([, x]) => shelvesIn(x.id).some(isOpen)).sort((a, b) => a[0] - b[0])[0];
    out.push(el('p', 'hr-empty', 'These shelves are being stocked. Come back soon.'));
    if (near) { const p = el('p', 'hr-empty'), b = el('button', 'btn', 'Go to ' + near[1].name); b.type = 'button'; b.addEventListener('click', () => drawRoom(near[1].id)); p.append(b); out.push(p); }
  }
  if (id === 'F') {   // pick a letter, or a genre
    const az = el('section', 'hr-az'); az.append(el('h3', '', 'By author, A to Z')); const row = el('div', 'az-row');
    for (const L of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') { const s = shelvesIn('FA').find(x => x.az === L), b = el('button', '', L); b.type = 'button'; if (s) { b.setAttribute('aria-label', `Authors starting with ${L}, ${s.count} ${s.count === 1 ? 'book' : 'books'}`); if (visited && s.id === lib().hereId) b.classList.add('here'); b.addEventListener('click', () => lib().travel(s.id)); } else { b.disabled = true; b.setAttribute('aria-label', `${L}, no authors yet`); } row.append(b); }
    az.append(row); out.push(az, el('h3', 'hr-by', 'By genre'));
  }
  if (id === 'F') secs.sort((a, b) => isOpen(b) - isOpen(a));   // stocked shelves first
  if (id === 'F') { const gen = new Set(['LIT', 'WOM', 'SHO', 'CLA', 'GRT']);   // genres first, general fiction after
    for (const [t, want] of [['', false], ['General fiction', true]]) { const g = el('section', 'hr-group'), c = el('div', 'hr-cases'); if (t) g.append(el('h3', 'hr-by', t)); secs.filter(s => gen.has(s.code) === want).forEach(s => c.append(caseButton(s, isOpen(s)))); g.append(c); out.push(g); } }
  const nooks = id === 'F' ? [] : [...new Set(secs.map(s => s.nook || ''))].sort((a, b) => secs.filter(s => (s.nook || '') === b).length - secs.filter(s => (s.nook || '') === a).length);   // biggest group first
  for (const nk of nooks) { const g = el('section', 'hr-group' + (nk ? ' nook' : '')); if (nk) g.append(el('h3', '', nk)); const c = el('div', 'hr-cases'); secs.filter(s => (s.nook || '') === nk).forEach(s => c.append(caseButton(s, isOpen(s)))); g.append(c); out.push(g); }
  if (id === 'F' && wordRoom()) { const g = el('section', 'hr-group'), h = el('h3', 'hr-by words-end', wordRoom().name), c = el('div', 'hr-cases'); shelvesIn('WRD').forEach(s => c.append(caseButton(s, isOpen(s)))); g.append(h, c); out.push(g); }   // at the back of Fiction
  for (const s of secs.filter(s => s.door && lib().chunks.has(s.door))) { const p = el('p', 'hr-empty'), b = el('button', 'btn', s.door_sign || 'To the next room'); b.type = 'button'; b.addEventListener('click', () => lib().travel(s.door)); p.append(b); out.push(p); }
  roomBox.replaceChildren(...out); if (place !== 'room') cameFrom = place; if (id === 'F') wing = ''; only(roomBox); place = 'room'; inRoom = id; hall.scrollTop = 0; h2.focus({ preventScroll: true });
}
// ---- the map: a floor plan from above, with walls, doors and a hall down the middle ----
// Each room is [x, y, width, height, door x, door y, door runs 'h' or 'v'].
const PLAN = {
  wide: { W: 1000, H: 700, fic: [0, 600, 440, 100, 440, 650, 'v'], front: [440, 560, 'h'], desk: [500, 300], rooms: [
    [0, 0, 280, 200, 240, 200, 'h'], [280, 0, 250, 200, 405, 200, 'h'], [530, 0, 190, 200, 625, 200, 'h'], [720, 0, 280, 200, 760, 200, 'h'], [0, 200, 200, 200, 200, 300, 'v'],
    [800, 200, 200, 200, 800, 300, 'v'], [0, 400, 280, 200, 240, 400, 'h'], [280, 400, 160, 200, 360, 600, 'h'], [560, 400, 160, 200, 640, 400, 'h'], [720, 400, 280, 200, 760, 400, 'h']] },
  tall: { W: 400, H: 830, fic: [0, 700, 165, 130, 165, 765, 'v'], front: [165, 235, 'h'], desk: [200, 350], rooms: [
    [0, 0, 165, 150, 165, 75, 'v'], [235, 0, 165, 170, 235, 85, 'v'], [0, 150, 165, 125, 165, 212, 'v'], [235, 170, 165, 140, 235, 240, 'v'], [0, 275, 165, 125, 165, 337, 'v'],
    [235, 310, 165, 130, 235, 375, 'v'], [0, 400, 165, 160, 165, 480, 'v'], [235, 440, 165, 120, 235, 500, 'v'], [0, 560, 165, 140, 165, 630, 'v'], [235, 560, 165, 140, 235, 630, 'v']] }
};
function drawMap() {
  if (!ready) return;
  only(mapBox); place = 'map'; inRoom = null;
  const wide = hall.clientWidth >= 760, P = PLAN[wide ? 'wide' : 'tall'], here = visited && (lib().chunks.get(lib().hereId) || { meta: {} }).meta.room === 'WRD' ? 'WRD' : hereRoom(), big = root.classList.contains('big');
  const head = el('div', 'hm-head'), h2 = el('h2', '', 'Map of the library'); h2.tabIndex = -1;
  const nav = el('div', 'hm-nav'), add = (t, f) => { const b = el('button', '', t); b.type = 'button'; b.addEventListener('click', f); nav.append(b); };
  add('Front hall', () => { hallScroll = 0; wing = ''; fromBay = null; showView(); }); if (visited) add('Back to the shelves', () => lib().travel(lib().hereId)); add('List of every shelf', () => lib().showMap());
  head.append(h2, el('p', '', 'Pick a room to go in.'), nav);
  const svg = sv('svg', { viewBox: `-10 -10 ${P.W + 20} ${P.H + 34}`, role: 'group', 'aria-label': 'Floor plan with nine nonfiction rooms and the fiction wing around a hall', class: wide ? 'plan-wide' : 'plan-tall' });
  sv('rect', { x: 0, y: 0, width: P.W, height: P.H, class: 'pl-hall' }, svg);
  const doors = [];
  { const x0 = P.fic[2] + P.front[1] - P.front[0], y0 = P.fic[1], w = P.W - x0, hh = P.fic[3];   // the two display bookcases by the front door
    [['new', 'New books'], ['free', 'Free books']].forEach(([k, t], i) => { const bx = wide ? [x0 + i * w / 2, y0, w / 2, hh] : [x0, y0 + i * hh / 2, w, hh / 2];
      const g = sv('g', { class: 'pl-room pl-show', tabindex: 0, role: 'button', 'data-room': 'map-' + k, 'aria-label': t }, svg); sv('rect', { x: bx[0], y: bx[1], width: bx[2], height: bx[3], class: 'pl-floor' }, g);
      text(g, bx[0] + bx[2] / 2, bx[1] + bx[3] / 2 + 7, t, 'pl-name', wide ? 22 : 16.5); const go = () => drawCase(k); g.addEventListener('click', go); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); }); }
  if (!hasFiction()) text(svg, P.fic[0] + P.fic[2] / 2, P.fic[1] + P.fic[3] / 2 + 6, wide ? 'Fiction, opening soon' : 'Fiction soon', 'pl-count', wide ? 20 : 16);
  [...rooms().slice(0, wide ? 7 : 8), wordRoom(), ...rooms().slice(wide ? 7 : 8), ...(hasFiction() ? [ficRoom()] : [])].forEach((r, i) => {
    const [x, y, w, h, dx, dy, dir] = P.rooms[i] || P.fic, secs = shelvesIn(r.id), n = secs.filter(isOpen).length, open = n > 0;
    const g = sv('g', { class: 'pl-room' + (open ? '' : ' empty') + (here === r.id ? ' here' : ''), tabindex: 0, role: 'button', 'data-room': r.id, 'aria-label': `${r.name}. ${open ? `${n} ${n === 1 ? 'shelf' : 'shelves'}` : 'No books yet'}${here === r.id ? '. You are here' : ''}` }, svg);
    sv('rect', { x, y, width: w, height: h, class: 'pl-floor' }, g);
    // the name, the count, then the bookcases seen from above
    const fs = wide ? 22 : (big ? 18 : 16.5); let max = Math.floor((w - 22) / (fs * .52)), lines = wrap(r.name, max);
    if (r.id !== 'F') text(g, x + 12, y + 20, r.id, 'pl-num', 13, 'start');
    lines.forEach((l, k) => text(g, x + 12, y + 20 + fs * 1.15 * (k + 1), l, 'pl-name', fs, 'start'));
    const ty = y + 20 + fs * 1.15 * lines.length, m = here === r.id; text(g, x + 12, ty + 18, m ? 'You are here' : open ? `${n} ${n === 1 ? 'shelf' : 'shelves'}` : 'No books yet', m ? 'pl-here' : 'pl-count', wide ? 17 : 14, 'start');
    const top = ty + (wide ? 36 : 30), room = y + h - 12 - top, len = Math.min(54, (w - 24) / 4 - 7), per = Math.max(1, Math.floor((w - 24 + 7) / (len + 7))), rows = Math.max(1, Math.floor((room + 7) / 17));
    const total = open ? Math.min(per * rows, n) : Math.min(per * rows, 4);
    if (room >= 9) for (let k = 0; k < total; k++) { const bx = x + 12 + (k % per) * (len + 7), by = top + Math.floor(k / per) * 17; sv('rect', { x: bx, y: by, width: len, height: 10, class: 'pl-case' }, g); sv('path', { d: `M${bx} ${by + 5}h${len}`, class: 'pl-line' }, g); }
    const go = () => { if (r.id === 'WRD') { fromBay = 'F'; drawRoom('F'); const w = $('.words-end'); if (w) w.scrollIntoView({ block: 'start' }); return; } fromBay = r.id; drawRoom(r.id); };
    g.addEventListener('click', go); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    doors.push([dx, dy, dir]);
  });
  // doors are gaps in the wall with a leaf swung open
  const D = 17, dg = sv('g', { 'pointer-events': 'none' }, svg);
  for (const [x, y, d] of doors) { if (d === 'h') { sv('path', { d: `M${x - D} ${y}h${D * 2}`, class: 'pl-gap' }, dg); const s = y <= P.desk[1] ? 1 : -1; sv('path', { d: `M${x - D} ${y}v${s * D * 2}A${D * 2} ${D * 2} 0 0 ${s < 0 ? 1 : 0} ${x + D} ${y}`, class: 'pl-leaf' }, dg); }   // leaves swing into the hall, clear of the names
    else { sv('path', { d: `M${x} ${y - D}v${D * 2}`, class: 'pl-gap' }, dg); } }
  sv('rect', { x: 0, y: 0, width: P.W, height: P.H, class: 'pl-outer' }, dg);
  const [f1, f2] = P.front; sv('path', { d: `M${f1 + 12} ${P.H}H${f2 - 12}`, class: 'pl-gap out' }, dg); text(dg, (f1 + f2) / 2, P.H + 19, 'Front door', 'pl-count', 14);
  const [cx, cy] = P.desk, dk = sv('g', { class: 'pl-desk', tabindex: 0, role: 'button', 'aria-label': 'Help desk' }, svg);
  if (wide) { sv('ellipse', { cx, cy, rx: 92, ry: 34 }, dk); text(dk, cx, cy + 6, 'Help desk', '', 18); } else { sv('ellipse', { cx, cy, rx: 31, ry: 62 }, dk); const t = text(dk, 0, 5, 'Help desk', '', 16); t.setAttribute('transform', `translate(${cx} ${cy}) rotate(-90)`); }
  const ask = () => lib().showSearch(); dk.addEventListener('click', ask); dk.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ask(); } });
  const sheet = el('div', 'hm-sheet'); sheet.append(svg);
  mapBox.replaceChildren(head, sheet); hall.scrollTop = 0; h2.focus({ preventScroll: true });
}
function map() { if (!ready) return; show(); cameFrom = 'map'; drawMap(); }
let moving = false, hallScroll = 0;
async function enter(id, g) { fromBay = id; await walk(g, () => drawRoom(id)); }
async function walk(g, go) {
  if (moving) return; hallScroll = hall.scrollTop;
  if (!calm()) {   // walk toward the doorway
    moving = true; const b = g.getBoundingClientRect(), v = view.getBoundingClientRect();
    view.style.transformOrigin = `${b.left + b.width / 2 - v.left}px ${b.top + b.height * .6 - v.top}px`; view.classList.add('zooming'); view.style.transform = 'scale(2.6)';
    await new Promise(r => setTimeout(r, 430)); view.classList.remove('zooming'); view.style.transform = ''; moving = false;
  }
  if (root.classList.contains('hall-open')) go();
}
function leaveRoom() { if (cameFrom === 'map') drawMap(); else showView(); }
function showView() {
  roomBox.replaceChildren(); root.classList.toggle('in-wing', !!wing); labels(); only(view); place = 'hall'; inRoom = null; draw(); hall.scrollTop = hallScroll;
  const b = fromBay && view.querySelector(`[data-room="${fromBay}"]`); if (b) b.focus({ preventScroll: true });
}
function others(off) { for (const e of document.body.children) if (e !== hall && e.id !== 'gate' && e.tagName !== 'SCRIPT' && e.tagName !== 'DIALOG') e.inert = off; }
function show(push = true) {
  if (!ready) return;
  if (push && location.hash) history.pushState({ hall: 1 }, '', location.pathname + location.search);
  wing = ''; fromBay = null; root.classList.add('hall-open'); root.classList.remove('in-wing'); others(true); labels(); only(view); place = 'hall'; inRoom = null;
  $('[data-hall=shelves]').hidden = !visited; draw(true); hall.scrollTop = 0; $('.hall-top h1').focus({ preventScroll: true });
}
function hide() { visited = true; if (!root.classList.contains('hall-open')) return; root.classList.remove('hall-open'); others(false); }

deskForm.addEventListener('submit', e => { e.preventDefault(); const q = $('#hallBox').value.trim(); lib().showSearch(); const box = document.getElementById('srBox'); box.value = q; lib().runSearch(q); });
hall.addEventListener('click', e => { const b = e.target.closest('[data-hall]'); if (!b || !ready) return; const k = b.dataset.hall; if (k === 'new' || k === 'free') { hallScroll = hall.scrollTop; drawCase(k); return; }
  if (k === 'ask' || k === 'tables') { hallScroll = hall.scrollTop; k === 'ask' ? drawAsk() : drawTables(); return; }
  if (k === 'front') { openWing(''); return; }
  if (k === 'map') drawMap(); else if (k === 'list') lib().showMap(); else if (k === 'stack') lib().showStack(); else if (k === 'surprise') lib().surprise(); else if (k === 'shelves') lib().travel(lib().hereId); });
hall.addEventListener('keydown', e => { if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return; if (inRoom) leaveRoom(); else if (wing && place === 'hall') openWing(''); });
addEventListener('library:leave', hide);
addEventListener('library:ready', () => { ready = true; fillShows(); if (!location.hash) show(false); else visited = true; });
addEventListener('popstate', () => { if (!location.hash) show(false); });
let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (place === 'map') drawMap(); else if (place === 'hall') draw(); }, 120); });
window.LibraryHall = { show, map };
})();
