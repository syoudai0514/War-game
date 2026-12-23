// ============================================================
//  cup.js — 「戦線突破大会」 毎週変わる全5コース。兵力も武器も全員同じ条件
//  クリアしたコースから再開でき、生き残った兵の数がスコアになる。
// ============================================================
export const CUP_KEY = 'armyrush.cup.v1';
const DAY = 864e5, int = (v, lo, hi, d = 0) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.floor(+v))) : d);
/** 日曜はじまりの週番号(端末の時刻で切り替わる) */
export const weekOf = (now = Date.now(), tz = new Date(now).getTimezoneOffset()) => Math.floor((now / DAY - tz / 1440 + 4) / 7);
export const leftDays = (now = Date.now(), tz = new Date(now).getTimezoneOffset()) => 7 - Math.floor((((now / DAY - tz / 1440 + 4) % 7) + 7) % 7);
export const LEVELS = [
  { id: 'n', name: 'ノーマル', hp: 1, score: 1 },
  { id: 'h', name: 'ハード', hp: 1.35, score: 1.6 },
  { id: 'x', name: 'ナイトメア', hp: 1.6, score: 2.5 },
];
export const COURSES = 5, BASE_STAGE = [2, 5, 8, 11, 15];
const DMG = [1.8, 3.4, 5.0, 7.4, 10.6];            // コースごとの共通装備。普通に進めた人の強さに合わせてある
export const loadOf = (i, lv, week) => ({
  dmg: DMG[i], tank: 4.5 * DMG[i], heli: 4 * DMG[i], troops: 9 + i, rate: 1.05 + i * .03, strike: 1.1 + i * .1, income: 0, pity: 1,
  course: (week * 97 + i * 7919 + 101) >>> 0, hpK: LEVELS[lv].hp,
});
/** 生存兵10点 + 残り時間ボーナス */
export const scoreOf = (run, lv) => Math.round((run.troops * 10 + Math.max(0, 150 - run.time) * 2) * LEVELS[lv].score);
export const MEDALS = [{ name: '銅', at: 6000 }, { name: '銀', at: 11000 }, { name: '金', at: 17000 }];
export const prize = (i, lv) => Math.round((300 + i * 200) * LEVELS[lv].score);

export function sanitizeCup(raw, week) {
  const o = raw && typeof raw === 'object' ? raw : {}, same = o.week === week;
  const one = (q) => { const s = Array.isArray(q) ? q : [], out = []; for (let i = 0; i < COURSES; i++) { const v = int(s[i], 0, 1e6); if (!v) break; out.push(v); } return out; };
  return { week, lv: int(o.lv, 0, 2), at: LEVELS.map((_, i) => (same ? one(o.at?.[i]) : [])), best: int(o.best, 0, 1e7), weekBest: same ? int(o.weekBest, 0, 1e7) : 0 };
}
export const total = (c, lv = c.lv) => c.at[lv].reduce((a, b) => a + b, 0);
/** 1コース終わった時の記録。戻り値: { score, better } */
export function record(c, i, run) {
  const score = Math.max(1, scoreOf(run, c.lv)), old = c.at[c.lv][i] || 0;
  if (i > c.at[c.lv].length) return { score, better: false };
  c.at[c.lv][i] = Math.max(old, score);
  c.weekBest = Math.max(c.weekBest, total(c)); c.best = Math.max(c.best, c.weekBest);
  return { score, better: score > old, first: !old };
}
