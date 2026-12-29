import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { enough } from '../update/wcl.mjs'; import { join } from '../update/log.mjs'; import { cooldowns } from '../update/barrow.mjs'; import { first, sound, readTop, BOSS } from '../update/run.mjs';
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
test('a broken replay is refused', () => { const r = replay('ravus'); assert.notEqual(sound({ ...r, cs: [] }, r), ''); assert.notEqual(sound({ ...r, a: r.a.slice(0, 5) }, r), ''); });
test('the update waits when the hourly allowance is nearly used up', () => {
  const p = { limitPerHour: 1000, pointsSpentThisHour: 100, databaseLimitPerHour: 250, databasePointsSpentThisHour: 100 };
  assert.ok(enough(p, 30, 120)); assert.ok(!enough({ ...p, databasePointsSpentThisHour: 230 }, 30, 120)); assert.ok(!enough({ ...p, pointsSpentThisHour: 900 }, 30, 120));
});
