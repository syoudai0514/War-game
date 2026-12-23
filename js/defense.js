// ============================================================
//  defense.js — 「王国防衛戦」のルール(画面なしで動く)
//  王様を歩かせてコインを拾い、床マスに立って建て、3つの波から本丸を守る。
//  値段・コイン・波の数などは、手本にしたモードの公開攻略情報に合わせている。
// ============================================================
import { rng } from './stage.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const FENCE = 12.5, SPAWN = 23, GAP = 1.7, BASE_R = 2.1;
export const LANES = [0.62, -0.95, 2.45];                 // 道の向き(本丸から見た角度)
export const halfAt = (d) => (d < FENCE + .6 ? GAP : d < FENCE + 5 ? GAP + (d - FENCE - .6) / 4.4 * 6.3 : 8);

export const TOWER_COST = [10, 20, 40, 80, 100], BASE_COST = [15, 30, 60, 120], MINE_TOTAL = 360;
export const NAMES = { arrow: '矢の塔', cannon: '大砲の塔', barracks: '兵舎', mine: '金鉱', fire: '炎の祭壇', ice: '氷の祭壇', base: '本丸' };
export const BASE_UP = ['守護英雄が参戦', '連射', '2人目の英雄', '薙ぎ払い'];
export const BRANCH = {
  arrow:    [{ id: 'sniper', name: '狙撃塔', desc: '一撃が重い。ボスと大型に強い' }, { id: 'ranger', name: '連弩塔', desc: '4体を同時に射る。群れと飛行に強い' }],
  cannon:   [{ id: 'blaze', name: '烈火砲', desc: '範囲が広く火力も高い' }, { id: 'frost', name: '氷結砲', desc: '当てた敵を2秒間遅くする' }],
};
export const HEROES3 = {
  gail:  { name: '弓将ガイル', desc: '空も地上も射抜く攻撃役' },
  bram:  { name: '盾将ブラム', desc: '道に立ちふさがって敵を止める' },
  sera:  { name: '聖女セラ',   desc: '本丸と味方の体力を回復する' },
};
// 敵: hp=兵1体を1とした体力 g=落とすコイン w=本丸へのダメージ
export const FOES = {
  foot:   { hp: .34, v: 1.75, g: 1, w: .36, r: .25 },
  wolf:   { hp: .8,  v: 3.1,  g: 1, w: 1,  r: .3 },
  heavy:  { hp: 5,   v: 1.3,  g: 4, w: 3,  r: .42 },
  ram:    { hp: 14,  v: .95,  g: 6, w: 8,  r: .7 },       // 味方では止められない
  bat:    { hp: 1.2, v: 2.3,  g: 1, w: 1,  r: .3, fly: 1 },
  eagle:  { hp: 7,   v: 1.9,  g: 6, w: 4,  r: .5, fly: 1 },
  boss:   { hp: 110, v: .85,  g: 0, w: 14, r: 1.3 },
};
export const STAGES = 80;
export const gearBonus = (lv) => 1 + (lv ? .2 + lv * .2 : 0);
/** 装備を lv から次へ上げるハンマー */
export const gearCost = (lv) => [2, 7, 13, 19, 26, 28, 30, 33, 36][lv] ?? 4 * lv + Math.max(0, lv - 30);
export const GEAR = { weapon: '王の弓', glove: '塔の設計図', coat: '兵の鎧', boots: '英雄の靴' };
export const hammers = (stage) => 10 * stage;
/** 負けても、しのいだ波の分だけもらえる */
export const consolation = (stage, wave) => Math.round(hammers(stage) * .15 * Math.max(0, wave));
export const lanesOf = (s) => (s < 3 ? 1 : s < 7 ? 2 : 3);
const BOSS = ['ogre', 'golem', 'crab', 'mech', 'dragon'];
export const bossOf = (s) => (s < 5 ? null : BOSS[(s - 5) % 5]);

// 敵の体力。装備を順に育てた強さに沿って伸びる
export const foeHp = (s) => 13.5 * (s <= 8 ? Math.pow(1.135, s - 1) : Math.pow(1.135, 7) * gearBonus(s) / gearBonus(8) * (1 + (s - 8) * .008));

/** ステージの波。{t:出る時刻, lane, k:種類} を時刻順に */
export function waves(stage, seed = stage * 977) {
  const r = rng(seed), L = lanesOf(stage), out = [];
  const total = Math.min(520, 130 + stage * 22);
  for (let w = 0; w < 3; w++) {
    const n = Math.round(total * [.11, .33, .56][w]), dur = 15 + w * 7, list = [];
    for (let i = 0; i < n; i++) {
      const q = r(); let k = 'foot';
      if (stage >= 2 && q < .16) k = 'wolf';
      if (stage >= 3 && q > .9) k = 'bat';
      if (stage >= 4 && q > .16 && q < .16 + Math.min(.13, .03 + stage * .006)) k = 'heavy';
      if (stage >= 9 && q > .895 && q < .9 + .02) k = 'eagle';
      const t = Math.pow(i / n, .85) * dur + r() * 1.2, lane = w === 0 && L > 1 ? (stage % L) : Math.floor(r() * L);
      for (let q = k === 'foot' ? 3 : 1; q--;) list.push({ t: t + q * .25, lane, k });       // 雑兵は3人ひと組
    }
    if (stage >= 6 && w === 2) for (let i = 0; i < Math.min(5, stage / 6); i++) list.push({ t: 5 + i * 4, lane: Math.floor(r() * L), k: 'ram' });
    if (stage >= 5 && w === 2) list.push({ t: dur * .62, lane: Math.floor(r() * L), k: 'boss' });
    out.push(list.sort((a, b) => a.t - b.t));
  }
  return out;
}

export class Defense {
  /** gear: {weapon,glove,coat,boots} のLv、boost: クレジットの差し入れ(1=なし) */
  constructor(stage, gear = {}, seed = (Math.random() * 1e9) | 0, boost = {}) {
    this.stage = stage; this.rand = rng(seed); this.events = [];
    const g = (k) => gearBonus(gear[k] || 0);
    this.mul = { king: g('weapon'), tower: g('glove'), troop: g('coat'), hero: g('boots') };
    this.L = lanesOf(stage); this.waves = waves(stage); this.wave = -1; this.wt = 0; this.wi = 0; this.rest = 7;
    this.state = 'run';                                   // run | pick | won | lost
    this.time = 0; this.hp = this.max = 60; this.gold = boost.gold || 0; this.goldT = 0; this.kills = 0;
    this.king = { x: 0, z: 3.4, vx: 0, vz: 0, yaw: Math.PI, cd: 0, hp: 40 * this.mul.king, max: 40 * this.mul.king, down: 0, hit: 0, burst: 0, slash: 4 };
    this.ix = 0; this.iz = 0;
    this.foes = []; this.coins = []; this.shots = []; this.troops = []; this.zones = []; this.heroes = [];
    this.baseLv = 0; this.pick = null; this.revived = false; this.fireCd = 0; this.iceCd = 0; this.baseCd = 0;
    this.total = this.waves.reduce((s, w) => s + w.length, 0); this.spawned = 0;
    this.plots = this.layout();
    const c0 = Math.min(40, 15 + (stage - 1) * 3);
    for (let i = 0; i < 15; i++) this.coins.push({ x: -1.6 + (i % 5) * .8, z: -4.2 - Math.floor(i / 5) * .8, v: Math.floor(c0 / 15) + (i < c0 % 15 ? 1 : 0), t: 0 });    // 最初の軍資金
  }
  emit(t, o = {}) { this.events.push({ t, ...o }); }
  world(lane, d, u) { const a = LANES[lane], s = Math.sin(a), c = Math.cos(a); return { x: s * d + c * u, z: c * d - s * u }; }

  layout() {
    const s = this.stage, P = [], add = (k, x, z, o = {}) => P.push({ k, x, z, lv: 0, paid: 0, cd: 0, yaw: 0, hit: 0, open: true, ...o });
    for (let l = 0; l < this.L; l++) {
      const at = (d, u) => this.world(l, d, u), q = [at(9.8, 3.3), at(9.8, -3.3), at(6.1, 3.2), at(6.1, -3.2)];
      const kinds = [['arrow', 'cannon', 'arrow', 'barracks'], ['cannon', 'arrow', 'barracks', 'cannon'], ['arrow', 'cannon', 'cannon', 'arrow']][l];
      q.forEach((p, i) => add(kinds[i], p.x, p.z, { lane: l, d: i < 2 ? 9.8 : 6.1 }));
    }
    add('base', 3.7, .1, { base: 1 });
    if (s >= 2) add('mine', -3.6, -7.2, { left: MINE_TOTAL });
    if (s >= 6) add(s % 2 ? 'ice' : 'fire', 6.8, .25);
    if (s >= 10) add(s % 2 ? 'fire' : 'ice', -6.7, -2.7);
    return P;
  }
  /** 支払う場所。建った後は、建物の本丸側に移る */
  spot(p) { if (!p.lv || p.base) return p; const r = Math.hypot(p.x, p.z), k = (r - 1.95) / r; return { x: p.x * k, z: p.z * k }; }
  maxLv(p) { return p.k === 'base' ? (this.stage < 2 ? 1 : this.stage < 7 ? 2 : 4) : p.k === 'mine' || p.k === 'fire' || p.k === 'ice' ? 1 : 5; }
  cost(p) { return p.lv >= this.maxLv(p) ? 0 : p.k === 'base' ? BASE_COST[p.lv] : p.k === 'mine' ? 10 : p.k === 'fire' || p.k === 'ice' ? 100 : TOWER_COST[p.lv]; }

  /** 進む向き(長さ0〜1)。x=右 z=手前 */
  move(x, z) { const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } this.ix = x; this.iz = z; }
  choose(i) {
    const k = this.pick; if (!k) return false;
    const id = k.options[i];
    if (k.kind === 'hero') { this.heroes.push({ id, x: this.heroes.length ? -2.4 : 2.4, z: 3, cd: 0, hp: 60 * this.mul.hero * (k.lv || 1), max: 60 * this.mul.hero * (k.lv || 1), lv: k.lv || 1, down: 0, yaw: Math.PI, hit: 0 }); }
    else k.plot.branch = id;
    this.pick = null; this.state = 'run'; this.emit('chosen', { id });
    return true;
  }
  revive() {
    if (this.state !== 'lost' || this.revived) return false;
    this.revived = true; this.state = 'run'; this.hp = this.max * .6;
    for (const f of this.foes) if (f.k !== 'boss' && f.d < 11) f.hp = 0; else if (f.k === 'boss') f.d = Math.max(f.d, 14);
    this.emit('revive'); return true;
  }
  skill(k) {
    const p = this.plots.find((q) => q.k === k && q.lv), cd = k + 'Cd';
    if (!p || this[cd] > 0 || this.state !== 'run') return false;
    let best = null, n = 0;
    for (const f of this.foes) if (f.d < 20) { let c = 0; for (const o of this.foes) if ((o.x - f.x) ** 2 + (o.z - f.z) ** 2 < 12) c += FOES[o.k].hp; if (c > n) { n = c; best = f; } }
    if (!best) return false;
    this[cd] = 45; this.zones.push({ k, x: best.x, z: best.z, r: 4.2, t: k === 'fire' ? 4 : 4.5, tick: 0 }); this.emit('skill', { k, x: best.x, z: best.z });
    return true;
  }
  nextWave() { if (this.rest > .5 && this.wave < 2) this.rest = .5; }

  hurt(f, dmg) {
    if (f.hp <= 0) return;
    f.hp -= dmg; f.hit = 1;
    if (f.hp > 0) return;
    this.kills++;
    let g = FOES[f.k].g;
    if (g === 1) { this.drop = (this.drop || 0) + (f.k === 'foot' ? .2 : .6); if (this.drop >= 1) this.drop--; else g = 0; }       // 数で来る敵のコインは間引く
    if (g) { if (this.coins.length < 170) this.coins.push({ x: f.x + (this.rand() - .5) * .5, z: f.z + (this.rand() - .5) * .5, v: g, t: 0 }); else this.coins[Math.floor(this.rand() * this.coins.length)].v += g; }
    this.emit('kill', { x: f.x, z: f.z, k: f.k, boss: f.boss });
  }
  splash(x, z, r, dmg, slow = 0) { for (const f of this.foes) if (!FOES[f.k].fly && (f.x - x) ** 2 + (f.z - z) ** 2 < (r + FOES[f.k].r) ** 2) { this.hurt(f, dmg); if (slow) { f.slow = Math.max(f.slow, slow); f.slowT = 2; } } }
  near(x, z, range, air = true, skip = null) {
    let b = null, bd = range * range;
    for (const f of this.foes) { if (f.hp <= 0 || (!air && FOES[f.k].fly) || skip?.has(f)) continue; const q = (f.x - x) ** 2 + (f.z - z) ** 2; if (q < bd) { bd = q; b = f; } }
    return b;
  }
  shoot(x, y, z, f, dmg, o = {}) { this.shots.push({ x, y, z, sx: x, sy: y, sz: z, f, tx: f.x, tz: f.z, ty: FOES[f.k].fly ? 2.3 : .6, t: 0, dur: Math.max(.08, Math.hypot(f.x - x, f.z - z) / (o.v || 26)), dmg, ...o }); }

  step(dt) {
    if (this.state !== 'run') return;
    this.time += dt;
    this.stepWaves(dt); this.stepKing(dt); this.stepPlots(dt); this.stepFoes(dt); this.stepAllies(dt); this.stepShots(dt);
    for (const z of this.zones) {
      z.t -= dt; z.tick -= dt;
      if (z.k === 'ice') { for (const f of this.foes) if ((f.x - z.x) ** 2 + (f.z - z.z) ** 2 < z.r ** 2) { f.slow = Math.max(f.slow, f.k === 'boss' ? .55 : .9); f.slowT = .3; } }
      else if (z.tick <= 0) { z.tick = .5; const d = 26 * this.mul.king; for (const f of this.foes) if ((f.x - z.x) ** 2 + (f.z - z.z) ** 2 < z.r ** 2) this.hurt(f, d); this.emit('meteor', { x: z.x + (this.rand() - .5) * 5, z: z.z + (this.rand() - .5) * 5 }); }
    }
    this.zones = this.zones.filter((z) => z.t > 0);
    this.fireCd = Math.max(0, this.fireCd - dt); this.iceCd = Math.max(0, this.iceCd - dt);
    this.foes = this.foes.filter((f) => f.hp > 0);
    if (this.hp <= 0) { this.hp = 0; this.state = 'lost'; this.emit('lost'); }
    else if (this.wave === 2 && this.wi >= this.waves[2].length && !this.foes.length) { this.state = 'won'; this.emit('won'); }
  }
  get rate() { return this.hp / this.max; }
  get stars() { return this.state !== 'won' ? 0 : this.rate >= .8 ? 3 : this.rate >= .4 ? 2 : 1; }

  stepWaves(dt) {
    const cur = this.waves[this.wave];
    if (this.wave < 2 && (!cur || (this.wi >= cur.length && (this.foes.length < 6 || this.wt > 60)))) {
      if (this.wave >= 0 && !this.paid?.[this.wave]) {      // 波を越えたら本丸の前に補給が届く
        (this.paid ||= [])[this.wave] = 1; const v = this.L + this.wave;
        for (let i = 0; i < 10; i++) this.coins.push({ x: -1.8 + (i % 5) * .9, z: 3.4 + Math.floor(i / 5) * .9, v, t: 0 });
        this.emit('supply', { n: v * 10 });
      }
      this.rest -= dt;
      if (this.rest <= 0) { this.wave++; this.wi = 0; this.wt = 0; this.rest = 9; this.emit('wave', { n: this.wave }); }
    }
    const w = this.waves[this.wave];
    if (!w) return;
    this.wt += dt;
    while (this.wi < w.length && w[this.wi].t <= this.wt) {
      const s = w[this.wi++], F = FOES[s.k], hp = foeHp(this.stage) * F.hp * [.62, .95, 1.3][this.wave];
      const f = { k: s.k, lane: s.lane, d: SPAWN + this.rand() * 2, u: (this.rand() - .5) * (s.k === 'boss' ? 2 : 14), hp, max: hp, slow: 0, slowT: 0, hit: 0, cd: .5, ph: this.rand() * 6, x: 0, z: 0, atk: 0, boss: s.k === 'boss' ? bossOf(this.stage) : null };
      Object.assign(f, this.world(f.lane, f.d, f.u));
      this.foes.push(f); this.spawned++;
      if (s.k === 'boss') this.emit('boss', { kind: f.boss });
    }
  }

  stepKing(dt) {
    const k = this.king;
    if (k.hit > 0) k.hit -= dt * 6;
    if (k.down > 0) { k.down -= dt; if (k.down <= 0) { k.hp = k.max; k.x = 0; k.z = 3.2; this.emit('up'); } return; }
    const v = 5.6;
    k.vx += (this.ix * v - k.vx) * Math.min(1, dt * 14); k.vz += (this.iz * v - k.vz) * Math.min(1, dt * 14);
    let x = k.x + k.vx * dt, z = k.z + k.vz * dt;
    // 敵の群れは押しのけられない(道をふさぐと受け止める)
    const r0 = Math.hypot(x, z);
    if (r0 < BASE_R) { x *= BASE_R / (r0 || 1); z *= BASE_R / (r0 || 1); }
    const r = Math.hypot(x, z), lim = FENCE - .7;
    if (r > lim) {
      let ok = false;                                      // 柵の切れ目からは外へ出られる
      for (let l = 0; l < this.L; l++) { const a = LANES[l], d = Math.sin(a) * x + Math.cos(a) * z, u = Math.cos(a) * x - Math.sin(a) * z; if (d > 0 && Math.abs(u) < halfAt(d) - .1 && d < 19) ok = true; }
      if (!ok) { x *= lim / r; z *= lim / r; }
    }
    for (const p of this.plots) if (p.lv && !p.base) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 1.05) { const q = d < .05 ? [-p.x, -p.z] : [dx, dz], l = Math.hypot(...q); x = p.x + q[0] / l * 1.05; z = p.z + q[1] / l * 1.05; } }
    k.x = x; k.z = z;
    k.hp = Math.min(k.max, k.hp + k.max * .025 * dt);
    for (const c of this.coins) {
      c.t += dt;
      const dx = k.x - c.x, dz = k.z - c.z, d = Math.hypot(dx, dz);
      if (d < 3.1) { const p = Math.min(1, dt * 13); c.x += dx * p; c.z += dz * p; if (d < .5) { c.got = 1; this.gold += c.v; this.goldT += c.v; this.emit('coin', { x: k.x, z: k.z }); } }
    }
    this.coins = this.coins.filter((c) => !c.got);
    k.cd -= dt;
    const f = this.near(k.x, k.z, 7.5);
    if (f) k.yaw = Math.atan2(-(f.x - k.x), -(f.z - k.z)); else if (Math.hypot(k.vx, k.vz) > .4) k.yaw = Math.atan2(-k.vx, -k.vz);
    if (f && k.cd <= 0) {
      const rapid = this.baseLv >= 2;
      k.burst = (k.burst + 1) % (rapid ? 5 : 1);
      k.cd = rapid ? (k.burst ? .1 : .5) : .42;
      this.shoot(k.x, 1.2, k.z, f, 11 * this.mul.king, { kind: 'arrow' });
      this.emit('shot');
    }
    if (this.baseLv >= 4 && (k.slash -= dt) <= 0) {
      let n = 0; for (const o of this.foes) if (!FOES[o.k].fly && (o.x - k.x) ** 2 + (o.z - k.z) ** 2 < 10) { this.hurt(o, 34 * this.mul.king); if (o.k !== 'boss') { o.d = Math.min(SPAWN, o.d + 1.6); o.slow = 1; o.slowT = .8; } n++; }
      k.slash = n ? 5 : .4; if (n) this.emit('slash', { x: k.x, z: k.z });
    }
  }

  stepPlots(dt) {
    const k = this.king;
    this.on = null;
    for (const p of this.plots) {
      if (p.k === 'base') p.lv = this.baseLv;
      const cost = this.cost(p);
      const at = this.spot(p);
      if (cost && !k.down && Math.abs(k.x - at.x) < 1 && Math.abs(k.z - at.z) < 1 && Math.hypot(k.vx, k.vz) < 2.4) {
        this.on = p;
        p.wait = (p.wait || 0) + dt;
        if (p.wait > .18 && this.gold > 0) {               // 立ち止まると少しずつ支払う
          p.flow = (p.flow || 0) + dt * Math.max(26, cost * 1.1);
          const n = Math.min(Math.floor(p.flow), this.gold, cost - p.paid);
          if (n > 0) { p.flow -= n; p.paid += n; this.gold -= n; this.emit('pay', { x: p.x, z: p.z }); }
          if (p.paid >= cost) { p.paid = 0; p.wait = -.5; p.flow = 0; this.build(p); if (this.state !== 'run') return; }
        }
      } else if (p.wait) p.wait = 0;
      if (!p.lv) continue;
      if (p.k === 'mine') { if (p.left > 0) { p.cd -= dt; if (p.cd <= 0) { p.cd = 1.15; p.left -= 3; if (this.coins.length < 170) this.coins.push({ x: p.x + 1.7 + (this.rand() - .5), z: p.z + 1.5 + (this.rand() - .5), v: 3, t: 0 }); else this.gold += 3; } } }
      else if (p.k === 'arrow' || p.k === 'cannon') this.fireTower(p, dt);
      else if (p.k === 'barracks') {
        const mine = this.troops.filter((t) => t.home === p);
        if (mine.length < 3) { p.cd -= dt; if (p.cd <= 0) { p.cd = 12; this.train(p, mine.length); } }
      }
    }
    // 本丸の弓兵
    if ((this.baseCd -= dt) <= 0) { const f = this.near(0, 0, 8.5); if (f) { this.baseCd = .7; this.shoot(0, 3.4, 0, f, 9 * this.mul.tower * (1 + this.baseLv * .25), { kind: 'arrow' }); } }
  }
  build(p) {
    if (p.k === 'base') {
      this.baseLv++; p.lv = this.baseLv; this.hp = Math.min(this.max, this.hp + this.max * .1);
      if (this.baseLv === 1 || this.baseLv === 3) {
        const o = Object.keys(HEROES3).filter((h) => !this.heroes.some((q) => q.id === h));
        while (o.length > 2) o.splice(Math.floor(this.rand() * o.length), 1);
        this.pick = { kind: 'hero', options: o, lv: this.baseLv === 1 ? 1 : 1.6 }; this.state = 'pick';
      }
    } else {
      p.lv++;
      if (p.k === 'barracks') { p.cd = Math.min(p.cd, .4); for (const t of this.troops) if (t.home === p) { const m = this.troopHp(p); t.hp += m - t.max; t.max = m; } }
      if (p.lv === 4 && BRANCH[p.k]) { this.pick = { kind: 'branch', plot: p, options: BRANCH[p.k].map((b) => b.id) }; this.state = 'pick'; }
    }
    this.emit('build', { x: p.x, z: p.z, k: p.k, lv: p.lv });
    if (this.state === 'pick') this.emit('pick');
  }
  fireTower(p, dt) {
    if (p.hit > 0) p.hit -= dt * 5;
    p.cd -= dt;
    const L = p.lv, m = this.mul.tower * [1, 1.55, 2.3, 3.2, 4.2][L - 1];
    const range = p.k === 'arrow' ? (p.branch === 'sniper' ? 11 : 8.8) : 8;
    const f = this.near(p.x, p.z, range, p.k === 'arrow');
    if (!f) return;
    p.yaw = Math.atan2(-(f.x - p.x), -(f.z - p.z));
    if (p.cd > 0) return;
    p.hit = 1;
    if (p.k === 'arrow') {
      if (p.branch === 'ranger') { p.cd = .55; const skip = new Set(); for (let i = 0; i < (L > 4 ? 8 : 4); i++) { const q = this.near(p.x, p.z, range, true, skip); if (!q) break; skip.add(q); this.shoot(p.x, 3, p.z, q, 11 * m, { kind: 'arrow', slow: L > 4 ? .5 : 0 }); } }
      else if (p.branch === 'sniper') { p.cd = 1; const h = L > 4 && this.rand() < .3; this.shoot(p.x, 3, p.z, f, 48 * m * (h ? 5 : 1), { kind: 'bolt', v: 44 }); }
      else { p.cd = .5; this.shoot(p.x, 3, p.z, f, 13 * m, { kind: 'arrow' }); }
    } else {
      p.cd = 1.45;
      this.shoot(p.x, 2, p.z, f, (p.branch === 'blaze' ? 36 : 26) * m, { kind: p.branch === 'frost' ? 'iceball' : p.branch === 'blaze' ? 'fireball' : 'ball', v: 13, r: p.branch === 'blaze' ? 2.4 : 1.7, slow: p.branch === 'frost' ? (L > 4 ? .8 : .3) : 0 });
    }
    this.emit('tower', { k: p.k });
  }
  troopHp(p) { return 34 * this.mul.troop * [1, 1.5, 2.2, 3.1, 4.2][p.lv - 1]; }
  train(p, i) { const w = this.world(p.lane, 8.6, (i - 1) * .95), hp = this.troopHp(p); this.troops.push({ home: p, lane: p.lane, tx: w.x, tz: w.z, x: p.x, z: p.z, hp, max: hp, cd: 0, yaw: 0, hit: 0, ph: this.rand() * 6 }); this.emit('train', { x: p.x, z: p.z }); }

  stepAllies(dt) {
    for (const t of this.troops) {
      if (t.hit > 0) t.hit -= dt * 6;
      const f = this.near(t.x, t.z, 2.4, false), gx = f ? f.x : t.tx, gz = f ? f.z : t.tz, dx = gx - t.x, dz = gz - t.z, d = Math.hypot(dx, dz);
      const far = Math.hypot(t.x - t.tx, t.z - t.tz);
      t.moving = false;
      if (d > (f ? .8 : .12) && (!f || far < 2)) { const s = Math.min(d, 3 * dt); t.x += dx / d * s; t.z += dz / d * s; t.moving = true; }
      if (d > .1) t.yaw = Math.atan2(-dx, -dz);
      if (!f) { t.hp = Math.min(t.max, t.hp + t.max * .04 * dt); if (!t.moving) t.yaw = Math.atan2(-Math.sin(LANES[t.lane]), -Math.cos(LANES[t.lane])); }
      t.cd -= dt;
      if (f && d < 1.2 && t.cd <= 0) { t.cd = .7; t.sw = 1; this.splash(f.x, f.z, .5, 13 * this.mul.troop * [1, 1.5, 2.2, 3.1, 4.2][t.home.lv - 1]); }
      if (t.sw > 0) t.sw -= dt * 4;
      if (t.hp <= 0) this.emit('fall', { x: t.x, z: t.z });
    }
    this.troops = this.troops.filter((t) => t.hp > 0);
    for (const h of this.heroes) {
      if (h.hit > 0) h.hit -= dt * 6;
      if (h.down > 0) { h.down -= dt; if (h.down <= 0) { h.hp = h.max; h.x = 0; h.z = 3; } continue; }
      // 一番押されている道の手前に立つ
      let l = 0, md = 99; for (const f of this.foes) if (!FOES[f.k].fly && f.d < md) { md = f.d; l = f.lane; }
      const w = this.world(l, h.id === 'bram' ? clamp(md + .2, 4, 7.6) : 3.6, h.id === 'gail' ? 1.6 : h.id === 'sera' ? -1.6 : 0);
      const dx = w.x - h.x, dz = w.z - h.z, d = Math.hypot(dx, dz), f = this.near(h.x, h.z, h.id === 'bram' ? 1.8 : 8.5, h.id !== 'bram');
      h.moving = d > .25;
      if (h.moving) { const s = Math.min(d, 4 * dt); h.x += dx / d * s; h.z += dz / d * s; const r = Math.hypot(h.x, h.z); if (r < BASE_R + .3) { h.x *= (BASE_R + .3) / r; h.z *= (BASE_R + .3) / r; } }
      if (f) h.yaw = Math.atan2(-(f.x - h.x), -(f.z - h.z)); else if (h.moving) h.yaw = Math.atan2(-dx, -dz);
      h.cd -= dt;
      const m = this.mul.hero * h.lv;
      if (h.id === 'sera') { h.heal = (h.heal ?? 8) - dt; if (h.heal <= 0) { h.heal = 8; this.hp = Math.min(this.max, this.hp + this.max * .025 * h.lv); for (const t of this.troops) t.hp = Math.min(t.max, t.hp + t.max * .3); this.king.hp = Math.min(this.king.max, this.king.hp + this.king.max * .3); this.emit('heal', { x: h.x, z: h.z }); } }
      if (f && h.cd <= 0) {
        if (h.id === 'gail') { h.cd = .36; this.shoot(h.x, 1, h.z, f, 17 * m, { kind: 'arrow' }); }
        else if (h.id === 'sera') { h.cd = .8; this.shoot(h.x, 1, h.z, f, 13 * m, { kind: 'holy', v: 18 }); }
        else { h.cd = .8; h.sw = 1; this.splash(f.x, f.z, 1.3, 24 * m); }
      }
      if (h.sw > 0) h.sw -= dt * 3;
      h.hp = Math.min(h.max, h.hp + h.max * .02 * dt);
      if (h.hp <= 0) { h.down = 30; this.emit('fall', { x: h.x, z: h.z }); }
    }
  }

  stepFoes(dt) {
    const F = this.foes, grid = this.grid || (this.grid = new Map()); grid.clear();
    const key = (x, z) => ((x + 40) / .9 | 0) * 128 + ((z + 40) / .9 | 0);
    const dmgK = foeHp(this.stage) / 19;
    const block = [];                                      // 立ちふさがる味方
    if (!this.king.down) block.push(this.king);
    for (const t of this.troops) block.push(t);
    for (const h of this.heroes) if (!h.down) block.push(h);
    for (const b of block) b.n = 0;
    F.sort((a, b) => a.d - b.d);
    for (const f of F) {
      const T = FOES[f.k];
      if (f.hit > 0) f.hit -= dt * 6;
      if (f.slowT > 0) { f.slowT -= dt; if (f.slowT <= 0) f.slow = 0; }
      if (f.atk > 0) f.atk -= dt * 3;
      let v = T.v * (1 - f.slow);
      let foe = null;
      const stop = BASE_R + T.r * .8;
      if (!T.fly && f.k !== 'ram') { let bd = 1.15 + T.r; for (const b of block) { if (b.n >= (b === this.king ? 9 : b.id === 'bram' ? 14 : 7) && f.k !== 'boss') continue; const q = Math.hypot(b.x - f.x, b.z - f.z); if (q < bd) { bd = q; foe = b; } } }
      if (foe) { foe.n += f.k === 'foot' ? 1 : 1.6; v = 0; }
      if (f.d <= stop) { v = 0; f.d = stop; }
      f.cd -= dt;
      if (v === 0 && f.slow < .85 && f.cd <= 0) {
        if (foe) { f.cd = 1; f.atk = 1; foe.hp -= (f.k === 'boss' ? 13 : 2.1 * T.w) * dmgK ** .85; foe.hit = 1; if (foe === this.king && foe.hp <= 0) { foe.down = 7; this.emit('kingdown', { x: foe.x, z: foe.z }); } }
        else if (f.d <= stop) { f.cd = 1.1; f.atk = 1; this.hp -= T.w * .42; this.emit('basehit', { x: f.x, z: f.z }); }
      }
      f.d -= v * dt;
      const hw = T.fly ? 8 : Math.max(.2, halfAt(f.d) - T.r);
      if (T.fly) f.u *= 1 - dt * .25; else if (f.d < FENCE + 7) f.u += clamp(clamp(f.u, -hw, hw) - f.u, -4 * dt, 4 * dt) + 0; 
      if (Math.abs(f.u) > hw + 1.2) f.d += v * dt * .8;     // 柵の外で順番を待つ
      const p = this.world(f.lane, f.d, f.u); f.x = p.x; f.z = p.z;
      const g = key(f.x, f.z); const c = grid.get(g); if (c) c.push(f); else grid.set(g, [f]);
    }
    // 押し合い: 前から順に、近すぎる相手から離れる
    for (const f of F) {
      const T = FOES[f.k], k0 = key(f.x, f.z);
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of grid.get(k0 + i * 128 + j) || []) {
        if (o === f || o.lane !== f.lane || !!FOES[o.k].fly !== !!T.fly) continue;
        const dd = f.d - o.d, du = f.u - o.u, m = (T.r + FOES[o.k].r) * .95, q = dd * dd + du * du;
        if (q >= m * m || dd < 0 || o.k === 'boss' && f.k === 'boss') continue;
        const e = Math.sqrt(q) || .01, push = (m - e) * .5;
        if (f.k === 'boss') { o.u += (du > 0 ? -1 : 1) * push; continue; }
        f.d += (q ? dd / e : 1) * push; f.u += (q ? du / e : this.rand() - .5) * push;
      }
    }
  }
  stepShots(dt) {
    for (const s of this.shots) {
      s.t += dt;
      if (s.f.hp > 0) { s.tx = s.f.x; s.tz = s.f.z; }
      if (s.t < s.dur) continue;
      s.dead = 1;
      if (s.r) { this.splash(s.tx, s.tz, s.r, s.dmg, s.slow); this.emit('boom', { x: s.tx, z: s.tz, r: s.r, kind: s.kind }); }
      else if (s.f.hp > 0) { this.hurt(s.f, s.dmg); if (s.slow) { s.f.slow = Math.max(s.f.slow, s.slow); s.f.slowT = 2; } }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }
}

/** 自動操縦。ボットの難易度測定にも使う。sk: {greed, lag} */
export function decideDef(run) {
  const k = run.king;
  if (run.pick) { run.choose(0); return; }
  for (const s of ['fire', 'ice']) if (run.foes.filter((f) => f.d < 13).length > 14 || run.foes.some((f) => f.k === 'boss' && f.d < 10)) run.skill(s);
  const go = (x, z, near = .3) => { const dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz); if (d < near) return run.move(0, 0);
    // 本丸を回り込む
    let vx = dx / d, vz = dz / d; const r = Math.hypot(k.x, k.z), t = -(k.x * vx + k.z * vz);
    if (r < 5 && t > 0 && t < d && Math.abs(k.x * vz - k.z * vx) < BASE_R + .5) {
      if (!k.side) k.side = k.x * z - k.z * x > 0 ? 1 : -1;
      const o = r < BASE_R + .8 ? .5 : 0; vx = -k.z / r * k.side + k.x / r * o; vz = k.x / r * k.side + k.z / r * o;
    } else k.side = 0;
    const q = Math.min(1, d / 1.2); run.move(vx * q, vz * q); };
  let threat = null; for (const f of run.foes) if (f.d < 9 && (!threat || f.d < threat.d)) threat = f;
  const cnt = {}; for (const p of run.plots) if (p.lv) cnt[p.k] = (cnt[p.k] || 0) + 1;
  const hot = [0, 0, 0]; for (const f of run.foes) hot[f.lane] += FOES[f.k].hp; const next = run.waves[Math.min(2, Math.max(0, run.wave))]; if (!run.foes.length) for (const w of next.slice(0, 60)) hot[w.lane] += 1;
  let best = null, bs = 1e9;
  for (const p of run.plots) {
    const c = run.cost(p); if (!c) continue; const at = run.spot(p);
    let s = (c - p.paid) + (p.lane !== undefined ? (hot[p.lane] > 0 ? 0 : 14) + (p.d > 8 ? 5 : 0) : 0);
    if (p.k === 'base') s = c * .85; if (p.k === 'mine') s = run.wave < 0 || run.foes.length < 12 ? 12 : 60; if (p.k === 'arrow') s -= 3; if (p.k === 'barracks') s += 4; if (p.k === 'fire' || p.k === 'ice') s = 85;
    s += Math.hypot(at.x - k.x, at.z - k.z) * .5;
    if (s < bs) { bs = s; best = p; }
  }
  if (best && run.gold >= run.cost(best) - best.paid && !(threat && threat.d < 3.5 && run.gold < 60)) { const at = run.spot(best); return go(at.x, at.z, .6); };
  // コイン: 近くてまとまっている所へ
  let cb = null, cs = 0; for (const c of run.coins) { const d = Math.hypot(c.x - k.x, c.z - k.z), r = Math.hypot(c.x, c.z); let danger = 0; for (const f of run.foes) if ((f.x - c.x) ** 2 + (f.z - c.z) ** 2 < 5) danger++; if (r > 18 || danger > 3) continue; const s = c.v / (1.5 + d); if (s > cs) { cs = s; cb = c; } }
  if (cb && !(threat && threat.d < 4)) return go(cb.x, cb.z, .6);
  if (threat || run.foes.length) { const f = threat || run.foes[0], w = run.world(f.lane, clamp(f.d - 4.5, 3.2, 8), 1); return go(w.x, w.z, .6); }
  run.move(0, 0);
}
