// Asks the server for the roster and the edited texts, then starts the page. If the server is slow or away, the last copy
// this browser saw is used, or the texts that come with the page. The guides are for people with the guild's link (#g=code).
(async () => {
  const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, key = get('raid-plan-key');
  const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} };
  const link = () => /^#g=([0-9a-f-]{36})(?:\/([\w-]+))?$/.exec(location.hash), g = link();
  if (g) { put('raid-plan-guild', g[1]); history.replaceState(null, '', '#' + (g[2] || 'overview')); }
  addEventListener('hashchange', () => { if (link()) location.reload(); });
  const guild = g ? g[1] : get('raid-plan-guild');
  let st = null;
  // The page and its lists always belong together: browsers keep files for a while, so ask whether these two changed.
  const fresh = Promise.all(['top.js', 'app.js'].map(f => fetch(f, { cache: 'no-cache', signal: AbortSignal.timeout(8000) }).then(r => r.arrayBuffer()).catch(() => {})));
  if (window.SERVER) {
    try {
      const r = await fetch(window.SERVER + '/state', { cache: 'no-store', signal: AbortSignal.timeout(3000), headers: { ...(key ? { authorization: 'Bearer ' + key } : {}), ...(guild ? { 'x-guild': guild } : {}) } });
      if (r.ok) { st = await r.json(); if (st.guest) { put('raid-plan-last'); put('raid-plan-guild'); } if (st.ovr) try { localStorage.setItem('raid-plan-last', JSON.stringify({ v: st.v, ovr: st.ovr })); } catch {} }
    } catch {}
    if (!st) if (!key && !guild) st = { guest: true }; else try { st = JSON.parse(get('raid-plan-last') || 'null'); } catch {}
  }
  window.STATE = st || {};
  await fresh;
  for (const f of ['top.js', 'app.js']) { const s = document.createElement('script'); s.src = f; s.async = false; document.body.append(s); }
})();
