/* Omni Library's own book covers: clothbound books with a stamped border, a small picture for the kind of book, the title and the author.
   Every book gets its cover from its own number, so it looks the same each visit. No publisher's art is used anywhere. */
(() => {
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const lum = c => { const v = [1, 3, 5].map(i => { const x = parseInt(c.slice(i, i + 2), 16) / 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
// small stamped pictures, each drawn in a box from -50 to 50. s = line, f = filled
const P = {
  quill: ['s', 'M-30 42C-14 8 4 -22 34 -44C36 -14 20 14 -12 22M-30 42L18 -26M-2 2l20 -2M-10 13l20 -3'],
  cup: ['s', 'M-30 -8h50v16a24 22 0 0 1 -50 0zM20 -4h8a11 11 0 0 1 0 22h-10M-38 38h66M-16 -20q-7 -8 0 -15t0 -13M4 -20q-7 -8 0 -15t0 -13'],
  glass: ['s', 'M-36 -10a26 26 0 1 0 52 0a26 26 0 1 0 -52 0M9 9L38 40M-24 -16a16 16 0 0 1 12 -10'],
  key: ['s', 'M-14 -26a15 15 0 1 0 30 0a15 15 0 1 0 -30 0M1 -11V44M1 28h16M1 40h12M-4 -26a5 5 0 1 0 10 0a5 5 0 1 0 -10 0'],
  house: ['s', 'M-34 42V-4L-10 -24L-10 -44L2 -34L12 -26L34 -4V42zM-8 42V20h16V42M-24 4h10v12h-10zM14 4h10v12h-10zM26 -40a9 9 0 1 0 10 12a11 11 0 0 1 -10 -12'],
  heart: ['s', 'M0 38C-52 4 -38 -36 -14 -34C-4 -33 0 -24 0 -18C0 -24 4 -33 14 -34C38 -36 52 4 0 38zM0 24C-32 2 -26 -20 -14 -21M-44 44Q0 30 44 44'],
  rocket: ['s', 'M0 -48C16 -30 18 -4 12 18H-12C-18 -4 -16 -30 0 -48zM-7 -14a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M-13 4L-28 26L-11 20M13 4L28 26L11 20M-5 24L0 46L5 24M-38 -30v10M-43 -25h10M36 -36v8M32 -32h8'],
  castle: ['s', 'M-38 42V-8h8v-8h8v8h8V-26h-4L0 -48L18 -26h-4V-8h8v-8h8v8h8V42zM-9 42V22a9 9 0 0 1 18 0V42M0 -22v12M-28 8v10M28 8v10'],
  ship: ['s', 'M-42 18H42L30 38H-30zM-2 18V-46M-6 -38Q-34 -16 -30 10H-6zM4 -40Q34 -20 30 10H4zM-48 46q8 -7 16 0t16 0t16 0t16 0t16 0t16 0'],
  star: ['s', 'M0 -46L13 -15L46 -12L21 10L29 42L0 25L-29 42L-21 10L-46 -12L-13 -15zM0 -20L6 -5L21 -4'],
  mask: ['s', 'M-36 -34Q0 -20 36 -34Q40 34 0 44Q-40 34 -36 -34zM-22 -10q8 -9 16 0M6 -10q8 -9 16 0M-20 12Q0 36 20 12Q0 22 -20 12z'],
  shoe: ['s', 'M-24 40C-48 0 -40 -42 0 -42C40 -42 48 0 24 40H12C28 4 26 -26 0 -26C-26 -26 -28 4 -12 40zM-32 -4h1M-26 -26h1M0 -34h1M25 -26h1M31 -4h1'],
  leaves: ['s', 'M0 46V-20M0 26C-26 26 -34 10 -34 -4C-14 -4 0 8 0 26zM0 12C26 12 34 -4 34 -18C14 -18 0 -6 0 12zM0 -14C-14 -24 -12 -38 0 -48C12 -38 14 -24 0 -14z'],
  sun: ['s', 'M-46 22H46M-24 22a24 24 0 0 1 48 0M0 -14V-42M-22 -4L-40 -24M22 -4L40 -24M-34 34H34M-20 45H20M-11 -12L-20 -36M11 -12L20 -36'],
  kite: ['s', 'M4 -48L32 -18L0 22L-24 -20zM4 -48L0 22M-24 -20L32 -18M0 22Q-14 30 -4 38T-16 48M-10 30l-9 -5l2 11zM-6 41l9 -2l-3 9z'],
  laurel: ['s', 'M-6 42C-40 30 -44 -8 -26 -38M6 42C40 30 44 -8 26 -38M-35 10q-14 -3 -13 -16q12 2 13 16M-36 -12q-10 -8 -5 -19q9 6 5 19M-24 28q-15 4 -20 -8q13 -4 20 8M35 10q14 -3 13 -16q-12 2 -13 16M36 -12q10 -8 5 -19q-9 6 -5 19M24 28q15 4 20 -8q-13 -4 -20 8M-10 -4L0 -22L10 -4L0 14z'],
  compass: ['s', 'M-40 0a40 40 0 1 0 80 0a40 40 0 1 0 -80 0M0 -34L8 -8L34 0L8 8L0 34L-8 8L-34 0L-8 -8zM-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0'],
  candle: ['s', 'M-10 42V-6H10V42M-26 42H26M0 -6V-14M0 -14C-12 -24 -6 -34 0 -46C6 -34 12 -24 0 -14zM-10 6q5 8 8 0M-34 -26l-8 -5M34 -26l8 -5M-34 -8h-10M34 -8h10'],
  window: ['s', 'M-28 44V-10Q-28 -36 0 -48Q28 -36 28 -10V44zM0 -48V44M-28 16H28M-28 -12H28M-14 -2a14 14 0 1 0 28 0a14 14 0 1 0 -28 0'],
  columns: ['s', 'M-42 -20L0 -44L42 -20zM-38 40H38M-44 47H44M-30 -20V40M-20 -20V40M-5 -20V40M5 -20V40M20 -20V40M30 -20V40'],
  words: ['s', 'M-42 -36H26V6H-14L-28 20V6H-42zM-10 18H42V42H32V52L20 42H-10V18M-30 -22H14M-30 -10H2'],
  planet: ['s', 'M-24 0a24 24 0 1 0 48 0a24 24 0 1 0 -48 0M-23 8C-48 22 -50 32 -36 28C-16 24 20 6 38 -12C52 -26 44 -32 23 -16M30 28v10M25 33h10M-34 -34v8M-38 -30h8'],
  herb: ['s', 'M0 46C0 20 0 0 0 -44M0 30q-20 0 -26 -16q20 -2 26 16M0 30q20 0 26 -16q-20 -2 -26 16M0 8q-18 0 -23 -14q18 -2 23 14M0 8q18 0 23 -14q-18 -2 -23 14M0 -14q-14 -1 -17 -13q14 -1 17 13M0 -14q14 -1 17 -13q-14 -1 -17 13'],
  pot: ['s', 'M-34 -4H34V22a16 16 0 0 1 -16 16H-18a16 16 0 0 1 -16 -16zM-40 -4H40M-34 6h-9M34 6h9M-6 -12h12M-14 -22q-6 -8 0 -14t0 -12M12 -22q-6 -8 0 -14t0 -12'],
  note: ['s', 'M-16 30V-34L30 -44V20M-16 -18L30 -28M-38 32a11 8 0 1 0 22 -2a11 8 0 1 0 -22 2M8 22a11 8 0 1 0 22 -2a11 8 0 1 0 -22 2'],
  globe: ['s', 'M-34 -8a34 34 0 1 0 68 0a34 34 0 1 0 -68 0M0 -42V26M-34 -8H34M0 -42C-24 -24 -24 8 0 26M0 -42C24 -24 24 8 0 26M0 26V42M-20 44H20'],
  cross: ['s', 'M-7 -46H7V-20H30V-6H7V46H-7V-6H-30V-20H-7z'],
  om: ['s', 'M-36 -20C-30 -34 -6 -34 -6 -16C-6 -4 -18 0 -24 0C-10 -2 0 6 0 20C0 40 -26 44 -40 26M-4 4C8 -4 14 14 24 14C34 14 38 4 32 -4C28 -9 22 -6 21 -2M2 -36Q16 -20 32 -36M17 -46a2.6 2.6 0 1 0 .1 0'],
  wheel: ['s', 'M-40 0a40 40 0 1 0 80 0a40 40 0 1 0 -80 0M-31 0a31 31 0 1 0 62 0a31 31 0 1 0 -62 0M-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M9 0H31M-9 0H-31M0 9V31M0 -9V-31M6.4 6.4L22 22M-6.4 6.4L-22 22M6.4 -6.4L22 -22M-6.4 -6.4L-22 -22'],
  david: ['s', 'M0 -44L38 22H-38zM0 44L-38 -22H38z'],
  crescent: ['s', 'M14 -36A38 38 0 1 0 14 36A30 30 0 1 1 14 -36zM24 -14L28 -4L38 -4L30 3L33 13L24 7L15 13L18 3L10 -4L20 -4z'],
  taiji: ['s', 'M-40 0a40 40 0 1 0 80 0a40 40 0 1 0 -80 0M0 -40a20 20 0 0 1 0 40a20 20 0 0 0 0 40M-5 -20a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M-5 20a5 5 0 1 0 10 0a5 5 0 1 0 -10 0'],
  ankh: ['s', 'M-6 46V4H-28V-8H-6C-24 -24 -18 -46 0 -46C18 -46 24 -24 6 -8H28V4H6V46zM0 -12C-10 -22 -9 -36 0 -36C9 -36 10 -22 0 -12z'],
  pentacle: ['s', 'M-42 0a42 42 0 1 0 84 0a42 42 0 1 0 -84 0M0 -42L24.7 34L-40 -13H40L-24.7 34z'],
  torii: ['s', 'M-46 -36Q0 -24 46 -36L43 -26Q0 -15 -43 -26zM-34 -4H34V4H-34zM-28 -20L-31 46M-20 -19L-22 46M28 -20L31 46M20 -19L22 46M0 -19V-4'],
  tablets: ['s', 'M-36 44V-20a17 17 0 0 1 34 0V44zM2 44V-20a17 17 0 0 1 34 0V44zM-28 -12h18M-28 0h18M-28 12h18M-28 24h18M10 -12h18M10 0h18M10 12h18M10 24h18'],
  tree: ['s', 'M-4 20C-4 34 -10 42 -22 46M4 20C4 34 10 42 22 46M-4 20V-4M4 20V-4M0 34V46M-4 -4C-30 2 -44 -14 -34 -26C-34 -42 -14 -48 0 -42C14 -48 34 -42 34 -26C44 -14 30 2 4 -4M0 -8V-28M0 -16L-16 -26M0 -20L16 -30'],
  lotus: ['s', 'M0 24C-16 6 -14 -22 0 -40C14 -22 16 6 0 24zM-9 14C-30 8 -36 -12 -30 -28C-20 -26 -13 -18 -11 -8M9 14C30 8 36 -12 30 -28C20 -26 13 -18 11 -8M-14 18C-34 20 -46 8 -48 -6C-42 -8 -38 -7 -34 -5M14 18C34 20 46 8 48 -6C42 -8 38 -7 34 -5M-34 34q17 -8 34 0t34 0'],
  bubble: ['s', 'M-44 -36H44V18H4L-14 42L-12 18H-44zM-24 -10h1M0 -10h1M24 -10h1']
};
const FIC = { 2001: 'quill', 2002: 'cup', 2003: 'glass', 2004: 'key', 2005: 'house', 2006: 'heart', 2007: 'rocket', 2008: 'castle', 2009: 'ship', 2010: 'star', 2011: 'mask', 2012: 'shoe', 2013: 'leaves', 2014: 'sun', 2015: 'laurel', 2016: 'kite', 2017: 'laurel' };
const kind = b => (P[b.sym] ? b.sym : '') || FIC[String(b.callId || b.shelf || '')] || 'laurel';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const FACES = ['Georgia,serif', '"Palatino Linotype",Palatino,Georgia,serif', '"Book Antiqua",Palatino,Georgia,serif', 'Garamond,"EB Garamond",Georgia,serif'];
const ctx = document.createElement('canvas').getContext('2d');
function lay(text, face, bold, w, h, max, min, most) {   // the biggest lettering that fits the space
  for (let s = max; ; s -= 1) {
    ctx.font = `${bold ? 'bold ' : ''}${s}px ${face}`; const out = []; let l = '', wide = false;
    for (const x of String(text).split(/\s+/)) { if (ctx.measureText(x).width > w) wide = true; const t = l ? l + ' ' + x : x; if (l && ctx.measureText(t).width > w) { out.push(l); l = x; } else l = t; }
    if (l) out.push(l);
    if ((!wide && out.length <= most && out.length * s * 1.16 <= h) || s <= min) {
      if (out.length > most) { out.length = most; out[most - 1] = out[most - 1].replace(/\W*$/, '') + '...'; }
      return { s, out, h: out.length * s * 1.16 };
    }
  }
}
const lines = (L, y, face, ink, bold) => L.out.map((t, i) => `<text x="100" y="${(y + L.s * .86 + i * L.s * 1.16).toFixed(1)}" text-anchor="middle" font-family='${face}' font-size="${L.s}"${bold ? ' font-weight="bold"' : ''} fill="${ink}">${esc(t)}</text>`).join('');
// borders
const corner = 'M18 44V18H44M24 50V24H50M18 30Q30 30 30 18';
const four = d => [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, y]) => `<path transform="translate(${x < 0 ? 200 : 0} ${y < 0 ? 300 : 0}) scale(${x} ${y})" d="${d}"/>`).join('');
const leafRow = (() => { let d = ''; for (let x = 32; x <= 168; x += 17) d += `M${x - 7} 20q7 -9 14 0q-7 9 -14 0M${x - 7} 280q7 -9 14 0q-7 9 -14 0`; for (let y = 38; y <= 262; y += 17.2) d += `M20 ${(y - 7).toFixed(1)}q-9 7 0 14q9 -7 0 -14M180 ${(y - 7).toFixed(1)}q-9 7 0 14q9 -7 0 -14`; return d; })();
const FRAMES = [
  () => '<path d="M14 14H186V286H14zM20 20H180V280H20z"/>',
  () => '<path d="M50 18H150M50 282H150M18 50V250M182 50V250"/>' + four(corner),
  () => `<path d="${leafRow}"/><path d="M31 31H169V269H31z"/>`,
  () => '<path d="M16 16H184V284H16z"/>' + four('M16 40L40 16M16 52L52 16M16 64L64 16'),
  () => '<path d="M28 14H172Q172 28 186 28V272Q172 272 172 286H28Q28 272 14 272V28Q28 28 28 14z"/><path d="M34 22H166Q167 33 178 34V266Q167 267 166 278H34Q33 267 22 266V34Q33 33 34 22z" stroke-width="1"/>',
  () => '<path d="M14 26H186M14 32H186M14 268H186M14 274H186" stroke-width="2.4"/>'
];
function markup(b, top) {
  const h = hash(String(b.isbn13 || b.title)), bg = /^#[0-9a-f]{6}$/i.test(b.spine_color || '') ? b.spine_color : '#5c4a2f', k = P[kind(b)];
  const gold = '#edcb74', ink = con(bg, gold) >= 4.5 ? gold : con(bg, '#fff6dd') >= con(bg, '#24160b') ? '#fff6dd' : '#24160b';
  const face = FACES[h % FACES.length], fr = (h >>> 4) % FRAMES.length, form = top && (h >>> 9) % 3 === 1 ? 0 : (h >>> 9) % 3, inn = fr === 2 ? 124 : 140;
  let body = '';
  const pic = (y, s) => `<g transform="translate(100 ${y}) scale(${s})" fill="none" stroke="${ink}" stroke-width="${(2.6 / s).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"><path d="${k[1]}"/></g>`;
  const A = lay(b.author || '', face, false, inn, 40, 15, 10, 2);
  if (form === 2) {   // a paper label, the way old libraries did it
    const T = lay(b.title, face, true, 116, 92, 21, 11, 5), lh = Math.max(66, T.h + A.h + 30), dark = '#2a1a0b';
    body = `<rect x="33" y="46" width="134" height="${lh}" fill="#f6ecd2"/><rect x="37" y="50" width="126" height="${lh - 8}" fill="none" stroke="#7b5a2a"/>` + lines(T, 58, face, dark, true) + lines(lay(b.author || '', face, false, 116, 36, 14, 10, 2), 58 + T.h + 10, face, dark) + pic(46 + lh + (258 - 46 - lh) / 2 + 2, Math.min(1, (200 - lh) / 110));
  } else if (form === 1) {   // picture first
    const T = lay(b.title, face, true, inn, 92, 25, 12, 5);
    body = pic(88, .95) + lines(T, 150 + (92 - T.h) / 2, face, ink, true) + lines(A, 262 - A.h, face, ink);
  } else {
    const T = lay(b.title, face, true, inn, 100, 26, 12, 5);
    body = lines(T, 46, face, ink, true) + pic(46 + T.h + (258 - A.h - 46 - T.h) / 2, Math.min(1.05, (200 - A.h - T.h) / 115)) + lines(A, 260 - A.h, face, ink);
  }
  return `<rect width="200" height="300" fill="${bg}"/><rect width="200" height="300" fill="url(#oc-cloth)"/><g fill="none" stroke="${ink}" stroke-width="1.7" opacity=".9">${FRAMES[fr]()}</g>${body}<rect width="200" height="300" fill="url(#oc-light)"/>`;
}
// the weave and the light are shared by every cover on the page
function defs() {
  if (document.getElementById('oc-cloth')) return;
  const d = document.createElementNS(NS, 'svg'); d.setAttribute('width', 0); d.setAttribute('height', 0); d.setAttribute('aria-hidden', 'true'); d.style.position = 'absolute';
  d.innerHTML = '<defs><pattern id="oc-cloth" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 .5H3M.5 0V3" stroke="#fff" stroke-opacity=".07" stroke-width=".7"/><path d="M0 2H3M2 0V3" stroke="#000" stroke-opacity=".09" stroke-width=".7"/></pattern><linearGradient id="oc-light"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".035" stop-color="#fff" stop-opacity=".16"/><stop offset=".07" stop-color="#000" stop-opacity=".2"/><stop offset=".11" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient></defs>';
  document.body.prepend(d);
}
function svg(b, top) { defs(); const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 200 300'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('class', 'ocover'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = markup(b, top); return s; }
window.OmniCover = { svg, markup, defs, REAL: false };   // REAL: false means only our own covers. true would bring back covers from Open Library.
})();
