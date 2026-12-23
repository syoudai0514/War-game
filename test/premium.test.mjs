import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../js/balance.js';
import * as P from '../js/premium.js';
import { Meta, sanitize, fresh } from '../js/meta.js';
import { Run } from '../js/sim.js';
import { rng } from '../js/stage.js';
import { playRun, spend, SKILL } from '../scripts/balance.mjs';

test('クレジット未使用なら強さは一切変わらない', () => {
  const p = new Meta(null).premium();
  for (const k of ['all', 'rateUp', 'tankUp', 'heliUp', 'boss', 'coinUp']) assert.equal(p[k], 1);
  assert.equal(p.hero, null); assert.equal(p.bonusTroops, 0); assert.equal(p.shield, 0); assert.equal(p.premium, false);
});

test('旧セーブ(クレジットなし)を読める・壊れた値を直す', () => {
  const old = fresh(); for (const k of ['credits', 'spent', 'heroes', 'hero', 'pulls', 'skins', 'skin']) delete old[k];
  old.coins = 777; old.stage = 12;
  const d = sanitize(old);
  assert.equal(d.coins, 777); assert.equal(d.stage, 12); assert.equal(d.credits, 0); assert.deepEqual(d.skins, ['normal']);
  const bad = sanitize({ ...fresh(), credits: 'たくさん', heroes: { 謎: 3, rei: 999 }, hero: '謎', skins: ['gold', 'x'], skin: 'neon' });
  assert.equal(bad.credits, 0); assert.deepEqual(bad.heroes, { rei: P.MAX_STAR }); assert.equal(bad.hero, null); assert.equal(bad.skin, 'normal');
});

test('クレジットは足りなければ使えず、足せば使える', () => {
  const m = new Meta(null, rng(1));
  assert.equal(m.pull(10), null); assert.equal(m.buyGood('coinS'), false); assert.equal(m.buySkin('gold'), false); assert.equal(m.d.skin, 'normal');
  for (let i = 0; i < 50; i++) m.addCredits(100000);
  assert.equal(m.d.credits, 5e6);
  assert.equal(m.pull(10).length, 10); assert.equal(m.d.credits, 5e6 - P.PULL10); assert.equal(m.vip, 2);
});

test('召集: 表示どおりの確率・10連のSR確定・40回以内のSSR確定', () => {
  const m = new Meta(null, rng(7)); m.addCredits(1e9);
  const n = { R: 0, SR: 0, SSR: 0 }; let gap = 0;
  for (let i = 0; i < 2000; i++) {
    const g = m.pull(1)[0], r = P.HEROES[g.id].rank; n[r]++;
    gap = r === 'SSR' ? 0 : gap + 1; assert.ok(gap < P.PITY_SSR);
  }
  assert.ok(n.R / 2000 > .62 && n.R / 2000 < .75, JSON.stringify(n));
  for (let i = 0; i < 200; i++) assert.ok(m.pull(10).some((g) => P.HEROES[g.id].rank !== 'R'));
});

test('精鋭ユニット補給は盤を壊さない', () => {
  const m = new Meta(null, rng(3)); m.addCredits(1e9);
  for (let i = 0; i < 400; i++) { assert.ok(m.buyGood('unit')); assert.equal(m.d.board.length, B.BOARD); assert.ok(m.best() <= B.MAX_LV); }
  assert.ok(Number.isFinite(m.loadout().dmg));
});

test('復活は1回だけ・兵士が戻る', () => {
  const r = new Run(3, new Meta(null).loadout(), 1);
  r.troops = 0; r.step(1 / 60); assert.equal(r.state, 'lost');
  assert.ok(r.revive()); assert.ok(r.troops >= 15); assert.equal(r.state, 'run');
  r.troops = 0; r.shield = 0; r.step(1 / 60); assert.equal(r.revive(), false);
});

test('課金プレイ: 余力があれば飛び級し、強すぎて壊れることもない', () => {
  const m = new Meta(null, rng(5));
  for (let i = 0; i < 12; i++) {
    m.addCredits(1e5); m.pull(10); m.d.hero = Object.keys(m.d.heroes)[i % Object.keys(m.d.heroes).length]; m.buyGood('unit'); m.buyGood('coinL'); spend(m);
    const r = playRun(m.d.stage, m.loadout(), SKILL.mid, i); m.finish(r);
    assert.ok(Number.isFinite(m.d.coins) && Number.isFinite(r.coins));
  }
  assert.ok(m.d.stage > 40, `stage ${m.d.stage}`);
});
