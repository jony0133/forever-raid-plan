// Asks the server for the guild's plan, then starts the page. A guild is known by the code in its link, which stays in the address
// (/the-guild/code/boss at the server, ?g=code elsewhere), so copying the address shares it. This browser remembers the last guild it opened and the keys of the guilds it can edit.
// If the server is slow or away, the last copy this browser saw is used.
(async () => {
  const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} };
  const MOVE = /^(raid-plan-(keys?|guilds|mine(-[0-9a-f]{12})?|meter|tab)|boss-one-sandbox-v1)$/;
  const ok = c => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(c || ''), room = c => c.replace(/-/g, '').slice(0, 12);
  // Where we are: at the server the guild and the boss are the path, elsewhere the boss is the part after #.
  const here = !!window.SERVER && location.origin === new URL(window.SERVER).origin, AT = /^\/([^/]{1,80})\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/([a-z][a-z0-9-]*))?\/?$/, at = () => here && AT.exec(location.pathname);
  const spot = h => { h = h.replace(/^#/, ''); return /^[a-z][a-z0-9-]*$/.test(h) && h !== 'overview' ? '/' + h : ''; }, slug = name => (name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'guild';
  const tidy = () => { const p = at(); if (p && location.hash) history.replaceState(null, '', '/' + p[1] + '/' + p[2] + spot(location.hash)); }; // somebody typed #boss behind the path
  const ROUTE = window.ROUTE = {
    get hash() { const p = at(); return p ? '#' + (p[3] || 'overview') : location.hash; },
    set hash(h) { const p = at(); if (!p) { location.hash = h; return; } const to = '/' + p[1] + '/' + p[2] + spot(h); if (to === location.pathname) return; history.pushState(null, '', to); dispatchEvent(new HashChangeEvent('hashchange')); },
    replace(h) { const p = at(); history.replaceState(null, '', p ? '/' + p[1] + '/' + p[2] + spot(h) : location.pathname + location.search + '#' + h.replace(/^#/, '')); } };
  if (here) {
    // What this browser knew at the older address comes along once: guilds, keys, action bars
    if (location.hash.startsWith('#move=')) {
      try { if (!get('raid-plan-moved') && window.OLD && new URL(document.referrer).origin === window.OLD) {
        const o = JSON.parse(decodeURIComponent(location.hash.slice(6))), two = k => { try { return JSON.parse(get(k)); } catch {} };
        for (const k in o) if (MOVE.test(k) && typeof o[k] === 'string') {
          if (k === 'raid-plan-keys') put(k, JSON.stringify({ ...JSON.parse(o[k]), ...two(k) }));
          else if (k === 'raid-plan-guilds') { const mine = two(k) || []; put(k, JSON.stringify([...mine, ...JSON.parse(o[k]).filter(g => ok(g.code) && !mine.some(m => room(m.code) === room(g.code)))])); }
          else if (!get(k)) put(k, o[k]);
        }
        put('raid-plan-moved', '1');
      } } catch {}
      history.replaceState(null, '', location.pathname);
    }
    tidy(); addEventListener('hashchange', tidy); addEventListener('popstate', () => { if (at()) dispatchEvent(new HashChangeEvent('hashchange')); });
    addEventListener('click', ev => { const a = ev.target.closest && ev.target.closest('a[href^="#"]'); if (!a || !at() || ev.defaultPrevented || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return; ev.preventDefault(); ROUTE.hash = a.getAttribute('href'); });
  }
  const link = () => /^#g=([0-9a-f-]{36})(?:\/([\w-]+))?$/.exec(location.hash), old = link(); // links from before
  const address = (code, hash = ROUTE.hash, name) => { if (here) { const p = at(), to = code ? '/' + (name ? slug(name) : p && p[2] === code ? p[1] : slug((list.find(g => g.code === code) || {}).name)) + '/' + code + spot(hash) : '/' + (hash || '#overview'); if (to !== location.pathname + location.hash) history.replaceState(null, '', to); return; } const u = new URL(location.href); code ? u.searchParams.set('g', code) : u.searchParams.delete('g'); u.hash = hash; if (u.href !== location.href) history.replaceState(null, '', u.href); };
  let keys = {}; try { keys = JSON.parse(get('raid-plan-keys')) || {}; } catch {}
  if (get('raid-plan-key')) { keys.first = get('raid-plan-key'); put('raid-plan-keys', JSON.stringify(keys)); put('raid-plan-key'); }
  let list = []; try { list = JSON.parse(get('raid-plan-guilds')) || []; } catch {} // the guilds opened here, the last one first: { code, name, crest, color }
  const listed = () => { const t = JSON.stringify(list); put('raid-plan-guilds', t); if (get('raid-plan-guilds') !== t) put('raid-plan-guilds', JSON.stringify(list.map(g => ({ ...g, crest: '' })))); }; // too full for the emblems
  const drop = code => { list = list.filter(g => room(g.code) !== room(code)); listed(); };
  if (old) address(old[1], '#' + (old[2] || 'overview'));
  addEventListener('hashchange', () => { if (link()) location.reload(); });
  const asked = new URLSearchParams(location.search).get('g'), code = at() ? at()[2] : ok(asked) ? asked : get('raid-plan-guild'), key = (code && keys[room(code)]) || keys.first || '';
  const G = window.GUILD = { code, key, room,
    // the server's own address for the guild: chats show its name and emblem, and it leads here
    url(name) { return window.SERVER ? window.SERVER.replace(/\/$/, '') + '/' + slug(name) + '/' + G.code + (/^#(roster|admin)$/.test(ROUTE.hash) ? '' : spot(ROUTE.hash)) : location.origin + location.pathname + '?g=' + G.code; },
    keep(code, key) { if (key) { for (const k in keys) if (keys[k] === key) delete keys[k]; keys[room(code)] = key; put('raid-plan-keys', JSON.stringify(keys)); G.key = key; } G.code = code; put('raid-plan-guild', code); address(code); const g = list.find(g => room(g.code) === room(code)); if (g && g.code !== code) { g.code = code; listed(); } },
    list: () => list.map(g => ({ ...g, on: !!G.code && room(g.code) === room(G.code), officer: !!keys[room(g.code)] })),
    note(m) { if (!G.code) return; const i = list.findIndex(g => room(g.code) === room(G.code)), g = { code: G.code, name: m.name, crest: m.crest, color: m.color }; i < 0 ? list.unshift(g) : list[i] = g; list = list.slice(0, 60); listed(); },
    go(code) { const h = /^#(roster|admin)/.test(ROUTE.hash) ? '#overview' : ROUTE.hash; location.href = here ? '/' + slug((list.find(g => g.code === code) || {}).name) + '/' + code + spot(h) : location.pathname + '?g=' + code + h; },
    leave() { if (G.code) { delete keys[room(G.code)]; drop(G.code); } put('raid-plan-keys', JSON.stringify(keys)); put('raid-plan-guild'); put('raid-plan-last'); address('', '#overview'); location.reload(); } };
  let st = null;
  // The page and its lists always belong together: browsers keep files for a while, so ask whether these two changed.
  const fresh = Promise.all(['top.js', 'app.js'].map(f => fetch(f, { cache: 'no-cache', signal: AbortSignal.timeout(8000) }).then(r => r.arrayBuffer()).catch(() => {})));
  if (window.SERVER) {
    try {
      const r = await fetch(window.SERVER + '/state', { cache: 'no-store', signal: AbortSignal.timeout(3000), headers: { ...(key ? { authorization: 'Bearer ' + key } : {}), ...(code ? { 'x-guild': code } : {}) } });
      if (r.ok) {
        st = await r.json();
        if (st.guest) { address(''); if (code) { G.ended = (list.find(g => g.code === code) || {}).name || 'This guild'; list = list.filter(g => g.code !== code); listed(); } if (code === get('raid-plan-guild')) { put('raid-plan-guild'); put('raid-plan-last'); } G.code = G.key = ''; }
        else { if (st.admin) G.keep(st.guild || code, key); else { G.key = ''; G.keep(code); } if (st.ovr) put('raid-plan-last', JSON.stringify({ v: st.v, blank: st.blank, ovr: st.ovr, of: room(G.code) })); }
      }
    } catch {}
    if (!st && !key && !code) st = { guest: true };
    if (!st) { try { st = JSON.parse(get('raid-plan-last') || 'null'); } catch {} if (st && st.of && code && st.of !== room(code)) st = null; if (code) address(code); }
  }
  if (st && G.code) {
    const name = (((st.ovr || {})['guild|look'] || {}).m || {}).name; if (here) address(G.code, ROUTE.hash, name);
    else if (st.v && window.OLD && !/[?&]stay\b/.test(location.search)) { // the guild's page is at the server now
      const o = {}; try { for (const k of Object.keys(localStorage)) if (MOVE.test(k)) o[k] = k === 'raid-plan-guilds' ? JSON.stringify(list.map(g => ({ ...g, crest: '' }))) : get(k); } catch {}
      location.replace(G.url(name).replace(/$/, /^#(roster|admin)$/.test(ROUTE.hash) ? '/' + ROUTE.hash.slice(1) : '') + '#move=' + encodeURIComponent(JSON.stringify(o))); return;
    }
  }
  window.STATE = st || {};
  await fresh;
  for (const f of ['top.js', 'app.js']) { const s = document.createElement('script'); s.src = f; s.async = false; document.body.append(s); }
})();
