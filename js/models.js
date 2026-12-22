// ============================================================
//  models.js — 箱・円柱・球を組み合わせて作るモデル(画像・外部素材なし)
//  すべて -z(奥)を向く。tint=1 の面は描画時に渡す色で塗られる。
// ============================================================
const hex = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

class Mesh {
  constructor() { this.v = []; }
  tri(a, b, c, na, nb, nc, col, tint, limb) {
    for (const [p, n] of [[a, na], [b, nb], [c, nc]]) this.v.push(...p, ...n, ...col, tint, ...limb);
  }
  quad(a, b, c, d, n, col, t, l) { this.tri(a, b, c, n, n, n, col, t, l); this.tri(a, c, d, n, n, n, col, t, l); }
  /** 中心(x,y,z) 大きさ(w,h,d)。top で上面をすぼめる */
  box(x, y, z, w, h, d, c, o = {}) {
    const { tint = 0, limb = [0, 0], top = 1, rx = 0 } = o;
    const col = tint ? [1, 1, 1] : hex(c);
    const X = w / 2, Y = h / 2, Z = d / 2, s = Math.sin(rx), k = Math.cos(rx);
    const P = (i, j, m) => { const f = j > 0 ? top : 1, py = j * Y, pz = m * Z * f; return [x + i * X * f, y + py * k - pz * s, z + py * s + pz * k]; };
    const N = (a, b, e) => [a, b * k - e * s, b * s + e * k];
    const F = [
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], [0, 0, -1]],
      [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, 0, 0]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, 0]],
      [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, 1, 0]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0]],
    ];
    for (const f of F) this.quad(P(...f[0]), P(...f[1]), P(...f[2]), P(...f[3]), N(...f[4]), col, tint, limb);
    return this;
  }
  /** 円柱。axis 方向に長さ h、半径 r→r2 */
  cyl(x, y, z, r, h, c, o = {}) {
    const { tint = 0, limb = [0, 0], r2 = r, axis = 'y', n = 10 } = o;
    const col = tint ? [1, 1, 1] : hex(c);
    const M = (a, b, e) => axis === 'y' ? [a, b, e] : axis === 'z' ? [a, -e, b] : [b, a, -e];
    const P = (a, b, e) => { const q = M(a, b, e); return [q[0] + x, q[1] + y, q[2] + z]; };
    const sl = (r - r2) / h;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832, b = (i + 1) / n * 6.2832;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const p0 = P(ca * r, -h / 2, sa * r), p1 = P(cb * r, -h / 2, sb * r), p2 = P(cb * r2, h / 2, sb * r2), p3 = P(ca * r2, h / 2, sa * r2);
      const na = M(ca, sl, sa), nb = M(cb, sl, sb);
      this.tri(p0, p2, p1, na, nb, nb, col, tint, limb); this.tri(p0, p3, p2, na, na, nb, col, tint, limb);
      const u = M(0, 1, 0), d = M(0, -1, 0);
      if (r2 > 0.001) this.tri(P(0, h / 2, 0), p2, p3, u, u, u, col, tint, limb);
      this.tri(P(0, -h / 2, 0), p0, p1, d, d, d, col, tint, limb);
    }
    return this;
  }
  /** 楕円体。from/to で縦方向の範囲(0=上端 1=下端) */
  ball(x, y, z, rx, ry, rz, c, o = {}) {
    const { tint = 0, limb = [0, 0], n = 8, m = 6, from = 0, to = 1 } = o;
    const col = tint ? [1, 1, 1] : hex(c);
    const N = (i, j) => { const a = i / n * 6.2832, t = (from + (to - from) * j / m) * Math.PI; return [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)]; };
    const P = (q) => [x + q[0] * rx, y + q[1] * ry, z + q[2] * rz];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = N(i, j), b = N(i + 1, j), c2 = N(i + 1, j + 1), d = N(i, j + 1);
      this.tri(P(a), P(b), P(c2), a, b, c2, col, tint, limb); this.tri(P(a), P(c2), P(d), a, c2, d, col, tint, limb);
    }
    return this;
  }
  done() { return new Float32Array(this.v); }
}
const M = () => new Mesh();
const T = { tint: 1 };
const L = (a, y, o = {}) => ({ limb: [a, y], ...o });

// ── 銃(兵士の手元に付ける・武器箱の上に浮かべる)──
function gun(m, id, x, y, z, s = 1) {
  const D = 0x23272f, G = 0x59616e;
  const b = (dx, dy, dz, w, h, d, c, o) => m.box(x + dx * s, y + dy * s, z + dz * s, w * s, h * s, d * s, c, o);
  const c = (dx, dy, dz, r, h, col, o) => m.cyl(x + dx * s, y + dy * s, z + dz * s, r * s, h * s, col, { axis: 'z', n: 7, ...o });
  if (id === 'rifle') { b(0, 0, 0, .07, .1, .42, D); c(0, .02, -.34, .025, .34, G); b(0, -.09, .02, .05, .13, .07, D); b(0, -.02, .26, .06, .12, .14, 0x7a4f2b); }
  if (id === 'smg') { b(0, 0, 0, .1, .13, .36, D); c(0, .02, -.25, .035, .2, G); b(0, -.14, -.05, .06, .22, .08, G); }
  if (id === 'shotgun') { b(0, 0, .08, .1, .11, .34, 0x7a4f2b); c(-.035, .03, -.24, .035, .44, G); c(.035, .03, -.24, .035, .44, G); b(0, -.05, -.22, .11, .06, .16, 0x7a4f2b); }
  if (id === 'minigun') { b(0, 0, .1, .17, .18, .28, 0xd99a1c); for (let i = 0; i < 5; i++) { const a = i * 1.2566; c(Math.cos(a) * .055, Math.sin(a) * .055, -.26, .024, .5, G); } c(0, 0, -.44, .09, .05, D); }
  if (id === 'rocket') { c(0, .06, -.05, .085, .74, 0x4d6b3a); c(0, .06, -.44, .11, .08, D); c(0, .06, -.5, .06, .16, 0xe04a35, { r2: .001, axis: 'z' }); b(0, -.06, .05, .05, .15, .07, D); }
  if (id === 'laser') { b(0, 0, .02, .12, .15, .4, 0xe9eef5); c(0, .02, -.3, .04, .3, 0x35d6e8); c(0, .02, -.2, .075, .04, 0x35d6e8); c(0, .02, -.32, .07, .04, 0x35d6e8); }
}

function soldier(id) {
  const m = M();
  m.box(-.1, .15, 0, .14, .3, .17, 0x2b3444, L(.85, .32)).box(.1, .15, 0, .14, .3, .17, 0x2b3444, L(-.85, .32));
  m.box(-.1, .04, -.03, .15, .09, .23, 0x171b22, L(.85, .32)).box(.1, .04, -.03, .15, .09, .23, 0x171b22, L(-.85, .32));
  m.box(0, .47, 0, .37, .36, .25, 0, { ...T, top: .88 });
  m.box(0, .47, .17, .26, .26, .12, 0x39455a);
  m.box(0, .34, 0, .38, .06, .26, 0x20262f);
  m.box(-.2, .5, -.12, .11, .12, .3, 0, T).box(.2, .5, -.12, .11, .12, .3, 0, T);
  m.ball(0, .8, 0, .19, .19, .19, 0xf2c39b);
  m.ball(0, .83, .01, .235, .22, .245, 0, { ...T, to: .56, m: 4, n: 9 }).cyl(0, .8, 0, .25, .05, 0, { ...T, n: 9 });
  gun(m, id, .08, .55, -.34, 1.15);
  return m.done();
}

function zombie(kind) {
  const m = M();
  const skin = kind === 'runner' ? 0xe8894a : 0x7fc25a, dark = kind === 'runner' ? 0xb85f2a : 0x5a9940;
  m.box(-.11, .16, 0, .15, .32, .17, 0x4a3b52, L(.9, .33)).box(.11, .16, 0, .15, .32, .17, 0x4a3b52, L(-.9, .33));
  m.box(0, .5, 0, .38, .38, .26, 0, { ...T, top: .9 });
  m.box(.08, .4, -.135, .14, .12, .01, dark);
  m.box(-.23, .58, -.2, .11, .11, .4, skin, L(.25, .58)).box(.23, .58, -.2, .11, .11, .4, skin, L(-.25, .58));
  m.box(0, .87, 0, .34, .33, .32, skin, { top: .9 });
  m.box(-.08, .9, -.165, .09, .09, .02, 0xffffff).box(.08, .9, -.165, .09, .09, .02, 0xffffff);
  m.box(-.08, .89, -.178, .04, .045, .01, 0xc0182b).box(.08, .89, -.178, .04, .045, .01, 0xc0182b);
  m.box(0, .77, -.165, .17, .05, .02, 0x3a1420);
  if (kind === 'runner') m.cyl(-.1, 1.1, 0, .05, .16, 0xfff0d0, { r2: .001, n: 5 }).cyl(.1, 1.1, 0, .05, .16, 0xfff0d0, { r2: .001, n: 5 });
  else m.box(0, 1.04, .03, .3, .05, .26, dark);
  return m.done();
}

function brute() {
  const m = M(), s = 0x8f6bd1, d = 0x6646a3;
  m.box(-.2, .2, 0, .27, .42, .3, 0x35304a, L(.6, .42)).box(.2, .2, 0, .27, .42, .3, 0x35304a, L(-.6, .42));
  m.box(0, .72, 0, .86, .66, .52, s, { top: 1.14 }).box(0, .55, -.25, .5, .3, .06, 0xb79be8);
  m.box(-.58, .7, -.04, .27, .72, .3, d, L(-.6, 1.0)).box(.58, .7, -.04, .27, .72, .3, d, L(.6, 1.0));
  m.box(-.58, .98, 0, .36, .24, .42, 0, T).box(.58, .98, 0, .36, .24, .42, 0, T);
  m.box(0, 1.2, -.08, .36, .34, .34, s).box(-.09, 1.24, -.26, .09, .06, .02, 0xffe34d).box(.09, 1.24, -.26, .09, .06, .02, 0xffe34d);
  m.box(0, 1.1, -.26, .22, .06, .02, 0x2a1238).box(-.07, 1.13, -.27, .04, .07, .02, 0xffffff).box(.07, 1.13, -.27, .04, .07, .02, 0xffffff);
  return m.done();
}

function ogre() {
  const m = M(), s = 0xd9483b, d = 0xa92f2a;
  m.box(-.24, .22, 0, .32, .46, .36, 0x3a2a24, L(.45, .45)).box(.24, .22, 0, .32, .46, .36, 0x3a2a24, L(-.45, .45));
  m.box(0, .5, 0, .78, .2, .54, 0xf0b429);
  m.box(0, .88, 0, .96, .66, .6, s, { top: 1.16 }).box(0, .8, -.3, .6, .38, .06, 0xee7a62);
  m.box(-.68, .84, -.05, .3, .8, .34, d, L(-.5, 1.15)).box(.68, .84, -.05, .3, .8, .34, d, L(.5, 1.15));
  m.ball(-.66, 1.2, 0, .28, .24, .3, 0x4d5564).ball(.66, 1.2, 0, .28, .24, .3, 0x4d5564);
  m.cyl(-.72, 1.46, 0, .07, .22, 0xdfe5ee, { r2: .001, n: 6 }).cyl(.72, 1.46, 0, .07, .22, 0xdfe5ee, { r2: .001, n: 6 });
  m.box(0, 1.42, -.08, .5, .44, .44, s);
  m.box(-.13, 1.48, -.31, .13, .08, .02, 0xffe34d).box(.13, 1.48, -.31, .13, .08, .02, 0xffe34d);
  m.box(-.13, 1.56, -.31, .18, .05, .03, 0x5c1512, { rx: 0 }).box(.13, 1.56, -.31, .18, .05, .03, 0x5c1512);
  m.box(0, 1.3, -.31, .34, .09, .02, 0x3d0b0b).box(-.12, 1.34, -.32, .06, .12, .03, 0xffffff).box(.12, 1.34, -.32, .06, .12, .03, 0xffffff);
  m.cyl(-.24, 1.74, -.04, .09, .34, 0xfff0d0, { r2: .001, n: 6 }).cyl(.24, 1.74, -.04, .09, .34, 0xfff0d0, { r2: .001, n: 6 });
  m.cyl(.7, .5, -.5, .1, .9, 0x6b4526, { axis: 'z', r2: .2, n: 7, limb: [.5, 1.15] });
  return m.done();
}
function mech() {
  const m = M(), s = 0x4f6078, d = 0x2f3b4d, y = 0xf0b429;
  for (const k of [-1, 1]) {
    m.box(k * .32, .28, 0, .26, .5, .34, d, L(k * .4, .55)).box(k * .32, .06, -.06, .38, .14, .56, y, L(k * .4, .55));
    m.cyl(k * .82, 1.0, -.25, .17, .95, d, { axis: 'z', n: 9 }).cyl(k * .82, 1.0, -.75, .2, .14, 0xe04a35, { axis: 'z', n: 9 });
    m.box(k * .8, 1.12, .05, .34, .4, .5, s).box(k * .8, 1.36, .05, .36, .08, .52, y);
    m.cyl(k * .3, 1.72, .22, .07, .5, d, { n: 6 });
  }
  m.box(0, .56, 0, .5, .16, .42, d).box(0, 1.0, 0, 1.06, .8, .72, s, { top: .82 });
  m.box(0, .95, -.37, .56, .34, .06, d).cyl(0, .95, -.41, .13, .06, 0xff5a3c, { axis: 'z' });
  m.box(0, 1.5, -.08, .5, .28, .46, d).box(0, 1.52, -.32, .4, .09, .03, 0xff3b2f);
  return m.done();
}
function crab() {
  const m = M(), s = 0xf0713a, d = 0xc04e22;
  m.ball(0, .72, 0, .95, .5, .66, s, { n: 11, m: 7 }).ball(0, .6, -.06, .8, .36, .62, 0xf9c9a0, { n: 10, from: .45 });
  for (const k of [-1, 1]) {
    for (let i = 0; i < 3; i++) m.box(k * (.92 + i * .02), .3, -.2 + i * .34, .16, .62, .15, d, L((i % 2 ? -1 : 1) * k * .4, .55));
    m.box(k * .95, .82, -.5, .22, .24, .5, d).ball(k * 1.0, .92, -.95, .33, .26, .4, s, { n: 8 }).box(k * .88, .94, -1.32, .12, .16, .3, 0xffe9d0).box(k * 1.12, .94, -1.3, .12, .16, .26, 0xffe9d0);
    m.cyl(k * .26, 1.24, -.3, .05, .34, d, { n: 6 }).ball(k * .26, 1.46, -.32, .15, .15, .15, 0xffffff).ball(k * .26, 1.45, -.44, .07, .08, .05, 0x1a1a22);
    m.cyl(k * .4, 1.18, .12, .1, .26, 0xffe34d, { r2: .001, n: 6 });
  }
  m.box(0, .66, -.64, .4, .08, .06, 0x5c1d0a);
  return m.done();
}

function tank(tier) {
  const m = M(), D = 0x23272f, G = 0x59616e;
  for (const k of [-1, 1]) {
    m.box(k * .42, .17, 0, .24, .3, 1.24, D, { top: .92 });
    for (let i = 0; i < 4; i++) m.cyl(k * .55, .15, -.42 + i * .28, .11, .05, G, { axis: 'x', n: 8 });
    m.box(k * .42, .35, 0, .28, .05, 1.26, 0, T);
  }
  m.box(0, .33, 0, .64, .3, 1.12, 0, { ...T, top: .92 }).box(0, .3, -.58, .56, .16, .1, G);
  m.box(0, .6, .06, .58, .28, .64, 0, { ...T, top: .8 }).cyl(.12, .77, .14, .12, .07, D);
  if (tier === 0) m.cyl(0, .6, -.62, .065, .8, G, { axis: 'z' }).cyl(0, .6, -1.0, .095, .14, D, { axis: 'z' });
  else for (const k of [-1, 1]) m.cyl(k * .14, .6, -.62, .06, .86, G, { axis: 'z' }).cyl(k * .14, .6, -1.02, .09, .14, D, { axis: 'z' });
  if (tier === 2) for (const k of [-1, 1]) {
    m.box(k * .4, .78, .1, .2, .22, .5, D);
    for (const j of [-.05, .05]) m.cyl(k * .4 + j, .8, -.17, .04, .06, 0xff5a3c, { axis: 'z', n: 6 });
  }
  if (tier) m.box(0, .34, .6, .5, .2, .1, 0xf0b429);
  return m.done();
}
function heli(tier) {
  const m = M(), D = 0x23272f, G = 0x59616e;
  m.ball(0, .4, -.15, .3, .28, .55, 0, { ...T, n: 9, m: 7 }).ball(0, .44, -.42, .23, .2, .3, 0x9fe0f5, { n: 8 });
  m.cyl(0, .46, .62, .1, .9, 0, { ...T, axis: 'z', r2: .05, n: 7 }).box(0, .66, 1.05, .05, .36, .2, 0, T).box(0, .5, 1.02, .42, .04, .14, D);
  for (const k of [-1, 1]) {
    m.box(k * .22, .02, -.12, .05, .05, .8, D).box(k * .2, .12, -.32, .04, .18, .04, D).box(k * .2, .12, .1, .04, .18, .04, D);
    m.box(k * .38, .33, 0, .3, .05, .22, D).cyl(k * .5, .27, -.05, .07, .42, tier ? 0xe04a35 : G, { axis: 'z', n: 7 });
    if (tier === 2) m.cyl(k * .66, .3, -.05, .07, .42, 0xf0b429, { axis: 'z', n: 7 });
  }
  m.cyl(0, .74, -.1, .05, .14, D, { n: 6 });
  return m.done();
}

const crateBox = (m, c, band) => {
  m.box(0, .5, 0, 1, 1, 1, c);
  for (const k of [-1, 1]) for (const j of [-1, 1]) m.box(k * .45, .5, j * .45, .14, 1.04, .14, band);
  for (const y of [.05, .95]) m.box(0, y, 0, 1.05, .12, 1.05, band);
  return m;
};

export function buildMeshes() {
  const o = {};
  for (const id of ['rifle', 'smg', 'shotgun', 'minigun', 'rocket', 'laser']) {
    o['s_' + id] = soldier(id);
    const g = M(); gun(g, id, 0, 0, 0, 2.6); o['g_' + id] = g.done();
  }
  o.grunt = zombie('grunt'); o.runner = zombie('runner'); o.brute = brute();
  o.ogre = ogre(); o.mech = mech(); o.crab = crab();
  for (let t = 0; t < 3; t++) { o['tank' + t] = tank(t); o['heli' + t] = heli(t); }
  o.rotor = M().box(0, 0, 0, 1.9, .02, .11, 0x23272f).box(0, 0, 0, .11, .02, 1.9, 0x23272f).done();
  o.crate = crateBox(M(), 0xc98b4a, 0x8a5a2b).done();
  o.crateBlue = crateBox(M(), 0x3b82d6, 0xe8edf5).done();
  o.tnt = M().cyl(0, .5, 0, .5, 1, 0xd9362b, { n: 14 }).cyl(0, .5, 0, .515, .3, 0xffe9c9, { n: 14 }).cyl(0, 1.02, 0, .46, .05, 0x8c1f18, { n: 14 }).cyl(0, 1.12, 0, .05, .2, 0x3a3a3a, { n: 6 }).done();
  o.post = M().box(0, 1.1, 0, .2, 2.2, .2, 0xf4f6fa).ball(0, 2.28, 0, .17, .17, .17, 0, T).box(0, .08, 0, .42, .16, .42, 0x39455a).done();
  o.cube = M().box(0, 0, 0, 1, 1, 1, 0, T).done();
  o.shell = M().ball(0, 0, 0, .13, .13, .22, 0x23272f, { n: 7, m: 5 }).done();
  o.missile = M().cyl(0, 0, 0, .07, .42, 0xf4f6fa, { axis: 'z', n: 7 }).cyl(0, 0, -.27, .07, .14, 0xe04a35, { axis: 'z', r2: .001, n: 7 }).box(0, 0, .18, .26, .02, .1, 0xe04a35).done();
  o.bomb = M().ball(0, 0, 0, .24, .45, .24, 0x39455a, { n: 8 }).box(0, .45, 0, .4, .22, .04, 0xe04a35).box(0, .45, 0, .04, .22, .4, 0xe04a35).done();
  o.jet = M().ball(0, 0, -.2, .26, .2, 1.3, 0x7d8a9c, { n: 8 }).box(0, 0, .2, 2.5, .05, .6, 0x5b6779, { top: .7 }).box(0, .05, .95, 1.0, .05, .3, 0x5b6779).box(-.22, .28, .9, .05, .45, .35, 0xe04a35).box(.22, .28, .9, .05, .45, .35, 0xe04a35).ball(0, .15, -.7, .15, .13, .4, 0x9fe0f5).done();
  // 半透明・発光用(法線は使わない)
  o.panel = M().box(0, .5, 0, 1, 1, .06, 0, T).done();
  o.disc = M().cyl(0, 0, 0, 1, .01, 0, { ...T, n: 28 }).done();
  o.lane = M().box(0, 0, 0, 1, .01, 1, 0, T).done();
  o.bolt = M().box(0, 0, 0, 1, 1, 1, 0, T).done();
  o.glow = M().ball(0, 0, 0, 1, 1, 1, 0, { ...T, n: 10, m: 7 }).done();
  // 景色
  o.cactus = M().cyl(0, .9, 0, .24, 1.8, 0x5fa052, { r2: .2, n: 8 }).cyl(-.42, .95, 0, .13, .5, 0x5fa052, { axis: 'x', n: 7 }).cyl(-.6, 1.25, 0, .13, .7, 0x5fa052, { n: 7 }).cyl(.4, .7, 0, .12, .5, 0x5fa052, { axis: 'x', n: 7 }).cyl(.56, .95, 0, .12, .6, 0x5fa052, { n: 7 }).done();
  o.rock = M().ball(0, .25, 0, .9, .75, .7, 0, { ...T, n: 6, m: 4 }).ball(.6, .15, .3, .5, .45, .5, 0, { ...T, n: 5, m: 4 }).done();
  o.tree = M().cyl(0, .6, 0, .16, 1.2, 0x7a4f2b, { n: 6 }).ball(0, 1.75, 0, .95, .85, .95, 0, { ...T, n: 8, m: 6 }).ball(.45, 1.35, .3, .6, .5, .6, 0, { ...T, n: 7, m: 5 }).done();
  o.pine = M().cyl(0, .3, 0, .15, .6, 0x5f3f26, { n: 6 }).cyl(0, 1.0, 0, .95, 1.1, 0, { ...T, r2: .25, n: 8 }).cyl(0, 1.75, 0, .7, 1.0, 0, { ...T, r2: .12, n: 8 }).cyl(0, 2.4, 0, .45, .9, 0xffffff, { r2: .001, n: 8 }).done();
  o.spire = M().cyl(0, 1.1, 0, .7, 2.4, 0x2b2230, { r2: .08, n: 6 }).cyl(.6, .5, .2, .4, 1.2, 0x3a2d3f, { r2: .05, n: 5 }).cyl(0, .06, 0, .85, .12, 0xff7a2a, { n: 7 }).done();
  o.buoy = M().cyl(0, .2, 0, .6, .4, 0xe04a35, { n: 10 }).cyl(0, .9, 0, .3, 1.1, 0xf4f6fa, { r2: .12, n: 8 }).ball(0, 1.55, 0, .16, .16, .16, 0xffe34d).done();
  o.tower = M().box(0, 2.6, 0, .5, 7, .5, 0, T).box(0, 6.2, 0, .8, .3, .8, 0xf4f6fa).done();
  return o;
}
export const SETS = {
  glass: ['disc', 'lane', 'panel', 'bolt'], glow: ['glow'],
};
SETS.of = (meshes) => ({ solid: Object.keys(meshes).filter((k) => !SETS.glass.includes(k) && !SETS.glow.includes(k)), glass: SETS.glass, glow: SETS.glow });
