// Reads one kill from Warcraft Logs and hands it over the way the two replay builders want it.
import { ask } from './wcl.mjs';
const HEAD = `query($code: String, $ids: [Int]) { reportData { report(code: $code) { guild { name faction { name } }
  fights(fightIDs: $ids) { id encounterID name kill startTime endTime friendlyPlayers friendlySpecs friendlyPets { id } enemyNPCs { id gameID } enemyPets { id gameID } }
  masterData { actors { id gameID name type subType petOwner } abilities { gameID name icon type } } } } }`;
const EVENTS = `query($code: String, $ids: [Int], $from: Float, $to: Float, $side: HostilityType) { reportData { report(code: $code) { events(fightIDs: $ids, startTime: $from, endTime: $to, dataType: All, hostilityType: $side, includeResources: true, limit: 10000) { data nextPageTimestamp } } } }`;

export async function readKill(code, fid) {
  const rep = (await ask(HEAD, { code, ids: [fid] }))?.reportData?.report, f = rep?.fights?.[0]; if (!f) throw Error('the log ' + code + ' has no fight ' + fid);
  const side = async side => { const out = []; let from = f.startTime; for (let n = 0; from != null; n++) { if (n > 60) throw Error('too many pages'); const e = (await ask(EVENTS, { code, ids: [fid], from, to: f.endTime, side }))?.reportData?.report?.events; if (!e) throw Error('no events'); out.push(...e.data); from = e.nextPageTimestamp; } return out; };
  return shape(code, fid, rep, f, join(await side('Friendlies'), await side('Enemies')));
}
// Both sides share many events: each one is kept as often as the side that has it most.
export function join(a, b) {
  const n = new Map(); for (const e of a) { const k = JSON.stringify(e); n.set(k, (n.get(k) || 0) + 1); }
  const more = b.filter(e => { const k = JSON.stringify(e), c = n.get(k) || 0; if (c) n.set(k, c - 1); return !c; });
  return [...a, ...more].map((e, i) => [e, i]).sort((x, y) => x[0].timestamp - y[0].timestamp || x[1] - y[1]).map(x => x[0]);
}
const jpg = s => String(s || '').replace(/^.*\//, '');
export function shape(code, fid, rep, f, raw) {
  const act = new Map(rep.masterData.actors.map(a => [a.id, a])), abl = new Map(rep.masterData.abilities.map(a => [a.gameID, a])), at = '.' + fid + '.';
  const spec = new Map((f.friendlyPlayers || []).map((id, i) => [id, String(f.friendlySpecs?.[i] || '').split('-').pop()]));
  const pets = new Set((f.friendlyPets || []).map(p => p.id)), ours = new Set([...spec.keys(), ...pets]);
  const friendlies = [...spec].map(([id, s]) => { const a = act.get(id) || {}; return { id, name: a.name || '', type: a.subType || '', icon: (a.subType || '') + (s && s !== a.subType ? '-' + s : ''), fights: at }; });
  const foe = l => (l || []).map(p => { const a = act.get(p.id) || {}; return { id: p.id, name: a.name || '', type: a.subType === 'Boss' ? 'Boss' : a.type === 'Pet' ? 'Pet' : 'NPC', guid: a.gameID || p.gameID, petOwner: a.petOwner, fights: at }; });
  const enemies = foe(f.enemyNPCs), ability = id => { const a = abl.get(id); return { guid: id, name: a?.name || '', type: +a?.type || 1, abilityIcon: jpg(a?.icon) }; };
  const ev = raw.map(e => ({ ...e, ...(e.sourceID != null ? { sourceIsFriendly: e.sourceIsFriendly ?? ours.has(e.sourceID) } : {}), ...(e.targetID != null ? { targetIsFriendly: e.targetIsFriendly ?? ours.has(e.targetID) } : {}), ...(e.ability ? {} : e.abilityGameID != null ? { ability: ability(e.abilityGameID) } : {}), ...(e.auras ? { auras: e.auras.map(u => ({ ...u, icon: jpg(u.icon), name: u.name || ability(u.ability).name })) } : {}) }));
  const g = rep.guild, fight = { id: f.id, boss: f.encounterID, name: f.name, start_time: f.startTime, end_time: f.endTime };
  const F = { friendlies, enemies, enemyPets: foe(f.enemyPets), friendlyPets: [...pets].map(id => ({ id, name: act.get(id)?.name || '', petOwner: act.get(id)?.petOwner, fights: at })) };
  return { code, fid, F, fight, ev, guild: g ? [g.name, g.faction?.name === 'Horde' ? 1 : 0] : null };
}
// The log as the Barrow Deeps builder reads it: one line per event.
export function lines({ code, fid, F, fight, ev }) {
  const ab = {}, L = [], v = x => x == null || x === 0 ? '' : x;
  for (const e of ev) {
    const id = e.ability?.guid ?? ''; if (e.ability) ab[id] = [e.ability.name, e.ability.abilityIcon, e.ability.type];
    L.push([Math.round(e.timestamp - fight.start_time), e.type === 'combatantinfo' ? 'CI' : e.type, v(e.sourceID), v(e.sourceInstance), v(e.targetID), v(e.targetInstance), id, v(e.amount), '', '', '', v(e.x), v(e.y), e.x == null ? '' : v(e.resourceActor), e.maxHitPoints ? e.hitPoints : '', v(e.maxHitPoints), '', e.sourceMarker ?? '', e.targetMarker ?? '', ''].join('|'));
  }
  return { c: code, fid, len: (fight.end_time - fight.start_time) / 1000, fr: F.friendlies.map(x => [x.id, x.name, x.type, x.icon]), en: F.enemies.map(x => [x.id, x.name, x.type, x.guid]), ab, L, spec: {} };
}
