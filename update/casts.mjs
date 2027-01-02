// When everybody cast something that takes time: [[start, end, place in the replay's list, spell, finished], ...], times in tenths of a second.
// The log says when a cast begins and when it lands. A cast that never lands was stopped: by a kick, by the next cast, by death, or by moving,
// which the log does not say, so then it runs for as long as this spell normally takes.
const CHANNEL = { 'Arcane Missiles': 5, 'Mind Flay': 3, 'Drain Life': 5, 'Drain Soul': 15, 'Drain Mana': 5, 'Health Funnel': 10, Blizzard: 8, 'Rain of Fire': 8, Hellfire: 15, Hurricane: 10, Tranquility: 10, Volley: 6, Evocation: 8, 'First Aid': 8 };
export function casts({ fight, ev }, replay, spr = i => i) {
  const T = e => (e.timestamp - fight.start_time) / 100, key = (id, n) => id + '.' + (n || 0), name = e => e.ability.name, auto = /^(Melee|Auto Shot|Shoot)$|\[DNT\]/;
  // who is who: the replay already holds every landed cast, with its time and its spell
  const at = new Map(), votes = new Map(); for (const c of replay.cs) { const k = c[0] + '|' + c[3]; at.set(k, [...(at.get(k) || []), c[1]]); }
  for (const e of ev) if (e.type === 'cast' && e.ability && e.sourceID != null) { const l = at.get(Math.round(T(e)) + '|' + e.ability.guid); if (l?.length !== 1) continue; const k = key(e.sourceID, e.sourceInstance), v = votes.get(k) || new Map(); votes.set(k, v.set(l[0], (v.get(l[0]) || 0) + 1)); }
  const who = new Map([...votes].map(([k, v]) => [k, [...v].sort((a, b) => b[1] - a[1])[0][0]]));
  const mine = new Map(), all = []; // the cast each of them is in
  const end = (k, t, ok) => { const c = mine.get(k); if (!c) return; mine.delete(k); c.e = c.tick && !ok ? c.tick : t; c.ok = ok; };
  for (const e of ev) {
    const t = T(e), k = key(e.sourceID, e.sourceInstance);
    if (e.type === 'death') end(key(e.targetID, e.targetInstance), t, 0);
    else if (e.type === 'interrupt') end(key(e.targetID, e.targetInstance), t, 0);
    else if (!e.ability || auto.test(name(e)) || !who.has(k)) continue;
    else if (e.type === 'begincast') { end(k, null, 0); const c = { i: who.get(k), s: t, n: name(e), a: e.ability, host: e.sourceIsFriendly === false, next: null }; mine.set(k, c); all.push(c); }
    else if (e.type === 'cast') {
      const c = mine.get(k); if (c && !c.chan && c.n === name(e)) { if (t - c.s < 200) end(k, t, 1); else end(k, null, 0); }
      const o = mine.get(k); if (o?.chan && o.n === name(e) && t - (o.tick || o.s) < 15 && t - o.s < o.chan + 3) { o.tick = t; continue; } // every missile of Arcane Missiles is a cast of its own
      const long = e.sourceIsFriendly !== false && CHANNEL[name(e)]; if (long) { const c = { i: who.get(k), s: t, n: name(e), a: e.ability, chan: long * 10 }; end(k, null, 0); mine.set(k, c); all.push(c); }
    } else if (/^remove(de)?buff$/.test(e.type)) { const c = mine.get(k); if (c?.chan && c.n === name(e) && t > c.s + 2) end(k, t, 1); }
  }
  const took = {}; for (const c of all) if (c.ok && !c.chan) (took[c.n] ||= []).push(c.e - c.s);
  const usual = n => { const l = took[n]?.sort((a, b) => a - b); return l ? l[l.length >> 1] : 0; };
  const per = new Map(); for (const c of all) { const p = per.get(c.i); if (p) p.next = c.s; per.set(c.i, c); }
  const out = [], last = replay.dur * 10;
  for (const c of all) {
    const long = c.chan || usual(c.n); if (c.chan) { c.e = Math.min(c.e ?? c.tick ?? Infinity, c.s + long + 3); c.ok = 2; } else if (c.e == null) { if (!long) continue; c.e = c.s + long; }
    c.e = Math.min(c.e, c.next ?? Infinity, last); const s = Math.round(c.s), e = Math.round(c.e); if (e - s < 2 || s < 0) continue;
    const g = c.a.guid; if (!replay.ab[g]) replay.ab[g] = [c.n, spr(String(c.a.abilityIcon || '').replace(/\.jpg$/, ''))];
    out.push([s, e, c.i, g, c.ok || 0, ...(c.ok ? [] : [Math.round(c.s + Math.max(long, c.e - c.s))])]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
