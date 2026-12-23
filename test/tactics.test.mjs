import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/defense.js';
import * as R from '../js/road.js';
import * as C from '../js/cup.js';
import { Run } from '../js/sim.js';
import { buildStage } from '../js/stage.js';
import { sanitizeModes } from '../js/modes.js';
import { defGuide, roadGuide, rushGuide } from '../js/guide.js';
import { playRun, SKILL } from '../scripts/balance.mjs';

const steps = (r, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) r.step(dt); };
const foe = (r, k, d, o = {}) => { const f = { k, lane: 0, d, pw: 1, u: 0, hp: 500, max: 500, slow: 0, slowT: 0, hit: 0, cd: 9, sk: 0, ph: 0, x: 0, z: 0, atk: 0, boss: null, ...o }; Object.assign(f, r.world(0, d, 0)); r.foes.push(f); return f; };
const calm = (s) => { const r = new D.Defense(s, {}, 1); r.rest = 1e9; r.coins = []; r.king.x = 0; r.king.z = -3; return r; };

test('防衛戦: 盾は5秒だけ80%防ぐ', () => {
  const r = calm(9), f = foe(r, 'shield', 30); r.hurt(f, 100); assert.equal(f.hp, 480); steps(r, 330); const h = f.hp; r.hurt(f, 100); assert.ok(Math.abs(h - f.hp - 100) < 1e-6);
});
test('防衛戦: 呪医は味方を治し、封印師は塔を止める', () => {
  const r = calm(9), a = foe(r, 'heavy', 24, { hp: 100 }); foe(r, 'priest', 25); steps(r, 5); assert.ok(a.hp > 180);
  const p = r.plots.find((q) => q.k === 'arrow'); p.lv = 1; foe(r, 'hexer', Math.hypot(p.x, p.z) + 3); steps(r, 5); assert.ok(p.hex > 7); const n = r.shots.length; r.fireTower(p, .1); assert.equal(r.shots.length, n);
});
test('防衛戦: 予告の円は、逃げれば当たらず、残れば気絶する', () => {
  for (const run of [0, 1]) { const r = calm(6); r.warns.push({ x: 0, z: -3, r: 2.5, t: 1.5, dur: 1.5, sx: 0, sz: 0 }); if (run) r.move(1, -.3); steps(r, 95); assert.equal(r.king.stun > 0, !run); }
});
test('防衛戦: どのボスの技も壊れず、すべての敵に弱点の説明がある', () => {
  for (const b in D.BOSS_SKILL) { const r = calm(9); for (const p of r.plots) if (r.open(p) && D.BRANCH[p.k]) p.lv = 1; foe(r, 'boss', 9, { hp: 1e5, max: 1e5, boss: b, sk: .1 }); steps(r, 60 * 12); assert.ok(Number.isFinite(r.hp) && Number.isFinite(r.king.x)); }
  for (let s = 1; s <= 80; s++) for (const k of D.threats(s)) assert.ok(D.KEY[k]?.[1], k);
});
test('王冠ロード: 並んだ強化は片方だけ取れ、芯は1.4倍', () => {
  const r = new R.Road(3, {}, 5); assert.equal(r.blocks.length, 6);
  for (let i = 0; i < 6; i += 2) assert.ok(r.blocks[i].row === r.blocks[i + 1].row && r.blocks[i].k !== r.blocks[i + 1].k && r.blocks[i].x < r.blocks[i + 1].x);
  r.pierce = 0; r.boarT = 99; r.blocks[1].hp = 1; r.x = r.tx = 4.05; steps(r, 90); assert.ok(r.blocks[0].gone && r.blocks[0].hp === 0 && !r.blocks[1].gone);
  const amount = (dx) => { const q = new R.Road(2, {}, 5); q.red.fill(0); q.time = 0; q.cd = 99; q.core = R.LX; q.squads = [{ x: R.LX + 1.35 + dx, z: R.GATE - .05, n: 10, right: false }]; q.step(1 / 60); return q.sum(q.blue); };
  assert.ok(Math.abs(amount(0) / amount(-2) - 1.4) < .1, amount(0) + ' ' + amount(-2));
});
test('群衆大戦: 分かれ道の途中では反対側へ移れない', () => {
  const r = new Run(3, { dmg: 99, tank: 0, heli: 0, troops: 20, rate: 1, strike: 1, income: 1, pity: 1 }, 1); r.queue = []; r.perkAt = []; r.length = 999; r.walls = [{ z: -4, len: 40 }];
  r.steer(-2.5); steps(r, 60); assert.ok(r.wall && r.x < 0); r.steer(4); steps(r, 60); assert.ok(r.x < 0, String(r.x)); r.walls = []; r.steer(3); steps(r, 40); assert.ok(r.x > 2);
});
test('群衆大戦: 新しい仕掛けが20面までに全部出て、貫通弾は樽の列を抜く', () => {
  const got = new Set(); for (let s = 1; s <= 20; s++) for (const e of buildStage(s).events) { if (e.t === 'wall') got.add('wall'); if (e.reward?.cage) got.add('cage'); if (e.reward?.kind === 'pierce') got.add('pierce'); } assert.equal(got.size, 3);
  const hits = (p) => { const r = new Run(1, { dmg: 1, tank: 0, heli: 0, troops: 5, rate: 1, strike: 1, income: 1, pity: 1 }, 1); r.queue = []; r.perkAt = []; r.length = 999; r.pierce = p; r.crates = [8, 11].map((z) => ({ x: 0, w: 4, z: -z, hp: 1e6, max: 1e6, reward: { kind: 'troops', n: 1 }, hit: 0 })); steps(r, 30); return r.crates.filter((c) => c.hp < c.max).length; };
  assert.equal(hits(0), 1); assert.equal(hits(9), 2);
});
test('大会: 週で切り替わり、同じ週は同じコース。記録は壊れない', () => {
  const sun = Date.UTC(2026, 11, 20); assert.equal(C.weekOf(sun, 0), C.weekOf(sun + 6.9 * 864e5, 0)); assert.equal(C.weekOf(sun - 1, 0) + 1, C.weekOf(sun, 0)); assert.equal(C.leftDays(sun, 0), 7); assert.equal(C.leftDays(sun + 6.5 * 864e5, 0), 1);
  const ev = (w) => JSON.stringify(buildStage(5, C.loadOf(1, 0, w).course).events); assert.equal(ev(7), ev(7)); assert.notEqual(ev(7), ev(8));
  for (const bad of [null, 4, 'x', { at: 5 }, { at: [null, 'x', [NaN, 5]] }]) assert.deepEqual(C.sanitizeCup({ ...Object(bad), week: 3 }, 3).at, [[], [], []]);
  const c = C.sanitizeCup(null, 3); assert.ok(C.record(c, 0, { troops: 50, time: 100 }).first); assert.equal(C.record(c, 0, { troops: 10, time: 100 }).better, false); assert.equal(C.total(c), 600); C.record(c, 4, { troops: 99, time: 9 }); assert.equal(c.at[0].length, 1);
  const n = C.sanitizeCup(JSON.parse(JSON.stringify(c)), 4); assert.deepEqual([n.best, n.weekBest, n.at[0].length], [600, 0, 0]); assert.deepEqual(C.sanitizeCup(JSON.parse(JSON.stringify(c)), 3), c);
});
test('大会: ふつうの腕前でノーマルは全コース突破できる', () => {
  for (let i = 0; i < C.COURSES; i++) assert.ok([1, 2, 3].some((k) => playRun(C.BASE_STAGE[i], C.loadOf(i, 0, 2951), SKILL.mid, k).state === 'won'), 'コース' + (i + 1));
});
test('難易度の記録と攻略メモ', () => {
  const s = sanitizeModes({ def: { open: 5, diff: 9, hard: [{ 2: 3, 99: 1 }, 'x'], met: { bat: 1, evil: 1 } } }); assert.deepEqual([s.def.diff, s.def.hard, s.def.met], [2, [{ 2: 3 }, {}], { bat: 1 }]);
  for (let q = 1; q <= 80; q++) assert.ok(!/undefined|NaN/.test(defGuide(q, () => 'x') + roadGuide(q))); assert.ok(!/undefined/.test(rushGuide()));
});
test('群衆大戦: いちばん兵を失った場所と原因を記録する', () => {
  const r = new Run(3, { dmg: 1, tank: 0, heli: 0, troops: 90, rate: 1, strike: 1, income: 1, pity: 1 }, 1); assert.equal(r.worst(), null);
  r.hurt(3, 0, 0, '爆薬'); r.dist = r.length * .55; r.gain(-20); r.hurt(5, 0, 0, '敵の大群'); assert.deepEqual(r.worst(), { n: 25, at: 50, why: '赤いゲート' });
});
