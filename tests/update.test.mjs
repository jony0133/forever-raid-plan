import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { enough } from '../update/wcl.mjs'; import { join } from '../update/log.mjs'; import { cooldowns } from '../update/barrow.mjs'; import { damage } from '../update/damage.mjs'; import { casts } from '../update/casts.mjs'; import { debuffs } from '../update/debuffs.mjs'; import { first, sound, readTop, BOSS } from '../update/run.mjs';
const replay = b => JSON.parse(fs.readFileSync(new URL(`../docs/replay/${b}.json`, import.meta.url)));
test('both sides of a log become one list without doubles', () => {
  const a = { timestamp: 1, type: 'cast' }, b = { timestamp: 2, type: 'damage' }, c = { timestamp: 3, type: 'cast' };
  assert.deepEqual(join([a, b, b], [b, c]), [a, b, b, c]);
});
test('the first ranking with a public report is taken', () => {
  assert.equal(first({ rankings: [{ name: 'a', amount: 1, report: null }, { name: 'b', amount: 1, report: { code: 'x' } }] }).name, 'b'); assert.equal(first(null), null);
});
test('every boss has a replay, a top list and a fastest kill, and they belong together', () => {
  const w = readTop();
  for (const b in BOSS) { const r = replay(b); assert.equal(sound(r, r), '', b); assert.ok(w.TOP1[b].dps.length, b); assert.deepEqual(w.KILLS[b].slice(2), [r.r, r.f, r.dur], b); }
  for (const b in w.COOLDOWNS) assert.deepEqual(cooldowns(replay(b)), w.COOLDOWNS[b], b);
});
test('damage goes to the right player and second', () => {
  const F = { friendlies: ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({ id: i + 1, name, type: 'Mage' })), friendlyPets: [{ id: 9, petOwner: 2 }] }, r = { dur: 2.4, n: ['Boss', 'B', 'A', 'C', 'D', 'E'], a: [['Boss', 'x'], ...Array(5).fill(['Mage', 'Fire'])] };
  const hit = (s, t, amount, o) => ({ type: 'damage', sourceID: s, timestamp: 1000 + t, amount, targetIsFriendly: false, ability: { name: 'Fireball' }, ...o });
  const d = damage({ F, fight: { start_time: 1000 }, ev: [hit(1, 100, 50), hit(1, 2350, 5, { absorbed: 5 }), hit(2, 1500, 70), hit(9, 1500, 30), hit(1, 1, 999, { targetIsFriendly: true }), hit(7, 1, 999), hit(3, 0, 3), hit(4, 0, 2), hit(5, 0, 1)] }, r);
  assert.deepEqual(d.slice(0, 2), [[1, [0, 100, 0], [['Fireball', 70], ['Pet', 30]]], [2, [50, 0, 10], [['Fireball', 60]]]]); assert.equal(d.length, 5);
});
test('a broken replay is refused', () => { const r = replay('ravus'); assert.notEqual(sound({ ...r, cs: [] }, r), ''); assert.notEqual(sound({ ...r, a: r.a.slice(0, 5) }, r), ''); });
test('the update waits when the hourly allowance is nearly used up', () => {
  const p = { limitPerHour: 1000, pointsSpentThisHour: 100, databaseLimitPerHour: 250, databasePointsSpentThisHour: 100 };
  assert.ok(enough(p, 30, 120)); assert.ok(!enough({ ...p, databasePointsSpentThisHour: 230 }, 30, 120)); assert.ok(!enough({ ...p, pointsSpentThisHour: 900 }, 30, 120));
});

test('cast bars: landed, stopped, kicked, channelled', () => {
  const E = (t, type, s, guid, name, x = {}) => ({ timestamp: 1000 + t, type, sourceID: s, sourceIsFriendly: s !== 9, ability: { guid, name, abilityIcon: 'i.jpg' }, ...x });
  const ev = [E(0, 'begincast', 9, 5, 'Chaos'), E(2000, 'cast', 9, 5, 'Chaos'), E(3000, 'begincast', 9, 5, 'Chaos'), E(4000, 'begincast', 1, 7, 'Bolt'), E(4500, 'interrupt', 1, 8, 'Kick', { targetID: 9 }), E(6500, 'cast', 1, 7, 'Bolt'), E(7000, 'begincast', 1, 7, 'Bolt'), E(8000, 'begincast', 1, 7, 'Bolt'), E(10500, 'cast', 1, 7, 'Bolt'), E(11000, 'cast', 1, 6, 'Mind Flay'), E(12500, 'removedebuff', 1, 6, 'Mind Flay', { targetID: 9 }), E(13000, 'begincast', 1, 7, 'Bolt')];
  const r = { dur: 20, ab: {}, cs: [[20, 1, -1, 5], [65, 0, 1, 7], [105, 0, 1, 7], [110, 0, 1, 6]] };
  assert.deepEqual(casts({ fight: { start_time: 1000 }, ev }, r), [[0, 20, 1, 5, 1], [30, 45, 1, 5, 0, 50], [40, 65, 0, 7, 1], [70, 80, 0, 7, 0, 95], [80, 105, 0, 7, 1], [110, 125, 0, 6, 2], [130, 155, 0, 7, 0, 155]]); assert.deepEqual(r.ab[5], ['Chaos', 'i']);
});

test('a channel that casts again and again is one bar', () => {
  const ev = [0, 700, 1400, 2100, 5000, 5700].map(t => ({ timestamp: t, type: 'cast', sourceID: 1, sourceIsFriendly: true, ability: { guid: 3, name: 'Arcane Missiles', abilityIcon: 'i.jpg' } }));
  assert.deepEqual(casts({ fight: { start_time: 0 }, ev }, { dur: 20, ab: {}, cs: ev.map(e => [e.timestamp / 100, 0, 1, 3]) }), [[0, 21, 0, 3, 2], [50, 57, 0, 3, 2]]);
});

test('debuffs on players', () => {
  const E = (t, type, x = {}) => ({ timestamp: 1000 + t, type, sourceID: 9, targetID: 1, ability: { guid: 5, name: 'Curse', abilityIcon: 'i.jpg' }, ...x });
  const F = { friendlies: [{ id: 1, name: 'A', type: 'Mage' }] }, r = { dur: 20, ab: {}, n: ['Boss', 'A'], a: [['Boss', 'B'], ['Mage', 'Arcane']] };
  const old = { guid: 6, name: 'Old', abilityIcon: 'o.jpg' }, both = { guid: 7, name: 'Both', abilityIcon: 'b.jpg' };
  const ev = [E(1000, 'applydebuff'), E(1500, 'applydebuff', { targetID: 9 }), E(2000, 'applydebuffstack', { stack: 2 }), E(3000, 'removedebuff', { ability: old }), E(4000, 'removedebuff'), E(5000, 'applydebuff', { ability: both }), E(6000, 'applydebuff', { ability: both, sourceID: 8 }), E(7000, 'removedebuff', { ability: both }), E(9000, 'removedebuff', { ability: both, sourceID: 8 }), E(15000, 'applydebuff')];
  assert.deepEqual(debuffs({ F, fight: { start_time: 1000 }, ev }, r), [[0, 30, 1, 6], [10, 40, 1, 5, [[20, 2]]], [50, 90, 1, 7], [150, 200, 1, 5]]);
});
