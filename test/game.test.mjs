import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../js/balance.js';
import { Meta, sanitize, fresh } from '../js/meta.js';
import { buildStage, rng } from '../js/stage.js';
import { Run } from '../js/sim.js';
import { playRun, campaign, SKILL } from '../scripts/balance.mjs';

const mem = (init = {}) => { const m = { ...init }; return { m, getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; };

test('合体盤は絶対に詰まない: 満杯なら必ず合体できるペアがある', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = rng(seed), m = new Meta(null, r);
    m.d.coins = 1e300;
    for (let i = 0; i < 1500; i++) {
      if (m.full) { const p = m.findPair(); assert.ok(p, `seed ${seed} で詰み`); assert.equal(m.drop(p[0], p[1]), 'merge'); } else m.buy();
      if (m.best() > 60) break;
    }
  }
});

test('合体・移動・入れ替え', () => {
  const m = new Meta(null);
  m.d.board.fill(null);
  m.d.board[0] = { k: 'tank', lv: 2 }; m.d.board[1] = { k: 'tank', lv: 2 }; m.d.board[2] = { k: 'heli', lv: 2 };
  assert.equal(m.drop(0, 0), null);
  assert.equal(m.drop(0, 2), 'move');
  assert.equal(m.d.board[0].k, 'heli');
  assert.equal(m.drop(2, 1), 'merge');
  assert.deepEqual(m.d.board[1], { k: 'tank', lv: 3 });
  assert.equal(m.d.board[2], null);
});

test('セーブ: 往復・破損・旧版からの引き継ぎ', () => {
  const s = mem(), a = new Meta(s);
  a.d.coins = 5000; a.buy(); a.upgrade('troops'); a.d.stage = 7; a.save();
  assert.deepEqual(new Meta(s).d, a.d);
  assert.deepEqual(new Meta(mem({ 'armyrush.save.v3': '{壊れ' })).d, fresh());
  const bad = sanitize({ v: 3, coins: -5, stage: 'x', board: [{ k: '謎', lv: 3 }, { k: 'tank', lv: -9 }], upg: { rate: 9999 } });
  assert.equal(bad.coins, 0); assert.equal(bad.stage, 1); assert.equal(bad.upg.rate, B.UPGRADES.rate.max);
  assert.ok(bad.board.some((u) => u?.k === 'trooper'));
  const old = mem({ 'mergewar.save.v2': JSON.stringify({ coins: 800, bestDistance: 50, upgrades: {} }) });
  assert.equal(new Meta(old).d.coins, fresh().coins + 800);
  assert.ok(old.m['mergewar.save.v2'], '旧データは消さない');
});

test('放置収入: 上限と時計の巻き戻し', () => {
  const m = new Meta(null), t = 1e12;
  assert.equal(m.idle(t), 0);
  m.d.seen = t;
  assert.equal(m.idle(t - 5000), 0);
  assert.equal(m.idle(t + 100 * 3.6e6), m.idle(t + B.IDLE_CAP_H * 3.6e6));
  assert.ok(m.idle(t + 3.6e6) > 0);
});

test('ステージ配置は毎回同じで、壊れた値がない', () => {
  for (let s = 1; s <= 120; s++) {
    const a = buildStage(s);
    assert.deepEqual(a, buildStage(s));
    for (const e of a.events) if (e.hp !== undefined) assert.ok(e.hp > 0 && Number.isFinite(e.hp) && Math.abs(e.x) <= B.ROAD);
  }
});

test('ゲートは撃つほど増え、通った側だけ効く', () => {
  const load = new Meta(null).loadout();
  const run = new Run(1, load, 1);
  let g;
  for (let i = 0; i < 600 && !(g && g.done); i++) { run.steer(2); run.step(1 / 60); g ??= run.gates[0]; }
  assert.ok(g.b.v - g.b.base > 3, '撃った側は大きく増える');
  assert.ok(g.a.v - g.a.base < 1, '反対側は移動中の流れ弾ぶんだけ');
  assert.equal(run.troops, load.troops + Math.floor(g.b.v));
});

test('クリア報酬は敗北より多い・負けると援軍が付く', () => {
  const m = new Meta(null);
  const lost = new Run(1, m.loadout(), 1); lost.state = 'lost'; lost.coins = 10;
  m.finish(lost);
  assert.ok(m.loadout().pity > 1); assert.equal(m.d.stage, 1);
  const won = new Run(1, { ...m.loadout(), dmg: 1e6 }, 1);
  won.troops = 200; won.startBoss(); won.hitBoss(1e9);
  assert.equal(won.state, 'won');
  assert.ok(won.coins >= B.stagePool(1));
  m.finish(won); assert.equal(m.d.stage, 2); assert.equal(m.loadout().pity, 1);
});

test('難易度: どの腕前でも詰まらず、簡単すぎもしない', () => {
  const N = 15, tries = {};
  for (const k in SKILL) {
    const c = [1, 2].map((s) => campaign(SKILL[k], N, s));
    for (const q of c) { assert.ok(q.reached > N, `${k} が${q.reached}で停止`); for (const l of q.log) if (l) assert.ok(l.tries <= 12); }
    tries[k] = (c[0].plays + c[1].plays) / 2 / N;
  }
  assert.ok(tries.bad < 2.5 && tries.mid < 2.1, JSON.stringify(tries));
  assert.ok(tries.mid > 1.05, JSON.stringify(tries));
});

test('全武器がいつかは手に入る', () => {
  const crates = (s) => buildStage(s).events.filter((e) => e.reward?.kind === 'weapon').length;
  assert.ok(B.startWeapon(25) + Math.max(...[21, 22, 23, 24, 25].map(crates)) >= B.WEAPONS.length - 1);
});

test('放置(操作なし)ではステージ5を勝てない', () => {
  const run = new Run(5, new Meta(null).loadout(), 3);
  for (let i = 0; i < 60 * 300 && run.state !== 'won' && run.state !== 'lost'; i++) { if (run.state === 'perk') run.choose(0); run.step(1 / 60); run.events.length = 0; }
  assert.equal(run.state, 'lost');
});
