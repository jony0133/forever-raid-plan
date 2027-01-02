// Every debuff on a player: [[from, to, place in the replay's list, spell, [[time, stacks], ...]], ...], times in tenths of a second. The stacks are only there when it stacked.
export function debuffs({ F, fight, ev }, replay, spr = i => i) {
  const at = new Map(); for (const p of F.friendlies) { const i = replay.n.findIndex((n, i) => n === p.name && replay.a[i][0] === p.type); if (i >= 0) at.set(p.id, i); }
  const T = e => Math.max(0, Math.round((e.timestamp - fight.start_time) / 100)), last = Math.round(replay.dur * 10), on = new Map(), seen = new Set(), out = [];
  const close = (k, t) => { const o = on.get(k); if (!o) return; on.delete(k); if (t > o.s) out.push([o.s, t, o.i, o.g, ...(o.n.length ? [o.n] : [])]); };
  for (const e of ev) {
    const m = /^(apply|remove|refresh)debuff(stack)?$/.exec(e.type), i = at.get(e.targetID); if (!m || i === undefined || !e.ability?.name || /\[DNT\]/.test(e.ability.name)) continue;
    const g = e.ability.guid, k = i + '|' + g, t = T(e), who = e.sourceID + '.' + (e.sourceInstance || 0); let o = on.get(k);
    if (!o) { if (m[1] === 'remove' && !m[2] && seen.has(k)) continue; on.set(k, o = { s: m[1] === 'apply' && !m[2] ? t : seen.has(k) ? t : 0, i, g, n: [], by: new Set() }); } // it was there before the pull
    seen.add(k); if (!replay.ab[g]) replay.ab[g] = [e.ability.name, spr(String(e.ability.abilityIcon || '').replace(/\.jpg$/, ''))];
    if (m[2]) { o.n.push([t, e.stack || 1]); o.by.add(who); } else if (m[1] !== 'remove') o.by.add(who); else { o.by.delete(who); if (!o.by.size) close(k, t); }
  }
  for (const k of [...on.keys()]) close(k, last);
  return out.sort((a, b) => a[0] - b[0]);
}
