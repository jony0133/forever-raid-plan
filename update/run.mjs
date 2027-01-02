// The run every 6 hours: the best log of every spec and the fastest kill of every boss, straight into docs/.
//   node update/run.mjs [boss ...]      only these bosses when some are named; with "replays" only the fastest kills, not the ranking lists
import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
import { login, ask, points, room, count } from './wcl.mjs'; import { readKill, lines } from './log.mjs'; import { hyjal, dress } from './hyjal.mjs'; import { barrow, cooldowns } from './barrow.mjs'; import { damage } from './damage.mjs'; import { casts } from './casts.mjs'; import { debuffs } from './debuffs.mjs';
const at = p => fileURLToPath(new URL('../' + p, import.meta.url)), json = p => JSON.parse(fs.readFileSync(at(p), 'utf8'));
export const BOSS = { bandalar: 3337, 'old-gloomlurker': 3338, gharalis: 3345, kathris: 3346, 'ancient-of-decay': 3344, 'time-lost-battalion': 3339, sylvestris: 3340, 'anara-chillwind': 3341, 'elder-minderel': 3342, 'tracker-stillwind': 3343, council: 3347, nythus: 3348, 'the-wild-king': 3349, ravus: 3485, dellynar: 3487, sonya: 3490, umbrinoth: 3488 };
const CV = 2; // raise it when the cast bars are worked out differently, so that the replays get new ones
const DEEP = new Set(['ravus', 'dellynar', 'sonya', 'umbrinoth']);
// Hyjal Summit is a raid for 20, Barrow Deeps has no fixed size
const raid = id => 'difficulty: 3, partition: 1' + (DEEP.has(id) ? '' : ', size: 20');
const slug = s => s.replace(/ /g, ''), num = v => v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// docs/top.js holds the lists the page shows
export function readTop() { const w = {}; new Function('window', fs.readFileSync(at('docs/top.js'), 'utf8'))(w); return w; }
const writeTop = w => fs.writeFileSync(at('docs/top.js'), Object.keys(w).map(k => `window.${k}=${JSON.stringify(w[k])};\n`).join(''));

const icons = json('update/icons.json'), missing = new Set();
const has = (d, i) => fs.existsSync(at(`docs/rp/${d}/${i}.jpg`));
const spr = i => { let k = icons.sheet.indexOf(i); if (k >= 0) return k; k = icons.barrow.indexOf(i); if (k >= 0) return 336 + k; missing.add(i); return i; };
async function picture(name, to) {
  if (!/^[\w-]+\.jpg$/.test(name) || fs.existsSync(at(to + name))) return;
  for (const d of ['abilities', 'items']) { const r = await fetch(`https://assets.rpglogs.com/img/warcraft/${d}/${name}`).catch(() => null); if (r?.ok && /image/.test(r.headers.get('content-type') || '')) { fs.mkdirSync(at(to), { recursive: true }); fs.writeFileSync(at(to + name), Buffer.from(await r.arrayBuffer())); return; } }
  console.log('  no picture for', name);
}

// The ranking list of one boss: the first log of every spec that has a public report
export function first(list) { return (list?.rankings || []).find(x => x?.report?.code && x.name && x.amount > 0) || null; }
async function tops(id, enc, rows, every) {
  // a spec without a log on this boss so far gets an empty row, which only stays when one is found
  for (const g in rows) for (const r of every.flatMap(b => b[g] || [])) if (!rows[g].some(x => x[0] === r[0] && x[1] === r[1])) rows[g].push([r[0], r[1], '', '', 0, 0, r[6], '', '', []]);
  try { return await fill(id, enc, rows); } finally { for (const g in rows) rows[g] = rows[g].filter(r => r[3]); }
}
async function fill(id, enc, rows) {
  const all = Object.entries(rows).flatMap(([g, l]) => l.map(r => [g, r]));
  const q = all.map(([g, r], i) => `s${i}: characterRankings(className: "${r[1]}", specName: "${slug(r[0])}", metric: ${g === 'heal' ? 'hps' : 'dps'}, ${raid(id)})`).join('\n');
  const e = (await ask(`{ worldData { encounter(id: ${enc}) { ${q} } } }`))?.worldData?.encounter; if (!e) throw Error('no rankings');
  let found = 0; const fresh = [];
  all.forEach(([g, r], i) => { const x = first(e['s' + i]); if (!x) return; found++; const v = num(x.amount) + (g === 'heal' ? ' HPS' : ' DPS'); if (r[2] === x.name && r[3] === x.report.code && r[4] === x.report.fightID) { r[7] = v; return; } fresh.push([r, x, v]); });
  if (found < all.length / 2) throw Error(`only ${found} of ${all.length} specs came back, nothing changed ${said(e.s0)}`);
  const seen = new Map(); let done = 0;
  for (const [r, x, v] of fresh) {
    const k = x.report.code + '|' + x.report.fightID;
    try {
      if (!seen.has(k)) seen.set(k, (await ask('query($code: String, $ids: [Int]) { reportData { report(code: $code) { playerDetails(fightIDs: $ids, includeCombatantInfo: true) } } }', { code: x.report.code, ids: [x.report.fightID] }))?.reportData?.report?.playerDetails);
      const d = seen.get(k), who = Object.values(d?.data?.playerDetails || d?.playerDetails || {}).flat().find(p => p?.name === x.name && p.type === r[1]); if (!who) throw Error('not in the log');
      const tr = (Array.isArray(who.combatantInfo?.gear) ? who.combatantInfo.gear : []).filter(i => (i.slot === 12 || i.slot === 13) && i.id && i.name).map(i => [i.name, String(i.icon || '').replace(/^.*\//, '')]);
      const region = typeof x.server?.region === 'string' ? x.server.region : x.server?.region?.slug;
      Object.assign(r, { 2: x.name, 3: x.report.code, 4: x.report.fightID, 5: who.id, 7: v, 8: String(region || r[8]).toUpperCase(), 9: tr }); done++;
    } catch (err) { if (err.limit) throw err; console.log(`  ${r[0]} ${r[1]}: ${err.message}, the old one stays`); }
  }
  return done;
}

// what Warcraft Logs answered instead of a list
const said = x => '(' + JSON.stringify(x ?? null).slice(0, 300) + ')';
async function fastest(id, enc, { KILLS: kills, COOLDOWNS: cds }) {
  const e = (await ask(`{ worldData { encounter(id: ${enc}) { fightRankings(metric: speed, ${raid(id)}) } } }`))?.worldData?.encounter?.fightRankings;
  const x = (e?.rankings || []).find(x => x?.report?.code); if (!x) throw Error('no fastest kill came back ' + said(e));
  const old = json(`docs/replay/${id}.json`), same = old.r === x.report.code && old.f === x.report.fightID;
  // a replay from before the damage meter, the cast bars or the debuffs
  if (!old.dd || old.cv !== CV || !old.db) try { const log = await readKill(old.r, old.f); old.dd ||= await checked(log, old); old.cb = casts(log, old, spr); old.cv = CV; old.db = debuffs(log, old, spr); console.log('  casts', old.cb.length, 'debuffs', old.db.length); fs.writeFileSync(at(`docs/replay/${id}.json`), JSON.stringify(old)); } catch (e) { if (e.limit || same) throw e; console.log('  the old replay stays as it is:', e.message); }
  if (same) return false;
  const log = await readKill(x.report.code, x.report.fightID); if (log.fight.boss !== enc) throw Error('the log is of another boss');
  let n; if (DEEP.has(id)) n = barrow(id, lines(log), { has, spr }); else { n = dress(hyjal({ ...log, M: json('update/maps.json')[id] }), { has, spr }); n.room = old.room; }
  const why = sound(n, old); if (why) throw Error('the new replay looks wrong (' + why + '), the old one stays');
  n.dd = await checked(log, n); n.cb = casts(log, n, spr); n.cv = CV; n.db = debuffs(log, n, spr);
  fs.writeFileSync(at(`docs/replay/${id}.json`), JSON.stringify(n));
  const g = log.guild || [x.guild?.name || '', x.guild?.faction === 1 ? 1 : 0]; kills[id] = [...g, n.r, n.f, n.dur]; if (DEEP.has(id)) cds[id] = cooldowns(n); return true;
}
// The damage meter, compared with the total Warcraft Logs shows for the same kill
async function checked(log, n) {
  const dd = damage(log, n), all = dd.reduce((s, d) => s + d[1].reduce((a, b) => a + b, 0), 0);
  const t = (await ask('query($code: String, $ids: [Int]) { reportData { report(code: $code) { table(fightIDs: $ids, dataType: DamageDone) } } }', { code: log.code, ids: [log.fid] }))?.reportData?.report?.table?.data?.entries || [];
  const theirs = t.reduce((s, e) => s + (e.total || 0), 0); console.log('  damage', all, 'on Warcraft Logs', theirs, 'players', dd.length, '/', t.length);
  if (theirs && Math.abs(all / theirs - 1) > .05) throw Error('the damage does not match Warcraft Logs'); return dd;
}
// A replay is only taken when it has a raid, the boss, movement inside the room and casts
export function sound(n, old) {
  const ps = n.a.filter(a => a[0] !== 'Boss' && a[0] !== 'NPC').length, frames = n.p[0]?.length / 2; if (ps < 10) return ps + ' players'; if (!n.a.some(a => a[0] === 'Boss')) return 'no boss';
  if (!(n.dur > 20 && n.dur < 1200)) return 'length ' + n.dur; if (Math.abs(frames * n.dt / 1000 - n.dur) > 2) return 'frames'; if (n.cs.length < 100) return 'casts'; if (n.p.some(p => p.some(v => !Number.isFinite(v)))) return 'places';
  const b = n.a.findIndex(a => a[0] === 'Boss'), o = old.a.findIndex(a => a[0] === 'Boss'), mid = (r, i) => [0, 1].map(k => r.p[i].filter((_, j) => j % 2 === k).sort((x, y) => x - y)[r.p[i].length >> 2] - (r.room ? r.room[1 + k] : 0));
  if (n.room && old.room) { const p = mid(n, b), q = mid(old, o); if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 200) return 'the boss stands somewhere else'; }
  return '';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { WCL_ID, WCL_SECRET } = process.env, lists = !process.argv.includes('replays'), only = process.argv.slice(2).filter(x => x !== 'replays');
  if (!WCL_ID || !WCL_SECRET) { console.log('::notice::The Warcraft Logs key is not set yet (secrets WCL_ID and WCL_SECRET), so nothing was updated.'); process.exit(0); }
  await login(WCL_ID, WCL_SECRET); const w = readTop(), bad = []; console.log('points', JSON.stringify(await points()));
  for (const id in BOSS) {
    if (only.length && !only.includes(id)) continue; const did = [];
    try { await room(lists ? 30 : 3, 120); } catch (e) { bad.push(id); console.log(id + ':', e.message); break; }
    try { did.push((await fastest(id, BOSS[id], w)) ? 'new fastest kill' : 'same fastest kill'); } catch (e) { bad.push(id); did.push('fastest kill: ' + e.message); if (e.limit) break; }
    if (lists) try { did.push(await tops(id, BOSS[id], w.TOP1[id], Object.values(w.TOP1)) + ' new top logs'); } catch (e) { bad.push(id); did.push('top logs: ' + e.message); if (e.limit) break; }
    console.log(id + ':', did.join(', '));
  }
  for (const b of Object.values(w.TOP1)) for (const l of Object.values(b)) for (const r of l) for (const t of r[9] || []) if (t[1] && !w.TRI[t[1]]) await picture(t[1], 'docs/icons/tr/');
  for (const i of missing) await picture(i + '.jpg', 'docs/icons/x/');
  writeTop(w); console.log('asked', count.asked, 'times, points', JSON.stringify(await points().catch(() => null)));
  if (bad.length) { console.log('::error::Not everything was updated: ' + [...new Set(bad)].join(', ')); process.exitCode = 1; }
}
