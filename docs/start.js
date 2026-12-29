// Asks the server for the guild's plan, then starts the page. A guild is known by the code in its link, which stays in the address
// (?g=code), so copying the address shares it. This browser remembers the last guild it opened and the keys of the guilds it can edit.
// If the server is slow or away, the last copy this browser saw is used.
(async () => {
  const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} };
  const ok = c => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(c || ''), room = c => c.replace(/-/g, '').slice(0, 12);
  const link = () => /^#g=([0-9a-f-]{36})(?:\/([\w-]+))?$/.exec(location.hash), old = link(); // links from before
  const address = (code, hash = location.hash) => { const u = new URL(location.href); code ? u.searchParams.set('g', code) : u.searchParams.delete('g'); u.hash = hash; if (u.href !== location.href) history.replaceState(null, '', u.href); };
  let keys = {}; try { keys = JSON.parse(get('raid-plan-keys')) || {}; } catch {}
  if (get('raid-plan-key')) { keys.first = get('raid-plan-key'); put('raid-plan-keys', JSON.stringify(keys)); put('raid-plan-key'); }
  if (old) address(old[1], '#' + (old[2] || 'overview'));
  addEventListener('hashchange', () => { if (link()) location.reload(); });
  const asked = new URLSearchParams(location.search).get('g'), code = ok(asked) ? asked : get('raid-plan-guild'), key = (code && keys[room(code)]) || keys.first || '';
  const G = window.GUILD = { code, key, room,
    url: () => location.origin + location.pathname + '?g=' + G.code,
    keep(code, key) { if (key) { for (const k in keys) if (keys[k] === key) delete keys[k]; keys[room(code)] = key; put('raid-plan-keys', JSON.stringify(keys)); G.key = key; } G.code = code; put('raid-plan-guild', code); address(code); },
    leave() { if (G.code) delete keys[room(G.code)]; put('raid-plan-keys', JSON.stringify(keys)); put('raid-plan-guild'); put('raid-plan-last'); address('', '#overview'); location.reload(); } };
  let st = null;
  // The page and its lists always belong together: browsers keep files for a while, so ask whether these two changed.
  const fresh = Promise.all(['top.js', 'app.js'].map(f => fetch(f, { cache: 'no-cache', signal: AbortSignal.timeout(8000) }).then(r => r.arrayBuffer()).catch(() => {})));
  if (window.SERVER) {
    try {
      const r = await fetch(window.SERVER + '/state', { cache: 'no-store', signal: AbortSignal.timeout(3000), headers: { ...(key ? { authorization: 'Bearer ' + key } : {}), ...(code ? { 'x-guild': code } : {}) } });
      if (r.ok) {
        st = await r.json();
        if (st.guest) { address(''); if (code === get('raid-plan-guild')) { put('raid-plan-guild'); put('raid-plan-last'); } G.code = G.key = ''; }
        else { if (st.admin) G.keep(st.guild || code, key); else { G.key = ''; G.keep(code); } if (st.ovr) put('raid-plan-last', JSON.stringify({ v: st.v, blank: st.blank, ovr: st.ovr, of: room(G.code) })); }
      }
    } catch {}
    if (!st && !key && !code) st = { guest: true };
    if (!st) { try { st = JSON.parse(get('raid-plan-last') || 'null'); } catch {} if (st && st.of && code && st.of !== room(code)) st = null; if (code) address(code); }
  }
  window.STATE = st || {};
  await fresh;
  for (const f of ['top.js', 'app.js']) { const s = document.createElement('script'); s.src = f; s.async = false; document.body.append(s); }
})();
