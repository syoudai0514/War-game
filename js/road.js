// ============================================================
//  road.js — 「王冠ロード」のルール(画面なしで動く)
//  大砲を左右に動かして兵を撃ち出す。左はゲートで増えて敵の大軍と押し合い、
//  右は数字ブロックを壊して強化を取り、扉の奥の +10 ゲートへ抜ける。
//  奥行き z は手前の城壁が 0、敵の城が FAR。
// ============================================================
import { rng } from './stage.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const FAR = 42, GATE = 8.5, BAD = 5.2, LX = -2.9, RX = 2.9, HALF = 2.3, CELLS = 48, DZ = (FAR - 3) / CELLS;
export const zOf = (i) => 3 + (i + .5) * DZ;
export const cellOf = (z) => clamp(Math.floor((z - 3) / DZ), 0, CELLS - 1);
export const BLOCK_Z = [11, 14, 17], DOOR_Z = 19.5, PLUS_Z = [23, 25.6, 28.2, 30.8, 33.4, 36], STAGES = 80;
export const MULTS = [5, 8, 12, 18, 27, 40, 60, 80];
/** 敵軍の特徴。5面ごとに一巡(5の倍数はボス) */
export const ARMY = {
  none:   { name: '混成軍', tip: '左で押し返しながら、余裕を見て右の強化を取る' },
  cav:    { name: '騎馬軍', tip: '足が速い。右に長居せず、早めに左へ戻る', v: 1.25, n: .86 },
  giant:  { name: '巨人軍', tip: '巨人が多い。グリフォンは巨人が並んだ時に使う', n: .88, giants: 1 },
  shield: { name: '重盾軍', tip: '遅いが硬い。精鋭化とゲート強化を優先する', v: .8, n: 1.16 },
  boar:   { name: '猪の群れ', tip: '猪が弾を吸う。近いうちに倒し、貫通弾でまとめて抜く', n: .86, boars: .7 },
  boss:   { name: '敵将の本隊', tip: '城の体力が6割を切ると敵将が出る。兵をためてから攻め込む' },
};
export const armyOf = (s) => (s % 5 === 0 ? 'boss' : s < 3 ? 'none' : ['', 'cav', 'giant', 'shield', 'boar'][s % 5]);
export const CORE = .62;            // ゲートの光る芯の半分の幅
export const REWARDS = {
  pack:   { name: '増員', desc: '1発の兵が増える' },
  gate:   { name: 'ゲート強化', desc: '左のゲートの倍率アップ' },
  rate:   { name: '速射砲', desc: '撃つのが速くなる' },
  power:  { name: '精鋭化', desc: '兵が強くなる' },
  cage:   { name: '捕虜救出', desc: '檻の兵がまとめて合流' },
  pierce: { name: '貫通弾', desc: '12秒間、猪もブロックも後ろまで撃ち抜く' },
};
export const UP = { pack: '砲弾の兵数', rate: '装填速度', power: '兵の武力', wall: '城壁', wing: 'グリフォン' };
export const upCost = (lv) => Math.round(20 * Math.pow(1 + lv, 1.12));
export const upMul = (lv) => 1 + lv * .07;
export const crowns = (stage) => 40 + stage * 14;
export const consolation = (stage, prog) => Math.round(crowns(stage) * clamp(prog, 0, 1) * .4);

/** ステージの敵の強さ。毎回すべての強化を1つずつ上げた場合に沿う */
export const foePow = (s) => .82 * Math.pow(upMul(Math.max(0, s - 1) * .8), 2.35);

export class Road {
  constructor(stage, up = {}, seed = (Math.random() * 1e9) | 0, boost = {}) {
    this.stage = stage; this.rand = rng(seed); this.events = []; this.state = 'run'; this.time = 0;
    const u = (k) => upMul(up[k] || 0);
    this.P = foePow(stage) * [1, 1.6, 2.3][boost.diff || 0]; this.army = ARMY[armyOf(stage)]; this.pace = [34, 28, 24][boost.diff || 0];      // 敵の増え方(小さいほど速い)
    this.x = LX; this.tx = LX; this.pack = 4 * u('pack'); this.rate = .34 / u('rate'); this.pw = u('power') * (boost.power || 1); this.wing = u('wing');
    this.mi = 0; this.cd = 0; this.pierce = 0; this.squads = [];
    this.blue = new Float64Array(CELLS); this.red = new Float64Array(CELLS); this.giants = []; this.boars = [];
    this.maxWall = this.wall = 260 * this.P * u('wall') / 1; this.maxCastle = this.castle = (8000 + 800 * Math.min(stage, 12)) * this.P * (stage === 1 ? .55 : 1);
    this.kills = 0; this.lost = 0; this.charge = 0; this.need = 500 * this.P; this.wings = null; this.revived = false;
    this.cycle = 0; this.blocks = []; this.door = null; this.plusT = 0; this.nBlock = 0; this.fillRight();
    this.surge = 8; this.nSurge = 0; this.boarT = 14; this.core = stage >= 2 ? LX : null; this.bad = stage >= 4 ? { x: LX, t: 0 } : null; this.badHit = 0;
    for (let i = 26; i < CELLS; i++) this.red[i] = 3 * this.P;
  }
  emit(t, o = {}) { this.events.push({ t, ...o }); }
  /** 90秒を過ぎると総攻撃。長引いた戦いに決着をつける */
  get rush() { return this.time < 90 ? 1 : 1 + (this.time - 90) / 7; }
  get mult() { return MULTS[this.mi]; }
  sum(a) { let s = 0; for (const v of a) s += v; return s; }
  /** 敵の先頭の位置 */
  get front() { for (let i = 0; i < CELLS; i++) if (this.red[i] > .5) return zOf(i); return FAR; }

  fillRight() {
    const pool = ['pack', 'power', 'rate', 'cage', 'pierce'];
    if (this.mi < MULTS.length - 1) pool.push('gate', 'gate');
    // 1段に2つ並ぶ。壊せるのは片方だけで、選ばなかった方は消える
    const old = []; this.blocks = [];
    BLOCK_Z.forEach((z, i) => {
      const two = [];
      while (two.length < 2) { const k = i === 0 && this.cycle === 0 && !two.length ? 'gate' : pool[Math.floor(this.rand() * pool.length)]; if (!two.includes(k) && !(two.length === 0 && k === old[i - 1])) two.push(k); }
      old.push(two[0]); if (this.rand() < .5) two.reverse();
      const base = 36 * Math.pow(1.27, this.nBlock++) * Math.pow(this.P / .82, .75);
      two.forEach((k, q) => { const hp = Math.round(base * { gate: 1.15, pack: 1.1, power: 1.05, rate: 1, cage: .85, pierce: .7 }[k]); this.blocks.push({ row: i, x: RX + (q ? 1.15 : -1.15), z, k, hp, max: hp, hit: 0 }); });
    });
    const d = Math.round(30 * Math.pow(1.27, this.nBlock) * Math.pow(this.P / .82, .75));
    this.door = { hp: d, max: d, hit: 0, open: false };
  }
  steer(x) { this.tx = clamp(x, -4.3, 4.3); }
  skill() {
    if (this.charge < 1 || this.state !== 'run') return false;
    this.charge = 0; this.wings = { z: 0, t: 0 }; this.emit('wing'); return true;
  }
  revive() {
    if (this.state !== 'lost' || this.revived) return false;
    this.revived = true; this.state = 'run'; this.wall = this.maxWall * .6;
    for (let i = 0; i < 22; i++) this.red[i] = 0;
    this.giants = this.giants.filter((g) => g.z > 20); this.boars = []; this.charge = 1; this.emit('revive'); return true;
  }
  addBlue(z, n) { this.blue[cellOf(z)] += n; }

  step(dt) {
    if (this.state !== 'run') return;
    if (this.time < 90 && this.time + dt >= 90) this.emit('rush');
    this.time += dt;
    this.x += clamp(this.tx - this.x, -16 * dt, 16 * dt);
    this.pierce = Math.max(0, this.pierce - dt);
    if (this.bad) { this.bad.t += dt; this.bad.x = LX + Math.sin(this.bad.t * (.8 + this.stage * .006)) * 1.45; }
    if (this.core !== null) this.core = LX + Math.sin(this.time * (.55 + this.stage * .003) + 1.2) * 1.45;
    if (this.badHit > 0) this.badHit -= dt * 3;
    this.cd -= dt;
    if (this.cd <= 0) { this.cd += this.rate; this.squads.push({ x: this.x, z: 1.6, n: this.pack, right: this.x > 0, id: (this.sid = (this.sid || 0) + 1) }); this.emit('shot'); }
    this.stepSquads(dt); this.stepFoes(dt); this.stepMass(dt); this.stepWing(dt);
    if (this.plusT > 0) { this.plusT -= dt; if (this.plusT <= 0) { this.cycle++; this.fillRight(); this.emit('close'); } }
    if (this.castle <= 0) { this.castle = 0; this.state = 'won'; this.emit('won'); }
    else if (this.wall <= 0) { this.wall = 0; this.state = 'lost'; this.emit('lost'); }
  }

  stepSquads(dt) {
    for (const s of this.squads) {
      const z0 = s.z; s.z += 11 * dt;
      if (!s.right) {
        // 兵は道の内側へ寄る
        s.x += clamp(clamp(s.x, LX - HALF + .5, LX + HALF - .5) - s.x, -6 * dt, 6 * dt);
        if (this.bad && z0 < BAD && s.z >= BAD && Math.abs(s.x - this.bad.x) < 1.0) { s.n *= .5; this.badHit = 1; this.emit('bad', { x: s.x }); }
        const f = this.front;
        if (s.z >= GATE || s.z >= f - .6) { const hit = this.core !== null && s.z >= GATE && Math.abs(s.x - this.core) < CORE, k = this.mult * this.rush * (hit ? 1.4 : 1); this.addBlue(Math.min(s.z, GATE), s.n * k); s.dead = 1; if (k > 1) this.emit('gate', { x: s.x, n: s.n * k, core: hit }); }
        continue;
      }
      s.x += clamp(clamp(s.x, RX - HALF + .5, RX + HALF - .5) - s.x, -6 * dt, 6 * dt);
      const thru = this.pierce > 0, d = s.n * this.pw * (thru ? 1.25 : 1);
      const b = this.boars.find((q) => q.z < s.z + .6 && q.z > z0 - .8 && Math.abs(q.x - s.x) < 1.1);
      if (b && s.boar !== b) { b.hp -= d; b.hit = 1; if (thru) s.boar = b; else s.dead = 1; this.emit('hit', { x: b.x, z: b.z }); if (b.hp <= 0) { b.dead = 1; this.kills += 5; this.emit('boar', { x: b.x, z: b.z }); } continue; }
      const row = this.blocks.find((q) => q.hp > 0)?.row, k = this.blocks.filter((q) => q.row === row && q.hp > 0).sort((p, q) => Math.abs(p.x - s.x) - Math.abs(q.x - s.x))[0];
      if (k && s.z >= k.z - .9) {
        const all = thru ? this.blocks.filter((q) => q.hp > 0 && Math.sign(q.x - RX) === Math.sign(k.x - RX)) : [k];       // 貫通弾は後ろの段にも届く
        s.dead = 1; for (const q of all) if (q.hp > 0) { q.hp -= d; q.hit = 1; this.emit('hit', { x: q.x, z: q.z }); if (q.hp <= 0) { q.hp = 0; for (const o of this.blocks) if (o.row === q.row && o !== q) { o.hp = 0; o.gone = 1; } this.take(q); } }
        continue;
      }
      if (!k && !this.door.open && s.z >= DOOR_Z - .7) { const q = this.door; q.hp -= d; q.hit = 1; s.dead = 1; this.emit('hit', { x: s.x, z: DOOR_Z }); if (q.hp <= 0) { q.hp = 0; q.open = true; this.plusT = 9; this.emit('door'); } continue; }
      for (const g of PLUS_Z) if (z0 < g && s.z >= g) { s.n += 10 * upLike(this); this.emit('plus', { x: s.x, z: g }); }
      if (s.z >= FAR - 1) { s.dead = 1; const q = s.n * this.pw * 1.6; this.castle -= q; this.emit('castle', { x: 1.5, n: q }); }
    }
    this.squads = this.squads.filter((s) => !s.dead);
    for (const k of this.blocks) if (k.hit > 0) k.hit -= dt * 7;
    if (this.door.hit > 0) this.door.hit -= dt * 7;
  }
  take(b) {
    const k = b.k;
    if (k === 'pack') this.pack *= 1.35; else if (k === 'gate') this.mi = Math.min(MULTS.length - 1, this.mi + 1);
    else if (k === 'rate') this.rate = Math.max(.1, this.rate * .8); else if (k === 'power') this.pw *= 1.3;
    else if (k === 'pierce') this.pierce = 12; else this.addBlue(GATE, this.pack * this.mult * 14);
    this.emit('take', { k, z: b.z, x: b.x });
  }

  stepFoes(dt) {
    // 敵の増援。時間とともに増え、定期的に大波が来る
    const t = this.time, ramp = Math.exp(Math.min(t, 100) / this.pace);
    const top = CELLS - 1;
    this.red[top] += 34 * (this.army.n || 1) * this.P * ramp * dt * (this.castle > 0 ? 1 : 0);
    if ((this.surge -= dt) <= 0) {
      this.surge = 15; this.nSurge++;
      this.red[top] += 110 * (this.army.n || 1) * this.P * ramp; this.red[top - 1] += 60 * (this.army.n || 1) * this.P * ramp;
      const n = this.stage < 2 ? 0 : 1 + (this.nSurge > 3 ? 1 : 0) + (this.stage > 20 && this.nSurge > 2 ? 1 : 0) + (this.army.giants || 0);
      for (let i = 0; i < n; i++) { const hp = 75 * this.P * ramp; this.giants.push({ z: FAR - 1.5 - i * 2, x: LX + (i - (n - 1) / 2) * 1.7, hp, max: hp, hit: 0, ph: this.rand() * 6 }); }
      this.emit('surge', { n: this.nSurge });
    }
    if (this.stage % 5 === 0 && !this.boss && this.castle < this.maxCastle * .6) { const hp = 900 * this.P * Math.sqrt(ramp); this.boss = { z: FAR - 2, x: LX, hp, max: hp, hit: 0, boss: 1, ph: 0 }; this.giants.push(this.boss); this.emit('boss'); }
    if (this.stage >= 3 && (this.boarT -= dt) <= 0) { this.boarT = Math.max(7, 13 - this.stage * .1) * (this.army.boars || 1); if (this.plusT <= 0) { const big = this.rand() < .3, hp = (big ? 30 : 11) * Math.pow(this.P, .6) * Math.pow(ramp, .6); this.boars.push({ x: RX + (this.rand() - .5) * 2.6, z: BLOCK_Z[0] - 1.8, hp, max: hp, big, hit: 0, wait: 1.1 }); this.emit('boars'); } }
    for (const b of this.boars) {
      if (b.hit > 0) b.hit -= dt * 7;
      if (b.wait > 0) { b.wait -= dt; continue; }
      b.z -= (b.big ? 1.7 : 2.7) * dt;
      if (b.z < 1.6) { b.dead = 1; this.wall -= this.maxWall * (b.big ? .1 : .04); this.emit('wall', { x: b.x, n: 9 }); }
    }
    this.boars = this.boars.filter((b) => !b.dead);
  }

  stepMass(dt) {
    const B = this.blue, R = this.red, pw = this.pw;
    // ぶつかった所で削り合う
    for (let i = 0; i < CELLS; i++) {
      const b = B[i]; let r = R[i];
      if (b > 0 && r > 0) {
        const k = Math.min(b * pw, r, (Math.min(b * pw, r) * 3.2 + (b * pw + r) * .35) * dt + .6 * dt);
        B[i] -= k / pw; R[i] -= k; this.kills += k; this.lost += k / pw; this.charge = Math.min(1, this.charge + k / this.need / (1 + this.time * .05));
        this.clash = zOf(i); this.clashT = .2;
      }
    }
    this.clashT = Math.max(0, (this.clashT || 0) - dt);
    for (const g of this.giants) {
      if (g.hit > 0) g.hit -= dt * 6;
      const i = cellOf(g.z); let near = 0;
      for (let j = Math.max(0, i - 2); j <= i; j++) if (B[j] > 0) { const k = Math.min(B[j] * pw, (B[j] * pw * 1.6 + 2) * dt, g.hp); B[j] -= k / pw * .75; g.hp -= k; near += B[j]; if (k > 0) g.hit = Math.max(g.hit, .3); }
      g.fight = near > 1; g.z -= (g.fight ? .12 : g.boss ? .8 : 1.15) * dt;
      if (g.hp <= 0) { g.dead = 1; this.kills += 10; this.emit('giant', { x: g.x, z: g.z, boss: g.boss }); }
      else if (g.z < 2.4) { g.z = 2.4; this.wall -= (g.boss ? .12 : .05) * this.maxWall * dt; g.fight = true; }
    }
    this.giants = this.giants.filter((g) => !g.dead);
    // 城壁の弓兵が、目の前まで来た敵を射る
    let bow = (45 + 9 * this.time) * this.P * dt;
    for (let i = 0; i < 6 && bow > 0; i++) { const k = Math.min(R[i], bow); R[i] -= k; bow -= k; this.kills += k; }
    // 進む。相手がいる所では足が止まる
    const vb = 4.2 * dt / DZ, vr = 1.75 * (this.army.v || 1) * dt / DZ;
    for (let i = CELLS - 1; i >= 0; i--) {
      if (!B[i]) continue;
      const r = R[i] + (R[i + 1] || 0) * .8, f = B[i] * vb / (1 + 5 * r / (B[i] * pw + .01));
      const m = Math.min(B[i], f); B[i] -= m;
      if (i === CELLS - 1) { this.castle -= m * pw; if (m > .01) this.emit('castle', { x: LX, n: m * pw }); } else B[i + 1] += m;
      if (B[i] < .02) B[i] = 0;
    }
    for (let i = 0; i < CELLS; i++) {
      if (!R[i]) continue;
      const b = (B[i] + (B[i - 1] || 0) * .8) * pw, m = Math.min(R[i], R[i] * vr / (1 + 5 * b / (R[i] + .01)));
      R[i] -= m;
      if (i === 0) { const h = Math.min(m, this.maxWall * .075 * dt); this.wall -= h; R[0] += (m - h) * .7; if (m > .01) this.emit('wall', { x: LX, n: m }); } else R[i - 1] += m;
      if (R[i] < .02) R[i] = 0;
    }
  }
  stepWing(dt) {
    const w = this.wings; if (!w) return;
    const z0 = w.z; w.z += 20 * dt; w.t += dt;
    for (let i = 0; i < CELLS; i++) { const z = zOf(i); if (z >= z0 && z < w.z) { const k = this.red[i] * Math.min(.9, .62 * Math.sqrt(this.wing)); this.red[i] -= k; this.kills += k; if (k > 1) this.emit('burn', { x: LX, z }); } }
    for (const g of this.giants) if (g.z >= z0 && g.z < w.z) { g.hp -= g.max * (g.boss ? .15 : .5) * this.wing; g.hit = 1; }
    if (w.z > FAR + 4) this.wings = null;
  }
}
const upLike = (r) => Math.pow(r.P / .82, .4);

/** 自動操縦。{near: 敵がここまで来たら左へ戻る距離, miss: 判断ミスの割合} */
export function decideRoad(r, sk = { near: 17, miss: 0 }) {
  if (sk.miss && r.rand() < sk.miss) { r.steer(r.rand() < .5 ? LX : RX); return; }
  const f = Math.min(r.front, ...r.giants.map((g) => g.z)), b = r.sum(r.blue) * r.pw, e = r.sum(r.red);
  if (r.charge >= 1 && (f < 14 || r.giants.length > 2)) r.skill();
  let left = r._l;
  const boar = r.boars.find((q) => q.z < 9);
  if (f < sk.near - 5 || (f < sk.near && b < e * .5)) left = true;
  else if (f > sk.near + 4 || b > e * .9) left = false;
  if (r.time > 85) left = true;                          // 総攻撃の間は左へ撃ち続ける
  if (r.plusT > 0 && f > 9) left = false;
  if (boar && f > 9) left = false;
  r._l = left;
  if (left) {
    // 光る芯を狙う。÷2ゲートと重なる時は避ける
    let x = r.core === null ? LX : r.core; if (r.bad && Math.abs(x - r.bad.x) < 1.15) x = r.bad.x > LX ? r.bad.x - 1.3 : r.bad.x + 1.3;
    r.steer(x); return;
  }
  const row = r.blocks.find((q) => q.hp > 0)?.row, V = { gate: 6, pack: 5, power: 4, rate: 3.5, cage: 2, pierce: 3 }, two = r.blocks.filter((q) => q.row === row && q.hp > 0).sort((p, q) => V[q.k] - V[p.k]);
  r.steer(boar ? boar.x : two[0] ? two[0].x : RX);
}
