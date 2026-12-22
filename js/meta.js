// ============================================================
//  meta.js — 基地(合体盤・強化・コイン)とセーブデータ
// ============================================================
import * as B from './balance.js';

const KEY = 'armyrush.save.v3';
const OLD_KEY = 'mergewar.save.v2';     // 旧版。読むだけで消さない
const KIND_IDS = Object.keys(B.KINDS);

export function fresh() {
  const board = Array(B.BOARD).fill(null);
  board[5] = { k: 'trooper', lv: 1 };
  return {
    v: 3, coins: 130, stage: 1, board, bag: ['trooper', 'tank', 'heli'],   // 最初の召集で必ず合体を体験できる
    upg: { troops: 0, rate: 0, strike: 0, income: 0 },
    fails: 0, seen: 0, muted: false, plays: 0,
  };
}

const int = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : d);

/** どんな壊れたデータでも遊べる状態に直して返す */
export function sanitize(d) {
  const f = fresh();
  if (!d || typeof d !== 'object' || d.v !== 3) return f;
  const board = Array.from({ length: B.BOARD }, (_, i) => {
    const u = d.board?.[i];
    return u && KIND_IDS.includes(u.k) ? { k: u.k, lv: int(u.lv, 1, 200, 1) } : null;
  });
  if (!board.some((u) => u?.k === 'trooper')) board[Math.max(0, board.indexOf(null))] = { k: 'trooper', lv: 1 };
  const upg = {};
  for (const k in B.UPGRADES) upg[k] = int(d.upg?.[k], 0, B.UPGRADES[k].max, 0);
  return {
    v: 3, coins: int(d.coins, 0, 1e300, 0), stage: int(d.stage, 1, 9999, 1), board, upg,
    bag: Array.isArray(d.bag) ? d.bag.filter((k) => KIND_IDS.includes(k)) : [],
    fails: int(d.fails, 0, 999, 0), seen: int(d.seen, 0, 1e15, 0), muted: !!d.muted, plays: int(d.plays, 0, 1e9, 0),
  };
}

export class Meta {
  constructor(store = null, rand = Math.random) {
    this.store = store; this.rand = rand;
    this.d = this.read();
  }
  read() {
    try {
      const raw = this.store?.getItem(KEY);
      if (raw) return sanitize(JSON.parse(raw));
      const f = fresh();
      const old = JSON.parse(this.store?.getItem(OLD_KEY) || 'null');
      if (old) f.coins += int(old.coins, 0, 3000, 0);      // 旧版のコインを引き継ぐ(序盤が壊れない範囲で)
      return f;
    } catch { return fresh(); }
  }
  save() { try { this.store?.setItem(KEY, JSON.stringify(this.d)); } catch { /* 保存できない環境でも遊べる */ } }

  // ── 合体盤 ──
  best(kind) { return this.d.board.reduce((m, u) => (u && (!kind || u.k === kind) ? Math.max(m, u.lv) : m), 0); }
  get crateLv() { return B.crateLevel(this.best()); }
  get crateCost() { return B.crateCost(this.crateLv); }
  get full() { return !this.d.board.includes(null); }

  nextKind() {
    if (!this.d.bag.length) {
      const b = [...KIND_IDS];     // 3種を1回ずつ混ぜて出す。運の偏りなし
      for (let i = 2; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
      this.d.bag = b;
    }
    return this.d.bag.shift();
  }
  buy() {
    if (this.full || this.d.coins < this.crateCost) return -1;
    this.d.coins -= this.crateCost;
    const lv = this.crateLv;
    const i = this.d.board.indexOf(null);
    this.d.board[i] = { k: this.nextKind(), lv };
    this.save();
    return i;
  }
  /** from を to へ。戻り値: 'merge' | 'move' | null */
  drop(from, to) {
    const b = this.d.board, u = b[from], t = b[to];
    if (!u || from === to || to < 0 || to >= B.BOARD) return null;
    if (t && t.k === u.k && t.lv === u.lv) {
      b[from] = null;
      b[to] = { k: u.k, lv: u.lv + 1 };
      this.promote();
      this.save();
      return 'merge';
    }
    b[from] = t; b[to] = u;
    this.save();
    return 'move';
  }
  /** 召集Lvより古い弱ユニットは自動昇格。盤が半端な低Lvで埋まるのを防ぐ */
  promote() {
    const lv = this.crateLv;
    for (const u of this.d.board) if (u && u.lv < lv) u.lv = lv;
  }
  findPair() {
    const b = this.d.board, seen = new Map();
    let best = null;
    b.forEach((u, i) => {
      if (!u) return;
      const k = u.k + u.lv;
      if (seen.has(k)) { if (!best || u.lv < best[2]) best = [i, seen.get(k), u.lv]; } else seen.set(k, i);
    });
    return best;
  }

  // ── 強化 ──
  upgCost(k) { return B.UPGRADES[k].cost(this.d.upg[k]); }
  upgrade(k) {
    if (this.d.upg[k] >= B.UPGRADES[k].max || this.d.coins < this.upgCost(k)) return false;
    this.d.coins -= this.upgCost(k);
    this.d.upg[k]++;
    this.save();
    return true;
  }

  // ── 出撃 ──
  loadout() {
    const u = this.d.upg, t = this.best('tank'), h = this.best('heli');
    return {
      dmg: B.levelDmg(this.best('trooper')),
      tank: t ? B.KINDS.tank.eq * B.levelDmg(t) : 0,
      heli: h ? B.KINDS.heli.eq * B.levelDmg(h) : 0,
      troops: B.BASE_TROOPS + u.troops,
      rate: 1 + u.rate * 0.03,
      strike: 1 + u.strike * 0.1,
      income: 1 + u.income * 0.05,
      pity: 1 + Math.min(B.PITY_MAX, this.d.fails) * B.PITY,
    };
  }
  finish(run) {
    const won = run.state === 'won', coins = Math.round(run.coins);
    this.d.coins += coins;
    this.d.plays++;
    if (won) { this.d.stage = Math.max(this.d.stage, run.stage + 1); this.d.fails = 0; } else this.d.fails++;
    this.save();
    return { won, coins };
  }

  // ── 放置収入 ──
  idle(now) {
    const last = this.d.seen;
    if (!last || now < last) return 0;
    const h = Math.min(B.IDLE_CAP_H, (now - last) / 3.6e6);
    return h < 1 / 30 ? 0 : Math.round(h * B.idlePerHour(this.d.stage) * (1 + this.d.upg.income * 0.05));
  }
  claimIdle(now) { const c = this.idle(now); this.d.coins += c; this.d.seen = now; this.save(); return c; }
  touch(now) { this.d.seen = now; this.save(); }
}
