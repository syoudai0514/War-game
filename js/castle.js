// ============================================================
//  castle.js — 「王国防衛戦」「王冠ロード」用の中世モデル
//  すべて -z を向く。T の面は描画時の色で塗られる。
// ============================================================
const T = { tint: 1 }, L = (a, y, o = {}) => ({ limb: [a, y], ...o }), WING = (a, y, o = {}) => ({ limb: [10 * Math.sign(a) + a, y], ...o });
const WOOD = 0x8a5a33, DARK = 0x5a3820, STONE = 0x9aa3b0, STEEL = 0xc3ccd8, GOLD = 0xf2b92e, SKIN = 0xf2c39b, BLUE = 0x2f6fe0, ROOF = 0x2a62cf, CREAM = 0xf0e2c4, IRON = 0x3a424f;
const E = { tint: -1 }, S = [-1, 1];

// 大軍用: 部品を絞った歩兵
function foot(M, o = {}) {
  const m = M(), f = { flat: 1 };
  for (const k of S) m.box(k * .1, .15, 0, .13, .3, .17, 0x2b2430, L(-k * .8, .3, f));
  m.box(0, .48, 0, .4, .4, .28, 0, { ...T, top: .84, ...f }).box(0, .31, 0, .41, .06, .29, 0x4a2f20, f);
  if (o.lite) m.box(0, .79, 0, .3, .26, .3, SKIN, f); else m.ball(0, .8, 0, .19, .2, .19, SKIN, { n: 6, m: 4 });
  m.ball(0, .85, .01, .23, .23, .24, 0, { ...T, to: .56, n: 7, m: 4 });
  if (o.lite) m.box(-.25, .5, -.13, .07, .34, .3, 0, { ...T, ...f }); else { m.box(-.25, .5, -.13, .07, .34, .3, 0, { ...T, ...f }).cyl(.26, .62, -.1, .022, 1.1, DARK, { n: 4 }).cyl(.26, 1.24, -.1, .05, .18, STEEL, { n: 4, r2: .001 }); }
  return m.done();
}
function heavy(M) {
  const m = M();
  for (const k of S) m.box(k * .17, .2, 0, .22, .4, .28, IRON, L(-k * .6, .4)).ball(k * .4, .92, 0, .2, .17, .22, STEEL, { tint: -.5 }).box(k * .42, .66, -.05, .18, .46, .22, IRON, L(k * .3, .9));
  m.box(0, .68, 0, .68, .62, .46, 0, { ...T, top: .92 }).box(0, .7, -.22, .4, .42, .1, STEEL, { tint: -.5 }).box(0, .39, 0, .7, .1, .48, GOLD);
  m.ball(0, 1.18, 0, .22, .24, .23, IRON).box(0, 1.18, -.2, .28, .05, .06, 0xff5a2a, E).cyl(0, 1.44, 0, .05, .26, 0, { ...T, r2: .1, n: 6 });
  m.box(-.55, .68, -.2, .1, .8, .56, 0, T).box(-.61, .7, -.2, .03, .3, .2, GOLD).cyl(.52, .95, -.2, .04, 1.3, DARK, { n: 6 }).plate([.52, 1.5, -.24], [0, 0, -1], [0, 1, 0], [[0, -.24], [.34, -.3], [.42, 0], [.34, .3], [0, .24]], .05, STEEL, { tint: -.5 });
  return m.done();
}
function wolf(M) {
  const m = M(), c = 0x5a4a55;
  m.tube([[0, .42, .4, .13], [0, .46, .1, .19], [0, .5, -.25, .22], [0, .56, -.45, .13]], c, { n: 6 }).ball(0, .62, -.55, .15, .14, .2, c, { n: 7, m: 5 }).box(0, .57, -.76, .11, .09, .16, 0x3d3239);
  for (const k of S) { m.cyl(k * .08, .77, -.5, .045, .13, 0x3d3239, { r2: .001, n: 4 }).box(k * .07, .65, -.7, .035, .03, .02, 0xff3020, E); for (const z of [-.28, .3]) m.box(k * .12, .2, z, .08, .4, .09, 0x3d3239, L(k * Math.sign(z) * .8, .4)); }
  return m.tube([[0, .46, .42, .07], [0, .5, .62, .08], [0, .42, .85, .001]], c, { n: 5 }).box(0, .62, -.05, .2, .1, .34, 0, T).done();
}
function bat(M) {
  const m = M(), c = 0x3a2c4c;
  m.ball(0, .3, 0, .17, .19, .24, c, { n: 7, m: 5 }).ball(0, .42, -.2, .14, .14, .14, 0, { ...T, n: 7, m: 5 });
  for (const k of S) {
    m.box(k * .06, .45, -.33, .045, .035, .02, 0xffd23a, E).cyl(k * .08, .58, -.18, .045, .15, 0, { ...T, r2: .001, n: 4 });
    const w = WING(k * .8, .36);
    m.sheet([k * .1, .38, -.16], [k * .85, .46, -.22], [k * .1, .34, .22], c, w).sheet([k * .85, .46, -.22], [k * 1.15, .4, .18], [k * .1, .34, .22], 0x6a3f86, w);
  }
  return m.done();
}
function ram(M) {
  const m = M();
  for (const k of S) { for (const z of [-.6, .6]) m.cyl(k * .55, .3, z, .3, .12, DARK, { axis: 'x', n: 10 }); m.box(k * .42, .62, 0, .12, .16, 1.8, WOOD).box(k * .42, 1.0, -.55, .1, .8, .1, WOOD).box(k * .42, 1.0, .55, .1, .8, .1, WOOD); m.sheet([k * .72, 1.3, -.95], [k * .72, 1.3, .95], [0, 1.85, -.95], 0x7a2a22).sheet([0, 1.85, -.95], [0, 1.85, .95], [k * .72, 1.3, .95], 0x9a3328); }
  return m.cyl(0, .85, -.25, .17, 2.1, 0x6b4526, { axis: 'z', n: 8 }).cyl(0, .85, -1.4, .2, .3, IRON, { axis: 'z', n: 8, r2: .26 }).box(0, 1.56, 0, .3, .05, 1.7, 0, T).done();
}
function boar(M) {
  const m = M(), c = 0x7a4a38;
  m.ball(0, .5, .1, .34, .32, .52, c).ball(0, .52, -.42, .24, .25, .28, 0x8f5a44).cyl(0, .45, -.72, .12, .12, 0xd99a86, { axis: 'z', n: 8 });
  for (const k of S) { m.cyl(k * .15, .5, -.7, .035, .22, 0xfff3d6, { r2: .001, n: 5 }).cyl(k * .14, .8, -.4, .06, .14, 0x5a3325, { r2: .001, n: 4 }).box(k * .1, .62, -.64, .04, .04, .02, 0xff3020, E); for (const z of [-.25, .4]) m.box(k * .2, .16, z, .12, .32, .13, 0x4a2c22, L(k * Math.sign(z), .32)); }
  for (let i = 0; i < 5; i++) m.cyl(0, .84 - i * .012, -.25 + i * .16, .06, .18, 0x3a2219, { r2: .001, n: 4 });
  return m.done();
}
// 盾で正面をふさぐ兵・回復役・塔を止める術師
function shieldman(M) {
  const m = M();
  for (const k of S) m.box(k * .15, .2, 0, .2, .4, .25, IRON, L(-k * .6, .4)).ball(k * .36, .88, .04, .16, .14, .18, STEEL, { tint: -.5 });
  m.box(0, .66, .04, .58, .58, .4, 0, { ...T, top: .9 }).box(0, .4, .04, .6, .08, .42, GOLD).ball(0, 1.1, .02, .2, .21, .2, IRON).box(0, 1.1, -.16, .24, .045, .05, 0xffb02a, E).cyl(0, 1.36, .02, .04, .22, 0, { ...T, r2: .08, n: 6 });
  return m.plate([0, .72, -.42], [1, 0, 0], [0, 1, 0], [[-.42, -.35], [0, -.68], [.42, -.35], [.46, .5], [0, .62], [-.46, .5]], .09, STEEL, { tint: -.5 }).box(0, .72, -.49, .1, .95, .03, GOLD).box(0, .85, -.49, .7, .1, .03, GOLD).ball(0, .85, -.5, .13, .13, .07, 0, T).done();
}
function mage(M, hex) {
  const m = M(), c = hex ? 0x4a2a78 : 0xe9e4d4, g = hex ? 0xc46bff : 0x6bffa0;
  m.cyl(0, .42, 0, .34, .84, c, { r2: .17, n: 10 }).cyl(0, .1, 0, .36, .1, GOLD, { n: 10 }).box(0, .74, 0, .44, .22, .28, 0, T);
  for (const k of S) m.box(k * .25, .68, -.14, .12, .14, .36, c);
  m.ball(0, 1.02, 0, .19, .2, .19, hex ? 0x8d7ba6 : SKIN); for (const k of S) m.box(k * .07, 1.03, -.175, .05, .04, .02, hex ? g : 0x20160f, hex ? E : {});
  if (hex) m.cyl(0, 1.2, .02, .36, .05, 0x2c1850, { n: 12 }).cyl(.03, 1.5, .05, .2, .62, 0x2c1850, { r2: .02, n: 9 }).cyl(0, 1.26, .02, .21, .07, GOLD, { n: 10 });
  else m.ball(0, 1.08, .03, .23, .24, .23, c, { to: .55 }).box(0, .66, -.2, .07, .3, .03, 0xd23b3b).box(0, .7, -.2, .2, .07, .03, 0xd23b3b);
  return m.cyl(.36, .8, -.26, .03, 1.5, DARK, { n: 6 }).ball(.36, 1.62, -.26, .14, .14, .14, g, E).tube([[.36, 1.42, -.26, .03], [.52, 1.6, -.26, .03], [.44, 1.82, -.26, .02]], GOLD, { n: 5 }).done();
}
// 王様: 獅子に乗る
function king(M) {
  const m = M(), F = 0xe6a94a, MN = 0xb9692a;
  m.ball(0, .52, .06, .25, .25, .52, F).ball(0, .72, -.5, .33, .34, .24, MN).ball(0, .74, -.62, .2, .2, .2, F).box(0, .67, -.82, .15, .11, .1, 0xf6dcae).box(0, .72, -.87, .07, .05, .03, 0x3a2219);
  for (const k of S) { m.box(k * .09, .8, -.8, .04, .05, .02, 0x20160f).ball(k * .17, .95, -.56, .07, .07, .05, F, { n: 6, m: 4 }); for (const z of [-.32, .42]) m.box(k * .16, .22, z, .13, .44, .15, F, L(k * Math.sign(z) * .8, .42)).box(k * .16, .04, z - .03, .15, .08, .2, 0xf6dcae, L(k * Math.sign(z) * .8, .42)); }
  m.tube([[0, .6, .55, .05], [0, .8, .8, .045], [0, .72, 1.0, .04]], F, { n: 5 }).ball(0, .72, 1.03, .09, .09, .1, MN, { n: 6, m: 4 });
  m.box(0, .77, .08, .46, .07, .5, 0, T).box(0, .62, .08, .54, .3, .42, 0, T).box(0, .49, .08, .56, .05, .44, GOLD);      // 鞍
  m.box(0, 1.08, .06, .4, .46, .3, 0, { ...T, top: .9 }).box(0, 1.1, -.1, .24, .3, .05, STEEL, { tint: -.5 }).box(0, .88, .06, .42, .07, .32, GOLD);
  for (const k of S) m.ball(k * .25, 1.25, .06, .13, .11, .14, GOLD, { tint: -.5 }).box(k * .24, 1.1, -.12, .1, .1, .32, 0, T).box(k * .24, .78, -.04, .13, .34, .16, IRON);
  m.box(0, 1.0, .29, .56, .62, .06, 0, { ...T, top: .7, rx: .35 }).box(0, .72, .4, .57, .05, .07, GOLD, { rx: .35 });
  m.ball(0, 1.47, .03, .18, .19, .18, SKIN).ball(0, 1.4, -.03, .17, .15, .16, 0x4a2f20, { from: .45 }).box(0, 1.43, -.14, .16, .05, .05, 0x4a2f20);
  for (const k of S) m.box(k * .065, 1.5, -.145, .04, .05, .02, 0x20160f);
  m.cyl(0, 1.65, .03, .17, .12, GOLD, { r2: .19, n: 10, tint: -.5 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; m.cyl(Math.sin(a) * .17, 1.76, .03 + Math.cos(a) * .17, .05, .15, GOLD, { r2: .001, n: 4 }); }
  m.ball(0, 1.66, -.15, .04, .05, .03, 0xe0322a, E);
  m.box(.24, 1.1, -.34, .07, .07, .4, WOOD).box(.24, 1.13, -.5, .62, .05, .06, IRON).cyl(.24, 1.16, -.45, .02, .4, STEEL, { axis: 'z', n: 5 });        // 弩
  return m.done();
}
// 守護英雄
function guard(M, id) {
  const m = M(), hair = { gail: 0x3b8a4a, bram: 0x6b4526, sera: 0xf6e3a0 }[id];
  for (const k of S) m.box(k * .12, .2, 0, .16, .38, .2, IRON, L(-k * .8, .38)).ball(k * .27, .82, 0, .13, .11, .14, GOLD, { tint: -.5 }).box(k * .26, .66, -.12, .11, .12, .3, 0, T);
  m.box(0, .62, 0, .44, .46, .3, 0, { ...T, top: .9 }).box(0, .42, 0, .46, .07, .32, GOLD).box(0, .58, .24, .52, .68, .06, 0, { ...T, top: .7, rx: .28 });
  m.ball(0, 1.05, 0, .19, .2, .19, SKIN); for (const k of S) m.box(k * .07, 1.07, -.175, .04, .055, .02, 0x20160f);
  m.ball(0, 1.1, .03, .215, .2, .21, hair, { to: .56 });
  if (id === 'gail') m.tube([[.3, 1.25, -.2, .02], [.3, 1.0, -.42, .035], [.3, .5, -.42, .035], [.3, .25, -.2, .02]], WOOD, { n: 5 }).cyl(.3, .75, -.3, .015, .6, STEEL, { axis: 'z', n: 4 }).box(-.12, .75, .3, .14, .5, .14, DARK).box(0, 1.24, .02, .4, .06, .36, 0x2c6e3a);
  if (id === 'bram') m.box(-.3, .62, -.32, .6, .9, .09, STEEL, { tint: -.5, top: .85 }).box(-.3, .64, -.38, .14, .62, .03, GOLD).box(-.3, .7, -.38, .42, .13, .03, GOLD).ball(0, 1.1, 0, .23, .23, .23, STEEL, { to: .5, tint: -.5 }).box(.32, .95, -.4, .09, .85, .05, STEEL, { tint: -.5 }).box(.32, .55, -.4, .26, .06, .08, GOLD);
  if (id === 'sera') m.cyl(.32, .75, -.25, .025, 1.3, GOLD, { n: 6 }).ball(.32, 1.45, -.25, .11, .11, .11, 0x9af6ff, E).box(0, .9, .2, .3, .6, .12, hair).cyl(0, 1.36, 0, .17, .03, 0xfff0a0, { ...E, n: 12 }).box(0, .28, 0, .46, .4, .36, 0xffffff, { top: .8 });
  return m.done();
}

const gable = (m, x, y, z, w, h, d, c, o = {}) => {                    // 切妻屋根(棟は z 方向)
  for (const k of S) for (let i = 0; i < 3; i++) { const u = (i + .5) / 3, sl = Math.atan2(h, w); m.plate([x + k * w * (1 - u), y + h * u + i * .015, z], [k * Math.cos(sl), -Math.sin(sl), 0], [0, 0, 1], [[-w / 5, -d], [w / 5 + .05, -d], [w / 5 + .05, d], [-w / 5, d]], .05, c, o); }
  for (const s of S) m.face([x - w, y, z + s * d * .9], [x + w, y, z + s * d * .9], [x, y + h, z + s * d * .9], [0, 0, s], [0, 0, s], [0, 0, s], [.94, .88, .76], 0, [0, 0]);
  return m.box(x, y + h, z, .1, .1, d * 2.1, 0x1d4aa8);
};
function hall(M, lv) {
  const m = M();
  m.cyl(0, .08, 0, 2.15, .16, 0xb7a58a, { n: 18 }).box(0, .85, 0, 2.2, 1.5, 1.9, CREAM);
  for (const x of S) for (const z of S) m.box(x * 1.08, .9, z * .93, .2, 1.7, .2, DARK);
  for (const s of S) m.box(0, 1.55, s * .95, 2.2, .14, .12, DARK).box(0, .22, s * .95, 2.2, .14, .12, DARK).box(s * 1.1, 1.55, 0, .12, .14, 1.9, DARK);
  gable(m, 0, 1.6, 0, 1.45, 1.15, 1.25, ROOF);
  for (const s of S) {
    m.box(0, .62, s * .97, .62, .95, .06, 0x4a2c18).box(0, 1.16, s * .98, .76, .1, .1, DARK).box(0, .62, s * 1.0, .06, .9, .04, GOLD);
    for (const k of S) m.box(k * .76, .95, s * .97, .36, .42, .05, 0xffe28a, E).box(k * .76, .95, s * 1.0, .05, .44, .04, DARK).box(k * .76, .95, s * 1.0, .38, .05, .04, DARK);
    m.plate([0, 2.05, s * 1.17], [1, 0, 0], [0, 1, 0], [[-.26, -.2], [.26, -.2], [.32, .22], [.13, .02], [0, .28], [-.13, .02], [-.32, .22]], .05, GOLD, { tint: -.5 });
  }
  for (const k of S) { m.box(k * 1.5, .55, .1, .8, .9, 1.2, CREAM); for (const z of S) m.box(k * 1.86, .55, .1 + z * .58, .13, 1, .13, DARK); m.plate([k * 1.5, 1.18, .1], [k * .95, -.32, 0], [0, 0, 1], [[-.62, -.8], [.58, -.8], [.58, .8], [-.62, .8]], .07, ROOF); }
  m.cyl(-.55, 2.9, -.5, .15, .9, STONE, { n: 7 }).cyl(.2, 3.5, .1, .035, 1.7, DARK, { n: 5 });
  if (lv > 0) for (const k of S) m.cyl(k * 1.55, 1.2, -1.15, .42, 2.4, STONE, { n: 10 }).cyl(k * 1.55, 2.45, -1.15, .52, .22, 0x7d8696, { n: 10 }).cyl(k * 1.55, 3.0, -1.15, .56, .95, ROOF, { r2: .001, n: 10 });
  if (lv > 1) for (const k of S) m.cyl(k * 1.55, 1.2, 1.15, .42, 2.4, STONE, { n: 10 }).cyl(k * 1.55, 2.45, 1.15, .52, .22, 0x7d8696, { n: 10 }).cyl(k * 1.55, 3.0, 1.15, .56, .95, ROOF, { r2: .001, n: 10 }).ball(k * 1.55, 3.5, 1.15, .1, .1, .1, GOLD);
  return m.done();
}
function towerBase(M, k) {
  const m = M();
  m.cyl(0, .16, 0, .95, .32, 0x5b7fb8, { n: 12, r2: .82 });
  for (let i = 0; i < 6; i++) { const a = i * 1.047; m.box(Math.cos(a) * .86, .16, Math.sin(a) * .86, .3, .3, .3, 0x3f63a0); }
  if (k === 'arrow') { m.cyl(0, 1.1, 0, .56, 1.6, 0xb98555, { n: 12, r2: .5 }); for (let i = 0; i < 8; i++) { const a = i * .785; m.box(Math.cos(a) * .55, 1.1, Math.sin(a) * .55, .07, 1.6, .07, DARK); } m.cyl(0, .5, 0, .6, .14, BLUE, { n: 12 }).cyl(0, 1.85, 0, .72, .16, WOOD, { n: 12 }); }
  else { m.cyl(0, .8, 0, .74, 1.0, STONE, { n: 10, r2: .66 }).cyl(0, 1.32, 0, .82, .18, 0x7d8696, { n: 10 }); for (let i = 0; i < 8; i++) { const a = i * .785; m.box(Math.cos(a) * .72, 1.5, Math.sin(a) * .72, .2, .24, .2, STONE); } }
  return m.done();
}
function towerHead(M, k, v) {
  const m = M(), acc = { sniper: 0xffcf3a, ranger: 0x46d06a, blaze: 0xff6a2a, frost: 0x7fe6ff }[v] || BLUE;
  if (k === 'arrow') {                                         // 蜂の巣のように矢が詰まった筒
    m.box(0, 2.1, .1, .5, .3, .5, DARK).cyl(0, 2.42, -.1, .44, 1.05, 0xb98555, { axis: 'z', n: 12 }).cyl(0, 2.42, -.58, .5, .16, acc, { axis: 'z', n: 12 }).cyl(0, 2.42, .36, .5, .16, acc, { axis: 'z', n: 12 });
    for (let i = 0; i < 7; i++) { const a = i * 1.047, r = i ? .25 : 0; m.cyl(Math.cos(a) * r, 2.42 + Math.sin(a) * r, -.72, .05, .22, STEEL, { axis: 'z', r2: .001, n: 5 }); }
    if (v === 'sniper') m.cyl(0, 2.95, -.3, .1, 1.5, IRON, { axis: 'z', n: 8 }).cyl(0, 2.95, -1.08, .15, .14, GOLD, { axis: 'z', n: 8 });
    if (v === 'ranger') for (const s of S) m.cyl(s * .62, 2.42, -.05, .24, .9, 0xb98555, { axis: 'z', n: 9 }).cyl(s * .62, 2.42, -.5, .28, .12, acc, { axis: 'z', n: 9 });
  } else {
    m.box(0, 1.6, .1, .8, .34, .7, DARK).cyl(0, 1.95, -.3, .3, 1.35, v ? IRON : 0x3f63a0, { axis: 'z', n: 12, r2: .36 }).cyl(0, 1.95, -1.0, .42, .2, acc, { axis: 'z', n: 12 }).cyl(0, 1.95, -1.11, .27, .03, 0x14171c, { axis: 'z', n: 10 }).ball(0, 1.95, .42, .36, .34, .26, v ? IRON : 0x3f63a0).cyl(0, 1.95, .1, .38, .12, GOLD, { axis: 'z', n: 12 });
    if (v) m.ball(0, 2.34, .2, .15, .15, .15, acc, E);
  }
  return m.done();
}

export function addCastle(o, M, lite) {
  o.foot = foot(M, { lite }); o.heavy = heavy(M); o.wolf = wolf(M); o.bat = bat(M); o.ram = ram(M); o.boar = boar(M); o.king = king(M);
  o.shield = shieldman(M); o.priest = mage(M, 0); o.hexer = mage(M, 1);
  { const m = M(); m.box(0, .1, 0, 1, .2, 1, WOOD).box(0, 1.62, 0, 1, .16, 1, WOOD); for (let i = 0; i < 7; i++) for (const z of S) m.cyl(-.45 + i * .15, .85, z * .45, .022, 1.5, STEEL, { n: 5 }); for (const x of S) for (const z of [-.2, .2]) m.cyl(x * .47, .85, z, .022, 1.5, STEEL, { n: 5 }); for (const x of S) for (const z of S) m.box(x * .46, .85, z * .46, .07, 1.6, .09, DARK); o.cage = m.box(0, .8, .5, .16, .24, .06, GOLD).done(); }
  o.barrel = M().cyl(0, .55, 0, .43, .56, 0xb06f35, { r2: .5, n: 14 }).cyl(0, 1.05, 0, .5, .46, 0xb06f35, { r2: .42, n: 14 }).cyl(0, .4, 0, .475, .1, IRON, { n: 14 }).cyl(0, 1.15, 0, .485, .1, IRON, { n: 14 }).cyl(0, .8, 0, .52, .12, 0, { ...T, n: 14 }).cyl(0, 1.29, 0, .36, .04, 0x7a4a22, { n: 12 }).cyl(0, .16, 0, .42, .3, 0x99602c, { n: 14 }).done();
  o.divider = M().box(0, .5, 0, .5, 1, 1, 0xc9ced6, { top: .8 }).box(0, 1.03, 0, .5, .1, 1, 0x8b95a3).box(0, .62, 0, .52, .22, .5, 0xf0b429).box(0, 1.2, 0, .1, .26, .1, 0xff5a2a, E).done();
  for (const id of ['gail', 'bram', 'sera']) o['q_' + id] = guard(M, id);
  for (let i = 0; i < 3; i++) o['hall' + i] = hall(M, i);
  o.flag = M().tube([[0, 0, 0, .001], [.02, 0, 0, .02]], ROOF).sheet([0, .28, 0], [0, -.28, 0], [.95, .02, .16], 0, T).done();
  for (const k of ['arrow', 'cannon']) { o['t_' + k] = towerBase(M, k); o['th_' + k] = towerHead(M, k); }
  for (const v of ['sniper', 'ranger']) o['th_' + v] = towerHead(M, 'arrow', v);
  for (const v of ['blaze', 'frost']) o['th_' + v] = towerHead(M, 'cannon', v);
  o.band = M().cyl(0, 0, 0, 1, .1, GOLD, { n: 14, tint: -.5 }).done();
  {
    const m = M(); m.box(0, .1, 0, 1.9, .2, 1.7, 0xb7a58a).box(0, .65, .1, 1.5, .95, 1.2, CREAM); for (const x of S) for (const z of S) m.box(x * .75, .65, .1 + z * .6, .13, 1.1, .13, DARK);
    gable(m, 0, 1.12, .1, .98, .72, .82, 0xb8402e); m.box(0, .5, -.52, .46, .72, .06, 0x3a2418).box(-.72, .55, -.75, .08, .9, .08, DARK).box(-.72, .8, -.75, .36, .36, .05, STEEL).box(.72, .5, -.72, .06, .9, .06, STEEL).box(.62, .5, -.72, .06, .8, .06, DARK); o.barrack = m.done();
  }
  {
    const m = M(); m.ball(0, .3, .2, 1.15, 1.1, .95, 0x8a7460, { n: 7, m: 5 }).ball(-.75, .2, .1, .55, .6, .6, 0x77634f, { n: 6, m: 4 }).ball(.8, .15, .2, .5, .5, .55, 0x77634f, { n: 6, m: 4 }).box(0, .5, -.68, .72, .9, .2, 0x1d140e);
    for (const k of S) m.box(k * .42, .52, -.8, .14, 1.04, .14, WOOD); m.box(0, 1.08, -.8, 1.1, .16, .18, WOOD).box(.55, .16, -1.1, .5, .26, .4, DARK);
    for (let i = 0; i < 6; i++) m.ball(.4 + (i % 3) * .15, .32 + (i > 2 ? .1 : 0), -1.17 + (i > 2 ? .12 : 0), .1, .09, .1, GOLD, { n: 6, m: 4, tint: -.5 });
    m.ball(-.3, 1.15, -.15, .13, .12, .1, GOLD, { n: 5, m: 4, tint: -.5 }).ball(.35, 1.0, -.38, .12, .1, .1, GOLD, { n: 5, m: 4, tint: -.5 }); o.mine = m.done();
  }
  o.stack = M().cyl(0, .16, 0, .2, .32, GOLD, { n: 7, tint: -.5 }).done();
  { const m = M(); m.box(0, .1, 0, 1.5, .2, 1.1, STONE).box(0, .5, 0, 1.25, .62, .85, 0x7a4a24).cyl(0, .82, 0, .43, 1.25, 0x8a5a2e, { axis: 'x', n: 10 }); for (const x of [-.45, 0, .45]) m.box(x, .52, 0, .12, .68, .92, GOLD, { tint: -.5 }).cyl(x, .82, 0, .46, .12, GOLD, { axis: 'x', n: 10, tint: -.5 }); m.box(0, .78, -.5, .26, .3, .1, GOLD, { tint: -.5 }); o.vault = m.done(); }
  { const m = M(); m.cyl(0, .12, 0, 1.0, .24, 0x7d8696, { n: 10 }).cyl(0, .34, 0, .74, .22, STONE, { n: 10 }).cyl(0, .7, 0, .3, .6, STONE, { n: 8, r2: .42 }); for (let i = 0; i < 4; i++) { const a = i * 1.571 + .785; m.box(Math.cos(a) * .72, .6, Math.sin(a) * .72, .16, .9, .16, STONE, { top: .7 }); } m.tube([[0, 1.0, 0, .001], [0, 1.32, 0, .3], [0, 1.9, 0, .001]], 0xffffff, { hard: 1, n: 6, tint: 1 }); o.altar = m.done(); }
  { const m = M(); for (let i = 0; i < 5; i++) m.cyl((i - 2) * .3, .52 + (i % 2) * .07, (i % 2) * .05, .09, 1.05, i % 2 ? 0x6b4526 : 0x7a5130, { n: 5, r2: .07 }).cyl((i - 2) * .3, 1.12 + (i % 2) * .07, (i % 2) * .05, .075, .22, 0xc79a63, { n: 5, r2: .001 }); m.box(0, .72, .1, 1.5, .09, .07, DARK).box(0, .34, .1, 1.5, .09, .07, DARK); o.fence = m.done(); }
  o.torch = M().cyl(0, .7, 0, .06, 1.4, DARK, { n: 5 }).cyl(0, 1.45, 0, .1, .22, IRON, { n: 7, r2: .16 }).ball(0, 1.64, 0, .12, .18, .12, 0xffa42a, E).done();
  { const m = M(); m.ball(0, .7, 0, 2.6, 1.7, 1.9, 0xa8623a, { n: 7, m: 4 }).ball(1.6, .4, .8, 1.7, 1.1, 1.4, 0xb9703f, { n: 6, m: 4 }).ball(-1.7, .3, .6, 1.5, 1.2, 1.3, 0x94522f, { n: 6, m: 4 }).cyl(0, 2.05, 0, 1.6, .35, 0xc98a55, { n: 8, r2: 1.35 }); o.cliff = m.done(); }
  { const m = M(); m.tube([[0, 0, 0, .16], [.05, .7, 0, .12], [-.1, 1.3, .05, .08], [-.45, 1.9, .1, .001]], 0x6b5243, { n: 5 }).tube([[.03, .8, 0, .08], [.45, 1.3, -.1, .05], [.6, 1.9, 0, .001]], 0x6b5243, { n: 5 }).tube([[-.1, 1.3, .05, .06], [.1, 1.7, .1, .04], [.05, 2.2, .1, .001]], 0x6b5243, { n: 5 }); o.dead = m.done(); }
  o.path = M().box(0, 0, 0, 1, .01, 1, 0, T).done();
  o.arrowS = M().cyl(0, 0, 0, .018, .8, WOOD, { axis: 'z', n: 4 }).cyl(0, 0, -.46, .05, .16, STEEL, { axis: 'z', r2: .001, n: 4 }).box(0, 0, .36, .12, .02, .14, 0xffffff, { flat: 1 }).box(0, 0, .36, .02, .12, .14, 0xffffff, { flat: 1 }).done();
  // ── 王冠ロード ──
  {
    const m = M(), B = 0x2f7be8, W = 0xb0703a;
    m.box(0, .42, .12, .92, .2, 1.3, W); for (const k of S) for (const z of [-.42, .12, .66]) m.cyl(k * .54, .27, z, .27, .16, 0x9a5c2c, { axis: 'x', n: 12 }).cyl(k * .63, .27, z, .1, .05, GOLD, { axis: 'x', n: 8 });
    m.cyl(0, .92, -.28, .36, 1.35, B, { axis: 'z', n: 14, r2: .42 }).cyl(0, .92, -.98, .47, .2, 0x5fa2ff, { axis: 'z', n: 14 }).cyl(0, .92, -1.09, .32, .03, 0x101820, { axis: 'z', n: 12 }).cyl(0, .92, -.4, .45, .14, STEEL, { axis: 'z', n: 14, tint: -.5 }).ball(0, .92, .42, .42, .42, .36, 0x2566c8).box(0, 1.28, .3, .16, .16, .6, STEEL, { tint: -.5 }).ball(0, .92, .82, .1, .1, .1, GOLD);
    for (const k of S) m.box(k * .46, .74, .14, .12, .5, .62, 0x1f5cc0); o.cannonR = m.done();
  }
  { const m = M(); m.box(0, .38, 0, .5, .76, 2.02, 0x7b8493).box(0, .82, 0, .6, .16, 2.04, 0x98a1b0); for (const z of [-.5, .5]) m.box(0, .38, z, .53, .7, .05, 0x5d6573); o.rail = m.done(); }
  o.pillar = M().cyl(0, .85, 0, .38, 1.7, 0x545f74, { n: 8 }).cyl(0, 1.75, 0, .46, .2, 0x3d475a, { n: 8 }).cyl(0, 2.05, 0, .3, .5, 0x3d475a, { r2: .001, n: 8 }).cyl(0, .5, 0, .44, .12, 0x3d475a, { n: 8 }).done();
  o.numblock = M().box(0, .62, 0, 3.6, 1.24, 1.3, 0xf4f6fa).box(0, .08, 0, 3.7, .16, 1.4, 0xb9c2cf).box(0, 1.22, 0, 3.7, .1, 1.4, 0xd4dbe5).done();
  { const m = M(); m.box(0, 1.0, 0, 5.2, 1.7, .2, 0xb0703a); for (let i = -6; i < 7; i++) m.box(i * .4, 1.0, -.01, .04, 1.7, .24, 0x7a4a24); for (const y of [.3, 1.75]) m.box(0, y, 0, 5.3, .2, .3, 0x3d475a); for (let i = -4; i < 5; i++) for (const y of [.3, 1.75]) m.ball(i * .6, y, .16, .05, .05, .04, 0xd5dce6, { n: 5, m: 4 }); o.doorW = m.done(); }
  {
    const m = M(), R = 0xb3342a, K = 0x6a5560; m.box(0, 1.5, .4, 5.4, 3, 1.6, K); for (let i = -4; i < 5; i++) m.box(i * .62, 3.15, 1.1, .36, .4, .3, K); m.box(0, 1.0, 1.24, 1.7, 2.0, .12, 0x3a2418).box(0, 2.1, 1.26, 2.0, .24, .16, IRON); for (const y of [.6, 1.4]) m.box(0, y, 1.31, 1.7, .1, .05, IRON);
    for (const k of S) m.cyl(k * 2.9, 2.2, .7, .85, 4.4, 0x7a636e, { n: 12 }).cyl(k * 2.9, 4.5, .7, 1.0, .35, K, { n: 12 }).cyl(k * 2.9, 5.6, .7, 1.05, 2.0, R, { r2: .001, n: 12 }).box(k * 2.9, 2.9, 1.56, .3, .6, .06, 0xffb03a, E).box(k * 1.5, 2.2, 1.24, .7, 1.4, .05, R);
    m.box(0, 4.0, -.2, 2.4, 2.6, 1.6, 0x7a636e).cyl(0, 6.3, -.2, 1.75, 2.1, R, { r2: .001, n: 4 }).box(-.5, 4.3, .62, .28, .5, .06, 0xffb03a, E).box(.5, 4.3, .62, .28, .5, .06, 0xffb03a, E).ball(0, 3.5, .7, .4, .42, .2, 0xe9e2d2).box(-.15, 3.52, .9, .14, .13, .06, 0x1a1014).box(.15, 3.52, .9, .14, .13, .06, 0x1a1014); o.fort = m.done();
  }
  {
    const m = M(), F = 0xc9974a, W = 0xf4efe2;
    m.tube([[0, .7, .9, .2], [0, .75, .3, .36], [0, .9, -.4, .4], [0, 1.25, -.85, .26]], F).ball(0, 1.45, -1.05, .26, .27, .3, W).tube([[0, 1.45, -1.3, .13], [0, 1.4, -1.5, .1], [0, 1.25, -1.6, .001]], GOLD, { n: 6 }).tube([[0, .75, .95, .08], [0, .95, 1.4, .06], [0, .8, 1.8, .06]], F, { n: 5 }).ball(0, .8, 1.85, .14, .13, .18, 0x7a4a24, { n: 6, m: 4 }).box(0, 1.2, -.1, .5, .1, .7, BLUE).box(0, 1.55, -.95, .3, .1, .1, GOLD);
    for (const k of S) { m.box(k * .13, 1.52, -1.27, .05, .06, .03, 0x20160f); for (const z of [-.5, .7]) m.tube([[k * .25, .7, z, .15], [k * .3, .3, z - .1, .1], [k * .3, .08, z - .22, .1]], F, { n: 5 }); } o.griffin = m.done();
    const w = M(); for (const k of S) for (let i = 0; i < 6; i++) { const q = i / 5, x = .3 + q * 2.4, l = WING(k * .55, 1.1); w.plate([k * x, 1.25 + Math.sin(q * 2.6) * .35, .1 + q * .2], [k * .25, 0, .97], [k * .97, .15, -.25], [[-.45, -.22], [.95 + Math.sin(q * 3) * .5, -.14], [1.1 + Math.sin(q * 3) * .5, 0], [.95 + Math.sin(q * 3) * .5, .14], [-.45, .28]], .05, i % 2 ? W : 0xd8c9a4, l); } o.griffin_w = w.done();
  }
  { const m = M(), C = 0xa8764a; m.cyl(0, .06, 0, .95, .12, 0x8a5f3a, { n: 12 }); for (const [x, z] of [[0, -.2], [-.48, .22], [.48, .22]]) m.box(x, .45, z, .36, .62, .26, C).ball(x, .95, z, .24, .24, .24, C).cyl(x + .24, .7, z - .15, .03, 1.1, C, { n: 5 }); o.r_pack = m.done(); }
  { const m = M(), C = 0xa858f0; for (const k of S) m.box(k * .8, .75, 0, .16, 1.5, .16, 0x7a30c8); m.box(0, .8, 0, 1.5, .95, .1, C).box(0, .8, .08, .62, .14, .06, 0xffffff, { rx: 0 }).box(0, .8, .08, .14, .62, .06, 0xffffff); o.r_gate = m.done(); }
  { const m = M(), C = 0xa8764a; m.box(0, .25, .1, 1.1, .3, .9, C); for (const k of S) m.cyl(k * .5, .24, .1, .24, .18, C, { axis: 'x', n: 10 }); m.cyl(0, .8, .1, .5, 1.0, C, { axis: 'z', n: 12, r2: .56 }); for (let i = 0; i < 7; i++) { const a = i * 1.047, r = i ? .33 : 0; m.cyl(Math.cos(a) * r, .8 + Math.sin(a) * r, .66, .11, .08, 0x5a3820, { axis: 'z', n: 7 }); } o.r_rate = m.done(); }
  { const m = M(); for (const k of S) { const d = [k * .62, .78, 0]; m.plate([k * .1, .85, 0], d, [.78 * -k, .62, 0], [[-.75, -.1], [.75, -.12], [1.0, 0], [.75, .12], [-.75, .1]], .06, STEEL, { tint: -.5 }).plate([-k * .38, .24, 0], d, [.78 * -k, .62, 0], [[-.07, -.3], [.07, -.3], [.07, .3], [-.07, .3]], .07, GOLD); } o.r_power = m.done(); }
  { const m = M(); m.box(0, .08, 0, 1.7, .16, 1.0, IRON).box(0, 1.42, 0, 1.7, .14, 1.0, IRON); for (let i = 0; i < 6; i++) for (const z of S) m.cyl(-.75 + i * .3, .75, z * .44, .035, 1.3, STEEL, { n: 5 }); for (const x of [-.45, 0, .45]) m.box(x, .45, 0, .28, .5, .24, BLUE).ball(x, .85, 0, .18, .19, .18, BLUE, { n: 7, m: 5 }); o.r_cage = m.done(); }
  { const m = M(); for (const x of [-.45, 0, .45]) m.cyl(x, .5, 0, .19, .8, GOLD, { n: 10, tint: -.5 }).cyl(x, 1.12, 0, .19, .46, 0xe0522a, { r2: .001, n: 10 }).cyl(x, .1, 0, .22, .1, IRON, { n: 10 }); o.r_pierce = m.done(); }
}
