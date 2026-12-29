// Asks the server for the roster and the edited texts, then starts the page. If the server is slow or away, the last copy
// this browser saw is used, or the texts that come with the page.
(async () => {
  const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, key = get('raid-plan-key');
  let st = null;
  if (window.SERVER) {
    try {
      const r = await fetch(window.SERVER + '/state', { cache: 'no-store', signal: AbortSignal.timeout(3000), headers: key ? { authorization: 'Bearer ' + key } : {} });
      if (r.ok) { st = await r.json(); if (st.ovr) try { localStorage.setItem('raid-plan-last', JSON.stringify({ v: st.v, ovr: st.ovr })); } catch {} }
    } catch {}
    if (!st) try { st = JSON.parse(get('raid-plan-last') || 'null'); } catch {}
  }
  window.STATE = st || {};
  const s = document.createElement('script'); s.src = 'app.js'; document.body.append(s);
})();
