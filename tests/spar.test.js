// Sparring engine: whole rounds simulated without a screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Fight, LIMIT } from '../js/engine/spar.js';
import { jointsAt } from '../js/engine/choreo.js';
import { BOTS, BOT_ORDER } from '../data/bots.js';
import { makeRng } from '../js/core/rng.js';

// Run n rounds of `len` seconds; check both fighters stay inside the ropes the whole time.
function simulate(botId, seed, { rounds = 2, len = 90, tier = 'pro' } = {}) {
  const f = new Fight({ botId, tier, rng: makeRng(seed), ghost: true, labelsOff: true });
  let t = 2, worst = 0;
  for (let r = 1; r <= rounds; r++) {
    f.startRound(r, 1);
    const end = t + len;
    while (t < end) {
      const next = f.decide(t);
      assert.ok(next > t, 'time moves on');
      for (let u = t; u < next; u += 0.1) {
        for (const a of [f.sc.me, f.sc.coach]) {
          const p = a.rootAt(u);
          worst = Math.max(worst, Math.abs(p.x), Math.abs(p.z));
        }
      }
      t = next;
    }
    t += 30;
  }
  return { f, worst };
}

test('6+ sparring bots, each with a brain and a style', () => {
  assert.ok(BOT_ORDER.length >= 6);
  for (const id of BOT_ORDER) assert.ok(BOTS[id] && BOTS[id].name, id);
});

test('ring positions stay inside the ring (sparring sim)', () => {
  for (const id of BOT_ORDER) {
    const { worst } = simulate(id, 7, { rounds: 1, len: 60 });
    assert.ok(worst <= LIMIT + 12, `${id}: ${worst.toFixed(0)} cm from the middle`);
  }
});

test('no two sparring rounds are identical', () => {
  const { f } = simulate(BOT_ORDER[0], 11, { rounds: 3, len: 60 });
  const logs = f.log.map((l) => l.join(','));
  assert.equal(new Set(logs).size, logs.length, 'every round different');
  const other = simulate(BOT_ORDER[0], 12, { rounds: 1, len: 60 }).f.log[0].join(',');
  assert.notEqual(other, logs[0], 'another session, another fight');
});

test('punch picker: he throws only the punches you tick', () => {
  const allowedSets = [['1', '2'], ['1b', '2b', '3b', '4b', '5b', '6b'], ['3']];
  for (const punches of allowedSets) {
    const f = new Fight({ botId: BOT_ORDER[2], tier: 'pro', rng: makeRng(5), ghost: true, labelsOff: true, punches });
    f.startRound(1, 1.3);
    let t = 2;
    while (t < 150) t = f.decide(t);
    const thrown = f.log.flat().filter((x) => x.startsWith('A:')).flatMap((x) => x.slice(2).split('-'));
    assert.ok(thrown.length > 10, 'he still fights: ' + thrown.length);
    for (const p of thrown) assert.ok(punches.includes(p), `${p} not in ${punches}`);
  }
  // Any: his natural game has variety
  const f = new Fight({ botId: BOT_ORDER[2], tier: 'pro', rng: makeRng(5), ghost: true, labelsOff: true });
  f.startRound(1, 1.3);
  let t = 2;
  while (t < 150) t = f.decide(t);
  const kinds = new Set(f.log.flat().filter((x) => x.startsWith('A:')).flatMap((x) => x.slice(2).split('-')));
  assert.ok(kinds.size >= 3);
});

// Pro data bank / elite amateur notation: each style throws its own punch mix (jab share, body share) and nobody
// lands like a punchbag is in front of him (elite winners ~30-39%, losers ~26-29%: Martusciello 2025, Chen 2026).
test('bots keep their style\'s punch mix, and accuracy stays realistic', async () => {
  const { BRAINS } = await import('../data/bots.js');
  for (const id of BOT_ORDER) {
    const f = new Fight({ botId: id, tier: 'olympic', rng: makeRng(4), ghost: false, labelsOff: true });
    let t = 2;
    for (let r = 1; r <= 2; r++) { f.startRound(r, 1); const end = t + 180; while (t < end) t = f.decide(t); t += 60; }
    const ps = f.log.flat().filter((x) => x.startsWith('A:')).flatMap((x) => x.slice(2).split('-'));
    const jab = ps.filter((p) => p[0] === '1').length / ps.length, body = ps.filter((p) => p.endsWith('b')).length / ps.length;
    const mix = BRAINS[id].mix;
    assert.ok(mix, id + ' has a punch mix');
    assert.ok(Math.abs(jab - mix.jab) <= 0.11, `${id}: jabs ${(100 * jab).toFixed(0)}% vs ${100 * mix.jab}%`);
    assert.ok(Math.abs(body - mix.body) <= 0.08, `${id}: body ${(100 * body).toFixed(0)}% vs ${100 * mix.body}%`);
    const S = f.stats, his = S.his.landed / S.his.thrown, mine = S.mine.landed / S.mine.thrown;
    assert.ok(his > 0.12 && his < 0.4, `${id}: he lands ${(100 * his).toFixed(0)}%`);
    assert.ok(mine > 0.25 && mine < 0.56, `${id}: I land ${(100 * mine).toFixed(0)}%`);
  }
});

test('every sparring partner carries the guard through a switch without jumping', () => {
  for (const botId of BOT_ORDER) {
    const fight = new Fight({ botId, tier: 'pro', rng: makeRng(7), ghost: true, labelsOff: true });
    fight.startRound(1, 1);
    const track = fight.sc.coach;
    for (const t of [3, 4]) {
      const prior = track.baseAt(t);
      fight.hisSwitch(t, fight.state());
      const move = track.roots.at(-1), middle = move.t0 + move.dur / 2;
      const after = track.baseAt(move.t0 + move.dur);
      assert.ok(prior.hipYaw * after.hipYaw < 0, botId);
      const a = jointsAt(track, middle - 1e-6), b = jointsAt(track, middle + 1e-6);
      for (const key of ['head', 'lHand', 'rHand', 'lSh', 'rSh']) {
        assert.ok(Math.hypot(...a[key].map((x, i) => x - b[key][i])) < 0.001, botId + ' ' + key);
      }
    }
  }
});
