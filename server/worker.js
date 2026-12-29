// The small server behind the page, a Cloudflare Worker. It keeps the roster and the edited texts, and lets only people who know the
// password change them. The password is a secret of the Worker (PASSWORD) and is never in this repository.
//   GET  /state   with the guild's code the edited texts; with a key also the roster and the code; without either { v, guest }
//   POST /guild   with a key: a new code, the old one ends
//   POST /unlock  { password } -> { key, state }
//   PUT  /state   { base, roster, ovr } -> { v }, or 409 with the newer state when somebody saved in between
const DAY = 86400e3, KEY_DAYS = 90, MAX = 900000, KEEP = 20;
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sign = async (secret, text) => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(text)));
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
// A key says until when it is good and is signed with the password, so a new password ends all old keys.
export const makeKey = async (pw, now) => { const until = String(now + KEY_DAYS * DAY); return until + '.' + await sign(pw, 'key ' + until); };
export const goodKey = async (pw, key, now) => { const m = /^(\d{13})\.([0-9a-f]{64})$/.exec(key || ''); return !!m && +m[1] > now && same(m[2], await sign(pw, 'key ' + m[1])); };

// Only plain records come in: the lists of the roster, and texts under short names.
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => typeof v === 'string' && v.length <= n;
const people = (v, n) => v === undefined || (Array.isArray(v) && v.length <= n && v.every(x => Array.isArray(x) && x.length <= 9 && x.every(y => y === null || typeof y === 'number' || str(y, 80))));
export function clean(j) {
  if (!obj(j) || !Number.isInteger(j.base) || !obj(j.roster) || !obj(j.ovr)) return null;
  const r = j.roster; if (!str(r.title, 200) || !str(r.src ?? '', 300) || !Array.isArray(r.slots)) return null;
  if (!people(r.slots, 100) || !people(r.tenp, 100) || !people(r.bench, 300) || !people(r.tenb, 300)) return null;
  if (r.tens !== undefined && !(Array.isArray(r.tens) && r.tens.length >= 1 && r.tens.length <= 10 && r.tens.every(t => Array.isArray(t) && people(t, 40)))) return null;
  if (Object.keys(j.ovr).length > 3000 || !Object.entries(j.ovr).every(([k, v]) => k.length <= 120 && k !== '__proto__' && obj(v))) return null;
  const roster = {}; for (const k of ['title', 'src', 'slots', 'tens', 'tenp', 'bench', 'tenb']) if (r[k] !== undefined) roster[k] = r[k];
  return { base: j.base, roster, ovr: j.ovr };
}
// What the guild gets: no roster, and none of the texts and marks that belong to it.
export const forAll = s => ({ v: s.v, ovr: s.ovr && Object.fromEntries(Object.entries(s.ovr).filter(([k]) => !/^(ra|flex|overview\|.*)$/.test(k))) });

// One of these holds one plan. All reads and saves of a plan go through it one by one, so no save is lost.
export class Plan {
  constructor(ctx) { this.store = ctx.storage; }
  async fetch(request) {
    if (new URL(request.url).pathname === '/guild') {
      let code = request.method === 'GET' && await this.store.get('guild');
      if (!code) await this.store.put({ guild: code = crypto.randomUUID() });
      return Response.json({ guild: code });
    }
    const now = (await this.store.get('now')) || { v: 0 };
    if (request.method === 'GET') return Response.json(now);
    const j = await request.json(); if (j.base !== now.v) return Response.json({ state: now }, { status: 409 });
    const next = { v: now.v + 1, at: Date.now(), roster: j.roster, ovr: j.ovr };
    await this.store.put({ now: next, ['old-' + String(next.v).padStart(8, '0')]: next });
    if (next.v > KEEP) await this.store.delete('old-' + String(next.v - KEEP).padStart(8, '0')); // the last saves stay, as a backup
    return Response.json({ v: next.v });
  }
}

const who = r => { const ip = r.headers.get('cf-connecting-ip') || ''; return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip; };
export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '', ours = env.SITES.split(' ').includes(origin);
    const head = { 'cache-control': 'no-store', vary: 'origin', 'x-content-type-options': 'nosniff', ...(ours ? { 'access-control-allow-origin': origin } : {}) };
    const say = (body, status = 200) => Response.json(body, { status, headers: head }), path = new URL(request.url).pathname, how = request.method;
    if (path !== '/state' && path !== '/unlock' && path !== '/guild') return say({ error: 'not found' }, 404);
    if (!ours) return say({ error: 'not allowed' }, 403);
    if (how === 'OPTIONS') return new Response(null, { status: 204, headers: { ...head, 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-allow-headers': 'authorization, content-type, x-guild', 'access-control-max-age': '86400' } });
    if (!env.PASSWORD) return say({ error: 'no password set' }, 503);
    const plan = env.PLAN.get(env.PLAN.idFromName('main')), read = async () => (await plan.fetch('https://plan/')).json(), now = Date.now();
    const code = async how => (await (await plan.fetch('https://plan/guild', { method: how || 'GET' })).json()).guild;
    if (path === '/unlock') {
      if (how !== 'POST') return say({ error: 'not allowed' }, 405);
      if (env.TRIES && !(await env.TRIES.limit({ key: who(request) })).success) return say({ error: 'slow' }, 429);
      const text = await request.text(); let pw; try { pw = JSON.parse(text.slice(0, 2000)).password; } catch {}
      if (typeof pw !== 'string' || !same(await sign('compare', pw), await sign('compare', env.PASSWORD))) return say({ error: 'wrong' }, 401);
      return say({ key: await makeKey(env.PASSWORD, now), state: { ...(await read()), admin: true, guild: await code() } });
    }
    const admin = await goodKey(env.PASSWORD, (request.headers.get('authorization') || '').replace(/^Bearer /, ''), now);
    if (path === '/guild') return how !== 'POST' ? say({ error: 'not allowed' }, 405) : admin ? say({ guild: await code('POST') }) : say({ error: 'sign in' }, 401);
    if (how === 'GET') {
      const s = await read(); if (admin) return say({ ...s, admin: true, guild: await code() });
      const theirs = request.headers.get('x-guild') || ''; return say(theirs && same(theirs, await code()) ? forAll(s) : { v: s.v, guest: true });
    }
    if (how !== 'PUT') return say({ error: 'not allowed' }, 405);
    if (!admin) return say({ error: 'sign in' }, 401);
    const text = await request.text(); if (text.length > MAX) return say({ error: 'too long' }, 413);
    let j = null; try { j = clean(JSON.parse(text)); } catch {} if (!j) return say({ error: 'not a plan' }, 400);
    const r = await plan.fetch('https://plan/', { method: 'PUT', body: JSON.stringify(j) }); return say(await r.json(), r.status);
  },
};
