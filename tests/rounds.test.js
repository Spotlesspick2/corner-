// Shadow & Bag Rounds: every theme has something to call, calls only land inside the rounds, the coach
// never talks over himself, and the screen shows combos the way a boxer writes them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { showCall, themePool, roundsPlan } from '../js/ui/rounds.js';
import { allRoundThemes, THEMES } from '../data/rounds.js';

test('every theme has a pool of drills or its own lines', () => {
  for (const th of allRoundThemes()) {
    const n = themePool(th, 3).length;
    assert.ok(n >= 6 || (th.lines && th.lines.length >= 6), `${th.id} pool ${n}`);
  }
});

test('calls stay inside the work, are spaced to be said, and every round gets plenty', () => {
  for (const th of allRoundThemes()) {
    const p = roundsPlan(th.id, 'bag', { rounds: 3, work: 120, rest: 45, level: 3 }, 11);
    const work = p.tl.segs.filter((s) => s.type === 'work');
    for (const c of p.calls) assert.ok(work.some((s) => c.t >= s.t0 && c.t <= s.t1 - 1), `${th.id} call at ${c.t}`);
    for (let i = 1; i < p.calls.length; i++) assert.ok(p.calls[i].t - p.calls[i - 1].t >= 0.69, `${th.id} overlap`);
    for (const s of work) assert.ok(p.calls.filter((c) => c.t >= s.t0 && c.t < s.t1).length >= 15, `${th.id} too few calls`);
  }
});

test('the same seed gives the same session; the theme decides what is called', () => {
  const a = roundsPlan(THEMES[0].id, 'shadow', {}, 5), b = roundsPlan(THEMES[0].id, 'shadow', {}, 5);
  assert.deepEqual(a.calls.map((c) => c.text), b.calls.map((c) => c.text));
});

test('combo calls are shown as numbers', () => {
  assert.equal(showCall('one, two'), '1-2');
  assert.equal(showCall('one, two, three body'), '1-2-3b');
  assert.equal(showCall('slip right'), 'slip right');
  assert.equal(showCall('one, slip right'), 'one, slip right');
});

test('sparse beginner themes never substitute higher levels or a fast finish', () => {
  for (const level of [1, 2]) for (const theme of THEMES) {
    const pool = themePool(theme, level);
    assert.ok(pool.every(l => l.level <= level));
    const plan = roundsPlan(theme.id, 'shadow', { rounds: 2, work: 60, level }, 21);
    assert.ok(plan.calls.length > 5);
    assert.ok(plan.light);
    assert.ok(!plan.ev.some(e => e.text === 'thirty'));
    for (const c of plan.calls) {
      if (c.drill) assert.ok(pool.some(l => l.name === c.drill));
      assert.doesNotMatch(c.text, /fight speed|everything you have|full power|let your hands go/i);
    }
  }
});

test('a recovery day stays light even at level four, while a regular surge remains available', () => {
  const cfg = { rounds: 1, level: 4, work: 120 };
  const light = roundsPlan('hitmove', 'shadow', { ...cfg, light: true }, 8);
  assert.ok(light.light);
  assert.ok(!light.ev.some(e => e.text === 'thirty'));
  const surge = roundsPlan('surge', 'bag', cfg, 8);
  assert.ok(!surge.light && surge.ev.some(e => e.text === 'thirty'));
});
