// ============================================================
//  models.js — 箱・円柱・球を組み合わせて作るモデル(画像・外部素材なし)
//  すべて -z(奥)を向く。tint=1 の面は描画時に渡す色で塗られる。
// ============================================================
import { HEROES } from './premium.js';
import { addBosses } from './bosses.js';
import { addCastle } from './castle.js';

const hex = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
let LITE = false;       // true=影・低速端末用の簡易版を作る
class Mesh {
  constructor() { this.v = []; }
  tri(a, b, c, na, nb, nc, col, tint, limb) {
    for (const [p, n] of [[a, na], [b, nb], [c, nc]]) this.v.push(...p, ...n, ...col, tint, ...limb);
  }
  quad(a, b, c, d, n, col, t, l) { this.tri(a, b, c, n, n, n, col, t, l); this.tri(a, c, d, n, n, n, col, t, l); }
  /** 中心(x,y,z) 大きさ(w,h,d)。top で上面をすぼめる */
  box(x, y, z, w, h, d, c, o = {}) {
    const { tint = 0, limb = [0, 0], top = 1, rx = 0 } = o;
    const col = tint > 0 ? [1, 1, 1] : hex(c);
    const X = w / 2, Y = h / 2, Z = d / 2, s = Math.sin(rx), k = Math.cos(rx);
    const P = (i, j, m) => { const f = j > 0 ? top : 1, py = j * Y, pz = m * Z * f; return [x + i * X * f, y + py * k - pz * s, z + py * s + pz * k]; };
    const N = (a, b, e) => [a, b * k - e * s, b * s + e * k];
    const e = Math.min(w, h, d) * .24;
    if (!LITE && Math.min(w, h, d) > .055 && !o.flat) {      // 角を落として法線をなめらかに繋ぐ=丸みのある見た目
      const V = (i, j, m, ax) => {
        const px = i * (X - (ax === 0 ? 0 : e)), py = j * (Y - (ax === 1 ? 0 : e)), pz = m * (Z - (ax === 2 ? 0 : e));
        const f = 1 + (top - 1) * (py / Y + 1) / 2, zz = pz * f;
        return [x + px * f, y + py * k - zz * s, z + py * s + zz * k];
      };
      const A = [N(1, 0, 0), N(0, 1, 0), N(0, 0, 1)], n = (ax, sg) => A[ax].map((v) => v * sg), S = [-1, 1];
      const at = (ax, sa, sb, sc) => { const q = [0, 0, 0]; q[ax] = sa; q[(ax + 1) % 3] = sb; q[(ax + 2) % 3] = sc; return q; };
      for (let ax = 0; ax < 3; ax++) for (const g of S) {
        const c4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => V(...at(ax, g, u, v), ax));
        this.quad(...c4, n(ax, g), col, tint, limb);
        const bx = (ax + 1) % 3;
        for (const g2 of S) {
          const p = at(ax, g, g2, -1), q = at(ax, g, g2, 1), n1 = n(ax, g), n2 = n(bx, g2);
          const a1 = V(...p, ax), a2 = V(...q, ax), b1 = V(...p, bx), b2 = V(...q, bx);
          this.tri(a1, a2, b2, n1, n1, n2, col, tint, limb); this.tri(a1, b2, b1, n1, n2, n2, col, tint, limb);
        }
      }
      for (const i of S) for (const j of S) for (const m of S) this.tri(V(i, j, m, 0), V(i, j, m, 1), V(i, j, m, 2), n(0, i), n(1, j), n(2, m), col, tint, limb);
      return this;
    }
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
    const { tint = 0, limb = [0, 0], r2 = r, axis = 'y' } = o, n = LITE ? Math.min(6, o.n || 6) : Math.round((o.n || 10) * 1.3);
    const col = tint > 0 ? [1, 1, 1] : hex(c);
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
  /** 向きを法線に合わせて張る三角形 */
  face(a, b, c, na, nb, nc, col, t, l) {
    const u = sub3(b, a), v = sub3(c, a), g = cross3(u, v);
    if (g[0] * (na[0] + nb[0] + nc[0]) + g[1] * (na[1] + nb[1] + nc[1]) + g[2] * (na[2] + nb[2] + nc[2]) < 0) this.tri(a, c, b, na, nc, nb, col, t, l); else this.tri(a, b, c, na, nb, nc, col, t, l);
  }
  /** 点列 [x,y,z,半径] をなめらかに繋ぐ管。角・首・尾・腕。hard で結晶のような面取り、k で縦つぶし */
  tube(pts, c, o = {}) {
    const { tint = 0, limb = [0, 0], k = 1, hard = 0 } = o, col = hex(c), n = LITE ? Math.min(5, o.n || 5) : hard ? o.n || 6 : Math.round((o.n || 8) * 1.4);
    let P = pts;
    if (!LITE && !hard && pts.length > 2) {                        // Catmull-Rom で曲線に
      P = []; const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
      for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 3; j++) { const t = j / 3, a = at(i - 1), b = at(i), d = at(i + 1), e = at(i + 2); P.push(b.map((_, q) => { const v = .5 * (2 * b[q] + (d[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * d[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * d[q] + e[q]) * t * t * t); return q === 3 ? Math.max(0, v) : v; })); }
      P.push(pts.at(-1));
    }
    let U = null;
    const rings = P.map((p, i) => {
      const T = unit(sub3(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]));
      const ref = U || (Math.abs(T[0]) > .9 ? [0, 0, 1] : [1, 0, 0]), d = ref[0] * T[0] + ref[1] * T[1] + ref[2] * T[2];
      U = unit(ref.map((v, q) => v - T[q] * d));
      const V = cross3(T, U), r = [];
      for (let j = 0; j <= n; j++) { const a = j / n * 6.2832, x = Math.cos(a), y = Math.sin(a), N = U.map((u, q) => u * x + V[q] * y / k); r.push({ p: U.map((u, q) => p[q] + (u * x + V[q] * y * k) * p[3]), n: unit(N) }); }
      return { r, T };
    });
    const flat = (a, b, c2, w) => { const g = unit(cross3(sub3(b, a), sub3(c2, a))); return g[0] * w[0] + g[1] * w[1] + g[2] * w[2] < 0 ? g.map((v) => -v) : g; };
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
      const a = rings[i].r[j], b = rings[i].r[j + 1], d = rings[i + 1].r[j], e = rings[i + 1].r[j + 1], f0 = P[i][3] > .001, f1 = P[i + 1][3] > .001;
      const w = [0, 1, 2].map((q) => a.n[q] + b.n[q]);
      if (f0) { const g = hard && flat(a.p, b.p, f1 ? e.p : d.p, w); this.face(a.p, b.p, e.p, g || a.n, g || b.n, g || e.n, col, tint, limb); }
      if (f1) { const g = hard && flat(d.p, e.p, a.p, w); this.face(a.p, e.p, d.p, g || a.n, g || e.n, g || d.n, col, tint, limb); }
    }
    for (const [i, s] of [[0, -1], [rings.length - 1, 1]]) if (P[i][3] > .001) { const N = rings[i].T.map((v) => v * s); for (let j = 0; j < n; j++) this.face(P[i].slice(0, 3), rings[i].r[j].p, rings[i].r[j + 1].p, N, N, N, col, tint, limb); }
    return this;
  }
  /** 中央が盛り上がった刃・装甲板。中心 o、軸 A・B、輪郭 pts、厚み th */
  plate(o3, A, B2, pts, th, c, o = {}) {
    const { tint = 0, limb = [0, 0] } = o, col = hex(c), N = unit(cross3(A, B2)), p = pts.map(([u, v]) => o3.map((q, i) => q + A[i] * u + B2[i] * v));
    const mid = [0, 1, 2].map((i) => p.reduce((s, q) => s + q[i], 0) / p.length);
    for (const s of [-1, 1]) {
      const top = mid.map((v, i) => v + N[i] * th * s);
      p.forEach((a, i) => { const b = p[(i + 1) % p.length]; let g = unit(cross3(sub3(b, a), sub3(top, a))); if ((g[0] * N[0] + g[1] * N[1] + g[2] * N[2]) * s < 0) g = g.map((v) => -v); this.face(a, b, top, g, g, g, col, tint, limb); });
    }
    return this;
  }
  /** 両面の膜(翼) */
  sheet(a, b, c3, c, o = {}) {
    const g = unit(cross3(sub3(b, a), sub3(c3, a)));
    for (const s of [-1, 1]) { const n = g.map((v) => v * s); this.face(a, b, c3, n, n, n, hex(c), o.tint || 0, o.limb || [0, 0]); }
    return this;
  }
  /** 楕円体。from/to で縦方向の範囲(0=上端 1=下端) */
  ball(x, y, z, rx, ry, rz, c, o = {}) {
    const { tint = 0, limb = [0, 0], from = 0, to = 1 } = o, n = LITE ? 6 : Math.round((o.n || 8) * 1.5), m = LITE ? 4 : Math.round((o.m || 6) * 1.35);
    const col = tint > 0 ? [1, 1, 1] : hex(c);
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

function body(m) {
  const W = 0x2f3a4c, B = 0x181c24;
  for (const k of [-1, 1]) {
    const l = L(-k * .85, .34);
    m.box(k * .1, .22, 0, .155, .26, .18, W, l).box(k * .1, .2, -.09, .11, .08, .03, B, l);           // 脚・膝当て
    m.box(k * .1, .05, -.035, .16, .11, .25, B, l);                                                     // ブーツ
  }
  m.box(0, .48, 0, .38, .36, .26, 0, { ...T, top: .86 });
  m.box(0, .5, -.12, .29, .23, .07, W).box(-.08, .43, -.165, .09, .09, .04, 0x57667d).box(.08, .43, -.165, .09, .09, .04, 0x57667d);   // ベスト・弾倉
  m.box(0, .33, 0, .39, .065, .27, 0x6b4a2c).box(0, .33, -.137, .07, .06, .02, 0xe2b13c);              // ベルト
}
function soldier(id) {
  const m = M();
  body(m);
  m.box(0, .5, .18, .28, .28, .13, 0x44526a).cyl(0, .67, .18, .055, .27, 0x7a8aa3, { axis: 'x', n: 8 }).cyl(.1, .74, .2, .011, .3, 0x181c24, { n: 5 });   // 背のう・寝袋・無線
  for (const k of [-1, 1]) {
    m.ball(k * .215, .6, 0, .085, .08, .095, 0, T).box(k * .2, .53, -.14, .095, .1, .26, 0, T);
    m.ball(k * .16, .53, -.29, .052, .052, .052, 0xf2c39b, { n: 6, m: 4 });
  }
  m.ball(0, .8, 0, .185, .185, .185, 0xf2c39b).box(0, .81, -.175, .2, .055, .05, 0x20303f);
  m.ball(0, .83, .01, .24, .225, .25, 0, { ...T, to: .55, m: 5, n: 10 }).cyl(0, .802, 0, .262, .035, 0, { ...T, n: 12, r2: .25 });
  m.box(0, .875, -.215, .17, .07, .05, 0x20303f).box(0, .86, .02, .5, .028, .06, 0x2a3546, { flat: 1 });   // ゴーグル・バンド
  gun(m, id, .08, .55, -.34, 1.15);
  return m.done();
}

// 英雄: 兵士より大きく、マントや兜・武器で見分ける
function hero(id) {
  const m = M(), G = 0xf0c04a, D = 0x23272f, S = 0xdfe6ef, hair = { hayate: 0x3b2a1c, minato: 0x6b4a8a, goro: 0x2b2b2b, rei: 0xe8eef7, galdo: 0x5a3a22, kaede: 0x7a2f2a, homura: 0xff7a1f, raika: 0xf6e36a, midas: 0xfff0c0 }[id];
  body(m);
  m.box(0, .5, .19, .5, .1, .06, G);
  m.box(0, .37, .29, .6, .56, .06, 0, { ...T, top: .72, rx: .3 }).box(0, .125, .372, .61, .05, .065, G, { rx: .3 });       // マント
  for (const k of [-1, 1]) {
    m.ball(k * .25, .63, 0, .125, .1, .14, G).ball(k * .25, .65, 0, .1, .1, .115, 0, T);
    m.box(k * .22, .52, -.14, .1, .11, .26, 0, T).box(k * .22, .52, -.22, .12, .12, .11, G).ball(k * .17, .53, -.3, .055, .055, .055, 0xf2c39b);
  }
  m.box(0, .52, -.155, .1, .1, .04, G).ball(0, .52, -.18, .035, .035, .03, 0x4be3ff);
  m.ball(0, .82, 0, .19, .195, .19, 0xf2c39b);
  for (const k of [-1, 1]) m.box(k * .07, .83, -.18, .045, .06, .02, 0x1d2430);
  m.ball(0, .86, .025, .215, .2, .215, hair, { to: .56 });
  if (id === 'hayate') { gun(m, 'smg', .14, .55, -.36, 1.2); m.box(0, .78, .02, .42, .07, .42, 0x35c46a).box(.12, .72, .28, .08, .06, .26, 0x35c46a); }
  if (id === 'minato') { gun(m, 'laser', .1, .55, -.36, 1); m.box(0, 1.0, -.02, .34, .1, .3, 0xffffff).box(0, 1.01, -.18, .12, .035, .02, 0xe04a35).box(0, 1.01, -.18, .035, .1, .02, 0xe04a35); }
  if (id === 'goro') { gun(m, 'rocket', .14, .58, -.3, 1.2); m.ball(0, .87, .01, .245, .2, .25, 0xffc21f, { to: .54 }).cyl(0, .85, -.05, .27, .03, 0xffc21f); }
  if (id === 'rei') { gun(m, 'rifle', .08, .57, -.42, 1.7); m.box(0, .7, .19, .16, .34, .08, hair).box(.07, .84, -.19, .1, .09, .05, D).ball(.07, .84, -.225, .03, .03, .02, 0xff4b4b); }
  if (id === 'galdo') { gun(m, 'shotgun', .2, .55, -.36, 1.3); m.box(-.2, .46, -.44, .56, .72, .07, 0x6c7890, { top: .9 }).box(-.2, .5, -.485, .12, .46, .03, G).box(-.2, .56, -.485, .38, .11, .03, G); }
  if (id === 'kaede') { gun(m, 'smg', .14, .55, -.36, 1.3); m.box(0, .5, .32, .34, .4, .16, D); for (const k of [-1, 1]) m.cyl(k * .13, .3, .32, .06, .2, 0xff8a3d, { r2: .08 }).box(k * .42, .64, .3, .46, .06, .2, S); }
  if (id === 'homura') { m.cyl(.2, .62, -.34, .025, 1.1, D, { n: 7 }).ball(.2, 1.24, -.34, .14, .2, .14, 0xffd23d).ball(.2, 1.2, -.34, .19, .17, .19, 0xff5a1f); for (const [x, y] of [[-.12, .2], [0, .3], [.12, .2]]) m.cyl(x, .92 + y / 2, .02, .08, y + .1, 0xff5a1f, { r2: .001, n: 7 }); }
  if (id === 'raika') { m.cyl(.2, .62, -.34, .025, 1.2, S, { n: 7 }).box(.24, 1.3, -.34, .06, .26, .05, 0xf6e36a, { rx: .4 }).box(.16, 1.14, -.34, .06, .26, .05, 0xf6e36a, { rx: -.4 }); for (const k of [-1, 1]) m.cyl(k * .16, 1.08, 0, .055, .26, 0xf6e36a, { r2: .001, n: 6 }); }
  if (id === 'midas') { gun(m, 'minigun', .14, .55, -.36, 1.4); m.cyl(0, 1.03, .01, .2, .1, G, { r2: .215 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; m.cyl(Math.sin(a) * .19, 1.13, .01 + Math.cos(a) * .19, .045, .14, G, { r2: .001, n: 5 }); } m.ball(0, 1.03, -.21, .04, .04, .03, 0xff3b5c); }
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
  m.box(.1, .52, -.14, .07, .2, .02, skin, { flat: 1 }).box(-.1, .34, -.1, .12, .1, .08, 0x3a2f42).ball(-.14, .97, -.1, .07, .05, .06, dark, { n: 6, m: 4 });
  for (let i = -1; i < 2; i++) m.box(i * .045, .765, -.18, .025, .04, .02, 0xfff6dc, { flat: 1 });
  if (kind === 'runner') m.cyl(-.1, 1.1, 0, .05, .16, 0xfff0d0, { r2: .001, n: 5 }).cyl(.1, 1.1, 0, .05, .16, 0xfff0d0, { r2: .001, n: 5 });
  else m.box(0, 1.04, .03, .3, .05, .26, dark);
  return m.done();
}

function brute() {
  const m = M(), s = 0x8f6bd1, d = 0x6646a3;
  m.box(-.2, .2, 0, .27, .42, .3, 0x35304a, L(.6, .42)).box(.2, .2, 0, .27, .42, .3, 0x35304a, L(-.6, .42));
  m.box(0, .72, 0, .86, .66, .52, s, { top: 1.14 }).box(0, .55, -.25, .5, .3, .06, 0xb79be8);
  m.box(-.58, .7, -.04, .27, .72, .3, d, L(-.6, 1.0)).box(.58, .7, -.04, .27, .72, .3, d, L(.6, 1.0));
  for (const k of [-1, 1]) { m.cyl(k * .58, 1.16, 0, .06, .2, 0xe8edf5, { r2: .001, n: 6 }).box(k * .58, .36, -.06, .32, .16, .34, 0x4a4f5e).cyl(k * .12, 1.42, -.05, .05, .2, 0xfff0d0, { r2: .001, n: 6 }); }
  m.box(0, .95, -.3, .9, .09, .05, 0x6b4526).box(0, .95, -.33, .16, .16, .05, 0xd8a52e);
  m.box(-.58, .98, 0, .36, .24, .42, 0, T).box(.58, .98, 0, .36, .24, .42, 0, T);
  m.box(0, 1.2, -.08, .36, .34, .34, s).box(-.09, 1.24, -.26, .09, .06, .02, 0xffe34d).box(.09, 1.24, -.26, .09, .06, .02, 0xffe34d);
  m.box(0, 1.1, -.26, .22, .06, .02, 0x2a1238).box(-.07, 1.13, -.27, .04, .07, .02, 0xffffff).box(.07, 1.13, -.27, .04, .07, .02, 0xffffff);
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
  m.box(0, .51, -.42, .3, .05, .2, D).cyl(-.17, .84, .2, .012, .5, D, { n: 5 }).box(.12, .8, -.02, .07, .07, .26, G);
  for (const k of [-1, 1]) m.ball(k * .24, .38, -.6, .055, .055, .04, 0xfff2b0).box(k * .3, .66, .26, .1, .16, .22, G);
  m.box(0, .62, .44, .42, .16, .12, 0x57667d);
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

export function buildMeshes(lite = false) {
  LITE = lite;
  const o = {};
  for (const id of ['rifle', 'smg', 'shotgun', 'minigun', 'rocket', 'laser']) {
    o['s_' + id] = soldier(id);
    const g = M(); gun(g, id, 0, 0, 0, 2.6); o['g_' + id] = g.done();
  }
  o.grunt = zombie('grunt'); o.runner = zombie('runner'); o.brute = brute();
  addBosses(o, M); addCastle(o, M, lite);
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
  for (const id in HEROES) o['h_' + id] = hero(id);
  o.coin = M().cyl(0, 0, 0, .3, .08, 0xffc21f, { axis: 'z', n: 14 }).cyl(0, 0, 0, .2, .1, 0xffe27a, { axis: 'z', n: 12 }).done();
  o.casing = M().cyl(0, 0, 0, .025, .1, 0xe2b13c, { axis: 'z', n: 6 }).done();
  o.puff = M().ball(0, 0, 0, 1, 1, 1, 0, { ...T, n: 8, m: 6 }).done();
  o.lamp = M().cyl(0, 1.9, 0, .07, 3.8, 0x6d7a8c, { n: 8 }).box(.45, 3.75, 0, 1, .07, .1, 0x6d7a8c).box(.85, 3.69, 0, .34, .08, .18, 0xfff6cf).box(0, .12, 0, .3, .24, .3, 0x4a5566).done();
  o.barrier = M().box(0, .3, 0, .42, .6, 1.5, 0xd5dbe2, { top: .72 }).box(0, .34, 0, .4, .14, 1.52, 0, T).done();
  o.wreck = M().box(0, .42, 0, 1.05, .42, 2.1, 0, T).box(0, .78, .1, .9, .36, 1.05, 0, { ...T, top: .8 }).box(0, .79, .1, .93, .24, .8, 0x26313d).box(0, .45, -1.05, .8, .14, .05, 0x23272f).cyl(-.5, .2, -.65, .22, .16, 0x1c2027, { axis: 'x' }).cyl(.5, .2, -.65, .22, .16, 0x1c2027, { axis: 'x' }).cyl(-.5, .2, .65, .22, .16, 0x1c2027, { axis: 'x' }).cyl(.5, .2, .65, .22, .16, 0x1c2027, { axis: 'x' }).done();
  o.crates = M().box(0, .4, 0, .8, .8, .8, 0x8a6a42).box(.5, .3, .75, .6, .6, .6, 0x6f7f4c).box(0, .95, .1, .5, .3, .5, 0x6f7f4c).done();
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
export const SETS = { glass: ['path', 'disc', 'lane', 'panel', 'puff'], lit: ['bolt'], glow: ['glow'] };
SETS.of = (meshes) => ({ solid: Object.keys(meshes).filter((k) => !['glass', 'lit', 'glow'].some((s) => SETS[s].includes(k))), glass: SETS.glass, lit: SETS.lit, glow: SETS.glow });
