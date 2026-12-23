// ============================================================
//  scene.js — シミュレーションの状態を3Dで描く(ゲームの判定はしない)
// ============================================================
import * as B from './balance.js';
import { mat } from './gl.js';
import { SETS } from './models.js';
import { HEROES, SKINS } from './premium.js';
import { BOSSES, armPhase } from './bosses.js';

export const hex = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
export const THEMES = [
  { g1: 0xe9c07a, g2: 0xd9a45c, road: 0x7d7468, curb: 0xe8653a, fog: 0xfbe3b8, sun: [.78, .72, .58], amb: [.5, .5, .56], kind: 0, props: ['cactus', 'rock', 'rock'], tint: 0xc98f55, sky: 0x4f9fe0, hill: 0xb9703f },
  { g1: 0x1f9fc4, g2: 0x4cc4d8, road: 0x8b98a6, curb: 0xf0b429, fog: 0xc9ecf7, sun: [.78, .76, .68], amb: [.5, .55, .62], kind: 1, props: ['buoy', 'tower'], tint: 0xe04a35, sky: 0x2f86dd, hill: 0x3d7f9c },
  { g1: 0x6fae4a, g2: 0x558f3a, road: 0x8d7b62, curb: 0x4f8a3c, fog: 0xd3efc4, sun: [.76, .74, .56], amb: [.48, .54, .5], kind: 0, props: ['tree', 'tree', 'rock'], tint: 0x4c9a3f, sky: 0x3f9be8, hill: 0x3f7a4a },
  { g1: 0xf1f7fc, g2: 0xd4e4f0, road: 0x8696a8, curb: 0x3f8fd0, fog: 0xe4f1fa, sun: [.68, .68, .68], amb: [.52, .57, .66], kind: 0, props: ['pine', 'pine', 'rock'], tint: 0x4f8f7a, sky: 0x5f9fe0, hill: 0x7f9fc4 },
  { g1: 0x3b2c35, g2: 0xf2602a, road: 0x5d5058, curb: 0xd9362b, fog: 0xd97a4e, sun: [.85, .62, .46], amb: [.5, .44, .48], kind: 2, props: ['spire', 'rock', 'spire'], tint: 0x3d2f38, sky: 0x4a1f38, hill: 0x3a1a28 },
].map((t) => { for (const k of ['g1', 'g2', 'road', 'curb', 'fog', 'tint', 'sky', 'hill']) t[k] = hex(t[k]); return t; });

export const LEVEL_COLORS = [0x3d8bff, 0x12bccb, 0xffa51f, 0xa259f0, 0xe8eef6, 0xffd23d, 0xff6fae, 0x4457c9, 0x8fe0ff, 0x3a4252].map(hex);
export const levelColor = (lv) => LEVEL_COLORS[(Math.max(1, lv) - 1) % LEVEL_COLORS.length];
export const tier = (lv) => (lv >= 9 ? 2 : lv >= 5 ? 1 : 0);
const GRUNT = [0xc44b6c, 0xb0436b, 0xd05a5a].map(hex);
const FONT = '"Hiragino Maru Gothic ProN","Arial Rounded MT Bold","M PLUS Rounded 1c",system-ui,sans-serif';

// 隊列(ひまわり配置)
const OFF = Array.from({ length: 160 }, (_, i) => { const a = i * 2.39996, r = 0.25 * Math.sqrt(i); return [Math.cos(a) * r, Math.sin(a) * r]; });
OFF.sort((a, b) => a[1] - b[1]);
const ORDER = OFF.map((o) => ({ x: o[0], z: o[1], r: Math.hypot(o[0], o[1]) }));

export class Scene {
  constructor(renderer, meshes, overlay) {
    this.r = renderer; this.o = overlay; this.ctx = overlay.getContext('2d');
    this.sets = SETS.of(meshes);
    this.parts = []; this.labels = []; this.rings = []; this.decals = []; this.bolts = []; this.beams = []; this.act = null; this.skin = null; this.scroll = 0;
    this.t = 0; this.shake = 0; this.camX = 0; this.dist = 0;
    this.quality = 1; this.res = 1;
    this.pos = [];
  }
  reset() { this.parts.length = 0; this.labels.length = 0; this.rings.length = 0; this.decals.length = 0; this.bolts.length = 0; this.shake = 0; this.pos.length = 0; this.camX = 0; this.jet = 0; this.bossDead = null; this.beams = []; this.act = null; this.landed = false; }

  resize(w, h, dpr) {
    this.w = w; this.h = h;
    this.r.high = this.quality > .72;       // 重い端末では発光と丸めを切る
    // 画面本来の細かさ(最大3倍)で描く。重ければまず解像度だけを下げ、それでも重い時に発光を切る
    const gl = Math.min(dpr, 3, Math.sqrt(5.2e6 / (w * h))) * this.res * this.quality; this.fine = gl;
    this.r.canvas.width = Math.round(w * gl); this.r.canvas.height = Math.round(h * gl);
    this.dpr = Math.min(dpr, 3);
    this.o.width = Math.round(w * this.dpr); this.o.height = Math.round(h * this.dpr);
  }
  setCam(eye, target, halfW, lift = 0, dist = 0) {
    const asp = this.w / this.h, d = dist || Math.hypot(eye[1], eye[2]);
    const tan = Math.max(0.52, halfW / d / asp);
    const p = mat.persp(tan, asp, 0.5, 220);
    p[9] = lift;                                   // 画面内の上下位置をずらす
    this.cam = { eye, vp: mat.mul(p, mat.look(eye, target)) };
    this.unit = this.h / 2 / tan;                  // 距離1のときの1単位のピクセル数
  }
  project(x, y, z) {
    const m = this.cam.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w < 0.5) return null;
    return { x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5) * this.w, y: (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5) * this.h, s: this.unit / w };
  }

  // ── 粒 ──
  burst(x, y, z, n, col, sp = 5, size = .14, glow = false) {
    if (this.parts.length > 420) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, e = Math.random() * 1.2, v = sp * (.4 + Math.random() * .8);
      const l = .35 + Math.random() * .4;
      this.parts.push({ x, y, z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + 1.5, vz: Math.sin(a) * Math.cos(e) * v, l, m: l, s: size * (.6 + Math.random() * .8), c: col, glow });
    }
  }
  smoke(x, y, z, n, s, col = [.32, .3, .3]) { if (this.parts.length < 380) for (let i = 0; i < n; i++) { const l = .5 + Math.random() * .6; this.parts.push({ x: x + (Math.random() - .5) * s, y, z: z + (Math.random() - .5) * s, vx: (Math.random() - .5) * 1.4, vy: 1.2 + Math.random() * 1.8, vz: (Math.random() - .5) * 1.4, l, m: l, s: s * (.35 + Math.random() * .3), c: col, smoke: true }); } }
  scorch(x, z, r) { if (this.decals.length > 7) this.decals.shift(); this.decals.push({ x, z, r, l: 5 }); }
  flash(x, y, z, r, col, l = .28) { if (this.parts.length < 500) this.parts.push({ x, y, z, vx: 0, vy: 0, vz: 0, l, m: l, s: r, c: col, ball: true }); }
  label(x, y, z, text, color, size = .8, l = .9) { if (this.labels.length > 26) this.labels.shift(); this.labels.push({ x, y, z, text, color, size, l, m: l }); }

  consume(events) {
    let kills = 0;
    for (const e of events) {
      switch (e.t) {
        case 'kill': if (kills++ < 10 || e.type === 'brute') if (kills < 7 || e.type === 'brute') this.parts.push({ x: e.x, y: .8, z: e.z, vx: (Math.random() - .5) * 3, vy: 6, vz: 0, l: .75, m: .75, s: e.type === 'brute' ? 1.3 : .75, coin: true }); if (kills < 5) this.smoke(e.x, .3, e.z, 1, .6, [.62, .8, .5]); this.burst(e.x, .5, e.z, e.type === 'brute' ? 22 : 4, e.type === 'runner' ? [.92, .55, .3] : e.type === 'brute' ? [.6, .45, .85] : [.55, .8, .4], e.type === 'brute' ? 7 : 4, e.type === 'brute' ? .26 : .15); break;
        case 'spark': this.burst(e.x, .7, e.z, 1, [1, .8, .3], 3, .07, true); break;
        case 'pop': this.flash(e.x, .4, e.z, .8, [1, .55, .15], .16); break;
        case 'boom': if (e.orb) { this.flash(e.x, .6, e.z, 1, this.heroCol || [1, .8, .3], .22); this.burst(e.x, .6, e.z, 4, this.heroCol || [1, .8, .3], 5, .1, true); break; } if (e.big) this.scorch(e.x, e.z, e.r * .6); this.smoke(e.x, .5, e.z, e.big ? 5 : 2, e.r * .9); this.burst(e.x, .4, e.z, e.big ? 12 : 4, [1, .62, .18], e.big ? 10 : 6, .1, true); this.flash(e.x, .4, e.z, e.r * .95, [1, .6, .2]); this.rings.push({ x: e.x, z: e.z, r: e.r * 1.15, l: .35, m: .35, c: [1, .85, .5] }); this.burst(e.x, .3, e.z, e.big ? 12 : 5, [.35, .3, .3], e.big ? 9 : 5, .2); this.shake = Math.max(this.shake, e.big ? .38 : .06); break;
        case 'gain': this.label(e.x, 3.1, 0, '+' + e.n, '#3dff8b', 1.15, 1.1); this.burst(e.x, .3, 0, 14, [.3, 1, .55], 5, .08, true); break;
        case 'loss': this.label(e.x, 1.5, e.z, '-' + e.n, '#ff4b4b', e.n > 9 ? 1.2 : .75, .8); if (e.n > 4) this.shake = Math.max(this.shake, .3); this.burst(e.x, .5, e.z, Math.min(10, 2 + e.n), [.25, .5, 1], 4, .13); break;
        case 'block': this.label(e.x, 1.6, e.z, 'ガード', '#8fe4ff', .7, .6); this.rings.push({ x: this.camAt || 0, z: 0, r: 2.6, l: .3, m: .3, c: [.4, .85, 1] }); break;
        case 'gate': if (e.op !== 'add' && e.op !== 'mul') { this.label(e.x, 2.2, 0, (e.op === 'rate' ? '連射' : '火力') + ' +' + e.v + '%', '#ffe34d', 1, 1.2); this.burst(e.x, .5, 0, 16, [1, .85, .3], 5, .13, true); } break;
        case 'crate': this.burst(e.x, .7, e.z, 16, e.kind === 'tnt' ? [.9, .25, .15] : [.75, .5, .25], 7, .24); if (e.kind === 'tnt') { this.scorch(e.x, e.z, 2.2); this.smoke(e.x, .6, e.z, 7, 2.6); this.burst(e.x, .5, e.z, 16, [1, .62, .18], 11, .13, true); this.flash(e.x, .5, e.z, 3.4, [1, .55, .15], .36); this.rings.push({ x: e.x, z: e.z, r: 4, l: .4, m: .4, c: [1, .8, .4] }); this.shake = Math.max(this.shake, .3); } break;
        case 'pierce': this.label(0, 3.4, 0, '貫通弾!', '#ff9a4d', 1.15, 1.5); this.burst(e.x, .8, e.z, 26, [1, .5, .15], 8, .16, true); break;
        case 'weapon': this.label(0, 3.4, 0, B.WEAPONS[e.w].name + ' 入手!', '#ffe34d', 1.05, 1.5); this.burst(0, .8, 0, 24, [1, .85, .3], 7, .15, true); break;
        case 'smash': this.burst(e.x, .7, e.z, 14, [.75, .5, .25], 6, .22); this.shake = .4; break;
        case 'crash': this.burst(e.x, .5, e.z, 3, [1, .6, .5], 4, .13); break;
        case 'warn': this.act = { t: 0, side: (this.side = !this.side) }; break;
        case 'slam': if (e.kind === 'lane') this.beams.push({ x: e.x, l: .5, c: this.bossCol || [1, .4, .1] }); this.rings.push({ x: e.x, z: e.z, r: 2.6, l: .4, m: .4, c: [1, .35, .2] }); this.flash(e.x, .2, e.z, 1.9, [1, .35, .15], .25); this.burst(e.x, .2, e.z, 14, [.45, .4, .4], 7, .24); this.shake = .42; break;
        case 'bolt': this.bolts.push({ x: e.x, z: e.z, l: .24, k: Math.random() * 9 }); this.flash(e.x, .4, e.z, 1.4, [.7, .5, 1], .2); this.burst(e.x, .4, e.z, 8, [.8, .7, 1], 7, .1, true); this.scorch(e.x, e.z, .9); break;
        case 'strike': this.jet = 1.5; break;
        case 'boss': this.landed = false; break;
        case 'summon': this.rings.push({ x: e.x, z: e.z, r: 6, l: .7, m: .7, c: this.bossCol || [1, .3, .1] }); this.shake = Math.max(this.shake, .3); break;
        case 'won': this.rings.push({ x: e.x, z: e.z, r: 9, l: .8, m: .8, c: [1, .85, .4] }); this.bossDead = { x: e.x, z: e.z, t: 0 }; this.shake = .8; break;
      }
    }
  }

  tick(dt) {
    this.t += dt;
    const sc = this.scroll * dt;
    for (const d of this.decals) { d.z += sc; d.l -= dt; }
    this.decals = this.decals.filter((d) => d.l > 0 && d.z < 9);
    for (const b of this.bolts) b.l -= dt;
    this.bolts = this.bolts.filter((b) => b.l > 0);
    for (const p of this.parts) p.z += sc;
    this.shake = Math.max(0, this.shake - dt * 1.4);
    for (const p of this.parts) { p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.ember) p.vx = Math.sin(this.t * 9 + p.z * 3) * .8; else if (p.smoke) { p.vx *= .97; p.vz *= .97; } else if (!p.ball) { p.vy -= 14 * dt; if (p.y < .05) { p.y = .05; p.vy *= -.35; p.vx *= .6; p.vz *= .6; } } }
    this.parts = this.parts.filter((p) => p.l > 0);
    for (const l of this.labels) { l.l -= dt; l.y += dt * 1.6; }
    this.labels = this.labels.filter((l) => l.l > 0);
    for (const r of this.rings) r.l -= dt;
    this.rings = this.rings.filter((r) => r.l > 0);
    if (this.jet > 0) this.jet -= dt;
    if (this.act && (this.act.t += dt) > 1.7) this.act = null;
    for (const q of this.beams) q.l -= dt;
    this.beams = this.beams.filter((q) => q.l > 0);
    const b = this.bossDead;
    if (b) { const n = Math.floor(b.t * 9); b.t += dt; if (Math.floor(b.t * 9) > n && b.t < 1.3) { const x = b.x + (Math.random() - .5) * 3, y = .6 + Math.random() * 2.6; this.flash(x, y, b.z, 1.5, [1, .6, .2], .3); this.burst(x, y, b.z, 9, [1, .75, .25], 8, .2, true); } }
  }

  props(th, dist) {
    const road = th.kind === 1 ? ['barrier'] : ['barrier', 'lamp', 'crates', 'wreck'];      // 道ばたの人工物
    for (let i = Math.floor((dist - 9) / 9.2); i <= (dist + 72) / 9.2; i++) for (const s of [-1, 1]) {
      const h = Math.abs(Math.sin(i * 71.7 + s * 19.3) * 9371.3) % 1, k = i % 2 ? 'lamp' : road[Math.floor(h * road.length)];
      if (th.kind === 1 && k === 'lamp' && i % 4 !== 1) continue;
      const far = k === 'wreck' ? 1.9 : k === 'crates' ? 1.7 : k === 'barrier' ? .95 : 1.0, c = th.curb;
      this.r.add(k, s * (B.ROAD + far), 0, dist - i * 9.2, k === 'lamp' ? (s > 0 ? Math.PI : 0) : k === 'barrier' ? 0 : h * 6, 1, 1, 1, c[0], c[1], c[2]);
    }
    const gap = 4.6, i0 = Math.floor((dist - 9) / gap), i1 = Math.floor((dist + 76) / gap);
    for (let i = i0; i <= i1; i++) for (const s of [-1, 1]) {
      const h = Math.abs(Math.sin(i * 127.1 + s * 311.7) * 43758.5) % 1, h2 = (h * 97.3) % 1;
      const kind = th.props[Math.floor(h * th.props.length)];
      const tower = kind === 'tower';
      if (tower && i % 4) continue;
      const k = tower ? 1 : .75 + h2 * .7;
      const x = s * (tower ? B.ROAD + 1.1 : B.ROAD + 2.2 + h2 * 5.5);
      const c = th.tint;
      this.r.add(kind, x, 0, dist - i * gap - h * 2, h * 6.28, k, k, k, c[0] * (.9 + h2 * .25), c[1] * (.9 + h2 * .25), c[2] * (.9 + h2 * .25));
    }
  }

  squad(n, cx, cz, weaponId, lv, moving, fire) {
    n = Math.min(n, 150);
    const sk = this.skin, c = sk ? hex(sk.col) : levelColor(lv), met = sk?.metal ? 2 : 1, R = this.r, need = n / 150;
    const lim = 0.25 * Math.sqrt(n - 1) + 0.001;
    let i = 0;
    for (const o of ORDER) {
      if (o.r > lim) continue;
      const p = moving ? this.t * 13 + i * 1.7 : 0;
      const bob = moving ? Math.abs(Math.cos(p)) * .06 : Math.sin(this.t * 3 + i) * .008;
      R.add('s_' + weaponId, cx + o.x, bob, cz + o.z, 0, .86, .86, .86, c[0], c[1], c[2], met, 0, p);
      if (fire && (i * 7 + Math.floor(this.t * 24)) % 11 === 0) R.add('glow', cx + o.x + .07, .52 + bob, cz + o.z - .72, 0, .2, .2, .34, 1, .75, .3, 1);
      i++;
    }
    return need;
  }
  vehicle(kind, lv, x, z, t, alt = 2.1) {
    if (!lv) return;
    const sk = this.skin, c = sk ? hex(sk.col) : levelColor(lv), met = sk?.metal ? 2 : 1, T = tier(lv), R = this.r;
    if (kind === 'tank') R.add('tank' + T, x, Math.abs(Math.sin(t * 9)) * .015, z, 0, 1.05, 1.05, 1.05, c[0], c[1], c[2], met);
    else { const y = alt + Math.sin(t * 2.2) * .12; R.add('heli' + T, x, y, z, Math.sin(t * 1.3) * .08, 1, 1, 1, c[0], c[1], c[2], met); R.add('rotor', x, y + .82, z - .1, t * 27, 1, 1, 1, 1, 1, 1); }
  }

  hero(id, x, z, s, moving) {
    if (!id) return;
    const c = hex(HEROES[id].col), rank = HEROES[id].rank, R = this.r, p = moving ? this.t * 12 : 0;
    this.heroCol = c;
    R.add('h_' + id, x, moving ? Math.abs(Math.cos(p)) * .06 : 0, z, 0, s, s, s, c[0], c[1], c[2], rank === 'SSR' ? 1.6 : 1.2, 0, p);
    R.add('disc', x, .03, z, 0, s * .62, 1, s * .62, c[0], c[1], c[2], .3 + .12 * Math.sin(this.t * 4));
    if (rank === 'SSR') for (let i = 0; i < 5; i++) { const a = this.t * 2 + i * 1.257, y = (this.t * .7 + i * .37) % 1.6; R.add('glow', x + Math.cos(a) * s * .6, y, z + Math.sin(a) * s * .6, 0, .07, .07, .07, c[0], c[1], c[2], 1 - y / 1.7); }
  }

  // ── 基地画面 ──
  drawHome(meta, dt, top) {
    this.tick(dt);
    const th = THEMES[B.worldOf(meta.d.stage)], R = this.r;
    const lift = 1 - 2 * (top / this.h) * .56;      // 部隊が画面上部の空きに収まるように
    this.setCam([Math.sin(this.t * .22) * 1.4, 3.7, 7.4], [0, .7, 0], 3.7, -lift);
    this.dist += dt * 3; this.scroll = 3;
    this.skin = meta.d.skin === 'normal' ? null : SKINS[meta.d.skin];
    R.begin();
    this.props(th, this.dist);
    this.squad(12, 0, .2, 'rifle', meta.best('trooper'), true, false);
    this.hero(meta.d.hero, 0, 1.75, 1.25, true);
    this.vehicle('tank', meta.best('tank'), 1.95, .2, this.t);
    this.vehicle('heli', meta.best('heli'), -2, .3, this.t, .75);
    this.fx();
    R.render(this.cam, th, this.sets, this.dist, this.t, B.ROAD);
    const c = this.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.o.width, this.o.height);
  }

  fx() {
    const R = this.r;
    for (const p of this.parts) {
      const k = p.l / p.m;
      if (p.casing) { R.add('casing', p.x, p.y, p.z, p.l * 20, 1, 1, 1, 1, 1, 1); continue; }
      if (p.coin) { R.add('coin', p.x, p.y, p.z, this.t * 11 + p.x, p.s, p.s, p.s, 1, 1, 1, 1, .2); continue; }
      if (p.smoke) { const s = p.s * (1.5 - k * .8); R.add('puff', p.x, p.y, p.z, 0, s, s, s, ...p.c, k * .34); continue; }
      if (p.ember) { R.add('glow', p.x, p.y, p.z, 0, p.s, p.s * 1.6, p.s, ...p.c, k * .9); continue; }
      if (p.ball) { const s = p.s * (1.15 - k * .55); R.add('glow', p.x, p.y, p.z, 0, s, s * .8, s, ...p.c, k * .8); R.add('glow', p.x, p.y, p.z, 0, s * .5, s * .45, s * .5, 1, .95, .8, k * .8); }
      else if (p.glow) R.add('bolt', p.x, p.y, p.z, p.l * 9, p.s, p.s, p.s, ...p.c, k);
      else { const s = p.s * Math.min(1, k * 1.6); R.add('cube', p.x, p.y, p.z, p.l * 9, s, s, s, ...p.c); }
    }
    for (const r of this.rings) { const k = 1 - r.l / r.m, s = r.r * (.3 + .7 * k); R.add('disc', r.x, .06, r.z, 0, s, 1, s, ...r.c, .5 * (1 - k)); }
  }

  // ボス: 腕の振り上げ、目と炉心の発光、怒り(体力半分以下)
  boss(bs, dead) {
    const R = this.r, D = BOSSES[bs.kind], s = bs.scale || (bs.big ? 3.55 : 3.0), t = this.t, c = D.col, walk = bs.walk ?? bs.z < -15, rage = bs.hp < bs.max * .5;
    this.bossCol = c;
    if (!walk && !this.landed) { this.landed = true; this.shake = .7; this.rings.push({ x: bs.x, z: bs.z, r: 8, l: .7, m: .7, c }); this.smoke(bs.x, .3, bs.z, 14, 6, [.55, .5, .46]); }
    const a = this.act ? this.act.t : 9;              // 0→.75で振り上げ、1.0で叩きつけ
    const lift = a < .8 ? Math.sin(Math.min(1, a / .65) * 1.571) : a < 1.05 ? 1 - (a - .8) / .25 * 1.18 : a < 1.7 ? -.18 * (1 - (a - 1.05) / .65) : 0;
    const x = bs.x + (dead ? Math.sin(dead * 60) * .14 : 0), y = (walk ? Math.abs(Math.sin(t * 6)) * .16 : 0) + (bs.kind === 'dragon' ? .25 + Math.sin(t * 2.6) * .16 : 0) + Math.max(0, lift) * .35 - dead * .9, z = bs.z;
    const fl = Math.max(0, bs.hit) * .16 + dead * .6, breath = 1 + Math.sin(t * 3) * .012, yaw = (bs.yaw ?? Math.PI) + Math.sin(t * 1.1) * .07 + (dead ? dead * .3 : 0);
    const put = (k, ph) => R.add(k, x, y, z, yaw, s, s * breath, s, 1, 1, 1, 1, fl, ph);
    put(bs.kind, walk ? t * 7 : Math.sin(t * 2.2) * .35);
    const idle = .1 + Math.sin(t * 2) * .09, swing = walk ? Math.sin(t * 7) * .35 : 0, both = !!this.act && bs.kind !== 'mech';
    const up = (bs.kind === 'crab' ? .75 : 1.95) * (bs.big ? .82 : 1), L = this.act && (both || !this.act.side), Rr = this.act && (both || this.act.side);
    if (D.parts.includes('w')) put(bs.kind + '_w', t * (this.act ? 11 : 5.5));
    if (D.parts.includes('l')) { put(bs.kind + '_l', armPhase(L ? lift * up : idle + swing)); put(bs.kind + '_r', armPhase(Rr ? lift * up : idle - swing)); }
    const ca = Math.cos(yaw), sa = Math.sin(yaw), W = ([px, py, pz]) => [x + s * (px * ca + pz * sa), y + s * py, z + s * (-px * sa + pz * ca)];
    const pulse = .75 + .25 * Math.sin(t * (rage ? 14 : 5));
    for (const g of D.glow) { const p = W(g), q = g[3] * s * (rage ? 1.5 : 1.15); R.add('glow', ...p, 0, q * 1.6, q * 1.6, q * 1.6, ...c, .4 * pulse); R.add('glow', ...p, 0, q * .7, q * .7, q * .7, 1, 1, .85, .45 * pulse); }
    if (this.act && a < 1) { const p = W(D.mouth), q = .35 + a * 1.15; R.add('glow', ...p, 0, q, q, q, ...c, .75); R.add('glow', ...p, 0, q * .5, q * .5, q * .5, 1, 1, .9, .9); }        // 溜め
    for (const q of [1, .7]) R.add('disc', x, .03, z, 0, s * q * (bs.big ? 1.25 : 1), 1, s * q * (bs.big ? 1.25 : 1), ...c, (rage ? .2 : .1) * pulse);
    if (!dead && this.parts.length < 300 && Math.random() < (rage || bs.big ? .7 : .35)) { const q = Math.random() * 6.28, d = s * (.5 + Math.random() * .7); this.parts.push({ x: x + Math.cos(q) * d, y: Math.random() * s, z: z + Math.sin(q) * d * .6, vx: 0, vy: 2.5 + Math.random() * 3, vz: 0, l: .8, m: .8, s: .09 + Math.random() * .09, c, smoke: false, ember: true }); }
    if (rage && !dead && Math.random() < .12) this.smoke(x, s * 1.4, z, 1, s * .8, [.22, .18, .18]);
  }

  // 稲妻と焦げ跡
  ground() {
    const R = this.r;
    for (const q of this.beams) { const k = q.l / .5; for (const [w, a, m] of [[2.6 * k, .28, 0], [1.3 * k, .55, 0], [.5 * k, 1, 1]]) R.add('bolt', q.x, .5, -8, 0, w, .5 + w * .3, 46, ...(m ? [1, 1, .9] : q.c), a); }
    for (const d of this.decals) for (const q of [1, .8, .58, .34]) R.add('disc', d.x, .02 + q * .01, d.z, 0, d.r * q, 1, d.r * q, .07, .05, .05, Math.min(.13, d.l * .06));
    for (const b of this.bolts) {
      let x = b.x + Math.sin(b.k) * 1.2;
      for (let i = 7; i >= 0; i--) { const nx = i ? b.x + Math.sin(b.k * (i + 3) * 7) * .55 : b.x; R.add('bolt', (x + nx) / 2, i * 1.1 + .55, b.z, 0, Math.abs(x - nx) + .12, .14, .12, .9, .85, 1, 1); R.add('bolt', nx, i * 1.1 + .55, b.z, 0, .13, 1.15, .13, .85, .75, 1, b.l * 4); x = nx; }
    }
  }

  // ── 出撃中 ──
  drawRun(run, look, dt) {
    this.tick(dt);
    const th = THEMES[B.worldOf(run.stage)], R = this.r;
    this.camAt = run.x;
    this.scroll = run.state === 'run' ? run.scroll || 0 : 0;
    this.camX += (run.x * .3 - this.camX) * Math.min(1, dt * 6);
    const sh = this.shake * .5, jx = (Math.random() - .5) * sh, jy = (Math.random() - .5) * sh;
    this.setCam([this.camX + jx, 10.4 + jy, 9.4], [this.camX * .75 + jx, 0, -6.6], 5.15);
    R.begin();
    this.props(th, run.dist);

    const live = run.state !== 'lost', moving = run.state === 'run' || run.state === 'perk';
    if (live) {
      this.squad(run.troops, run.x, 0, B.WEAPONS[run.weapon].id, look.trooper, moving, run.state !== 'won' && run.state !== 'perk');
      if (moving && run.state === 'run' && Math.random() < .6 && this.parts.length < 300) { const a = Math.random() * 6.28, q = Math.random() * run.radius; this.parts.push({ x: run.x + Math.cos(a) * q, y: .6, z: Math.sin(a) * q, vx: 2 + Math.random(), vy: 3, vz: .5, l: .5, m: .5, casing: true }); }
      this.hero(look.hero, run.x, -run.radius - .75, 1.35, moving);
      const side = run.tankSide; this.vx ??= side; this.vx += (side - this.vx) * Math.min(1, dt * 4);
      const lim = (v) => Math.max(-4.3, Math.min(4.3, v));
      this.vehicle('tank', look.tank, lim(run.x + this.vx), .9, this.t);
      this.vehicle('heli', look.heli, lim(run.x - this.vx * .9), 1.7, this.t);
      if (run.shield > 0) R.add('disc', run.x, .05, 0, 0, run.radius + .5, 1, run.radius + .5, .35, .85, 1, .35);
    }

    for (const e of run.enemies) {
      if (e.z < -70) continue;
      const f = Math.max(0, e.hit), ph = this.t * (e.type === 'runner' ? 17 : 9) + e.ph;
      const yaw = Math.PI + (e.z > -17 ? Math.max(-.5, Math.min(.5, (e.x - run.x) * -.12)) : 0);
      const c = GRUNT[Math.floor(e.ph * 3) % 3];
      const s = e.type === 'brute' ? 1.6 : 1.1 + (e.ph % .15);
      const ice = e.slow > 0 ? .5 : 0;
      R.add(e.type, e.x, Math.abs(Math.cos(ph)) * .07, e.z, yaw, s, s, s, c[0] * (1 - ice) + .45 * ice, c[1] * (1 - ice) + .8 * ice, c[2] * (1 - ice) + ice, 1, f * .7 + ice * .35, ph);
    }

    for (const c of run.crates) {
      const f = Math.max(0, c.hit), k = c.reward.kind;
      const sq = 1 + f * .05;
      if (c.reward.cage) { R.add('cage', c.x, 0, c.z, 0, c.w * sq, 1.15, 1.5, 1, 1, 1, 1, f); for (let i = 0; i < 4; i++) R.add('s_rifle', c.x + (i % 2 - .5) * .95, .2 + Math.abs(Math.sin(this.t * 6 + i)) * .1, c.z + (i >> 1) * .6 - .3, Math.PI + Math.sin(this.t * 3 + i) * .4, .82, .82, .82, ...levelColor(look.trooper)); }
      else if (c.reward.barrel || k === 'pierce') {
        const s = c.w * .92 * sq, q = k === 'pierce' ? [1, .35, .1] : k === 'weapon' ? [1, .8, .15] : [.2, .6, 1]; R.add('barrel', c.x, 0, c.z, 0, s, 1.15, s, ...q, 1, f); const y = 1.95 + Math.sin(this.t * 3 + c.z) * .08;
        if (k === 'pierce') { R.add('r_pierce', c.x, y - .3, c.z, this.t * 2, 1.1, 1.1, 1.1, 1, 1, 1, 1, .2); R.add('glow', c.x, y, c.z, 0, .8, .9, .8, 1, .5, .15, .35); }
        else if (k === 'weapon') R.add('g_' + B.WEAPONS[Math.min(run.weapon + 1, B.WEAPONS.length - 1)].id, c.x, y + .2, c.z, this.t * 1.8, 1.05, 1.05, 1.05, 1, 1, 1);
      }
      else if (k === 'tnt') R.add('tnt', c.x, 0, c.z, 0, c.w * sq, 1.25, 1.2, 1, 1, 1, 1, f);
      else {
        R.add(k === 'weapon' ? 'crate' : 'crateBlue', c.x, 0, c.z, 0, c.w * sq, 1.3, 1.2, 1, 1, 1, 1, f);
        const y = 2.35 + Math.sin(this.t * 3) * .12;
        if (k === 'weapon') { const w = B.WEAPONS[Math.min(run.weapon + 1, B.WEAPONS.length - 1)].id; R.add('g_' + w, c.x, y, c.z, this.t * 1.8, 1.15, 1.15, 1.15, 1, 1, 1); }
        else for (let i = -1; i < 2; i++) R.add('s_rifle', c.x + i * .5, 1.35, c.z, Math.PI, .8, .8, .8, ...levelColor(look.trooper));
      }
    }

    for (const w of run.walls) for (let z = 0; z < w.len; z++) { const q = w.z - z - .5; if (q < 7 && q > -66) R.add('divider', 0, 0, q, 0, 1, 1, 1.01, 1, 1, 1); }

    for (const g of run.gates) {
      if (g.done && g.z > 3) continue;
      const W = B.ROAD;
      [[g.a, -1], [g.b, 1]].forEach(([s, d]) => {
        const c = gateColor(s), f = Math.max(0, s.hit) * .25, al = g.done ? .15 : .5 + f;
        R.add('panel', d * W / 2, .1, g.z, 0, W - .25, 2.0, 1, c[0] + f, c[1] + f, c[2] + f, al);
        R.add('post', d * W, 0, g.z, 0, 1, 1, 1, ...c);
      });
      R.add('post', 0, 0, g.z, 0, 1, 1, 1, 1, 1, 1);
    }

    const bs = run.boss;
    if (bs && !(run.state === 'won' && this.bossDead && this.bossDead.t > 1.25)) {
      this.boss(bs, run.state === 'won' && this.bossDead ? this.bossDead.t : 0);
    }

    for (const z of run.zones) {
      const k = 1 - z.t / z.dur, bl = .32 + .2 * Math.sin(this.t * 22);
      if (z.kind === 'circle') { R.add('disc', z.x, .04, z.z, 0, z.r, 1, z.r, 1, .16, .1, .38); R.add('disc', z.x, .055, z.z, 0, z.r * k, 1, z.r * k, 1, .3, .1, bl); }
      else { R.add('lane', z.x, .04, -5, 0, z.w, 1, 18, 1, .16, .1, .34); R.add('lane', z.x, .055, -5, 0, z.w * k, 1, 18, 1, .3, .1, bl); }
      if (z.t < .45) R.add('bomb', z.x, z.t * 26, z.z, 0, 1.6, 1.6, 1.6, 1, 1, 1);
    }

    this.ground();
    const w = B.WEAPONS[run.weapon];
    const bc = { laser: [.3, .95, 1], rocket: [1, .5, .2], shotgun: [1, .7, .25] }[w.id] || [1, .8, .12];
    const thru = run.pierce > 0;
    for (const b of run.bullets) {
      if (thru && w.id !== 'rocket') { R.add('bolt', b.x, .55, b.z, 0, .17, .17, 2.2, 1, .35, .08, .7); R.add('bolt', b.x, .57, b.z - .3, 0, .08, .08, 1.3, 1, .95, .7, 1); }
      else if (w.id === 'rocket') { R.add('missile', b.x, .55, b.z, 0, 1, 1, 1, 1, 1, 1); R.add('glow', b.x, .55, b.z + .5, 0, .12, .12, .3, 1, .6, .2, .9); }
      else if (w.id === 'laser') { R.add('bolt', b.x, .55, b.z, 0, .16, .16, 2.6, ...bc, .55); R.add('bolt', b.x, .56, b.z, 0, .06, .06, 2.6, 1, 1, 1, 1); }
      else { R.add('bolt', b.x, .55, b.z, 0, .13, .13, 1.0, ...bc, .8); R.add('bolt', b.x, .57, b.z - .2, 0, .06, .06, .55, 1, 1, .85, 1); }
    }
    for (const s of run.shells) {
      const k = Math.min(1, s.t / s.dur), x = s.x + (s.tx - s.x) * k, z = s.z + (s.tz - s.z) * k, y0 = s.kind === 'shell' ? .7 : 2.2;
      const y = y0 * (1 - k) + .5 * k + Math.sin(k * Math.PI) * (s.kind === 'shell' ? 1.4 : .5);
      if (s.kind === 'orb' || s.kind === 'meteor') {
        const c = this.heroCol || [1, .8, .3], q = s.kind === 'orb' ? .26 : .75, y2 = s.kind === 'orb' ? 1 : .8 + Math.sin(k * Math.PI) * 4;
        R.add('glow', x, y2, z, 0, q * 1.7, q * 1.7, q * 1.7, ...c, .7); R.add('glow', x, y2, z, 0, q, q, q, 1, 1, .9, 1);
        if (s.kind === 'meteor') this.smoke(x, y2, z, 1, .7, [.9, .4, .15]);
        continue;
      }
      R.add(s.kind, x, y, z, Math.atan2(-(s.tx - s.x), -(s.tz - s.z)), 1.4, 1.4, 1.4, 1, 1, 1);
      R.add('glow', x, y, z + .35, 0, .16, .16, .4, 1, .65, .25, .8);
    }
    for (const s of run.strikes) if (s.t < .5) R.add('bomb', s.x, s.t * 24, s.z, 0, 1.3, 1.3, 1.3, 1, 1, 1);
    if (this.jet > 0) for (let i = -1; i < 2; i++) R.add('jet', i * 2.9, 5.5, 9 - (1.5 - this.jet) * 42 + Math.abs(i) * 2.2, 0, 1.15, 1.15, 1.15, 1, 1, 1);

    this.fx();
    R.render(this.cam, th, this.sets, run.dist, this.t, B.ROAD);
    this.overlay(run, look);
  }

  text(s, x, y, px, fill, stroke = 'rgba(20,24,36,.85)') {
    const c = this.ctx;
    c.font = `900 ${px}px ${FONT}`;
    c.lineWidth = Math.max(2, px * .2); c.strokeStyle = stroke; c.strokeText(s, x, y);
    c.fillStyle = fill; c.fillText(s, x, y);
  }
  overlay(run, look) {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';

    for (const g of run.gates) if (!g.done) for (const [s, d] of [[g.a, -1], [g.b, 1]]) {
      const p = this.project(d * B.ROAD / 2, 1.15, g.z);
      if (!p || p.s < 7) continue;
      const v = Math.floor(s.v), k = 1 + Math.max(0, s.hit) * .1;
      const txt = s.op === 'add' ? (v >= 0 ? '+' + v : String(v)) : s.op === 'mul' ? '×' + s.v : '+' + s.v + '%';
      if (s.op === 'rate' || s.op === 'power') { this.text(s.op === 'rate' ? '連射' : '火力', p.x, p.y - p.s * .48, p.s * .58, '#fff'); this.text(txt, p.x, p.y + p.s * .3, p.s * .9, '#fff'); }
      else this.text(txt, p.x, p.y, p.s * 1.25 * k, '#fff');
    }
    for (const q of run.crates) {
      const p = this.project(q.x, .65, q.z + .62);
      if (!p || p.s < 7) continue;
      this.text(B.fmt(Math.ceil(q.hp / run.load.dmg)), p.x, p.y, p.s * .72, '#fff');
      if (q.reward.kind === 'troops') { const t = this.project(q.x, 2.6, q.z); this.text((q.reward.cage ? '救出 +' : '+') + q.reward.n, t.x, t.y, t.s * .75, '#7dffb0'); }
    }
    for (const e of run.enemies) if (e.type === 'brute' && e.z > -44) {
      const p = this.project(e.x, 2.35, e.z);
      if (p) this.bar(p.x, p.y, p.s * 1.7, Math.max(3, p.s * .2), e.hp / e.max, '#ff5252');
    }
    if (run.state !== 'lost') {
      const p = this.project(run.x, look.hero ? 2.3 : 1.75, -run.radius - (look.hero ? .75 : 0));
      if (p) {
        const w = 34 + String(run.troops).length * 13;
        c.fillStyle = 'rgba(18,60,140,.88)'; c.beginPath(); c.roundRect?.(p.x - w / 2, p.y - 15, w, 30, 15); c.fill();
        c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke();
        this.text(String(run.troops), p.x, p.y + 1, 21, '#fff', 'rgba(10,30,80,.9)');
      }
    }
    for (const l of this.labels) {
      const p = this.project(l.x, l.y, l.z);
      if (!p) continue;
      c.globalAlpha = Math.min(1, l.l / l.m * 2);
      const pop = 1 + Math.max(0, (l.l / l.m - .8)) * 2;
      const px = Math.min(40, p.s * l.size * pop, this.w * .9 / l.text.length), half = px * l.text.length * .5;
      this.text(l.text, Math.max(half, Math.min(this.w - half, p.x)), p.y, px, l.color);
      c.globalAlpha = 1;
    }
    // 画面端の赤フラッシュ(大きな被害)
    if (this.shake > .28 && run.state !== 'won') { const g = c.createRadialGradient(this.w / 2, this.h / 2, this.h * .32, this.w / 2, this.h / 2, this.h * .68); g.addColorStop(0, 'rgba(255,40,40,0)'); g.addColorStop(1, `rgba(255,40,40,${Math.min(.4, (this.shake - .28) * 1.8)})`); c.fillStyle = g; c.fillRect(0, 0, this.w, this.h); }
  }
  bar(x, y, w, h, k, col) {
    const c = this.ctx;
    c.fillStyle = 'rgba(20,24,36,.8)'; c.fillRect(x - w / 2 - 1.5, y - h / 2 - 1.5, w + 3, h + 3);
    c.fillStyle = col; c.fillRect(x - w / 2, y - h / 2, w * Math.max(0, k), h);
  }
}
export function gateColor(s) {
  if (s.op === 'rate' || s.op === 'power') return [1, .7, .1];
  if (s.op === 'mul') return [.65, .35, 1];
  return Math.floor(s.v) >= 0 ? [.1, .62, 1] : [1, .22, .2];
}
