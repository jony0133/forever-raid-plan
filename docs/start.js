// Asks the server for the roster and the edited texts, then starts the page. If the server is slow or away, the last copy
// this browser saw is used, or the texts that come with the page.
(async () => {
  const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, key = get('raid-plan-key');
  let st = null;
  // The page and its lists always belong together: browsers keep files for a while, so ask whether these two changed.
  const fresh = Promise.all(['top.js', 'app.js'].map(f => fetch(f, { cache: 'no-cache', signal: AbortSignal.timeout(8000) }).then(r => r.arrayBuffer()).catch(() => {})));
  if (window.SERVER) {
    try {
      const r = await fetch(window.SERVER + '/state', { cache: 'no-store', signal: AbortSignal.timeout(3000), headers: key ? { authorization: 'Bearer ' + key } : {} });
      if (r.ok) { st = await r.json(); if (st.ovr) try { localStorage.setItem('raid-plan-last', JSON.stringify({ v: st.v, ovr: st.ovr })); } catch {} }
    } catch {}
    if (!st) try { st = JSON.parse(get('raid-plan-last') || 'null'); } catch {}
  }
  window.STATE = st || {};
  await fresh;
  for (const f of ['top.js', 'app.js']) { const s = document.createElement('script'); s.src = f; s.async = false; document.body.append(s); }
})();
