// ============================================================
//  balance.js — ゲームバランスの数値はすべてここ
//  変更したら `npm run balance` でボットに遊ばせて難易度を確認する。
// ============================================================

// ── 走路 ──
export const ROAD = 4.6;            // 走路の半分の幅
export const SPEED = 7.6;           // 前進速度(/秒)
export const SEG = 21;              // イベント同士の間隔
export const RANGE = 27;            // 弾の射程

// ── 部隊 ──
export const BASE_TROOPS = 5;
export const MAX_TROOPS = 300;
export const SOLDIER_DPS = 2.0;     // Lv1歩兵1人の秒間火力
export const MAX_VOLLEY = 14;       // 1斉射の弾数上限(威力は人数ぶん合算する)

// 道中の補給箱で手に入る武器(ステージごとに初期化)
export const WEAPONS = [
  { id: 'rifle',   name: 'ライフル',     mul: 1.0,  interval: 0.26 },
  { id: 'smg',     name: 'サブマシンガン', mul: 1.35, interval: 0.16 },
  { id: 'shotgun', name: 'ショットガン', mul: 1.8,  interval: 0.34, pellets: 3 },
  { id: 'minigun', name: 'ミニガン',     mul: 2.3,  interval: 0.10 },
  { id: 'rocket',  name: 'ロケット砲',   mul: 2.9,  interval: 0.42, splash: 1.5 },
  { id: 'laser',   name: 'レーザー',     mul: 3.7,  interval: 0.12, pierce: true },
];

// ── 基地の合体ユニット ──
//  盤にいる各兵種の「最高レベル」が出撃する。
export const KINDS = {
  trooper: { name: '歩兵', desc: '兵士全員の火力' },
  tank:    { name: '戦車', desc: '爆風で大群を吹き飛ばす', eq: 6 },   // eq = 歩兵何人ぶんの火力か
  heli:    { name: 'ヘリ', desc: '追尾ミサイルで強敵を狙う', eq: 5 },
};
export const BOARD = 16;            // 4×4
export const CRATE_SPAN = 4;        // 召集されるLv = 最高Lv − これ(3兵種×5段=15種なので16マスは絶対に詰まない)
export const MAX_LV = 200;
export const levelDmg = (lv) => Math.pow(1.45, lv - 1);
export const crateLevel = (maxLv) => Math.max(1, maxLv - CRATE_SPAN);
export const crateCost = (crateLv) => Math.round(60 * Math.pow(1.85, crateLv - 1));

// ── 恒久強化 ──
export const UPGRADES = {
  troops: { name: '初期兵力', max: 15, unit: (n) => `出撃時 ${BASE_TROOPS + n}人`,  cost: (n) => Math.round(90 * Math.pow(1.42, n)) },
  rate:   { name: '連射訓練', max: 20, unit: (n) => `連射 +${n * 3}%`,             cost: (n) => Math.round(110 * Math.pow(1.36, n)) },
  strike: { name: '空爆',     max: 15, unit: (n) => `空爆威力 +${n * 10}%`,        cost: (n) => Math.round(80 * Math.pow(1.4, n)) },
  income: { name: '戦利品',   max: 20, unit: (n) => `コイン +${n * 5}%`,           cost: (n) => Math.round(120 * Math.pow(1.38, n)) },
};

// ── 難易度 ──
export const startWeapon = (stage) => Math.min(2, Math.floor((stage - 1) / 10));   // 10ステージごとに開始武器が良くなる
export const isBig = (stage) => stage % 5 === 0;       // 5の倍数は大ボス
// 恒久強化が伸び切るKNEE以降は、合体だけで追いつける伸び率に落とす(ここを上げると終盤で必ず詰む)
const KNEE = 50;
export const stageHp = (stage) => 3.0 * Math.pow(1.14, Math.min(stage, KNEE) - 1) * Math.pow(1.098, Math.max(0, stage - KNEE)) * (1 + 2.2 * (1 - Math.exp(-(stage - 1) / 4))) * (stage === 1 ? 0.72 : 1) * [1, 1.2, 1.45][startWeapon(stage)];
export const segRamp = (i) => 1 + 0.26 * i;             // ステージ内での敵HPの伸び
export const bossHp = (stage) => stageHp(stage) * (380 + (2300 - 380) * (1 - Math.exp(-(stage - 1) / 4))) * (isBig(stage) ? 1.4 : 1);

// ── 報酬 ──
export const stagePool = (stage) => 260 * Math.pow(1.17, stage - 1) * (isBig(stage) ? 1.8 : 1);
export const KILL_SHARE = 0.6;      // 倒したぶんは負けても持ち帰れる。残りがクリア報酬
export const idlePerHour = (stage) => stagePool(stage) * (isBig(stage) ? 1 / 1.8 : 1) * 0.5;
export const IDLE_CAP_H = 8;

// 同じステージで負けるたびに援軍が付く(詰み防止)
export const PITY = 0.08;
export const PITY_MAX = 6;

// ── 道中で3択から選ぶ能力 ──
export const PERKS = {
  power:  { name: '徹甲弾',     desc: '火力 +30%' },
  rate:   { name: '高速装填',   desc: '連射 +25%' },
  troops: { name: '緊急増援',   desc: '兵士 +12人 & 今の20%' },
  blast:  { name: '炸裂弾',     desc: '命中時に爆風で周囲も攻撃' },
  frost:  { name: '凍結弾',     desc: '当てた敵の足を45%遅くする' },
  shield: { name: '防弾シールド', desc: '次の被害を15人ぶん無効化' },
  ally:   { name: '支援要請',   desc: '戦車とヘリの火力 2倍' },
  strike: { name: '空爆支援',   desc: '空爆ゲージ満タン & 溜まり +50%' },
};

export const WORLDS = [
  { name: '砂漠ハイウェイ', boss: 'ogre' },
  { name: '海上ブリッジ',   boss: 'crab' },
  { name: '樹海ルート',     boss: 'dragon' },
  { name: '氷雪街道',       boss: 'golem' },
  { name: '溶岩要塞',       boss: 'mech' },
];
export const worldOf = (stage) => Math.floor((stage - 1) / 5) % WORLDS.length;

// 大きな数の表示
export function fmt(n) {
  n = Math.floor(n);
  if (n < 10000) return String(n);
  const u = ['K', 'M', 'B', 'T', 'aa', 'ab', 'ac', 'ad', 'ae'];
  let i = -1;
  while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
  return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)) + u[i];
}
