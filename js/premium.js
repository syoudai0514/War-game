// ============================================================
//  premium.js — クレジットで使える「課金ユーザー体験」の中身
//  クレジットはゲーム内だけの数字。何度でも無料で足せて、実際のお金は一切動かない。
//  1度も使わなければ、無課金バランス(npm run balance)は何も変わらない。
// ============================================================

export const TOPUPS = [1000, 10000, 100000];

// ── VIP: 使ったクレジットの累計で上がる ──
export const VIP_AT = [0, 500, 2000, 5000, 10000, 20000, 35000, 60000, 100000, 160000, 250000, 400000, 600000];
export const vipOf = (spent) => { let v = 0; while (v + 1 < VIP_AT.length && spent >= VIP_AT[v + 1]) v++; return v; };
export const vipBonus = (v) => ({ dmg: 1 + v * 0.05, coin: 1 + v * 0.1, troops: Math.ceil(v / 2), idleH: v * 1.5 });
export const VIP_AUTO = 1;      // オート操縦と2倍速が使えるVIP

// ── 英雄 ──  eq = 歩兵何人ぶんの攻撃か。同じ英雄が出ると★が上がり効果が伸びる
export const HEROES = {
  hayate: { name: '斥候ハヤテ', rank: 'R',   eq: 5,  col: 0x35c46a, perk: 'rate',   v: 0.08, text: (p) => `連射 +${p}%` },
  minato: { name: '軍医ミナト', rank: 'R',   eq: 4,  col: 0xf2f6fb, perk: 'troops', v: 0.05, text: (p) => `初期兵力 +${p}人` },
  goro:   { name: '工兵ゴロウ', rank: 'R',   eq: 5,  col: 0xf08c2e, perk: 'tank',   v: 0.4,  text: (p) => `戦車の火力 +${p}%` },
  rei:    { name: '狙撃手レイ', rank: 'SR',  eq: 11, col: 0x5a7bd8, perk: 'boss',   v: 0.25, text: (p) => `ボスへの威力 +${p}%` },
  galdo:  { name: '重装ガルド', rank: 'SR',  eq: 9,  col: 0x8a94a6, perk: 'shield', v: 0.15, text: (p) => `開始時シールド ${p}人ぶん` },
  kaede:  { name: '空挺カエデ', rank: 'SR',  eq: 10, col: 0x17b9c9, perk: 'heli',   v: 0.6,  text: (p) => `ヘリの火力 +${p}%` },
  homura: { name: '炎帝ホムラ', rank: 'SSR', eq: 18, col: 0xff4a2e, perk: 'fire',   v: 0.35, text: (p) => `5秒ごとに火炎弾(威力${p}%)` },
  raika:  { name: '雷神ライカ', rank: 'SSR', eq: 16, col: 0xa25bff, perk: 'bolt',   v: 0.3,  text: (p) => `落雷が最も硬い敵を連撃(威力${p}%)` },
  midas:  { name: '黄金将軍ミダス', rank: 'SSR', eq: 14, col: 0xffc21f, perk: 'gold', v: 0.4, text: (p) => `コイン +${p}%・火力 +${Math.round(p / 2)}%` },
};
export const MAX_STAR = 10;
export const heroV = (id, star) => HEROES[id].v * (1 + 0.3 * (star - 1));
export const heroText = (id, star) => HEROES[id].text(Math.round(heroV(id, star) * 100));
export const RATES = { SSR: 0.05, SR: 0.25, R: 0.7 };
export const PULL = 300, PULL10 = 2700, PITY_SSR = 40;     // 40回以内にSSR確定

// ── 着せ替え ──(持っているだけで1つにつき火力+4%)
export const SKINS = {
  normal: { name: '標準迷彩', cost: 0 },
  gold:   { name: '黄金軍団', cost: 3000, col: 0xffc02a, metal: 1 },
  black:  { name: '漆黒部隊', cost: 3000, col: 0x2b303c, metal: 1 },
  sakura: { name: '桜花隊',   cost: 2000, col: 0xff8fc0, metal: 0 },
  neon:   { name: 'ネオン兵', cost: 5000, col: 0x20f0d0, metal: 1 },
};

// ── 商品 ──
export const GOODS = {
  coinS: { name: 'コイン袋',   desc: '今のステージ約2回ぶん',   cost: 200 },
  coinL: { name: 'コイン金庫', desc: '今のステージ約30回ぶん', cost: 2000 },
  unit:  { name: '精鋭ユニット補給', desc: '歩兵・戦車・ヘリを最高レベルで1体ずつ', cost: 1500 },
  upg:   { name: '強化セット', desc: '4種類の強化をすべて +1',   cost: 1200 },
};
export const REVIVE = 300, REFILL = 100;

// 力が余っている時の飛び級。撃破が早いほど先へ進む(課金体験中だけ)
// 次のボスが約8秒もつ高さまで進め、強くなるほど相手も強くなるようにする
export const skipStages = (bossSecs) => Math.max(0, Math.min(30, Math.floor(Math.log(8 / Math.max(.1, bossSecs)) / Math.log(1.13))));
