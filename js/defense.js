// ============================================================
//  defense.js — 「王国防衛戦」のルール(画面なしで動く)
//  王様を歩かせてコインを集め、床マスに立って建て、領地を広げながら波をしのぐ。
//  値段・コイン・波の数などは、手本にしたモードの公開攻略情報に合わせている。
// ============================================================
import { rng } from './stage.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const GAP = 1.7, BASE_R = 2.1;
export const SIZE = [10, 14, 18, 22];                      // 領地の広さ(本丸から柵まで)。3回広げられる

// ── マップ: 柵の形・道の向き・建てられる物の構成 ──
const PI = Math.PI, round = () => 1;
const oval = (kx, kz) => (a) => 1 / Math.hypot(Math.sin(a) / kx, Math.cos(a) / kz);
const poly = (n, turn = 0, k = 1.12) => (a) => { const w = 2 * PI / n, q = (((a - turn) % w) + w) % w - w / 2; return Math.min(1.3, k * Math.cos(w / 2) / Math.cos(q) / Math.cos(w / 2) * .9); };
const star = (n, turn = 0) => (a) => 1.03 + .13 * Math.cos(n * (a - turn));
const drop = (dir) => (a) => 1 + .24 * Math.cos(a - dir);
export const MAPS = [
  { name: '丸い砦',     shape: round,             lanes: [.62, -.95, 2.45],          mix: 'mix',   theme: 0 },
  { name: '街道の関所', shape: oval(1.3, .98),    lanes: [PI / 2, -PI / 2, 0],       mix: 'mix',   theme: 0 },
  { name: '雪の四角城', shape: poly(4),           lanes: [0, PI, PI / 2],            mix: 'mix',   theme: 3 },
  { name: '兵士の谷',   shape: oval(.98, 1.25),   lanes: [PI, 0, -PI / 2],           mix: 'troop', theme: 2 },
  { name: '北の三叉路', shape: drop(PI),          lanes: [PI, PI - 1.35, PI + 1.35], mix: 'mix',   theme: 0 },
  { name: '五稜の森',   shape: star(5),           lanes: [0, 2.513, -1.257, 1.257],  mix: 'tower', theme: 2 },
  { name: '菱形の氷砦', shape: poly(4, PI / 4),   lanes: [PI / 4, -PI * .75, PI * .75], mix: 'mix', theme: 3 },
  { name: '溶岩の十字', shape: star(4),           lanes: [0, PI, PI / 2, -PI / 2],   mix: 'mix',   theme: 4 },
  { name: '南の岬',     shape: drop(0),           lanes: [0, 1.3, -1.3],             mix: 'troop', theme: 2 },
  { name: '六角の王都', shape: poly(6, 0),        lanes: [PI / 6, PI * .83, -PI / 2, -PI / 6 - .3], mix: 'mix', theme: 0 },
];
export const mapOf = (stage) => MAPS[(stage - 1) % MAPS.length];
const MIX = {
  mix:   [['arrow', 'cannon'], ['barracks', 'arrow'], ['cannon', 'arrow'], ['barracks', 'cannon']],
  troop: [['barracks', 'arrow'], ['barracks', 'barracks'], ['arrow', 'barracks'], ['barracks', 'barracks']],
  tower: [['arrow', 'cannon'], ['cannon', 'arrow'], ['arrow', 'cannon'], ['cannon', 'arrow']],
};
const RING_COST = [1, 1.5, 2.5, 4];

export const TOWER_COST = [10, 20, 40, 80, 100], BASE_COST = [15, 30, 60, 120, 400], LAND_COST = [40, 110, 240], MINE_COST = [10, 35, 100, 250, 600], VAULT_COST = [0, 25, 80, 220, 550];
export const INCOME = [3, 8, 18, 36, 66];                // 金鉱・金庫が1秒に貯める枚数
export const TROOPS = [3, 5, 8, 11, 15], GUARDS = [4, 8, 12, 18, 25];
export const NAMES = { arrow: '矢の塔', cannon: '大砲の塔', barracks: '兵舎', mine: '金鉱', vault: '金庫', guard: '近衛兵舎', land: '領地拡大', fire: '炎の祭壇', ice: '氷の祭壇', base: '本丸' };
export const BASE_UP = ['守護英雄が参戦', '連射', '2人目の英雄', '薙ぎ払い', '3人目の英雄'];
export const BRANCH = {
  arrow:    [{ id: 'sniper', name: '狙撃塔', desc: '一撃が重い。ボスと大型に強い' }, { id: 'ranger', name: '連弩塔', desc: '4体を同時に射る。群れと飛行に強い' }],
  cannon:   [{ id: 'blaze', name: '烈火砲', desc: '範囲が広く火力も高い。Lv5で地面が燃える' }, { id: 'frost', name: '氷結砲', desc: '当てた敵を2秒間遅くする。足止め役' }],
  barracks: [{ id: 'wall', name: '重盾隊', desc: '体力1.7倍で道をふさぐ。塔の前で敵を止める' }, { id: 'bow', name: '長弓隊', desc: '柵の内側から空も射る。当てると足が鈍る' }],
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
  shield: { hp: 9,   v: 1.25, g: 10, w: 3, r: .45 },      // 最初の一撃から5秒間、ダメージ80%減
  priest: { hp: 6,   v: 1.3,  g: 10, w: 2, r: .38 },      // 周りの敵を回復
  hexer:  { hp: 7,   v: 1.3,  g: 10, w: 2, r: .38 },      // 近くの塔を8秒止める
  boss:   { hp: 110, v: .85,  g: 0, w: 14, r: 1.3 },
};
/** 敵の名前と弱点。準備画面と攻略メモに出す */
export const KEY = {
  foot:   ['雑兵', '密集して来る。大砲と隕石でまとめて倒す'],
  wolf:   ['狼', '足が速い。兵舎の兵で止める'],
  bat:    ['こうもり', '飛行。大砲と歩兵は届かない。矢の塔・長弓隊・王の弓で落とす'],
  heavy:  ['重装兵', '硬い。狙撃塔か烈火砲で削る'],
  ram:    ['破城槌', '兵では止まらない。氷結砲で遅くして塔で壊す'],
  shield: ['大盾兵', '最初の5秒は盾で80%防ぐ。盾が消えるまで足止めする'],
  priest: ['呪医', '周りの敵を回復する。狙撃塔が優先して狙う。王の弓でも先に倒す'],
  hexer:  ['封印師', '近くの塔を8秒止める。塔だけに頼らず兵舎も育てる'],
  eagle:  ['大鷲', '硬い飛行敵。連弩塔と長弓隊を用意する'],
};
export const BOSS_SKILL = {
  ogre:   { name: '進軍の号令', tip: '敵全員が5秒間速くなる。氷の祭壇を残しておいて止める' },
  golem:  { name: '大岩投げ',   tip: '赤い円から出る。当たると王も兵も気絶する' },
  crab:   { name: '錆びの泡',   tip: '近い塔3基が6秒間ほぼ止まる。兵と近衛兵で削る' },
  mech:   { name: 'ロケット斉射', tip: '赤い円が続けて3つ落ちる。止まらずに走り抜ける' },
  dragon: { name: '怒りの炎',   tip: '時間がたつほど速く強くなる。隕石と狙撃塔で早めに倒す' },
};
/** このステージで気をつける敵(新しく手ごわい順) */
export const threats = (s) => { const k = new Set(waves(s).flat().map((w) => w.k)); return ['hexer', 'priest', 'shield', 'eagle', 'ram', 'heavy', 'bat', 'wolf', 'foot'].filter((q) => k.has(q)); };
/** 難易度: hp=敵の体力 pw=敵の攻撃 pay=報酬 */
export const DIFF = [{ name: 'ノーマル', hp: 1, pw: 1, pay: 1 }, { name: 'ハード', hp: 1.45, pw: 1.15, pay: 1.6 }, { name: 'ナイトメア', hp: 2, pw: 1.35, pay: 2.4 }];
export const STAGES = 80;
export const gearBonus = (lv) => 1 + (lv ? .2 + lv * .2 : 0);
/** 装備を lv から次へ上げるハンマー */
export const gearCost = (lv) => [2, 7, 13, 19, 26, 28, 30, 33, 36][lv] ?? 4 * lv + Math.max(0, lv - 30);
export const GEAR = { weapon: '王の弓', glove: '塔の設計図', coat: '兵の鎧', boots: '英雄の靴' };
export const hammers = (stage) => 10 * stage;
/** 負けても、しのいだ波の分だけもらえる */
export const consolation = (stage, wave) => Math.round(hammers(stage) * .15 * Math.max(0, wave));
export const lanesOf = (s) => Math.min(mapOf(s).lanes.length, s < 2 ? 1 : s < 6 ? 2 : s < 16 ? 3 : 4);
export const wavesOf = (s) => (s < 2 ? 3 : s < 5 ? 4 : 5);
const BOSS = ['ogre', 'golem', 'crab', 'mech', 'dragon'];
export const bossOf = (s) => (s < 5 ? null : BOSS[(s - 5) % 5]);

// 敵の体力。装備を順に育てた強さに沿って伸びる
export const foeHp = (s) => 21 * (s <= 8 ? Math.pow(1.135, s - 1) : Math.pow(1.135, 7) * gearBonus(s) / gearBonus(8) * Math.max(.85, 1 - (s - 8) * .015));

/** ステージの波。{t:出る時刻, lane, k:種類} を時刻順に */
export function waves(stage, seed = stage * 977) {
  const r = rng(seed), L = lanesOf(stage), out = [];
  const W = wavesOf(stage), last = W - 1, total = Math.min(560, 200 + stage * 28) * { mix: 1, troop: 1.2, tower: .92 }[mapOf(stage).mix];
  const part = { 3: [.16, .34, .5], 4: [.09, .18, .3, .43], 5: [.05, .1, .18, .28, .39] }[W];
  for (let w = 0; w < W; w++) {
    const n = Math.round(total * part[w]), dur = 13 + w * 5, list = [];
    for (let i = 0; i < n; i++) {
      const q = r(); let k = 'foot';
      if (stage >= 2 && q < .16) k = 'wolf';
      if (stage >= 3 && q > .9) k = 'bat';
      if (stage >= 4 && q > .16 && q < .16 + Math.min(.13, .03 + stage * .006)) k = 'heavy';
      if (stage >= 9 && q > .895 && q < .9 + .02) k = 'eagle';
      const t = Math.pow(i / n, .85) * dur + r() * 1.2, lane = Math.floor(r() * Math.min(L, w + 1));     // 道は波ごとに1本ずつ増える
      for (let q = k === 'foot' ? 3 : 1; q--;) list.push({ t: t + q * .25, lane, k });       // 雑兵は3人ひと組
    }
    if (stage >= 6 && w === last) for (let i = 0; i < Math.min(5, stage / 6); i++) list.push({ t: 5 + i * 4, lane: Math.floor(r() * L), k: 'ram' });
    if (w >= last - 1) for (const [k, from] of [['shield', 7], ['priest', 8], ['hexer', 9]]) if (stage >= from) for (let i = 0; i < Math.min(5, 1 + (stage - from) / 9) + (w === last ? 1 : 0) - .5; i++) list.push({ t: 3 + r() * dur * .8, lane: Math.floor(r() * Math.min(L, w + 1)), k });
    if (stage >= 5 && w === last) list.push({ t: dur * .62, lane: Math.floor(r() * L), k: 'boss' });
    out.push(list.sort((a, b) => a.t - b.t));
  }
  return out;
}

export const wavePow = (w, W) => .6 * Math.pow(W === 3 ? 1.8 : W === 4 ? 1.95 : 2.05, w);

export class Defense {
  /** gear: {weapon,glove,coat,boots} のLv、boost: クレジットの差し入れ(1=なし) */
  constructor(stage, gear = {}, seed = (Math.random() * 1e9) | 0, boost = {}) {
    this.stage = stage; this.diff = DIFF[boost.diff || 0]; this.map = mapOf(stage); this.lanes = this.map.lanes; this.ring = 0; this.rand = rng(seed); this.events = [];
    const g = (k) => gearBonus(gear[k] || 0);
    this.mul = { king: g('weapon'), tower: g('glove'), troop: g('coat'), hero: g('boots') };
    this.L = lanesOf(stage); this.waves = waves(stage); this.wave = -1; this.wt = 0; this.wi = 0; this.rest = 7;
    this.state = 'run';                                   // run | pick | won | lost
    this.time = 0; this.hp = this.max = 60; this.gold = boost.gold || 0; this.goldT = 0; this.kills = 0;
    this.king = { x: 0, z: 3.4, vx: 0, vz: 0, yaw: Math.PI, cd: 0, hp: 40 * this.mul.king, max: 40 * this.mul.king, down: 0, hit: 0, burst: 0, slash: 4 };
    this.ix = 0; this.iz = 0;
    this.foes = []; this.coins = []; this.shots = []; this.troops = []; this.zones = []; this.warns = []; this.heroes = [];
    this.baseLv = 0; this.pick = null; this.revived = false; this.fireCd = 0; this.iceCd = 0; this.baseCd = 0;
    this.total = this.waves.reduce((s, w) => s + w.length, 0); this.spawned = 0;
    this.plots = this.layout();
    const c0 = Math.min(40, 15 + (stage - 1) * 3);
    for (let i = 0; i < 15; i++) this.coins.push({ x: -1.6 + (i % 5) * .8, z: -4.2 - Math.floor(i / 5) * .8, v: Math.floor(c0 / 15) + (i < c0 % 15 ? 1 : 0), t: 0 });    // 最初の軍資金
  }
  emit(t, o = {}) { this.events.push({ t, ...o }); }
  world(lane, d, u) { const a = this.lanes[lane], s = Math.sin(a), c = Math.cos(a); return { x: s * d + c * u, z: c * d - s * u }; }
  /** 角度 a の方向で、本丸から柵までの距離 */
  edge(a, ring = this.ring) { return SIZE[ring] * this.map.shape(a); }
  gate(l, ring = this.ring) { return this.edge(this.lanes[l], ring); }
  half(l, d) { const e = d - this.gate(l); return e < .6 ? GAP : e < 5 ? GAP + (e - .6) / 4.4 * 6.3 : 8; }

  layout() {
    const s = this.stage, P = [], used = [{ x: 0, z: 0, q: 1.6 }], mix = MIX[this.map.mix];
    const spotOf = (x, z) => { const r = Math.hypot(x, z), k = (r - 1.95) / r; return { x: x * k, z: z * k, q: 0 }; };
    const put = (k, x, z, ring, o = {}) => { P.push({ k, x, z, ring, lv: 0, paid: 0, cd: 0, yaw: 0, hit: 0, pile: 0, ...o }); used.push({ x, z, q: 0 }); if (!o.base) used.push({ ...spotOf(x, z), q: -.45 }); };
    const all = s < 2 ? 1 : s < 4 ? 2 : 3;                // この面で広げられる回数
    this.maxRing = all;
    for (let ring = 0; ring <= all; ring++) for (let l = 0; l < this.L; l++) {
      const d = this.gate(l, ring) - 3;
      [3.2, -3.2].forEach((u, i) => { const p = this.world(l, d, u); if (used.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 1.95 + q.q)) put(mix[ring][(i + l) % 2], p.x, p.z, ring, { lane: l }); });
    }
    // 残りは、道と他の建物から一番離れた空き地へ
    const find = (k, ring, o = {}) => {
      let best = null, bs = -1;
      for (let i = 0; i < 72; i++) {
        const a = i / 72 * 2 * PI, hi = this.edge(a, ring) - 1.7, lo = o.base ? 3.6 : ring ? this.edge(a, ring - 1) + 1 : 4.6;
        for (let r = lo; r <= (o.base ? Math.min(hi, 5) : hi); r += .5) {
          const x = Math.sin(a) * r, z = Math.cos(a) * r; let m = 3.6;
          for (let l = 0; l < this.L; l++) { const S = Math.sin(this.lanes[l]), C = Math.cos(this.lanes[l]); if (x * S + z * C > -1) m = Math.min(m, Math.abs(x * C - z * S) - 2.7 + 2.2); }
          for (const q of used) m = Math.min(m, Math.hypot(q.x - x, q.z - z) - q.q);
          if (!o.base) { const t = spotOf(x, z); for (const q of used) if (q.q >= 0) m = Math.min(m, Math.hypot(q.x - t.x, q.z - t.z) - q.q + .3); }
          m -= r * .012; if (m > bs) { bs = m; best = [x, z]; }
        }
      }
      if (bs > 2.3 || !ring && k !== 'mine') put(k, best[0], best[1], ring, o);
    };
    find('base', 0, { base: 1 }); find('land', 0, { base: 1 }); find('vault', 0, { lv: 1 });
    if (s >= 2) find('mine', 0);
    for (let r = 1; r <= all; r++) { find('mine', r); if (r === 1) { find('guard', r); if (s >= 6) find(s % 2 ? 'ice' : 'fire', r); } if (r === 2) { find("guard", r); find('barracks', r, { lane: 0 }); if (s >= 10) find(s % 2 ? 'fire' : 'ice', r); } if (r === 3) { find('mine', r); find('guard', r); find('barracks', r, { lane: this.L - 1 }); } }
    return P;
  }
  /** 支払う場所。建った後は、建物の本丸側に移る */
  spot(p) { if (!p.lv || p.base) return p; const r = Math.hypot(p.x, p.z), k = (r - 1.95) / r; return { x: p.x * k, z: p.z * k }; }
  /** 貯まったコインの山がある場所(建物の横) */
  heap(p) { const r = Math.hypot(p.x, p.z), k = 1.35 / r; return { x: p.x - p.z * k - p.x * k * .7, z: p.z + p.x * k - p.z * k * .7 }; }
  open(p) { return p.ring <= this.ring; }
  income(p) { return INCOME[p.lv - 1] * (p.k === 'vault' ? .8 + this.ring * .5 : 1 + p.ring * .35); }
  maxLv(p) { return p.k === 'base' ? (this.stage < 2 ? 2 : this.stage < 5 ? 4 : 5) : p.k === 'land' ? this.maxRing : p.k === 'fire' || p.k === 'ice' ? 1 : 5; }
  cost(p) {
    if (p.lv >= this.maxLv(p) || !this.open(p)) return 0;
    const T = { base: BASE_COST, land: LAND_COST, mine: MINE_COST, vault: VAULT_COST, fire: [100], ice: [100] }[p.k];
    return T ? T[p.lv] : Math.round(TOWER_COST[p.lv] * RING_COST[p.ring] / 5) * 5;
  }

  /** 進む向き(長さ0〜1)。x=右 z=手前 */
  move(x, z) { const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } this.ix = x; this.iz = z; }
  choose(i) {
    const k = this.pick; if (!k) return false;
    const id = k.options[i];
    if (k.kind === 'hero') { this.heroes.push({ id, x: this.heroes.length ? -2.4 : 2.4, z: 3, cd: 0, hp: 60 * this.mul.hero * (k.lv || 1), max: 60 * this.mul.hero * (k.lv || 1), lv: k.lv || 1, down: 0, yaw: Math.PI, hit: 0 }); }
    else { k.plot.branch = id; if (k.plot.k === 'barracks') for (const t of this.troops) if (t.home === k.plot) { const m = this.troopHp(k.plot); t.hp *= m / t.max; t.max = m; } }
    this.pick = null; this.state = 'run'; this.emit('chosen', { id });
    return true;
  }
  revive() {
    if (this.state !== 'lost' || this.revived) return false;
    this.revived = true; this.state = 'run'; this.hp = this.max * .6;
    for (const f of this.foes) if (f.k !== 'boss' && f.d < this.gate(f.lane)) f.hp = 0; else if (f.k === 'boss') f.d = Math.max(f.d, 14);
    this.emit('revive'); return true;
  }
  skill(k) {
    const p = this.plots.find((q) => q.k === k && q.lv), cd = k + 'Cd';
    if (!p || this[cd] > 0 || this.state !== 'run') return false;
    let best = null, n = 0;
    for (const f of this.foes) if (f.d < this.gate(f.lane) + 6) { let c = 0; for (const o of this.foes) if ((o.x - f.x) ** 2 + (o.z - f.z) ** 2 < 12) c += FOES[o.k].hp; if (c > n) { n = c; best = f; } }
    if (!best) return false;
    this[cd] = 45; this.zones.push({ k, x: best.x, z: best.z, r: 4.2, t: k === 'fire' ? 4 : 4.5, tick: 0 }); this.emit('skill', { k, x: best.x, z: best.z });
    return true;
  }
  nextWave() { if (this.rest > .5 && this.wave < this.waves.length - 1) this.rest = .5; }

  hurt(f, dmg) {
    if (f.hp <= 0) return;
    if (f.k === 'shield') { if (f.sh === undefined) { f.sh = 5; this.emit('guard', { x: f.x, z: f.z }); } if (f.sh > 0) dmg *= .2; }
    f.hp -= dmg; f.hit = 1;
    if (f.hp > 0) return;
    this.kills++;
    let g = FOES[f.k].g;
    if (g === 1) { this.drop = (this.drop || 0) + (f.k === 'foot' ? .2 : .6); if (this.drop >= 1) this.drop--; else g = 0; }       // 数で来る敵のコインは間引く
    if (g) g = Math.max(1, Math.round(g * [1, 1.4, 2, 3, 4.5][Math.max(0, this.wave)]));
    if (g) { if (this.coins.length < 260) this.coins.push({ x: f.x + (this.rand() - .5) * .5, z: f.z + (this.rand() - .5) * .5, v: g, t: 0 }); else this.coins[Math.floor(this.rand() * this.coins.length)].v += g; }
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
      else if (z.k === 'burn') { if (z.tick <= 0) { z.tick = .5; for (const f of this.foes) if (!FOES[f.k].fly && (f.x - z.x) ** 2 + (f.z - z.z) ** 2 < z.r ** 2) this.hurt(f, z.dmg); } }
      else if (z.tick <= 0) { z.tick = .5; const d = 26 * this.mul.king; for (const f of this.foes) if ((f.x - z.x) ** 2 + (f.z - z.z) ** 2 < z.r ** 2) this.hurt(f, d); this.emit('meteor', { x: z.x + (this.rand() - .5) * 5, z: z.z + (this.rand() - .5) * 5 }); }
    }
    this.zones = this.zones.filter((z) => z.t > 0);
    this.stepWarns(dt);
    this.fireCd = Math.max(0, this.fireCd - dt); this.iceCd = Math.max(0, this.iceCd - dt);
    this.foes = this.foes.filter((f) => f.hp > 0);
    if (this.hp <= 0) { this.hp = 0; this.state = 'lost'; this.emit('lost'); }
    else if (this.wave === this.waves.length - 1 && this.wi >= this.waves[this.wave].length && !this.foes.length) { this.state = 'won'; this.emit('won'); }
  }
  /** ボスの予告攻撃。円の中にいる王・英雄・兵が気絶する */
  stepWarns(dt) {
    for (const w of this.warns) {
      w.t -= dt; if (w.t > 0) continue;
      const hit = (o, s) => { if (Math.hypot(o.x - w.x, o.z - w.z) < w.r) { o.stun = s; o.hit = 1; return true; } };
      if (!this.king.down && hit(this.king, 3)) this.emit('stun', { x: this.king.x, z: this.king.z });
      for (const h of this.heroes) if (!h.down) hit(h, 4);
      for (const t of this.troops) if (hit(t, 4)) t.hp -= t.max * .3;
      this.emit('slam', { x: w.x, z: w.z, r: w.r });
    }
    this.warns = this.warns.filter((w) => w.t > 0);
  }
  bossSkill(f, dt) {
    if (f.boss === 'dragon') { f.rage = f.rage || 0; if ((f.sk -= dt) <= 0 && f.rage < 10) { f.sk = 4.5; f.rage++; this.emit('rage', { x: f.x, z: f.z, n: f.rage }); } return; }
    if ((f.sk -= dt) > 0 || f.d > this.gate(f.lane) + 5) return;
    f.sk = 10; f.atk = 1; const k = this.king;
    if (f.boss === 'ogre') { this.rally = 5; this.emit('bossSkill', { k: 'ogre', x: f.x, z: f.z }); }
    else if (f.boss === 'crab') {
      const near = this.plots.filter((p) => p.lv && this.open(p) && BRANCH[p.k] && p.k !== 'barracks').sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z)).slice(0, 3);
      for (const p of near) p.rust = 6; this.emit('bossSkill', { k: 'crab', x: f.x, z: f.z });
    } else {
      const n = f.boss === 'mech' ? 3 : 1;
      for (let i = 0; i < n; i++) { const t = 1.5 + i * .55; this.warns.push({ x: k.x + (i ? k.vx * .5 * i : 0), z: k.z + (i ? k.vz * .5 * i : 0), r: n > 1 ? 1.7 : 2.5, t, dur: t, sx: f.x, sz: f.z }); }
      this.emit('bossSkill', { k: f.boss, x: f.x, z: f.z });
    }
  }
  get rate() { return this.hp / this.max; }
  get stars() { return this.state !== 'won' ? 0 : this.rate >= .8 ? 3 : this.rate >= .4 ? 2 : 1; }

  stepWaves(dt) {
    const cur = this.waves[this.wave];
    if (this.wave < this.waves.length - 1 && (!cur || (this.wi >= cur.length && (this.foes.length < 6 || this.wt > 60)))) {
      this.rest -= dt;
      if (this.rest <= 0) { this.wave++; this.wi = 0; this.wt = 0; this.rest = 7; this.emit('wave', { n: this.wave }); }
    }
    const w = this.waves[this.wave];
    if (!w) return;
    this.wt += dt;
    while (this.wi < w.length && w[this.wi].t <= this.wt) {
      const s = w[this.wi++], F = FOES[s.k], hp = foeHp(this.stage) * { mix: 1, troop: 1.2, tower: .85 }[this.map.mix] * F.hp * wavePow(this.wave, this.waves.length) * this.diff.hp;
      const f = { k: s.k, lane: s.lane, d: this.gate(s.lane) + 10 + this.rand() * 2, pw: Math.pow(wavePow(this.wave, this.waves.length) / .9, .55) * this.diff.pw, u: (this.rand() - .5) * (s.k === 'boss' ? 2 : 14), hp, max: hp, slow: 0, slowT: 0, hit: 0, cd: .5, sk: 5, ph: this.rand() * 6, x: 0, z: 0, atk: 0, boss: s.k === 'boss' ? bossOf(this.stage) : null };
      Object.assign(f, this.world(f.lane, f.d, f.u));
      this.foes.push(f); this.spawned++;
      if (s.k === 'boss') this.emit('boss', { kind: f.boss });
    }
  }

  stepKing(dt) {
    const k = this.king;
    if (k.hit > 0) k.hit -= dt * 6;
    if (k.down > 0) { k.down -= dt; if (k.down <= 0) { k.hp = k.max; k.x = 0; k.z = 3.2; this.emit('up'); } return; }
    if (k.stun > 0) { k.stun -= dt; k.vx = k.vz = 0; }
    const v = k.stun > 0 ? 0 : 5.8 + this.ring * .45;
    k.vx += (this.ix * v - k.vx) * Math.min(1, dt * 14); k.vz += (this.iz * v - k.vz) * Math.min(1, dt * 14);
    let x = k.x + k.vx * dt, z = k.z + k.vz * dt;
    // 敵の群れは押しのけられない(道をふさぐと受け止める)
    const r0 = Math.hypot(x, z);
    if (r0 < BASE_R) { x *= BASE_R / (r0 || 1); z *= BASE_R / (r0 || 1); }
    const r = Math.hypot(x, z), lim = this.edge(Math.atan2(x, z)) - .7;
    if (r > lim) {
      let ok = false;                                      // 柵の切れ目からは外へ出られる
      for (let l = 0; l < this.L; l++) { const a = this.lanes[l], d = Math.sin(a) * x + Math.cos(a) * z, u = Math.cos(a) * x - Math.sin(a) * z; if (d > 0 && Math.abs(u) < this.half(l, d) - .1 && d < this.gate(l) + 6) ok = true; }
      if (!ok) { x *= lim / r; z *= lim / r; }
    }
    for (const p of this.plots) if (p.lv && !p.base && this.open(p)) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 1.05) { const q = d < .05 ? [-p.x, -p.z] : [dx, dz], l = Math.hypot(...q); x = p.x + q[0] / l * 1.05; z = p.z + q[1] / l * 1.05; } }
    k.x = x; k.z = z;
    k.hp = Math.min(k.max, k.hp + k.max * .025 * dt);
    const vault = this.plots.find((p) => p.k === 'vault'), vh = this.heap(vault);
    for (const c of this.coins) {
      c.t += dt;
      const dx = k.x - c.x, dz = k.z - c.z, d = Math.hypot(dx, dz);
      if (c.home || d < 3.1) {                             // 山から流れてくるコインは、必ず王まで届く
        const p = c.home ? Math.min(1, (6 + c.t * 26) * dt) : Math.min(1, dt * 13); c.x += dx * p; c.z += dz * p;
        if (d < .55 || c.t > 9 && c.home) { c.got = 1; this.gold += c.v; this.goldT += c.v; this.emit('coin', { x: k.x, z: k.z, v: c.v }); }
      } else if (c.t > 6) {                                // 拾い残しは、ひとりでに金庫へ集まる
        const ex = vh.x - c.x, ez = vh.z - c.z, e = Math.hypot(ex, ez), m = Math.min(e, 11 * dt); c.haul = 1;
        if (e < .5) { c.got = 1; vault.pile += c.v; } else { c.x += ex / e * m; c.z += ez / e * m; }
      }
    }
    this.coins = this.coins.filter((c) => !c.got);
    k.cd -= dt;
    const f = this.near(k.x, k.z, 7.5);
    if (f) k.yaw = Math.atan2(-(f.x - k.x), -(f.z - k.z)); else if (Math.hypot(k.vx, k.vz) > .4) k.yaw = Math.atan2(-k.vx, -k.vz);
    if (f && k.cd <= 0 && !(k.stun > 0)) {
      const rapid = this.baseLv >= 2;
      k.burst = (k.burst + 1) % (rapid ? 5 : 1);
      k.cd = rapid ? (k.burst ? .1 : .5) : .42;
      this.shoot(k.x, 1.2, k.z, f, 11 * this.mul.king, { kind: 'arrow' });
      this.emit('shot');
    }
    if (this.baseLv >= 4 && (k.slash -= dt) <= 0) {
      let n = 0; for (const o of this.foes) if (!FOES[o.k].fly && (o.x - k.x) ** 2 + (o.z - k.z) ** 2 < 10) { this.hurt(o, 34 * this.mul.king); if (o.k !== 'boss') { o.d = Math.min(this.gate(o.lane) + 10, o.d + 1.6); o.slow = 1; o.slowT = .8; } n++; }
      k.slash = n ? 5 : .4; if (n) this.emit('slash', { x: k.x, z: k.z });
    }
  }

  stepPlots(dt) {
    const k = this.king;
    this.on = null;
    for (const p of this.plots) {
      if (!this.open(p)) continue;
      if (p.k === 'base') p.lv = this.baseLv; if (p.k === 'land') p.lv = this.ring;
      const cost = this.cost(p);
      const at = this.spot(p);
      if (cost && !k.down && Math.abs(k.x - at.x) < 1 && Math.abs(k.z - at.z) < 1 && Math.hypot(k.vx, k.vz) < 2.4) {
        this.on = p;
        p.wait = (p.wait || 0) + dt;
        if (p.wait > .18 && this.gold > 0) {               // 立ち止まると少しずつ支払う
          p.flow = (p.flow || 0) + dt * Math.max(34, cost * 1.5, this.gold * .9);
          const n = Math.min(Math.floor(p.flow), this.gold, cost - p.paid);
          if (n > 0) { p.flow -= n; p.paid += n; this.gold -= n; this.emit('pay', { x: p.x, z: p.z }); }
          if (p.paid >= cost) { p.paid = 0; p.wait = p.k === 'land' ? -1.6 : this.gold > cost * 4 ? .1 : -.4; p.flow = 0;      // お金持ちなら続けて強化できる
            this.build(p); if (this.state !== 'run') return; }
        }
      } else if (p.wait) p.wait = 0;
      if (!p.lv) continue;
      if (p.k === 'mine' || p.k === 'vault') {
        const v = this.income(p); p.acc = (p.acc || 0) + v * dt; if (p.acc >= 1) { const n = Math.floor(p.acc); p.acc -= n; if (p.pile < v * 60) p.pile += n; }
        const h = this.heap(p);
        if (p.pile > 0 && !k.down && Math.hypot(k.x - h.x, k.z - h.z) < 2.9) {        // 近づくと、ざーっと流れ込む
          p.out = (p.out || 0) + dt * 55;
          for (let v = Math.max(1, Math.ceil(p.pile / 34)); p.out >= 1 && p.pile > 0; p.out--) { const n = Math.min(v, p.pile); p.pile -= n; this.coins.push({ x: h.x + (this.rand() - .5) * 1.3, z: h.z + (this.rand() - .5) * 1.3, v: n, t: 0, home: 1 }); }
          if (!p.sweep) { p.sweep = 1; this.emit('sweep', { x: h.x, z: h.z, n: p.pile }); }
        } else { p.out = 0; if (Math.hypot(k.x - h.x, k.z - h.z) > 4) p.sweep = 0; }
      }
      else if (p.k === 'arrow' || p.k === 'cannon') this.fireTower(p, dt);
      else if (p.k === 'guard') { if (this.troops.filter((t) => t.home === p).length < GUARDS[p.lv - 1]) { p.cd -= dt; if (p.cd <= 0) { p.cd = [4, 3, 2.2, 1.5, 1][p.lv - 1]; this.train(p); } } }
      else if (p.k === 'barracks') {
        const mine = this.troops.filter((t) => t.home === p);
        if (mine.length < TROOPS[p.lv - 1]) { p.cd -= dt; if (p.cd <= 0) { p.cd = [5, 3.6, 2.4, 1.6, 1.1][p.lv - 1]; this.train(p); } }
      }
    }
    // 本丸の弓兵
    if ((this.baseCd -= dt) <= 0) { const f = this.near(0, 0, 8.5); if (f) { this.baseCd = .7; this.shoot(0, 3.4, 0, f, 9 * this.mul.tower * (1 + this.baseLv * .25), { kind: 'arrow' }); } }
  }
  build(p) {
    if (p.k === 'base') {
      this.baseLv++; p.lv = this.baseLv; this.hp = Math.min(this.max, this.hp + this.max * .1);
      if (this.baseLv === 1 || this.baseLv === 3 || this.baseLv === 5) {
        const o = Object.keys(HEROES3).filter((h) => !this.heroes.some((q) => q.id === h));
        while (o.length > 2) o.splice(Math.floor(this.rand() * o.length), 1);
        this.pick = { kind: 'hero', options: o, lv: [1, 1, 1, 2, 2, 3.5][this.baseLv] }; this.state = 'pick';
      }
    } else if (p.k === 'land') {
      const old = this.ring++; p.lv = this.ring;           // 柵が外へ広がり、途中の敵を押し返す
      for (const f of this.foes) { const g = this.gate(f.lane, old), n = this.gate(f.lane); if (f.d > g - 2.5 && f.d < n + 1.5 && f.k !== 'boss') { f.d = n + 1.5 + this.rand() * 2; f.slow = .6; f.slowT = 1.2; } }
      for (let i = 0; i < 26; i++) { const a = this.rand() * 2 * PI, r = this.edge(a) - 1 - this.rand() * 2.6; this.coins.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, v: [1, 4, 12][old], t: -6 }); }     // 新しい土地のお宝
      this.emit('expand', { ring: this.ring });
    } else {
      p.lv++;
      if (p.k === 'guard') for (const t of this.troops) if (t.home === p) { const m = this.troopHp(p); t.hp += m - t.max; t.max = m; }
      if (p.k === 'barracks') { p.cd = Math.min(p.cd, .4); for (const t of this.troops) if (t.home === p) { const m = this.troopHp(p); t.hp += m - t.max; t.max = m; } }
      if (p.lv === 4 && BRANCH[p.k]) { this.pick = { kind: 'branch', plot: p, options: BRANCH[p.k].map((b) => b.id) }; this.state = 'pick'; }
    }
    this.emit('build', { x: p.x, z: p.z, k: p.k, lv: p.lv });
    if (this.state === 'pick') this.emit('pick');
  }
  fireTower(p, dt) {
    if (p.hit > 0) p.hit -= dt * 5;
    if (p.hex > 0) { p.hex -= dt; return; }                // 封印師に止められている
    if (p.rust > 0) { p.rust -= dt; dt *= .2; }
    p.cd -= dt;
    const L = p.lv, m = this.mul.tower * [1, 1.55, 2.3, 3.2, 4.2][L - 1];
    const range = p.k === 'arrow' ? (p.branch === 'sniper' ? 11.5 : 8.8) + this.ring * 1.8 : 8 + this.ring * 1.8;      // 領地と一緒に射程も伸びる
    let f = null;
    if (p.branch === 'sniper') { let bs = 0; for (const o of this.foes) { const v = { priest: 5, hexer: 5, boss: 4, ram: 3, shield: o.sh > 0 ? .5 : 3, eagle: 3, heavy: 2 }[o.k] || 1, q = Math.hypot(o.x - p.x, o.z - p.z); if (o.hp > 0 && q < range && v - q * .05 > bs) { bs = v - q * .05; f = o; } } }      // 狙撃塔は厄介な敵から
    else f = this.near(p.x, p.z, range, p.k === 'arrow');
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
      this.shoot(p.x, 2, p.z, f, (p.branch === 'blaze' ? 36 : 26) * m, { kind: p.branch === 'frost' ? 'iceball' : p.branch === 'blaze' ? 'fireball' : 'ball', v: 13, r: p.branch === 'blaze' ? 2.4 : 1.7, slow: p.branch === 'frost' ? (L > 4 ? .8 : .3) : 0, burn: p.branch === 'blaze' && L > 4 ? 5 * m : 0 });
    }
    this.emit('tower', { k: p.k });
  }
  troopHp(p) { return 34 * this.mul.troop * (p.branch === 'wall' ? 1.7 : p.branch === 'bow' ? .8 : 1) * [1, 1.5, 2.2, 3.1, 4.2][p.lv - 1]; }
  train(p) { const hp = this.troopHp(p); this.troops.push({ home: p, guard: p.k === 'guard', lane: p.lane, tx: p.x, tz: p.z, x: p.x, z: p.z, hp, max: hp, cd: 0, yaw: 0, hit: 0, ph: this.rand() * 6 }); this.emit('train', { x: p.x, z: p.z }); }

  stepAllies(dt) {
    const line = [0, 0, 0, 0], back = [0, 0, 0, 0]; let gi = 0; const K = this.king;
    for (const t of this.troops) {
      if (t.guard) { const i = gi++, row = Math.floor(i / 5), a = K.yaw + PI + ((i % 5) - 2) * .42 / (1 + row * .3), r = 1.5 + row * .8; t.tx = K.x - Math.sin(a) * r; t.tz = K.z - Math.cos(a) * r; }    // 近衛兵は王の後ろを固める
      else if (t.home.branch === 'bow') { const i = back[t.lane]++, w = this.world(t.lane, this.gate(t.lane) - 2.4 - Math.floor(i / 6) * .8, (i % 6 - 2.5) * .7); t.tx = w.x; t.tz = w.z; }
      else { const i = line[t.lane]++, w = this.world(t.lane, this.gate(t.lane) + 1 - Math.floor(i / 5) * .8, (i % 5 - 2) * .66); t.tx = w.x; t.tz = w.z; }
    }
    for (const t of this.troops) {
      if (t.hit > 0) t.hit -= dt * 6;
      const bow = t.home.branch === 'bow';
      if (t.stun > 0) { t.stun -= dt; t.moving = false; if (t.hp <= 0) this.emit('fall', { x: t.x, z: t.z }); continue; }
      if ((t.look = (t.look || 0) - dt) <= 0) { t.look = .12 + this.rand() * .08; t.aim = this.near(t.x, t.z, t.guard ? 6.5 : bow ? 7.5 : 2.4, t.guard || bow); }
      if (t.aim && t.aim.hp <= 0) t.aim = null;
      const f = t.aim;
      if (t.guard) {
        const dx = t.tx - t.x, dz = t.tz - t.z, d = Math.hypot(dx, dz); t.moving = d > .2;
        if (t.moving) { const s = Math.min(d, (7.5 + d * 1.2) * dt); t.x += dx / d * s; t.z += dz / d * s; }
        if (f) t.yaw = Math.atan2(-(f.x - t.x), -(f.z - t.z)); else if (t.moving) t.yaw = Math.atan2(-dx, -dz);
        t.cd -= dt; if (f && t.cd <= 0) { t.cd = .75 + this.rand() * .15; this.shoot(t.x, .8, t.z, f, 6.5 * this.mul.troop * [1, 1.4, 2, 2.8, 3.8][t.home.lv - 1], { kind: 'arrow' }); }
        if (t.hp <= 0) this.emit('fall', { x: t.x, z: t.z });
        continue;
      }
      if (bow) {
        const dx = t.tx - t.x, dz = t.tz - t.z, d = Math.hypot(dx, dz); t.moving = d > .15;
        if (t.moving) { const s = Math.min(d, 4.5 * dt); t.x += dx / d * s; t.z += dz / d * s; t.yaw = Math.atan2(-dx, -dz); }
        if (f) t.yaw = Math.atan2(-(f.x - t.x), -(f.z - t.z)); else t.hp = Math.min(t.max, t.hp + t.max * .04 * dt);
        t.cd -= dt; if (f && t.cd <= 0) { t.cd = .95 + this.rand() * .2; this.shoot(t.x, .8, t.z, f, 12 * this.mul.troop * [1, 1.5, 2.2, 3.1, 4.2][t.home.lv - 1], { kind: 'arrow', slow: .3 }); }
        if (t.hp <= 0) this.emit('fall', { x: t.x, z: t.z });
        continue;
      }
      const gx = f ? f.x : t.tx, gz = f ? f.z : t.tz, dx = gx - t.x, dz = gz - t.z, d = Math.hypot(dx, dz);
      const far = Math.hypot(t.x - t.tx, t.z - t.tz);
      t.moving = false;
      if (d > (f ? .8 : .12) && (!f || far < 2)) { const s = Math.min(d, (far > 4 ? 7 : 3.4) * dt); t.x += dx / d * s; t.z += dz / d * s; t.moving = true; }
      if (d > .1) t.yaw = Math.atan2(-dx, -dz);
      if (!f) { t.hp = Math.min(t.max, t.hp + t.max * .04 * dt); if (!t.moving) t.yaw = Math.atan2(-Math.sin(this.lanes[t.lane]), -Math.cos(this.lanes[t.lane])); }
      t.cd -= dt;
      if (f && d < 1.2 && t.cd <= 0) { t.cd = .7; t.sw = 1; this.splash(f.x, f.z, .5, 13 * this.mul.troop * [1, 1.5, 2.2, 3.1, 4.2][t.home.lv - 1]); }
      if (t.sw > 0) t.sw -= dt * 4;
      if (t.hp <= 0) this.emit('fall', { x: t.x, z: t.z });
    }
    this.troops = this.troops.filter((t) => t.hp > 0);
    for (const h of this.heroes) {
      if (h.hit > 0) h.hit -= dt * 6;
      if (h.down > 0) { h.down -= dt; if (h.down <= 0) { h.hp = h.max; h.x = 0; h.z = 3; } continue; }
      if (h.stun > 0) { h.stun -= dt; h.moving = false; continue; }
      // 一番押されている道の手前に立つ
      let l = 0, md = 99; for (const f of this.foes) if (!FOES[f.k].fly && f.d < md) { md = f.d; l = f.lane; }
      const w = this.world(l, h.id === 'bram' ? clamp(md + .2, 4, this.gate(l) - 1) : clamp(md - 4, 3.6, this.gate(l) - 3.5), h.id === 'gail' ? 1.6 : h.id === 'sera' ? -1.6 : 0);
      const dx = w.x - h.x, dz = w.z - h.z, d = Math.hypot(dx, dz), f = this.near(h.x, h.z, h.id === 'bram' ? 1.8 : 8.5, h.id !== 'bram');
      h.moving = d > .25;
      if (h.moving) { const s = Math.min(d, (4 + this.ring) * dt); h.x += dx / d * s; h.z += dz / d * s; const r = Math.hypot(h.x, h.z); if (r < BASE_R + .3) { h.x *= (BASE_R + .3) / r; h.z *= (BASE_R + .3) / r; } }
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
    const key = (x, z) => ((x + 57) / .9 | 0) * 128 + ((z + 57) / .9 | 0);
    const dmgK = foeHp(this.stage) / 26;
    const block = [];                                      // 立ちふさがる味方
    if (!this.king.down) block.push(this.king);
    for (const t of this.troops) if (!t.guard) block.push(t);
    for (const h of this.heroes) if (!h.down) block.push(h);
    for (const b of block) b.n = 0;
    this.rally = Math.max(0, (this.rally || 0) - dt);
    F.sort((a, b) => a.d - b.d);
    for (const f of F) {
      const T = FOES[f.k];
      if (f.hit > 0) f.hit -= dt * 6;
      if (f.slowT > 0) { f.slowT -= dt; if (f.slowT <= 0) f.slow = 0; }
      if (f.atk > 0) f.atk -= dt * 3;
      let v = T.v * (1 - f.slow) * (this.rally > 0 ? 1.45 : 1) * (1 + (f.rage || 0) * .07);
      if (f.k === 'boss') this.bossSkill(f, dt);
      else if (f.sh > 0) { f.sh -= dt; v *= .5; }
      else if (f.k === 'priest') { if ((f.sk -= dt) <= 0) { f.sk = 2.5; let n = 0; for (const o of F) if (o !== f && o.k !== 'boss' && o.hp < o.max && (o.x - f.x) ** 2 + (o.z - f.z) ** 2 < 20) { o.hp = Math.min(o.max, o.hp + o.max * .22); n++; } if (n) this.emit('cure', { x: f.x, z: f.z }); } }
      else if (f.k === 'hexer') { if ((f.sk -= dt) <= 0) { let b = null, bd = 9; for (const p of this.plots) if (p.lv && this.open(p) && (p.k === 'arrow' || p.k === 'cannon') && !(p.hex > 0)) { const q = Math.hypot(p.x - f.x, p.z - f.z); if (q < bd) { bd = q; b = p; } } if (b) { b.hex = 8; f.sk = 12; this.emit('hex', { x: b.x, z: b.z }); } else f.sk = .5; } }
      let foe = null;
      const stop = BASE_R + T.r * .8;
      if (!T.fly && f.k !== 'ram') { let bd = 1.15 + T.r; for (const b of block) { if (b.n >= (b === this.king ? 9 : b.id === 'bram' ? 14 : 7) && f.k !== 'boss') continue; const q = Math.hypot(b.x - f.x, b.z - f.z); if (q < bd) { bd = q; foe = b; } } }
      if (foe) { foe.n += f.k === 'foot' ? 1 : 1.6; v = 0; }
      if (f.d <= stop) { v = 0; f.d = stop; }
      f.cd -= dt;
      if (v === 0 && f.slow < .85 && f.cd <= 0) {
        if (foe) { f.cd = 1; f.atk = 1; foe.hp -= (f.k === 'boss' ? 13 * (1 + (f.rage || 0) * .12) : 2.1 * T.w) * dmgK ** .85 * f.pw; foe.hit = 1; if (foe === this.king && foe.hp <= 0) { foe.down = 7; this.emit('kingdown', { x: foe.x, z: foe.z }); } }
        else if (f.d <= stop) { f.cd = 1.1; f.atk = 1; this.hp -= T.w * .42; this.emit('basehit', { x: f.x, z: f.z }); }
      }
      f.d -= v * dt;
      const hw = T.fly ? 8 : Math.max(.2, this.half(f.lane, f.d) - T.r);
      if (T.fly) f.u *= 1 - dt * .25; else if (f.d < this.gate(f.lane) + 7) f.u += clamp(clamp(f.u, -hw, hw) - f.u, -4 * dt, 4 * dt) + 0; 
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
      if (s.r) { this.splash(s.tx, s.tz, s.r, s.dmg, s.slow); this.emit('boom', { x: s.tx, z: s.tz, r: s.r, kind: s.kind }); if (s.burn && this.zones.length < 14) this.zones.push({ k: 'burn', x: s.tx, z: s.tz, r: 1.8, t: 5, tick: .5, dmg: s.burn }); }
      else if (s.f.hp > 0) { this.hurt(s.f, s.dmg); if (s.slow) { s.f.slow = Math.max(s.f.slow, s.slow); s.f.slowT = 2; } }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }
}

/** 自動操縦。ボットの難易度測定にも使う。sk: {greed, lag} */
export function decideDef(run) {
  const k = run.king;
  if (run.pick) { run.choose(0); return; }
  for (const s of ['fire', 'ice']) if (run.foes.filter((f) => f.d < run.gate(f.lane) + 2).length > 24 || run.foes.some((f) => f.k === 'boss' && f.d < 10)) run.skill(s);
  const go = (x, z, near = .3) => { const dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz); if (d < near) return run.move(0, 0);
    // 本丸を回り込む
    let vx = dx / d, vz = dz / d; const r = Math.hypot(k.x, k.z), t = -(k.x * vx + k.z * vz);
    if (r < 5 && t > 0 && t < d && Math.abs(k.x * vz - k.z * vx) < BASE_R + .5) {
      if (!k.side) k.side = k.x * z - k.z * x > 0 ? 1 : -1;
      const o = r < BASE_R + .8 ? .5 : 0; vx = -k.z / r * k.side + k.x / r * o; vz = k.x / r * k.side + k.z / r * o;
    } else k.side = 0;
    const q = Math.min(1, d / Math.max(1.2, (run.lag || 0) * 6)); run.move(vx * q, vz * q); };
  const w = run.warns.find((q) => Math.hypot(q.x - k.x, q.z - k.z) < q.r + .5);
  if (w) { const dx = k.x - w.x || .1, dz = k.z - w.z, d = Math.hypot(dx, dz); return run.move(dx / d, dz / d); }        // 予告の円から逃げる
  let threat = null; for (const f of run.foes) if (f.d < run.gate(f.lane) - 2 && (!threat || f.d < threat.d)) threat = f;
  const hot = [0, 0, 0, 0]; for (const f of run.foes) hot[f.lane] += FOES[f.k].hp; const next = run.waves[Math.max(0, run.wave)]; if (!run.foes.length) for (const w of next.slice(0, 60)) hot[w.lane] += 1;
  const rich = run.gold > 250; let best = null, bs = 1e9;
  for (const p of run.plots) {
    const c = run.cost(p); if (!c) continue; const at = run.spot(p);
    let s = (c - p.paid) + (p.lane !== undefined ? (hot[p.lane] > 0 ? 0 : 14) : 0);
    if (p.k === 'base') s = c * .85; if (p.k === 'mine') s = run.wave < 0 ? 40 : c * .75; if (p.k === 'vault') s = c * .9; if (p.k === 'arrow') s -= 3; if (p.k === 'fire' || p.k === 'ice') s = 90; if (p.k === 'land') s = c * .2;
    s += Math.hypot(at.x - k.x, at.z - k.z) * .5;
    if (rich && run.gold >= c - p.paid) s = Math.hypot(at.x - k.x, at.z - k.z) - 500;
    if (s < bs) { bs = s; best = p; }
  }
  if (best && run.gold >= run.cost(best) - best.paid && !(threat && threat.d < 3.5 && run.gold < 60)) { const at = run.spot(best); return go(at.x, at.z, .6); }
  // 貯まった山 → 近くのコイン → 前線
  let heap = null, hs = 0; for (const p of run.plots) if (p.pile > 12) { const h = run.heap(p), q = p.pile / (3 + Math.hypot(h.x - k.x, h.z - k.z)); if (q > hs) { hs = q; heap = h; } }
  let cb = null, cs = 0; for (const c of run.coins) { if (c.home) continue; const d = Math.hypot(c.x - k.x, c.z - k.z), r = Math.hypot(c.x, c.z); let danger = 0; for (const f of run.foes) if ((f.x - c.x) ** 2 + (f.z - c.z) ** 2 < 5) danger++; if (r > run.edge(Math.atan2(c.x, c.z)) + 4 || danger > 3) continue; const s = c.v / (1.5 + d); if (s > cs) { cs = s; cb = c; } }
  if (heap && hs > cs * 1.5 && !(threat && threat.d < 4)) return go(heap.x, heap.z, 1.2);
  if (cb && !(threat && threat.d < 4)) return go(cb.x, cb.z, .6);
  if (threat || run.foes.length) { const f = threat || run.foes[0], w = run.world(f.lane, clamp(f.d - 4.5, 3.2, run.gate(f.lane) - 3), 1); return go(w.x, w.z, .6); }
  run.move(0, 0);
}
