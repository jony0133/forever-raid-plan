import fs from 'node:fs';
import test from 'node:test'; import assert from 'node:assert/strict';
import worker, { Plan, makeKey, goodKey, clean, forAll } from '../server/worker.js';
const store = () => { const m = new Map(); return { m, get: async k => structuredClone(m.get(k)), put: async o => { for (const k in o) m.set(k, structuredClone(o[k])); }, delete: async k => m.delete(k) }; };
const setup = (o = {}) => { const st = store(), plan = new Plan({ storage: st }); let left = o.tries ?? 99; const rooms = {}; return { st, env: { SITES: 'https://a.example', PASSWORD: 'right horse', PLAN: { idFromName: n => n, get: n => ({ fetch: (u, i) => (n === 'main' ? plan : rooms[n] ||= new Plan({ storage: store() })).fetch(new Request(u, i)) }) }, TRIES: { limit: async () => ({ success: left-- > 0 }) }, ...o.env } }; };
const ask = (env, how, path, body, key, origin = 'https://a.example') => worker.fetch(new Request('https://s.example' + path, { method: how, headers: { origin, ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: body && JSON.stringify(body) }), env);
const roster = { title: 'Raid', src: '', slots: [[1, 1, 'Someone', 'Mage', 'Fire', '1', 1]] }, ovr = { 'asg|bandalar': { a: [['raid', 'hi']] }, ra: { m: { Someone: [] } }, 'overview|2': { t: 'Someone' } };
test('unlock, save, read', async () => {
  const { env } = setup(); assert.equal((await ask(env, 'POST', '/unlock', { password: 'nope' })).status, 401);
  const u = await (await ask(env, 'POST', '/unlock', { password: 'right horse' })).json(); assert.equal(u.state.v, 0); assert.equal(u.state.admin, true);
  assert.equal((await ask(env, 'PUT', '/state', { base: 0, roster, ovr })).status, 401);
  assert.deepEqual(await (await ask(env, 'PUT', '/state', { base: 0, roster, ovr }, u.key)).json(), { v: 1 });
  assert.deepEqual(await (await ask(env, 'GET', '/state')).json(), { v: 1, guest: true });
  const get = async code => (await worker.fetch(new Request('https://s.example/state', { headers: { origin: 'https://a.example', 'x-guild': code } }), env)).json();
  assert.match(u.state.guild, /^[0-9a-f-]{36}$/); assert.equal((await get('0' + u.state.guild.slice(1) + 'x')).guest, true);
  const pub = await get(u.state.guild); assert.equal(pub.guild, undefined); assert.equal(JSON.stringify(pub).includes('Someone'), false); assert.ok(pub.ovr['asg|bandalar']); assert.equal(pub.admin, undefined);
  const adm = await (await ask(env, 'GET', '/state', null, u.key)).json(); assert.deepEqual(adm.roster, roster); assert.deepEqual(adm.ovr, ovr); assert.equal(adm.guild, u.state.guild);
  assert.equal((await ask(env, 'POST', '/guild')).status, 401); const next = (await (await ask(env, 'POST', '/guild', null, u.key)).json()).guild;
  assert.notEqual(next, u.state.guild); assert.equal((await get(u.state.guild)).guest, true); assert.ok((await get(next)).ovr);
  const late = await ask(env, 'PUT', '/state', { base: 0, roster, ovr: {} }, u.key); assert.equal(late.status, 409); assert.equal((await late.json()).state.v, 1);
});
test('others are kept out', async () => {
  const { env } = setup({ tries: 1 }); assert.equal((await ask(env, 'GET', '/state', null, null, 'https://b.example')).status, 403);
  await ask(env, 'POST', '/unlock', { password: 'x' }); assert.equal((await ask(env, 'POST', '/unlock', { password: 'right horse' })).status, 429);
  assert.equal((await ask(setup({ env: { PASSWORD: '' } }).env, 'GET', '/state')).status, 503); assert.equal((await ask(env, 'GET', '/other')).status, 404);
  const o = await ask(env, 'OPTIONS', '/state'); assert.equal(o.status, 204); assert.equal(o.headers.get('access-control-allow-origin'), 'https://a.example');
});
test('keys end', async () => {
  const k = await makeKey('p', 1e12 + 5e11); assert.equal(await goodKey('p', k, 1e12 + 5e11), true); assert.equal(await goodKey('q', k, 1e12 + 5e11), false);
  assert.equal(await goodKey('p', k, 1e12 + 5e11 + 91 * 86400e3), false); assert.equal(await goodKey('p', k.replace(/.$/, c => c === '0' ? '1' : '0'), 1e12 + 5e11), false); assert.equal(await goodKey('p', '', 1), false);
});
test('only plans are kept, and the last 20', async () => {
  for (const bad of [null, [], {}, { base: 0, roster, ovr: [] }, { base: '0', roster, ovr }, { base: 0, roster: { ...roster, slots: 'x' }, ovr }, { base: 0, roster: { ...roster, slots: [[{}]] }, ovr }, { base: 0, roster, ovr: { a: 'x' } }]) assert.equal(clean(bad), null);
  assert.equal(clean({ base: 0, roster: { ...roster, more: 1 }, ovr }).roster.more, undefined);
  for (const [n, ok] of [[0, 0], [1, 1], [2, 1], [10, 1], [11, 0]]) assert.equal(!!clean({ base: 0, roster: { ...roster, tens: Array(n).fill([[1, 1, 'Someone']]) }, ovr }), !!ok); assert.equal(forAll({ v: 0 }).ovr, undefined);
  const { env, st } = setup(), key = await makeKey(env.PASSWORD, Date.now()); for (let i = 0; i < 25; i++) assert.equal((await ask(env, 'PUT', '/state', { base: i, roster, ovr }, key)).status, 200);
  assert.equal([...st.m.keys()].filter(k => k.startsWith('old-')).length, 20);
});

test('guilds of their own', async () => {
  const { env } = setup(), go = async (how, path, body, key, code) => { const r = await worker.fetch(new Request('https://s.example' + path, { method: how, headers: { origin: 'https://a.example', ...(key ? { authorization: 'Bearer ' + key } : {}), ...(code ? { 'x-guild': code } : {}) }, body: body && JSON.stringify(body) }), env); return { s: r.status, ...(await r.json()) }; };
  const m = await go('POST', '/unlock', { password: 'right horse' }); await go('PUT', '/state', { base: 0, roster, ovr }, m.key);
  for (const bad of [{}, { name: '', password: 'long enough' }, { name: 'A', password: 'four' }, { name: 'x'.repeat(41), password: 'long enough' }]) assert.equal((await go('POST', '/new', bad)).s, 400);
  const a = await go('POST', '/new', { name: ' Alpha ', password: 'alpha pass', crest: 'javascript:1', color: '#a1b2c3' }), b = await go('POST', '/new', { name: 'Beta', password: 'beta pass' }), A = a.state.guild, B = b.state.guild;
  assert.deepEqual(a.state.ovr['guild|look'].m, { name: 'Alpha', crest: '', color: '#a1b2c3' }); assert.equal(a.state.blank, true); assert.match(A, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/); assert.equal(JSON.stringify(a).includes('hash'), false);
  assert.equal((await go('PUT', '/state', { base: 1, roster: { ...roster, title: 'AA' }, ovr: { 'asg|bandalar': { a: [['raid', 'alpha']] } } }, a.key, A)).v, 2);
  const seen = await go('GET', '/state', null, null, A); assert.equal(seen.ovr['asg|bandalar'].a[0][1], 'alpha'); assert.equal(seen.blank, true); assert.equal(seen.roster, undefined);
  assert.equal((await go('GET', '/state', null, a.key, A)).roster.title, 'AA'); assert.equal((await go('GET', '/state', null, null, B)).v, 1);
  // names are only names: two guilds may share one
  const twin = await go('POST', '/new', { name: 'Beta', password: '12345' }); assert.equal(twin.s, 200); assert.notEqual(twin.state.guild, B); assert.equal((await go('GET', '/state', null, b.key, twin.state.guild)).admin, undefined);
  // no key or password opens another guild
  for (const [k, c] of [[a.key, B], [b.key, A], [m.key, A], [a.key, ''], [a.key, m.state.guild]]) { assert.equal((await go('PUT', '/state', { base: 1, roster, ovr }, k, c)).s, 401); assert.equal((await go('POST', '/guild', null, k, c)).s, 401); assert.equal((await go('GET', '/state', null, k, c)).admin, undefined); }
  assert.equal((await go('POST', '/unlock', { password: 'right horse' }, null, A)).s, 401); assert.equal((await go('POST', '/unlock', { password: 'alpha pass' }, null, B)).s, 401); assert.equal((await go('POST', '/unlock', { password: 'alpha pass' })).s, 401);
  assert.equal((await go('POST', '/unlock', { password: 'alpha pass' }, null, A)).state.roster.title, 'AA');
  // the right guild with a wrong secret part is a stranger, and a new link ends the old one
  assert.equal((await go('GET', '/state', null, a.key, A.slice(0, -1) + (A.endsWith('0') ? '1' : '0'))).guest, true);
  const n = (await go('POST', '/guild', null, a.key, A)).guild; assert.notEqual(n, A); assert.equal((await go('GET', '/state', null, null, A)).guest, true); assert.equal((await go('GET', '/state', null, a.key, n)).admin, true);
  assert.equal((await go('GET', '/state', null, m.key)).roster.title, 'Raid'); assert.equal((await go('GET', '/state', null, m.key, 'nonsense')).admin, true);
});
test('nothing harmful gets into the markup', async () => {
  const c = o => clean({ base: 0, roster, ovr: o }).ovr;
  const q = c({ 'map|x': { m: { map: 'a"onload=1', dim: .1, legend: ['Tank: "go" <b>'], items: [{ t: 'zone', x: 1, y: '2" onclick="x', c: '#ff0000', lab: 'say "hi"' }, { t: 'icon', ic: '<img>' }], view: { s: 2 } } } })['map|x'].m;
  assert.deepEqual(q, { map: null, dim: .1, legend: ['Tank: "go" <b>'], items: [{ t: 'zone', x: 1, y: null, c: '#ff0000', lab: 'say "hi"' }, { t: 'icon', ic: null }], view: { s: 2 } });
  assert.deepEqual(c({ 'a|1': { u: 'javascript:alert(1)', t: 'x' }, 'a|2': { u: 'https://b.example/?a=1&b=2' }, 'asg|x': { a: [['"><b', 'x']] }, 'asg|y': { a: [['raid', '<b>']] } }), { 'a|1': { t: 'x' }, 'a|2': { u: 'https://b.example/?a=1&b=2' }, 'asg|y': { a: [['raid', '<b>']] } });
  assert.equal(clean({ base: 0, roster: { ...roster, slots: [['1"', 1, 'A']] }, ovr }), null);
});

test('the link to share', async () => {
  const { env } = setup({ env: { ASSETS: { fetch: async () => new Response(fs.readFileSync(new URL('../docs/index.html', import.meta.url))) } } }), look = async (path, method = 'GET') => worker.fetch(new Request('https://s.example' + path, { method }), env), crest = 'data:image/png;base64,iVBORw0KGgo=';
  const n = await (await ask(env, 'POST', '/new', { name: 'A "<b>" & Co', password: 'alpha pass', crest, color: '#a1b2c3' })).json(), g = n.state.guild;
  const r = await look('/a-co/' + g + '/the-wild-king'), t = await r.text(); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /html/);
  assert.ok(t.includes('og:title" content="The Wild King | A &#34;&#60;b&#62;&#34; &#38; Co"')); assert.ok(!t.includes('"<b>"')); assert.ok(t.includes('<head><base href="/">')); assert.equal(t.split('og:title').length, 2); assert.ok(t.includes('start.js')); assert.ok(t.includes('#a1b2c3'));
  assert.ok(t.includes('og:image" content="https://s.example/card/the-wild-king.jpg"')); assert.ok((await (await look('/a-co/' + g + '/playable-test-umbrinoth')).text()).includes('Umbrinoth practice fight | A'));
  const pic = /og:image" content="https:\/\/s\.example([^"]+)"/.exec(await (await look('/a-co/' + g)).text())[1], p = await look(pic); assert.equal(p.headers.get('content-type'), 'image/png'); assert.equal(Buffer.from(await p.arrayBuffer()).toString('base64'), 'iVBORw0KGgo=');
  assert.equal(await (await look('/a-co/' + g, 'HEAD')).text(), ''); assert.ok((await (await look('/a-co/' + g)).text()).includes('Co">'));
  const end = await look('/a-co/' + g.slice(0, -1) + (g.endsWith('0') ? '1' : '0')); assert.equal(end.status, 200); assert.ok(!(await end.text()).includes('&#38; Co'));
  assert.equal((await look('/' + g.slice(0, -1) + (g.endsWith('0') ? '1' : '0') + '/emblem')).status, 404); assert.equal((await look('/a/b')).status, 404); assert.equal((await look('/state')).status, 403);
});
