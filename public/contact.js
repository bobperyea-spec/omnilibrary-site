// The copyright address lives in contact.txt, one line, so it can be changed in one place.
(async () => {
  const links = document.querySelectorAll('.contact-link');
  let a = '';
  try { const r = await fetch('contact.txt', { cache: 'no-cache' }); if (r.ok) a = (await r.text()).trim(); } catch (e) {}
  const ok = /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(a);
  links.forEach(l => {
    if (ok) { l.textContent = a; l.href = 'mailto:' + a + '?subject=Omni%20Library%20copyright'; }
    else l.replaceWith('(address being added)');
  });
})();
