// ============================================================
//  sim.js — 1回の出撃のシミュレーション(画面・音に依存しない)
//  表示側は events を読んで演出する。ボットによる難易度測定にも同じものを使う。
//  座標: x=左右, z=奥がマイナス。部隊は常に z=0。
// ============================================================
import * as B from './balance.js';
import { buildStage, rng } from './stage.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const squadRadius = (n) => 0.25 * Math.sqrt(Math.min(n, 150)) + 0.25;

const ENEMY = {
  grunt:  { r: 0.36, speed: 1.7, bite: 1, gauge: 1.1, value: 1 },
  runner: { r: 0.34, speed: 4.6, bite: 1, gauge: 1.0, value: 0.8 },
  brute:  { r: 0.95, speed: 1.0, bite: 8, gauge: 9, value: 10 },
};

export class Run {
  /** load: { dmg, tank, heli, troops, rate, strike, income, pity } */
  constructor(stage, load, seed = Date.now()) {
    this.stage = stage;
    // 課金体験ぶんの上乗せ(未使用なら all=1 などで無影響)
    const up = { all: 1, hero: null, bonusTroops: 0, shield: 0, rateUp: 1, tankUp: 1, heliUp: 1, boss: 1, coinUp: 1, ...load };
    load = this.load = { ...up, troops: up.troops + up.bonusTroops, rate: up.rate * up.rateUp, income: up.income * up.coinUp, tank: up.tank * up.tankUp, heli: up.heli * up.heliUp };
    this.bossSecs = 0; this.heroCd = 1; this.fireSkill = 3; this.boltSkill = 1; this.revived = false;
    this.rand = rng(seed);
    const s = buildStage(stage, load.course || 0); this.hpK = load.hpK || 1;
    this.queue = s.events;
    this.perkAt = s.perks;
    this.length = s.length;
    this.combat = s.combat;
    this.qi = 0;

    this.state = 'run';             // run | perk | boss | won | lost
    this.time = 0;
    this.dist = 0;
    this.x = 0; this.tx = 0;
    this.troops = load.troops; this.losses = {};             // 進行度10%ごとの損失 { 区間: { 原因: 人数 } }
    this.peak = this.troops;
    this.weapon = B.startWeapon(stage);
    this.mod = { power: 1, rate: 1, blast: 0, frost: 0, ally: 1, gauge: 1 };
    this.shield = load.shield;
    this.perks = [];
    this.offer = null;
    this.gauge = 0;
    this.strikes = [];
    this.fireCd = 0; this.tankCd = 1; this.heliCd = 0.6;
    this.enemies = []; this.gates = []; this.crates = [];
    this.walls = []; this.pierce = 0; this.bullets = []; this.shells = []; this.zones = [];
    this.boss = null;
    this.kills = 0;
    this.events = [];

    // 報酬の配分: 敵の価値の合計で割る
    let v = 40;
    for (const e of this.queue) if (e.t === 'enemy') v += ENEMY[e.type].value;
    this.coinPer = B.stagePool(stage) * B.KILL_SHARE / v * load.income;
    this.coins = 0;
  }

  emit(t, o) { this.events.push({ t, ...o }); }
  get radius() { return squadRadius(this.troops); }
  get soldierDps() { return B.SOLDIER_DPS * this.load.dmg * this.load.all * B.WEAPONS[this.weapon].mul * this.mod.power * this.load.rate * this.mod.rate * this.load.pity; }
  get squadDps() { return this.troops * this.soldierDps; }
  get progress() { return clamp(this.dist / this.length, 0, 1); }

  /** 部隊の横にある分かれ道の壁(なければ null) */
  get wall() { return this.walls.find((w) => w.z > -1.2 && w.z - w.len < 0.4) || null; }
  steer(x) { const m = B.ROAD - Math.min(this.radius, 2.2) * 0.75; this.tx = clamp(x, -m, m); }

  // ── 1フレーム ──
  step(dt) {
    if (this.state !== 'run' && this.state !== 'boss') return;
    dt = Math.min(dt, 0.05);
    this.time += dt;
    const scroll = this.state === 'run' ? B.SPEED : 0;
    this.dist += scroll * dt;
    this.scroll = scroll;

    const dx = this.tx - this.x, x0 = this.x;
    this.x += clamp(dx * Math.min(1, dt * 16), -20 * dt, 20 * dt);
    const w = this.wall;                                   // 分かれ道では、入った側から出られない
    if (w) { w.side ??= this.x < 0 ? -1 : 1; const lo = Math.min(2, 0.5 + this.radius * 0.6); if (this.x * w.side < lo) this.x = w.side * Math.min(lo, Math.max(this.x * w.side, x0 * w.side + 14 * dt)); }
    if (this.pierce > 0) this.pierce -= dt;

    this.spawn();
    if (this.state === 'perk') return;
    this.moveThings(dt, scroll);
    if (this.boss) this.stepBoss(dt);
    this.stepZones(dt);
    this.fire(dt);
    this.stepHero(dt);
    this.stepBullets(dt);
    this.stepShells(dt);
    this.stepStrikes(dt);
    this.addGauge(1.3 * dt);
    this.sweep();

    if (this.troops <= 0 && this.state !== 'won') { this.troops = 0; this.state = 'lost'; this.emit('lost', {}); return; }
    if (this.state === 'run' && this.dist >= this.length) this.startBoss();
  }

  spawn() {
    if (this.state === 'run' && this.perkAt.length && this.perkAt[0] <= this.dist) {
      this.perkAt.shift();
      this.offerPerks();
      return;
    }
    while (this.qi < this.queue.length && this.queue[this.qi].z <= this.dist + 62) {
      const e = this.queue[this.qi++];
      const z = -(e.z - this.dist);
      if (e.t === 'enemy') this.addEnemy(e.type, e.x, z, e.hp * this.hpK);
      else if (e.t === 'wall') this.walls.push({ z, len: e.len });
      else if (e.t === 'gate') this.gates.push({ z, a: { ...e.a, base: e.a.v, hit: 0 }, b: { ...e.b, base: e.b.v, hit: 0 } });
      else if (e.t === 'crate') this.crates.push({ x: e.x, w: e.w, z, hp: e.hp * this.hpK, max: e.hp * this.hpK, reward: e.reward, hit: 0 });
    }
  }

  addEnemy(type, x, z, hp) {
    this.enemies.push({ type, x, z, hp, max: hp, ...ENEMY[type], slow: 0, hit: 0, ph: this.rand() * 6.28, dead: false });
  }

  // ── 能力3択 ──
  offerPerks() {
    const ids = Object.keys(B.PERKS).filter((k) =>
      !((k === 'blast' && this.mod.blast >= 2) || (k === 'frost' && this.mod.frost) ||
        (k === 'ally' && !this.load.tank && !this.load.heli)));
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    this.offer = ids.slice(0, 3);
    this.state = 'perk';
    this.emit('perk', {});
  }
  choose(i) {
    if (this.state !== 'perk') return;
    const id = this.offer[i];
    if (!id) return;
    this.perks.push(id);
    const m = this.mod;
    if (id === 'power') m.power *= 1.3;
    else if (id === 'rate') m.rate *= 1.25;
    else if (id === 'troops') this.gain(12 + Math.floor(this.troops * 0.2));
    else if (id === 'blast') m.blast++;
    else if (id === 'frost') m.frost = 0.45;
    else if (id === 'shield') this.shield += 15;
    else if (id === 'ally') m.ally *= 2;
    else if (id === 'strike') { m.gauge *= 1.5; this.gauge = 100; }
    this.offer = null;
    this.state = 'run';
  }

  gain(n) {
    const before = this.troops;
    this.troops = clamp(this.troops + Math.round(n), 0, B.MAX_TROOPS);
    this.peak = Math.max(this.peak, this.troops);
    const d = this.troops - before;
    if (d < 0) this.lost(-d, '赤いゲート');
    if (d) this.emit(d > 0 ? 'gain' : 'loss', { n: Math.abs(d), x: this.x, z: 0 });
  }
  lost(n, why) { const k = this.boss ? 10 : Math.min(9, Math.floor(this.progress * 10)), q = this.losses[k] ||= {}; q[why] = (q[why] || 0) + n; }
  /** いちばん兵を失った区間と原因。次に直す1か所を示す */
  worst() {
    let best = null;
    for (const k in this.losses) { const q = Object.entries(this.losses[k]), n = q.reduce((a, e) => a + e[1], 0); if (!best || n > best.n) best = { n, at: +k * 10, why: q.sort((a, b) => b[1] - a[1])[0][0] }; }
    return best;
  }
  hurt(n, x = this.x, z = 0, why = 'ボスの攻撃') {
    n = Math.max(1, Math.round(n));
    if (this.shield > 0) {
      const s = Math.min(this.shield, n);
      this.shield -= s; n -= s;
      this.emit('block', { x, z, n: s });
      if (n <= 0) return;
    }
    n = Math.min(n, this.troops);
    this.troops -= n; this.lost(n, why);
    this.emit('loss', { n, x, z });
  }
  addGauge(n) { this.gauge = Math.min(100, this.gauge + n * this.mod.gauge); }

  // ── 移動と接触 ──
  moveThings(dt, scroll) {
    const R = this.radius, W = this.wall;
    for (const w of this.walls) w.z += scroll * dt;
    for (const e of this.enemies) {
      if (e.hit > 0) e.hit -= dt * 7;
      if (e.slow > 0) e.slow -= dt;
      const sp = e.speed * (e.slow > 0 ? 1 - this.mod.frost : 1);
      const near = e.z > -34;
      e.z += (scroll + (near ? sp : sp * 0.35)) * dt;
      if (e.z > -17) {
        const pull = e.z > -6 ? 3.4 : 1.3;
        const dx = this.x - e.x;
        if (Math.abs(dx) > 0.1) e.x += Math.sign(dx) * Math.min(Math.abs(dx), pull * (sp / e.speed) * dt);
      }
      if (this.walls.length) for (const w of this.walls) if (e.z < w.z + .5 && e.z > w.z - w.len) { e.sd ??= e.x < 0 ? -1 : 1; if (e.x * e.sd < e.r + .2) e.x = e.sd * (e.r + .2); }
      const dx = e.x - this.x;
      if (W && e.x * W.side < 0) { if (e.z > 7) e.dead = true; continue; }        // 壁の向こうの敵は素通り
      if (e.z > -R - e.r && dx * dx + e.z * e.z < (R + e.r * 0.6) ** 2) {
        // 接触: 残り体力の割合だけ兵士を道連れにする
        e.dead = true;
        this.hurt(Math.ceil(e.bite * (e.type === 'brute' ? Math.max(0.4, e.hp / e.max) * Math.max(1, this.troops / 40) : 1)), e.x, e.z, e.type === 'brute' ? '強敵との接触' : '敵の大群');
        this.emit('crash', { x: e.x, z: e.z, type: e.type });
        if (this.troops <= 0) return;
      } else if (e.z > 7) e.dead = true;
    }
    for (const g of this.gates) {
      g.z += scroll * dt;
      if (g.a.hit > 0) g.a.hit -= dt * 7;
      if (g.b.hit > 0) g.b.hit -= dt * 7;
      if (!g.done && g.z >= -0.3) {
        g.done = true;
        const s = this.x < 0 ? g.a : g.b;
        this.passGate(s);
      }
    }
    for (const c of this.crates) {
      c.z += scroll * dt;
      if (c.hit > 0) c.hit -= dt * 7;
      if (!c.dead && c.z > -R * 0.8 && c.z < 1 && Math.abs(c.x - this.x) < c.w / 2 + R * 0.55) {
        c.dead = true;
        this.hurt(Math.max(2, this.troops * (c.reward.kind === 'tnt' ? 0.18 : 0.12 + 0.18 * c.hp / c.max)), c.x, c.z, c.reward.kind === 'tnt' ? '爆薬' : '箱への衝突');
        this.emit('smash', { x: c.x, z: c.z });
      }
      if (c.z > 7) c.dead = true;
    }
  }

  passGate(s) {
    const v = s.op === 'add' ? Math.floor(s.v) : s.v;
    let good = true;
    if (s.op === 'add') { good = v >= 0; this.gain(good ? v : Math.max(v, -Math.floor(this.troops * 0.6))); }
    else if (s.op === 'mul') this.gain(this.troops * (v - 1));
    else if (s.op === 'rate') this.mod.rate *= 1 + v / 100;
    else if (s.op === 'power') this.mod.power *= 1 + v / 100;
    this.emit('gate', { good, op: s.op, v, x: this.x, z: 0 });
  }

  // ── 射撃 ──
  fire(dt) {
    const w = B.WEAPONS[this.weapon];
    this.fireCd -= dt;
    if (this.fireCd <= 0 && this.troops > 0) {
      const speed = this.load.rate * this.mod.rate;
      const iv = w.interval / speed;
      this.fireCd += iv;
      if (this.fireCd < 0) this.fireCd = 0;
      const n = Math.min(this.troops, B.MAX_VOLLEY);
      const dmg = this.squadDps * iv / n;
      const R = this.radius - 0.2;
      const pel = w.pellets || 1;
      for (let i = 0; i < n; i++) {
        const a = this.rand() * 6.283, q = Math.sqrt(this.rand()) * R;
        for (let p = 0; p < pel; p++) {
          this.bullets.push({
            x: this.x + Math.cos(a) * q, z: Math.sin(a) * q - 0.5, dmg: dmg / pel,
            vx: pel > 1 ? (p - 1) * 2.6 : 0, w, touched: null, dead: false,
          });
        }
      }
      this.emit('shot', { w: w.id });
    }
    const supDps = B.SOLDIER_DPS * this.load.all * this.mod.ally * this.load.pity * Math.sqrt(B.WEAPONS[this.weapon].mul) * this.mod.power;
    if (this.load.tank) {
      this.tankCd -= dt;
      if (this.tankCd <= 0) {
        const t = this.target(30, false);
        if (t) {
          this.tankCd = 1.3;
          this.shells.push({ kind: 'shell', x: this.x + this.tankSide, z: -0.6, t: 0, dur: 0.45, to: t, tx: t.x, tz: t.z, dmg: supDps * this.load.tank * 1.3 * 0.5, r: 1.9 });
          this.emit('cannon', { x: this.x + this.tankSide, z: -1 });
        }
      }
    }
    if (this.load.heli) {
      this.heliCd -= dt;
      if (this.heliCd <= 0) {
        const t = this.target(34, true);
        if (t) {
          this.heliCd = 0.8;
          this.shells.push({ kind: 'missile', x: this.x - this.tankSide, z: 0.5, t: 0, dur: 0.6, to: t, tx: t.x, tz: t.z, dmg: supDps * this.load.heli * 0.8, r: 0.9 });
          this.emit('missile', {});
        }
      }
    }
  }
  // ── 英雄 ──
  stepHero(dt) {
    const h = this.load.hero;
    if (!h || this.troops <= 0) return;
    const dps = B.SOLDIER_DPS * this.load.dmg * this.load.all * this.load.pity * this.mod.power * B.WEAPONS[this.weapon].mul * h.eq;
    this.heroCd -= dt;
    if (this.heroCd <= 0) {
      const t = this.target(30, true);
      if (t) { this.heroCd = 0.7; this.shells.push({ kind: 'orb', x: this.x, z: -this.radius - 0.6, t: 0, dur: 0.35, to: t, tx: t.x, tz: t.z, dmg: dps * 0.7, r: 1.2 }); this.emit('orb', {}); }
    }
    if (h.fire && (this.fireSkill -= dt) <= 0 && this.target(26, false)) {
      this.fireSkill = 5;
      const t = this.target(26, false);
      this.shells.push({ kind: 'meteor', x: this.x, z: -1, t: 0, dur: 0.7, to: null, tx: t.x, tz: t.z, dmg: Math.max(this.squadDps, dps) * 2.4 * h.fire, r: 3.6 });
      this.emit('skill', { id: 'fire' });
    }
    if (h.bolt && (this.boltSkill -= dt) <= 0) {
      const t = this.target(30, true);
      if (t) { this.boltSkill = 1.4; const x = t.x, z = t.z; this.splash(x, z, 1.3, Math.max(this.squadDps, dps) * 1.1 * h.bolt); this.emit('bolt', { x, z }); }
    }
  }
  /** 全滅からの復活(1回の出撃で1度だけ) */
  revive() {
    if (this.state !== 'lost' || this.revived) return false;
    this.revived = true;
    this.troops = Math.max(15, Math.round(this.peak * 0.7)); this.shield += 20; this.gauge = 100;
    for (const e of this.enemies) if (e.z > -12) e.dead = true;
    if (this.boss) this.boss.z = Math.min(this.boss.z, -15);
    this.zones.length = 0;
    this.sweep();
    this.state = this.boss ? 'boss' : 'run';
    this.emit('gain', { n: this.troops, x: this.x, z: 0 });
    return true;
  }
  get tankSide() { return this.x > 0 ? -(this.radius + 1.1) : this.radius + 1.1; }

  /** strong=true なら一番硬い敵、false なら一番近い敵 */
  target(range, strong) {
    if (this.boss && this.boss.z > -range) if (strong || !this.enemies.length) return this.boss;
    let best = null, bv = -1e9;
    for (const e of this.enemies) {
      if (e.dead || e.z < -range || e.z > 0) continue;
      const v = strong ? Math.log(e.hp + 1) * 6 + e.z : e.z;
      if (v > bv) { bv = v; best = e; }
    }
    return best;
  }

  hitEnemy(e, dmg) {
    if (e.dead) return;
    e.hp -= dmg; e.hit = 1;
    if (this.mod.frost) e.slow = 1.2;
    if (e.hp <= 0) this.killEnemy(e);
  }
  killEnemy(e) {
    e.dead = true;
    this.kills++;
    this.coins += e.value * this.coinPer;
    this.addGauge(e.gauge * 0.8);
    this.emit('kill', { x: e.x, z: e.z, type: e.type });
  }
  hitBoss(dmg) {
    const b = this.boss;
    if (!b || b.hp <= 0) return;
    b.hp -= dmg * this.load.boss; b.hit = 1;
    if (b.hp <= 0) {
      b.hp = 0;
      this.coins = B.stagePool(this.stage) * this.load.income * 1.0;
      this.state = 'won';
      this.zones.length = 0;
      for (const e of this.enemies) if (!e.dead) { e.dead = true; this.emit('kill', { x: e.x, z: e.z, type: e.type }); }
      this.emit('won', { x: b.x, z: b.z });
    }
  }
  splash(x, z, r, dmg, toBoss = 1) {
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - x, dz = e.z - z, q = r + e.r * 0.5;
      if (dx * dx + dz * dz < q * q) this.hitEnemy(e, dmg);
    }
    const b = this.boss;
    if (b && toBoss && Math.abs(b.x - x) < b.r + r && Math.abs(b.z - z) < b.r + r) this.hitBoss(dmg * toBoss);
  }

  stepBullets(dt) {
    const list = this.enemies;
    list.sort((p, q) => q.z - p.z);     // 手前から当てる
    const V = 40 * dt;
    for (const b of this.bullets) {
      const z0 = b.z, z1 = b.z - V;
      b.z = z1; b.x += b.vx * dt;
      if (z1 < -B.RANGE || Math.abs(b.x) > B.ROAD + 0.5) { b.dead = true; continue; }
      const pz = this.scroll * dt;

      for (const g of this.gates) {
        if (g.done || g.z > z0 + pz || g.z < z1) continue;
        const s = b.x < 0 ? g.a : g.b;
        if (s.op !== 'add') continue;
        // 撃つほど数字が育つ
        const cap = s.base + 14 + this.stage * 0.2;
        const before = Math.floor(s.v);
        s.v = Math.min(cap, s.v + 0.075 / (b.w.pellets || 1) * (b.w.interval / 0.22));
        s.hit = 1;
        if (Math.floor(s.v) !== before) this.emit('tick', { x: b.x, z: g.z, good: s.v >= 0 });
        b.dead = true;
        break;
      }
      if (b.dead) continue;

      for (const c of this.crates) {
        if (c.dead || c.z > z0 + pz + 0.6 || c.z < z1 - 0.6 || Math.abs(b.x - c.x) > c.w / 2 || b.box === c) continue;
        c.hp -= b.dmg; c.hit = 1;
        if (this.pierce > 0) b.box = c; else b.dead = true;      // 貫通弾は樽の列を撃ち抜く
        if (c.hp <= 0) this.openCrate(c);
        if (b.dead) break;
      }
      if (b.dead) { this.spark(b); continue; }

      for (const e of list) {
        if (e.dead || e.z > z0 + pz + e.r) continue;
        if (e.z < z1 - e.r) break;
        if (Math.abs(e.x - b.x) > e.r + 0.12 || b.touched === e) continue;
        const used = Math.min(b.dmg, e.hp);
        b.touched = e;
        const hx = e.x, hz = e.z;
        this.hitEnemy(e, b.dmg);
        if (b.w.splash) { this.splash(hx, hz, b.w.splash, b.dmg * 0.55, 0); this.emit('pop', { x: hx, z: hz }); }
        if (this.mod.blast) this.splash(hx, hz, 1.1, b.dmg * 0.3 * this.mod.blast, 0);
        b.dmg -= this.pierce > 0 ? used * 0.25 : b.w.pierce ? used * 0.45 : used;      // 余った威力は後ろの敵へ貫通
        if (b.dmg < 0.01 || e.type === 'brute') { b.dead = true; break; }
      }
      if (b.dead) { this.spark(b); continue; }

      const o = this.boss;
      if (o && z1 < o.z + o.r * 0.6 && z0 > o.z - o.r && Math.abs(o.x - b.x) < o.r) {
        this.hitBoss(b.dmg); b.dead = true; this.spark(b);
      }
    }
  }
  spark(b) { if (this.rand() < 0.35) this.emit('spark', { x: b.x, z: b.z }); }

  openCrate(c) {
    c.dead = true;
    const k = c.reward.kind;
    this.emit('crate', { x: c.x, z: c.z, kind: k });
    if (k === 'tnt') this.splash(c.x, c.z, 3.4, Math.max(c.max * 0.9, this.squadDps * 0.6), 0);
    else if (k === 'troops') this.gain(c.reward.n);
    else if (k === 'pierce') { this.pierce = 9; this.emit('pierce', { x: c.x, z: c.z }); }
    else if (k === 'weapon') {
      if (this.weapon < B.WEAPONS.length - 1) { this.weapon++; this.emit('weapon', { w: this.weapon }); }
      else this.gain(12);
    }
  }

  stepShells(dt) {
    for (const s of this.shells) {
      s.t += dt;
      if (s.to && !s.to.dead) { s.tx = s.to.x; s.tz = s.to.z; }
      if (s.t >= s.dur) {
        s.dead = true;
        this.splash(s.tx, s.tz, s.r, s.dmg, s.kind === 'shell' ? 2 : 1);
        this.emit('boom', { x: s.tx, z: s.tz, r: s.r, big: s.kind === 'meteor', orb: s.kind === 'orb' });
      }
    }
  }

  // ── 必殺: 空爆 ──
  strike() {
    if (this.gauge < 100 || (this.state !== 'run' && this.state !== 'boss')) return false;
    this.gauge = 0;
    for (let i = 0; i < 9; i++) this.strikes.push({ t: 0.35 + i * 0.11, x: ((i % 3) - 1) * 2.9 + (this.rand() - 0.5), z: -5 - i * 3 });
    this.emit('strike', {});
    return true;
  }
  stepStrikes(dt) {
    for (const s of this.strikes) {
      s.t -= dt;
      if (s.t <= 0) {
        s.dead = true;
        const dmg = Math.max(this.squadDps, 20 * this.load.dmg * this.load.all) * 0.9 * this.load.strike;
        this.splash(s.x, s.z, 3.1, dmg, 0);
        if (this.boss) this.hitBoss(dmg * 0.55);
        for (const c of this.crates) if (!c.dead && Math.abs(c.z - s.z) < 2.6 && Math.abs(c.x - s.x) < 3) { c.hp -= dmg; if (c.hp <= 0) this.openCrate(c); }
        this.emit('boom', { x: s.x, z: s.z, r: 3.1, big: true });
      }
    }
  }

  // ── ボス ──
  startBoss() {
    this.state = 'boss';
    const hp = B.bossHp(this.stage) * this.hpK, big = B.isBig(this.stage);
    this.boss = { kind: B.WORLDS[B.worldOf(this.stage)].boss, big, x: 0, z: -40, hp, max: hp, r: big ? 2.3 : 1.8, hit: 0, cd: 2.4, n: 0, windup: 0, t: 0 };
    this.emit('boss', { big });
  }
  stepBoss(dt) {
    const b = this.boss;
    if (b.hp <= 0) return;
    b.t += dt;
    if (b.z > -B.RANGE) this.bossSecs += dt;
    if (b.hit > 0) b.hit -= dt * 7;
    if (b.windup > 0) b.windup -= dt;
    b.z += (b.z < -15 ? 11 : 0.36) * dt;
    if (b.z >= -15) b.x += clamp(Math.sin(b.t * 0.7) * 1.9 - b.x, -1.4 * dt, 1.4 * dt);
    if (b.z > -this.radius - b.r) { this.hurt(this.troops * 0.4 + 5); b.z -= 1.4; this.emit('crash', { x: b.x, z: b.z, type: 'brute' }); }
    if (b.z < -15.5) return;
    b.cd -= dt;
    if (b.cd > 0) return;
    const st = this.stage;
    const moves = st === 1 ? ['slam', 'summon'] : st < 4 ? ['slam', 'summon', 'slam', 'lanes'] : ['slam', 'lanes', 'summon', 'double'];
    const m = moves[b.n++ % moves.length];
    b.cd = b.big ? 2.7 : 3.1;
    b.windup = 1.1;
    const loss = b.big ? 0.24 : 0.2;
    if (m === 'slam') this.zones.push({ kind: 'circle', x: this.x, z: 0, r: 1.9, t: 1.15, dur: 1.15, loss });
    else if (m === 'double') {
      this.zones.push({ kind: 'circle', x: this.x, z: 0, r: 1.8, t: 1.1, dur: 1.1, loss });
      this.zones.push({ kind: 'circle', x: clamp(-this.x, -3, 3) || 2.5, z: 0, r: 1.8, t: 1.9, dur: 1.9, loss });
    } else if (m === 'lanes') {
      const safe = Math.floor(this.rand() * 3);
      for (let i = 0; i < 3; i++) if (i !== safe) this.zones.push({ kind: 'lane', x: (i - 1) * 3.07, w: 3.0, z: 0, t: 1.5, dur: 1.5, loss });
    } else {
      const n = Math.min(20, 8 + st);
      const hp = B.stageHp(st) * B.segRamp(this.combat * 0.8) * this.hpK;
      for (let i = 0; i < n; i++) this.addEnemy('grunt', b.x + (this.rand() - 0.5) * 7, b.z + 1 + this.rand() * 3, hp);
      this.emit('summon', { x: b.x, z: b.z });
    }
    if (m !== 'summon') this.emit('warn', {});
  }
  stepZones(dt) {
    for (const z of this.zones) {
      z.t -= dt;
      if (z.t > 0) continue;
      z.dead = true;
      const R = this.radius * 0.6;           // かすった程度は許す
      const d = Math.abs(z.x - this.x);
      const reach = z.kind === 'circle' ? z.r : z.w / 2;
      const over = clamp((reach + R - d) / (2 * R), 0, 1);     // 部隊がどれだけ入っているか
      if (over > 0.12) this.hurt(this.troops * z.loss * (0.4 + 0.6 * over) + 1, z.x, z.z);
      this.emit('slam', { x: z.x, z: z.z, kind: z.kind });
    }
  }

  sweep() {
    const alive = (o) => !o.dead;
    this.enemies = this.enemies.filter(alive);
    this.bullets = this.bullets.filter(alive);
    this.shells = this.shells.filter(alive);
    this.strikes = this.strikes.filter(alive);
    this.zones = this.zones.filter(alive);
    this.crates = this.crates.filter(alive);
    this.gates = this.gates.filter((g) => g.z < 6); this.walls = this.walls.filter((w) => w.z - w.len < 8);
  }
}
