// Who did how much damage in a kill: [[place in the replay's list, [damage in second 0, 1, 2...], [[spell, damage], ...]], ...], the most first.
// Pets and totems count for their owner, absorbed damage counts too.
// Damage to the own raid does not: Warcraft Logs adds what mind-controlled raiders take, so on Ravus it shows about 2% more.
export function damage({ F, fight, ev }, replay) {
  const at = new Map(), owner = new Map((F.friendlyPets || []).map(p => [p.id, p.petOwner])), name = new Map(F.friendlies.map(p => [p.id, p]));
  for (const p of F.friendlies) { const i = replay.n.findIndex((n, i) => n === p.name && replay.a[i][0] === p.type); if (i >= 0) at.set(p.id, i); }
  const long = Math.ceil(replay.dur), D = new Map();
  for (const e of ev) {
    if (e.type !== 'damage' || e.targetIsFriendly !== false) continue;
    const who = name.has(e.sourceID) ? e.sourceID : owner.get(e.sourceID), i = at.get(who), v = (e.amount || 0) + (e.absorbed || 0); if (i === undefined || !v) continue;
    if (!D.has(i)) D.set(i, [new Array(long).fill(0), {}, 0]);
    const d = D.get(i), pet = who !== e.sourceID, spell = pet ? 'Pet' : e.ability?.name || 'Other';
    d[0][Math.max(0, Math.min(long - 1, Math.floor((e.timestamp - fight.start_time) / 1000)))] += v; d[1][spell] = (d[1][spell] || 0) + v; d[2] += v;
  }
  if (D.size < 5) throw Error('damage of only ' + D.size + ' players');
  return [...D].sort((a, b) => b[1][2] - a[1][2]).map(([i, d]) => [i, d[0], Object.entries(d[1]).sort((a, b) => b[1] - a[1]).slice(0, 6)]);
}
