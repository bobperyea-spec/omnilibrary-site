/* The Library search desk. Runs in the browser (and in Node for the test in tools/search-test.mjs).
   No outside services: it reads data/search/topics.json and small word files split by their first two letters. */
(function (root) {
'use strict';
const STOP = new Set('a an and are as at be by for from has have he her his i in is it its of on or our she that the their them they this to was we were what when which who will with you your into about than then there these those not but can how why'.split(' '));
const fold = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.]+/g, ' ').replace(/\s+/g, ' ').trim();
function stem(w) {   // the same tiny stemmer as tools/library.py
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && /(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}
const tokens = t => fold(t).replace(/\./g, ' ').split(' ').filter(w => w.length > 1 && !STOP.has(w)).map(stem);
const prefixOf = t => { const p = t.slice(0, 2).replace(/[^a-z0-9]/g, '_'); return p.length === 2 ? p : p + '_'; };
function near(a, b, max) {   // edit distance of at most max (swaps count as one)
  if (Math.abs(a.length - b.length) > max) return false;
  const m = a.length, n = b.length; let prev2 = null, prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= n; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v); if (v < low) low = v;
    }
    if (low > max) return false;
    prev2 = prev; prev = cur;
  }
  return prev[n] <= max;
}
// how well a typed word matches a known word: 1 exact, .85 still typing, .7 small typo
// A word the library already knows is never treated as a typo (money is not monkey, salem is not sales).
function wordMatch(q, w, last, known) {
  if (q === w) return 1;
  if (last && q.length >= (known ? 4 : 3) && w.startsWith(q)) return 0.85;
  if (known) {   // but close relatives still count: photography and photographs, racism and racist
    let n = 0; while (n < q.length && q[n] === w[n]) n++;
    return n >= Math.max(5, q.length - 2) && Math.abs(q.length - w.length) <= 3 ? 0.7 : 0;
  }
  if (q[0] === w[0] && q.length >= 5 && near(q, w, q.length >= 8 ? 2 : 1)) return 0.7;
  return 0;
}
const callKey = d => { const [w, f = ''] = String(d).split('.'); return (parseInt(w, 10) || 0) + parseFloat('0.' + (f.replace(/\D/g, '') || '0')); };

function createSearch(opts) {
  const get = opts.getJSON, index = opts.index, base = opts.base || 'data/search/';
  const prefixes = new Set((index.search && index.search.prefixes) || []);
  const chunk = (index.search && index.search.chunk) || 500;
  const cache = new Map();
  const load = f => { if (!cache.has(f)) cache.set(f, get(base + f).catch(() => null)); return cache.get(f); };
  let topics = null, vocab = null;
  async function topicList() {
    if (topics) return topics;
    const raw = (await load('topics.json')) || [];
    topics = raw.map(([topic, callId, label, also, shelfSign]) => ({ callId, label: label || topic, topic, sign: !!shelfSign,
      variants: [topic].concat(also ? also.split('|') : []).map(v => ({ text: fold(v), toks: tokens(v) })).filter(v => v.toks.length) }));
    return topics;
  }
  const secs = index.sections || [];
  const stocked = new Set((index.chunks || []).map(c => c.id));
  function sectionFor(callId) {
    const k = callKey(callId);
    return secs.find(s => (s.ranges || [[s.id, s.id]]).some(([a, b]) => k >= callKey(a) && (k <= callKey(b) || String(callId).startsWith(b)))) || null;
  }
  function nearestStocked(callId) {
    const k = callKey(callId); let best = null, bd = 1e9;
    for (const c of index.chunks || []) { const d = Math.min(Math.abs(callKey(c.from) - k), Math.abs(callKey(c.to) - k)); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  function place(callId, label) {   // where a call number lives, and whether that shelf has books yet
    const s = sectionFor(callId);
    const here = s && stocked.has(s.id);
    return { callId, label, section: s ? s.id : null, sectionLabel: s ? s.label : null, stocked: !!here, nearest: here ? null : nearestStocked(callId) };
  }
  async function shelves(q, qt, known) {
    const cw = String(q).toUpperCase().match(/[A-Z0-9]+/g) || [], hit = cw.length > 1 && secs.find(s => (s.pre || 'FIC') === cw[0] && s.code === cw[1]);   // a call number, like FAI BUD
    if (hit) return [place(hit.id, hit.label)];
    if (!qt.length) return [];
    const phrase = fold(q), best = new Map();
    for (const t of await topicList()) {
      let top = 0;
      for (const v of t.variants) {
        let got = 0; const used = new Set();
        for (const vt of v.toks) {
          let m = 0, mi = -1;
          qt.forEach((x, i) => { const s = wordMatch(x, vt, i === qt.length - 1, known[i]); if (s > m) { m = s; mi = i; } });
          got += m; if (mi >= 0 && m) used.add(mi);
        }
        if (!got) continue;
        const cover = got / v.toks.length, asked = used.size / qt.length;
        let score = cover * 0.6 + asked * 0.4 + (v.text === phrase ? 0.3 : 0);
        if (cover < 0.99) score -= 0.25;   // only part of the topic was typed
        if (t.sign) score -= 0.05;   // a more exact topic wins over a shelf's general words
        if (score > top) top = score;
      }
      if (top >= 0.5) { const o = best.get(t.callId); if (!o || top > o.score) best.set(t.callId, { score: top, label: t.label }); }
    }
    return [...best.entries()].sort((a, b) => b[1].score - a[1].score || callKey(a[0]) - callKey(b[0])).slice(0, 3).map(([callId, x]) => place(callId, x.label));
  }
  async function books(qt, known) {
    if (!qt.length) return [];
    const lists = await Promise.all(qt.map(t => prefixes.has(prefixOf(t)) ? load('w-' + prefixOf(t) + '.json') : null));
    const score = new Map(), hits = new Map();
    qt.forEach((t, i) => {
      const words = lists[i]; if (!words) return;
      const per = new Map();
      for (const w in words) {
        const m = wordMatch(t, w, i === qt.length - 1, known[i]); if (!m) continue;
        for (const [id, wgt] of words[w]) { const s = m * wgt; if (s > (per.get(id) || 0)) per.set(id, s); }
      }
      for (const [id, s] of per) { score.set(id, (score.get(id) || 0) + s); hits.set(id, (hits.get(id) || 0) + 1); }
    });
    const need = qt.length === 1 ? 1 : Math.max(2, Math.ceil(qt.length * 0.66));
    const ids = [...score.keys()].filter(id => hits.get(id) >= need).sort((a, b) => hits.get(b) - hits.get(a) || score.get(b) - score.get(a)).slice(0, 24);
    const parts = await Promise.all([...new Set(ids.map(id => Math.floor(id / chunk)))].map(n => load('books-' + n + '.json').then(d => [n, d])));
    const byN = new Map(parts);
    return ids.map(id => { const d = (byN.get(Math.floor(id / chunk)) || [])[id % chunk]; return d && { title: d[0], author: d[1], callId: d[2], cutter: d[3], shelf: d[4], isbn13: d[5], n: hits.get(id) * 1000 + score.get(id), who: tokens(d[1]).filter(t => qt.includes(t)).length }; }).filter(Boolean).sort((a, b) => b.n - a.n || b.who - a.who);   // on a tie, books by the author come before books that only mention the name
  }
  async function search(q) {
    const qt = tokens(q);
    const list = await topicList();
    const words = await Promise.all(qt.map(t => prefixes.has(prefixOf(t)) ? load('w-' + prefixOf(t) + '.json') : null));
    if (!vocab) vocab = new Set(list.flatMap(t => t.variants.flatMap(v => v.toks)));
    const known = qt.map((t, i) => vocab.has(t) || !!(words[i] && Object.prototype.hasOwnProperty.call(words[i], t)));
    const [s, b] = await Promise.all([shelves(q, qt, known), books(qt, known)]);
    return { shelves: s, books: b };
  }
  return { search, place, sectionFor, nearestStocked };
}
const api = { createSearch, fold, stem, tokens, callKey };
if (typeof module === 'object' && module.exports) module.exports = api; else root.LibrarySearch = api;
})(typeof window !== 'undefined' ? window : globalThis);
