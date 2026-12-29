import test from 'node:test'; import assert from 'node:assert/strict';
import worker, { Plan, makeKey, goodKey, clean, forAll } from '../server/worker.js';
const store = () => { const m = new Map(); return { m, get: async k => structuredClone(m.get(k)), put: async o => { for (const k in o) m.set(k, structuredClone(o[k])); }, delete: async k => m.delete(k) }; };
const setup = (o = {}) => { const st = store(), plan = new Plan({ storage: st }); let left = o.tries ?? 99; return { st, env: { SITES: 'https://a.example', PASSWORD: 'right horse', PLAN: { idFromName: n => n, get: () => ({ fetch: (u, i) => plan.fetch(new Request(u, i)) }) }, TRIES: { limit: async () => ({ success: left-- > 0 }) }, ...o.env } }; };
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
