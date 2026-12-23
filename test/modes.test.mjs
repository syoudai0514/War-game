import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/defense.js';
import * as R from '../js/road.js';
import { sanitizeModes } from '../js/modes.js';
import { playDef } from '../scripts/balance-modes.mjs';

const flat = (o, v) => Object.fromEntries(Object.keys(o).map((k) => [k, v]));
const playRoad = (stage, up, seed) => { const r = new R.Road(stage, up, seed); let n = 0; while (r.state === 'run' && r.time < 400) { if (r.time >= n) { n = r.time + .25; R.decideRoad(r, { near: 17, miss: 0 }); } r.step(1 / 30); r.events.length = 0; } return r; };

test('セーブ: 壊れた値を直し、範囲外を受け付けない', () => {
  for (const bad of [null, 5, 'x', [], { def: 3 }, { def: { up: null, stars: 7 } }]) { const s = sanitizeModes(bad); assert.equal(s.def.open, 1); assert.equal(s.road.mat, 0); }
  const s = sanitizeModes({ def: { open: 999, stage: 500, mat: -5, up: { weapon: 'a', glove: 3.7, evil: 1 }, stars: { 1: 9, 2: 'q', 99: 3 } }, road: { open: 4, stage: 9 } });
  assert.deepEqual([s.def.open, s.def.stage, s.def.mat, s.def.up.weapon, s.def.up.glove, s.def.up.evil], [80, 80, 0, 0, 3, undefined]);
  assert.deepEqual(s.def.stars, { 1: 3 }); assert.equal(s.road.stage, 4);
  assert.deepEqual(sanitizeModes(JSON.parse(JSON.stringify(s))), s);
});
test('防衛戦: 無強化で1面、順に強化すれば先も勝てる', () => {
  assert.equal(playDef(1, flat(D.GEAR, 0), 3, .3).state, 'won');
  for (const s of [6, 15, 40]) assert.ok([1, 2, 3].some((q) => playDef(s, flat(D.GEAR, s), q, .3).state === 'won'), 'st' + s);
});
test('防衛戦: 何もしなければ負ける・復活は1回だけ', () => {
  const r = new D.Defense(3, {}, 1); for (let i = 0; i < 30 * 300 && r.state === 'run'; i++) r.step(1 / 30);
  assert.equal(r.state, 'lost'); assert.ok(r.revive()); assert.equal(r.state, 'run'); assert.ok(r.rate > .5); r.hp = 0; r.step(1 / 30); assert.equal(r.revive(), false);
});
test('防衛戦: 80面すべてで波が正しく、建物が重ならず、道と柵の中に収まる', () => {
  for (let s = 1; s <= 80; s++) {
    const r = new D.Defense(s, {}, 1);
    assert.equal(r.waves.length, D.wavesOf(s));
    for (const w of r.waves) for (let i = 1; i < w.length; i++) assert.ok(w[i].t >= w[i - 1].t && w[i].lane < r.L && D.FOES[w[i].k]);
    for (const k of ['base', 'land', 'vault']) assert.equal(r.plots.filter((p) => p.k === k).length, 1, `st${s} ${k}`);
    for (const a of r.plots) {
      assert.ok(Math.hypot(a.x, a.z) < r.edge(Math.atan2(a.x, a.z), a.ring), `st${s} ${a.k} が柵の外`);
      for (const b of r.plots) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.95, `st${s} ${a.k}-${b.k}`);
    }
  }
});
test('防衛戦: 10種類のマップが順に出る', () => assert.equal(new Set(Array.from({ length: 10 }, (_, i) => D.mapOf(i + 1).name)).size, 10));
test('防衛戦: 金庫は自動で貯まり、近づくと全部入る。領地を広げると建てる場所が増える', () => {
  const r = new D.Defense(6, {}, 1), v = r.plots.find((p) => p.k === 'vault'), run = (n) => { for (let i = 0; i < n; i++) r.step(1 / 60); };
  r.coins = []; r.king.x = -8; r.king.z = -4; run(300); const pile = v.pile; assert.ok(pile >= 10, '貯まる ' + pile);
  v.pile = 500; const h = r.heap(v); r.king.x = h.x; r.king.z = h.z; run(170); assert.ok(r.goldT >= 500, '回収 ' + r.goldT); assert.ok(v.pile < 20);
  const l = r.plots.find((p) => p.k === 'land'), n = r.plots.filter((p) => r.cost(p)).length, g = r.gate(0); r.gold = 999; r.king.x = l.x; r.king.z = l.z; r.king.vx = r.king.vz = 0; run(90);
  assert.equal(r.ring, 1); assert.ok(r.plots.filter((p) => r.cost(p)).length > n + 4); assert.ok(r.gate(0) > g + 3);
});
test('王冠ロード: 1面と先の面で勝てる、放置すると負ける', () => {
  assert.equal(playRoad(1, {}, 1).state, 'won');
  for (const s of [5, 12, 30]) assert.ok([1, 2, 3].some((q) => playRoad(s, flat(R.UP, s), q).state === 'won'), 'st' + s);
  const r = new R.Road(8, {}, 1); r.steer(5); for (let i = 0; i < 30 * 400 && r.state === 'run'; i++) r.step(1 / 30);
  assert.equal(r.state, 'lost'); assert.ok(r.revive()); assert.equal(r.revive(), false);
});
test('王冠ロード: 数がマイナスやNaNにならない', () => {
  const r = new R.Road(20, flat(R.UP, 15), 4); let n = 0;
  while (r.state === 'run' && r.time < 200) { if (r.time >= n) { n = r.time + .3; R.decideRoad(r, { near: 17, miss: 0 }); } r.step(1 / 60); r.events.length = 0; for (const v of [...r.blue, ...r.red, r.wall, r.castle]) assert.ok(Number.isFinite(v) && v >= -1e-6, String(v)); }
});
test('強化費は上がり続け、効果も伸びる', () => {
  for (let l = 0; l < 200; l++) { assert.ok(D.gearCost(l + 1) >= D.gearCost(l) && R.upCost(l + 1) >= R.upCost(l)); assert.ok(D.gearBonus(l + 1) > D.gearBonus(l) && R.upMul(l + 1) > R.upMul(l)); }
});
