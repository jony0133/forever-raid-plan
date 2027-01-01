// The small server behind the page, a Cloudflare Worker. It keeps the roster and the edited texts of every guild, and lets only people
// who know a guild's password change them. A guild is opened by the code in its link (header x-guild). Without a code only the first
// guild can sign in; its password is a secret of the Worker (PASSWORD). The other guilds choose theirs when they start.
//   GET  /state   with the guild's code the edited texts; with a key also the roster and the code; without either { v, guest }
//   POST /new     { name, password, crest, color } -> { key, state }, an empty guild of its own
//   POST /guild   with a key: a new code, the old one ends
//   POST /unlock  { password } -> { key, state }
//   PUT  /state   { base, roster, ovr } -> { v }, or 409 with the newer state when somebody saved in between
//   GET  /the-guild/<code>/<boss>   the link to share: chats read the guild's name and emblem here, people go on to the page
//   GET  /<code>/emblem             the guild's picture
const DAY = 86400e3, KEY_DAYS = 90, MAX = 900000, KEEP = 20, NEW_A_DAY = 200;
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sign = async (secret, text) => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(text)));
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
// A key says until when it is good and is signed with the password, so a new password ends all old keys.
export const makeKey = async (pw, now) => { const until = String(now + KEY_DAYS * DAY); return until + '.' + await sign(pw, 'key ' + until); };
export const goodKey = async (pw, key, now) => { const m = /^(\d{13})\.([0-9a-f]{64})$/.exec(key || ''); return !!m && +m[1] > now && same(m[2], await sign(pw, 'key ' + m[1])); };

// The password of a guild is kept as a salted hash
export const hash = async (pw, salt) => hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 10000 }, await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']), 256));
// A code looks like a GUID. Its first 12 digits say which guild it is and stay, the rest is the secret part.
const room = code => code.replace(/-/g, '').slice(0, 12);
export const makeCode = id => { const x = (id || '') + hex(crypto.getRandomValues(new Uint8Array(16))), h = x.slice(0, 32); return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-'); };

// Only plain records come in: the lists of the roster, and texts under short names. Guilds do not know each other, so whatever the page
// puts into its markup as it is (places, colours, names of pictures, links) has to be harmless.
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => typeof v === 'string' && v.length <= n;
const plain = v => v === null || typeof v === 'boolean' || Number.isFinite(v) || (typeof v === 'string' && v.length < 200 && !/[<>"'&]/.test(v));
const people = (v, n) => v === undefined || (Array.isArray(v) && v.length <= n && v.every(x => Array.isArray(x) && x.length <= 9 && Number.isInteger(x[0]) && Number.isInteger(x[1]) && x.every(y => y === null || typeof y === 'number' || str(y, 80))));
const FREE = new Set(['lab', 's', 'legend']); // the texts of a map, the page writes them as text
const map = (v, free) => Array.isArray(v) ? v.map(x => map(x, free)) : obj(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => plain(k)).map(([k, x]) => [k, map(x, FREE.has(k))])) : free && typeof v === 'string' ? v : plain(v) ? v : null;
export const look = m => ({ name: str(m.name, 40) ? m.name.trim() : '', crest: str(m.crest, 90000) && /^data:image\/(png|webp|jpeg);base64,[\w+/=]+$/.test(m.crest) ? m.crest : '', color: str(m.color, 7) && /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '' });
function text(k, v) {
  if (k === 'guild|look') return obj(v.m) ? { m: look(v.m) } : null;
  if (k.startsWith('map|')) return obj(v.m) ? { m: map(v.m) } : null;
  if (k.startsWith('asg|')) return Array.isArray(v.a) && v.a.every(x => Array.isArray(x) && x.length === 2 && /^[a-z]{1,12}$/.test(x[0]) && typeof x[1] === 'string') ? { a: v.a } : null;
  if (v.u !== undefined && !(typeof v.u === 'string' && /^https?:\/\/[^\s"'<>]+$/.test(v.u))) { v = { ...v }; delete v.u; }
  return v;
}
export function clean(j) {
  if (!obj(j) || !Number.isInteger(j.base) || !obj(j.roster) || !obj(j.ovr)) return null;
  const r = j.roster; if (!str(r.title, 200) || !str(r.src ?? '', 300) || !Array.isArray(r.slots)) return null;
  if (!people(r.slots, 100) || !people(r.tenp, 100) || !people(r.bench, 300) || !people(r.tenb, 300)) return null;
  if (r.tens !== undefined && !(Array.isArray(r.tens) && r.tens.length >= 1 && r.tens.length <= 10 && r.tens.every(t => Array.isArray(t) && people(t, 40)))) return null;
  if (Object.keys(j.ovr).length > 3000 || !Object.entries(j.ovr).every(([k, v]) => k.length <= 120 && k !== '__proto__' && obj(v))) return null;
  const roster = {}; for (const k of ['title', 'src', 'slots', 'tens', 'tenp', 'bench', 'tenb']) if (r[k] !== undefined) roster[k] = r[k];
  return { base: j.base, roster, ovr: Object.fromEntries(Object.entries(j.ovr).map(([k, v]) => [k, text(k, v)]).filter(x => x[1])) };
}
// What the guild gets: no roster, and none of the texts and marks that belong to it.
export const forAll = s => ({ v: s.v, blank: s.blank, ovr: s.ovr && Object.fromEntries(Object.entries(s.ovr).filter(([k]) => !/^(ra|flex|overview\|.*)$/.test(k))) });

// One of these holds the plan of one guild. All reads and saves of a plan go through it one by one, so no save is lost.
export class Plan {
  constructor(ctx) { this.store = ctx.storage; }
  async fetch(request) {
    const path = new URL(request.url).pathname, get = request.method === 'GET', j = get ? null : await request.json();
    if (path === '/who') return Response.json({ guild: await this.store.get('guild'), pass: await this.store.get('pass') });
    if (path === '/count') { // how many guilds were started today
      const c = await this.store.get('count'), n = c && c.day === j.day ? c.n : 0;
      if (n < NEW_A_DAY) await this.store.put({ count: { day: j.day, n: n + 1 } }); return Response.json({ ok: n < NEW_A_DAY });
    }
    if (path === '/make') {
      if (await this.store.get('guild')) return Response.json({}, { status: 409 });
      await this.store.put(j); return Response.json({});
    }
    if (path === '/guild') {
      let code = get && await this.store.get('guild');
      if (!code) await this.store.put({ guild: code = makeCode(j && j.id) });
      return Response.json({ guild: code });
    }
    const now = (await this.store.get('now')) || { v: 0 };
    if (get) return Response.json(now);
    if (j.base !== now.v) return Response.json({ state: now }, { status: 409 });
    const next = { v: now.v + 1, at: Date.now(), blank: now.blank, roster: j.roster, ovr: j.ovr };
    await this.store.put({ now: next, ['old-' + String(next.v).padStart(8, '0')]: next });
    if (next.v > KEEP) await this.store.delete('old-' + String(next.v - KEEP).padStart(8, '0')); // the last saves stay, as a backup
    return Response.json({ v: next.v });
  }
}

// The link to share. A chat reads this page for its preview and stops, a browser goes on to the real one.
const CODE = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', SHARE = new RegExp(`^/[^/]{1,80}/(${CODE})(?:/([a-z][a-z0-9-]{0,40}))?/?$`), EMBLEM = new RegExp(`^/(${CODE})/emblem$`);
const safe = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), named = p => p.split('-').map(w => /^(the|of|and)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1)).join(' ').replace(/^the/, 'The');
// The bosses, each with its picture in docs/card
const BOSS = { bandalar: 'Bandalar', 'old-gloomlurker': 'Old Gloomlurker', gharalis: 'Gharalis the Abyssal', kathris: 'Kathris the Haunted', 'ancient-of-decay': 'Ancient of Decay', 'time-lost-battalion': 'Time-Lost Battalion', sylvestris: 'Sylvestris & Stormwraith', 'anara-chillwind': 'Anara Chillwind', 'elder-minderel': 'Elder Minderel', 'tracker-stillwind': 'Tracker Stillwind', council: 'Council of Thorns', nythus: 'Nythus the Dreambound', 'the-wild-king': 'The Wild King', barrow: 'Barrow Deeps', ravus: 'Ravus and Darlissa', dellynar: "Del'lynar Songwood", sonya: 'Sonya Darkhallow', umbrinoth: 'Umbrinoth' };
export function preview(m, to, spot, image, page) {
  const play = /^playable-test-?(.*)$/.exec(spot), id = play ? play[1] || 'bandalar' : spot, boss = BOSS[id], what = (boss || (/dummy$/.test(id) ? 'Target Dummy' : id && named(id.replace(/-+$/, '')))) + (play ? ' practice fight' : '');
  const t = safe((spot ? what + ' | ' : '') + m.name), u = safe(to); if (boss) image = page + 'card/' + id + '.jpg';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${t}</title><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width"><meta name="theme-color" content="${m.color || '#f1d589'}"><meta property="og:type" content="website"><meta property="og:site_name" content="Forever raid plan &amp; play test"><meta property="og:title" content="${t}">${image ? `<meta property="og:image" content="${safe(image)}">` : ''}${boss ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : ''}<meta name="twitter:card" content="${boss ? 'summary_large_image' : 'summary'}"><meta http-equiv="refresh" content="0;url=${u}"><style>html{background:#0b0b0e}a{color:#f1d589;font:16px sans-serif}</style></head><body><a href="${u}">${t}</a></body></html>`;
}

const caller = r => { const ip = r.headers.get('cf-connecting-ip') || ''; return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip; };
const planOf = (env, name) => async path => (await env.PLAN.get(env.PLAN.idFromName(name)).fetch('https://plan' + path, { method: 'GET' })).json();
async function shared(request, env) {
  const { origin, pathname } = new URL(request.url), a = SHARE.exec(pathname), b = EMBLEM.exec(pathname), code = (a || b || [])[1]; if (!code) return null;
  let plan = planOf(env, 'g:' + room(code)), known = (await plan('/who')).guild; if (!known) { plan = planOf(env, 'main'); known = (await plan('/guild')).guild; }
  const s = known && same(known, code) ? await plan('/') : null, m = look(((s && s.ovr || {})['guild|look'] || {}).m || {});
  const head = { 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' }, body = x => request.method === 'HEAD' ? null : x;
  if (b) {
    if (!m.crest) return new Response(null, { status: 404, headers: head }); const [, kind, data] = /^data:([^;]+);base64,(.*)$/.exec(m.crest);
    return new Response(body(Uint8Array.from(atob(data), c => c.charCodeAt(0))), { headers: { ...head, 'content-type': kind, 'cache-control': 'public, max-age=86400' } });
  }
  const to = env.PAGE + '?g=' + code + (a[2] ? '#' + a[2] : ''); if (!m.name) return new Response(null, { status: 302, headers: { ...head, location: to } });
  return new Response(body(preview(m, to, a[2] === 'overview' ? '' : a[2], m.crest && `${origin}/${code}/emblem?v=${s.v}`, env.PAGE)), { headers: { ...head, 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'no-referrer' } });
}
const HOW = { '/state': ['GET', 'PUT'], '/unlock': ['POST'], '/guild': ['POST'], '/new': ['POST'] };
export default {
  async fetch(request, env) {
    const share = /^(GET|HEAD)$/.test(request.method) && env.PAGE && await shared(request, env); if (share) return share;
    const origin = request.headers.get('origin') || '', ours = env.SITES.split(' ').includes(origin);
    const head = { 'cache-control': 'no-store', vary: 'origin', 'x-content-type-options': 'nosniff', ...(ours ? { 'access-control-allow-origin': origin } : {}) };
    const say = (body, status = 200) => Response.json(body, { status, headers: head }), path = new URL(request.url).pathname, how = request.method;
    if (!Object.hasOwn(HOW, path)) return say({ error: 'not found' }, 404);
    if (!ours) return say({ error: 'not allowed' }, 403);
    if (how === 'OPTIONS') return new Response(null, { status: 204, headers: { ...head, 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-allow-headers': 'authorization, content-type, x-guild', 'access-control-max-age': '86400' } });
    if (!env.PASSWORD) return say({ error: 'no password set' }, 503);
    if (!HOW[path].includes(how)) return say({ error: 'not allowed' }, 405);
    const now = Date.now(), at = name => async (path = '/', body, method = body ? 'POST' : 'GET') => env.PLAN.get(env.PLAN.idFromName(name)).fetch('https://plan' + path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    const many = async lim => !!lim && !(await lim.limit({ key: caller(request) })).success, main = at('main');

    if (path === '/new') {
      if (await many(env.STARTS)) return say({ error: 'slow' }, 429);
      const t = await request.text(); let j = null; if (t.length < 100000) try { j = JSON.parse(t); } catch {}
      const m = obj(j) ? look(j) : {}; if (!m.name || !str(j.password, 200) || j.password.length < 5) return say({ error: 'not a guild' }, 400);
      if (!(await (await at('count')('/count', { day: Math.floor(now / DAY) })).json()).ok) return say({ error: 'full' }, 429);
      const guild = makeCode(), salt = makeCode(), pass = { salt, hash: await hash(j.password, salt) };
      const state = { v: 1, at: now, blank: true, roster: { title: 'Raid', src: '', slots: [] }, ovr: { 'guild|look': { m } } };
      if (!(await at('g:' + room(guild))('/make', { guild, pass, now: state })).ok) return say({ error: 'try again' }, 500);
      return say({ key: await makeKey(pass.hash, now), state: { ...state, admin: true, guild } });
    }

    // whose plan is it: the guild of the code, or the first guild
    const theirs = request.headers.get('x-guild') || ''; let plan = main, secret = env.PASSWORD, pass = null, inside = false;
    if (/^[0-9a-f-]{36}$/.test(theirs)) {
      const g = at('g:' + room(theirs)), w = await (await g('/who')).json();
      if (w.guild) { if (same(w.guild, theirs)) { plan = g; pass = w.pass; secret = pass.hash; inside = true; } }
      else inside = same((await (await main('/guild')).json()).guild, theirs);
    }
    const read = async () => (await plan()).json(), code = async () => (await (await plan('/guild')).json()).guild;
    if (path === '/unlock') {
      if (await many(env.TRIES)) return say({ error: 'slow' }, 429);
      const t = await request.text(); let pw; try { pw = JSON.parse(t.slice(0, 2000)).password; } catch {}
      if (typeof pw !== 'string' || !(pass ? same(await hash(pw, pass.salt), pass.hash) : same(await sign('compare', pw), await sign('compare', env.PASSWORD)))) return say({ error: 'wrong' }, 401);
      return say({ key: await makeKey(secret, now), state: { ...(await read()), admin: true, guild: await code() } });
    }
    const admin = await goodKey(secret, (request.headers.get('authorization') || '').replace(/^Bearer /, ''), now);
    if (path === '/guild') return admin ? say(await (await plan('/guild', { id: pass ? room(theirs) : '' })).json()) : say({ error: 'sign in' }, 401);
    if (how === 'GET') { const s = await read(); return say(admin ? { ...s, admin: true, guild: await code() } : inside ? forAll(s) : { v: s.v, guest: true }); }
    if (!admin) return say({ error: 'sign in' }, 401);
    const t = await request.text(); if (t.length > MAX) return say({ error: 'too long' }, 413);
    let j = null; try { j = clean(JSON.parse(t)); } catch {} if (!j) return say({ error: 'not a plan' }, 400);
    const r = await plan('/', j, 'PUT'); return say(await r.json(), r.status);
  },
};
