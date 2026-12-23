// ============================================================
//  modeview.js — 「王国防衛戦」「王冠ロード」を3Dで描く(判定はしない)
// ============================================================
import { hex, THEMES } from './scene.js';
import * as D from './defense.js';
import * as R2 from './road.js';
import { BOSSES } from './bosses.js';
import { fmt } from './balance.js';

const GUARD = hex(0xf2b63a), BOW = hex(0x2fae6a), NAVY = hex(0x1f4db0), RED = hex(0xe23a2c), BLUE = hex(0x2f74ee), ICE = [.55, .85, 1], VIOLET = [.6, .2, 1];
const DESERT = { ...THEMES[0], g1: hex(0xe6b872), g2: hex(0xd9a55c), fog: hex(0xf0cf98), fogR: [34, 70] };
const NIGHT = { ...THEMES[1], g1: hex(0x111a2b), g2: hex(0x1d2c44), road: hex(0xa9aebb), fog: hex(0x27324a), sky: hex(0x0d1424), hill: hex(0x1a2338), sun: [.8, .8, .82], amb: [.54, .56, .64], kind: 3, fogR: [46, 96] };
// マップごとの地面の色と飾り
const LOOK = {
  0: { th: DESERT, props: ['cliff', 'dead', 'cactus'], road: hex(0xf6e0b4) },
  2: { th: { ...THEMES[2], fogR: [38, 78], kind: 0 }, props: ['tree', 'tree', 'rock'], tint: THEMES[2].tint, road: hex(0xd9c08a) },
  3: { th: { ...THEMES[3], fogR: [38, 78], kind: 0 }, props: ['pine', 'pine', 'rock'], tint: THEMES[3].tint, road: hex(0xb9a58c) },
  4: { th: { ...THEMES[4], g1: hex(0x4a3a40), g2: hex(0x93381a), fogR: [38, 78] }, props: ['spire', 'rock', 'spire'], tint: THEMES[4].tint, road: hex(0xa08a80) },
};
const hash = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const num = (n) => (n >= 1e4 ? fmt(n) : String(Math.max(0, Math.ceil(n))));
const camOf = (sc, x, z, up, back, halfW, lift, look = 0) => { const s = sc.shake * .4, j = () => (Math.random() - .5) * s; sc.setCam([x + j(), up + j(), z + back], [x, 0, z - look], halfW, lift, Math.hypot(up, back + look)); };
const open2d = (sc) => { const c = sc.ctx; c.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0); c.clearRect(0, 0, sc.w, sc.h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; return c; };
const labels = (sc) => { const c = sc.ctx; for (const l of sc.labels) { const p = sc.project(l.x, l.y, l.z); if (!p) continue; c.globalAlpha = Math.min(1, l.l / l.m * 2); const px = Math.min(38, p.s * l.size, sc.w * .9 / l.text.length), h = px * l.text.length * .5; sc.text(l.text, Math.max(h, Math.min(sc.w - h, p.x)), p.y, px, l.color); c.globalAlpha = 1; } };
const danger = (sc, k) => { if (k <= 0) return; const c = sc.ctx, g = c.createRadialGradient(sc.w / 2, sc.h / 2, sc.h * .3, sc.w / 2, sc.h / 2, sc.h * .66); g.addColorStop(0, 'rgba(255,30,30,0)'); g.addColorStop(1, `rgba(255,30,30,${Math.min(.5, k)})`); c.fillStyle = g; c.fillRect(0, 0, sc.w, sc.h); };
const coinDot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 6.3); c.fillStyle = '#ffc928'; c.fill(); c.lineWidth = r * .28; c.strokeStyle = '#b8740a'; c.stroke(); c.beginPath(); c.moveTo(x - r * .5, y + r * .4); c.lineTo(x - r * .55, y - r * .35); c.lineTo(x - r * .2, y); c.lineTo(x, y - r * .5); c.lineTo(x + r * .2, y); c.lineTo(x + r * .55, y - r * .35); c.lineTo(x + r * .5, y + r * .4); c.closePath(); c.fillStyle = '#b8740a'; c.fill(); };

// ════════ 王国防衛戦 ════════
export function fxDef(sc, ev) {
  let k = 0;
  for (const e of ev) {
    if (e.t === 'kill') { if (k++ < 12 || e.boss) sc.burst(e.x, .5, e.z, e.k === 'boss' ? 40 : e.k === 'foot' ? 4 : 9, e.k === 'bat' ? [.45, .25, .6] : [.9, .22, .16], e.k === 'boss' ? 9 : 4, e.k === 'boss' ? .3 : .14); if (e.k === 'boss') { sc.shake = .8; sc.rings.push({ x: e.x, z: e.z, r: 8, l: .8, m: .8, c: [1, .85, .4] }); for (let i = 0; i < 6; i++) sc.flash(e.x + Math.random() * 3 - 1.5, 1 + Math.random() * 2, e.z, 1.6, [1, .6, .2], .4); sc.landed = false; } }
    else if (e.t === 'boom') { const c = e.kind === 'iceball' ? [.5, .85, 1] : e.kind === 'fireball' ? [1, .4, .1] : [1, .65, .25]; sc.flash(e.x, .4, e.z, e.r * .7, c, .24); sc.burst(e.x, .3, e.z, 7, c, 6, .11, true); sc.rings.push({ x: e.x, z: e.z, r: e.r * 1.1, l: .3, m: .3, c }); sc.smoke(e.x, .4, e.z, 1, e.r); if (e.kind === 'fireball') sc.scorch(e.x, e.z, e.r * .6); }
    else if (e.t === 'meteor') { sc.flash(e.x, .5, e.z, 1.8, [1, .45, .12], .35); sc.burst(e.x, .3, e.z, 12, [1, .5, .15], 8, .16, true); sc.scorch(e.x, e.z, 1.4); sc.smoke(e.x, .5, e.z, 2, 1.8); sc.shake = Math.max(sc.shake, .25); }
    else if (e.t === 'build') { sc.burst(e.x, .4, e.z, 26, [1, .85, .35], 6, .13, true); sc.smoke(e.x, .3, e.z, 6, 2.2, [.85, .75, .6]); sc.rings.push({ x: e.x, z: e.z, r: 2.6, l: .45, m: .45, c: [1, .9, .5] }); sc.label(e.x, 3.2, e.z, e.k === 'base' ? D.BASE_UP[e.lv - 1] : e.lv > 1 ? 'Lv' + e.lv : D.NAMES[e.k] + ' 完成', '#ffe34d', .8, 1.3); }
    else if (e.t === 'cure') { sc.rings.push({ x: e.x, z: e.z, r: 4.4, l: .5, m: .5, c: [.4, 1, .6] }); sc.burst(e.x, 1, e.z, 8, [.4, 1, .6], 4, .1, true); }
    else if (e.t === 'guard') { sc.label(e.x, 2, e.z, '盾!', '#cfe2ff', .7, .7); sc.burst(e.x, .8, e.z, 6, [.8, .9, 1], 5, .1, true); }
    else if (e.t === 'hex') { sc.label(e.x, 3.6, e.z, '塔が封印された', '#e2a8ff', .8, 1.4); sc.burst(e.x, 2, e.z, 22, [.75, .35, 1], 5, .14, true); }
    else if (e.t === 'stun') sc.label(e.x, 2.8, e.z, '気絶!', '#ffd23a', 1.1, 1.4);
    else if (e.t === 'rage') { sc.label(e.x, 4.6, e.z, '怒り ×' + e.n, '#ff8a4a', .9, 1.1); sc.rings.push({ x: e.x, z: e.z, r: 4, l: .5, m: .5, c: [1, .4, .1] }); }
    else if (e.t === 'bossSkill') { sc.label(e.x, 5, e.z, D.BOSS_SKILL[e.k].name + '!', '#ff7a5a', 1.1, 1.8); sc.rings.push({ x: e.x, z: e.z, r: 9, l: .7, m: .7, c: e.k === 'crab' ? [.9, .6, .2] : [1, .3, .15] }); sc.shake = Math.max(sc.shake, .4); }
    else if (e.t === 'slam') { sc.shake = .7; sc.flash(e.x, .4, e.z, e.r, [1, .6, .3], .3); sc.burst(e.x, .3, e.z, 24, [.5, .44, .4], 8, .28); sc.smoke(e.x, .4, e.z, 6, e.r * 1.4, [.6, .54, .46]); sc.scorch(e.x, e.z, e.r * .8); sc.rings.push({ x: e.x, z: e.z, r: e.r * 1.5, l: .4, m: .4, c: [1, .5, .25] }); }
    else if (e.t === 'pay') sc.parts.push({ x: e.x, y: .3, z: e.z, vx: 0, vy: 5, vz: 0, l: .3, m: .3, s: .6, coin: true });
    else if (e.t === 'slash') { sc.rings.push({ x: e.x, z: e.z, r: 3.6, l: .3, m: .3, c: [1, .95, .6] }); sc.flash(e.x, .6, e.z, 2, [1, .9, .5], .2); }
    else if (e.t === 'heal') { sc.burst(e.x, 1, e.z, 16, [.4, 1, .6], 4, .1, true); sc.burst(0, 3, 0, 20, [.4, 1, .6], 4, .1, true); }
    else if (e.t === 'basehit') { sc.shake = Math.max(sc.shake, .16); sc.burst(e.x, .8, e.z, 4, [.95, .88, .72], 4, .14); }
    else if (e.t === 'expand') { sc.label(0, 5, 3, '領地拡大!', '#ffe34d', 1.5, 2); sc.shake = .7; for (let i = 0; i < 4; i++) sc.rings.push({ x: 0, z: 0, r: D.SIZE[e.ring] * (.5 + i * .25), l: .6 + i * .15, m: .6 + i * .15, c: [1, .9, .45] }); sc.flash(0, 1, 0, 9, [1, .9, .5], .5); for (let i = 0; i < 24; i++) { const a = i * .262, r = D.SIZE[e.ring] - 2; sc.smoke(Math.sin(a) * r, .4, Math.cos(a) * r, 1, 2.2, [.9, .8, .62]); } }
    else if (e.t === 'sweep') { if (e.n > 15) sc.label(e.x, 2.8, e.z, '+' + num(e.n), '#ffe34d', Math.min(1.7, .8 + e.n / 700), 1.3); }
    else if (e.t === 'kingdown') sc.label(e.x, 2.4, e.z, '落馬! 7秒で復帰', '#ff6a5a', .9, 1.8);
    else if (e.t === 'fall') sc.smoke(e.x, .4, e.z, 4, .8, [.7, .75, .85]);
    else if (e.t === 'revive' || e.t === 'up') { sc.flash(0, 1, 0, 6, [.5, .8, 1], .6); }
  }
}
/** コインの山: 枚数に合わせて束が増え、高くなる */
const heapOf = (R, h, n, t) => {
  const k = Math.min(26, Math.ceil(Math.sqrt(n) * 1.15));
  for (let i = 0; i < k; i++) { const lay = i < 13 ? 0 : i < 21 ? 1 : 2, j = lay ? i - (lay > 1 ? 21 : 13) : i, m = [13, 8, 5][lay], r = [.82, .5, .22][lay] * Math.sqrt((j + .6) / m), a = j * 2.4 + lay; R.add('stack', h.x + Math.cos(a) * r, lay * .3, h.z + Math.sin(a) * r, a, 1, .55 + hash(i + 3) * .75, 1, 1, 1, 1, 1, .06); }
  if (n > 60) R.add('glow', h.x, .5, h.z, 0, 1.1, .8, 1.1, 1, .8, .25, .16 + .08 * Math.sin(t * 5));
};
const seg = (R, run, name, lane, d0, d1, w, y, c, al) => { const a = run.lanes[lane], m = (d0 + d1) / 2; R.add(name, Math.sin(a) * m, y, Math.cos(a) * m, a, w, 1, d1 - d0, ...c, al); };

export function drawDef(sc, run, dt, o = {}) {
  sc.tick(dt); sc.scroll = 0;
  const R = sc.r, t = sc.t, k = run.king, look = LOOK[run.map.theme], F = (a) => D.SIZE[0] * run.map.shape(a) / D.SIZE[0] * sc.ringV, G = (l) => F(run.lanes[l]);
  if (sc.ringRun !== run) { sc.ringRun = run; sc.ringV = D.SIZE[run.ring]; sc.fenceAt = 0; }
  sc.ringV += (D.SIZE[run.ring] - sc.ringV) * Math.min(1, dt * 6);
  if (o.idle) { const a = Math.sin(t * .15) * 2; camOf(sc, a, 1, 27, 18, 14.5, -(1 - 2 * o.top / sc.h * .5)); }
  else {
    const lim = D.SIZE[run.ring] + 1, tx = Math.max(-lim, Math.min(lim, k.x * .94)), tz = Math.max(-lim, Math.min(lim, k.z * .94)), zoom = 1 + (sc.ringV - D.SIZE[0]) / 12 * .26; sc.fx0 ??= tx; sc.fz0 ??= tz;
    sc.fx0 += (tx - sc.fx0) * Math.min(1, dt * 5); sc.fz0 += (tz - sc.fz0) * Math.min(1, dt * 5);
    camOf(sc, sc.fx0, sc.fz0 + .4, 16.5 * zoom, 12.2 * zoom, 7.6 * zoom, 0);
  }
  R.begin();
  // 道・柵・景色
  for (let l = 0; l < run.L; l++) { for (let i = 0, n = Math.ceil((G(l) + 2.5) / 1.35); i < n; i++) seg(R, run, 'path', l, 1.8 + i * 1.35, 1.8 + i * 1.35 + 1.35, 2.9 + Math.sin(i * 2.4 + l) * .13, .018, look.road, .62); }
  // 柵: 形に沿って等間隔に。sc.ringV が動くと外へすべっていく
  if (sc.fenceAt !== sc.ringV) {
    const L = sc.fence = [], P = (a) => [Math.sin(a) * F(a), Math.cos(a) * F(a)]; let [px, pz] = P(0), acc = .74; sc.fenceAt = Math.abs(sc.ringV - D.SIZE[run.ring]) < .01 ? (sc.ringV = D.SIZE[run.ring]) : sc.ringV;
    for (let i = 1; i <= 720; i++) {
      const [x, z] = P(i / 720 * 6.28319), dx = x - px, dz = z - pz; acc += Math.hypot(dx, dz); px = x; pz = z;
      if (acc < 1.47) continue; acc -= 1.47;
      let ok = true; for (let l = 0; l < run.L; l++) { const S = Math.sin(run.lanes[l]), C = Math.cos(run.lanes[l]); if (x * S + z * C > 0 && Math.abs(x * C - z * S) < 2.5) ok = false; }
      if (ok) L.push([x, z, Math.atan2(-dz, dx)]);
    }
  }
  sc.fence.forEach((q, i) => R.add('fence', q[0], 0, q[1], q[2], 1, 1.05 + hash(i) * .12, 1, 1, 1, 1));
  if (!o.idle && run.ring < run.maxRing) for (let i = 0; i < 60; i++) { const a = i * .10472 + .05, r = run.edge(a, run.ring + 1); R.add('path', Math.sin(a) * r, .03, Math.cos(a) * r, a, .9, 1, .2, 1, 1, .8, .3 + .12 * Math.sin(t * 3 + i)); }      // 次に広がる範囲
  for (let l = 0; l < run.L; l++) for (const s of [-1, 1]) { const p = run.world(l, G(l) - .1, s * 2.3); R.add('torch', p.x, 0, p.z, 0, 1.15, 1.15, 1.15, 1, 1, 1); R.add('glow', p.x, 1.95, p.z, 0, .5, .6, .5, 1, .55, .15, .5 + .14 * Math.sin(t * 13 + l * 2 + s)); }
  for (let i = 0; i < 40; i++) {
    const a = i * 2.39996, r = F(a) + 3.5 + hash(i) * 22; let ok = true;
    for (let l = 0; l < run.L; l++) { const x = Math.sin(a) * r, z = Math.cos(a) * r, S = Math.sin(run.lanes[l]), C = Math.cos(run.lanes[l]); if (x * S + z * C > 0 && Math.abs(x * C - z * S) < 11.5) ok = false; }
    if (!ok) continue; const s = .7 + hash(i + 40) * .8;
    R.add(look.props[i % 3], Math.sin(a) * r, 0, Math.cos(a) * r, hash(i + 9) * 6, s * 1.2, s * 1.2, s * 1.2, ...(look.tint || [1, 1, 1]));
  }
  for (let i = 0; i < 16; i++) { const a = i * 1.93 + .4, r = 4.4 + hash(i + 77) * (F(a) - 6); R.add('rock', Math.sin(a) * r, 0, Math.cos(a) * r, i, .16, .14, .16, .72, .62, .5); }
  // 本丸
  const hk = Math.min(2, Math.max(0, run.baseLv - 1, run.ring - 1));
  R.add('hall' + hk, 0, 0, 0, .35, .95, .95, .95, 1, 1, 1, 1, Math.max(0, run.rate < .3 ? .2 + .2 * Math.sin(t * 10) : 0));
  { const c = Math.cos(.35), s = Math.sin(.35); R.add('flag', .2 * c + .1 * s, 3.95, -.2 * s + .1 * c, .35 + Math.sin(t * 3) * .22, .95, .95, .95, ...BLUE); }
  if (run.rate < .6 && Math.random() < .25) sc.smoke(Math.random() - .5, 2.6, 0, 1, 1.2, [.25, .22, .22]);
  // 床マスと建物
  for (const p of run.plots) {
    if (!run.open(p)) continue;
    const cost = run.cost(p), at = run.spot(p), on = run.on === p, w = .98;
    if (cost && !o.idle) {
      const c = on ? [.95, .8, .3] : p.k === 'land' ? [.2, .62, .3] : p.base ? [.25, .45, .85] : [.45, .31, .19];
      R.add('path', at.x, .03, at.z, 0, w * 1.9, 1, w * 1.9, ...c, p.lv && !p.base ? .55 : .8);
      if (p.paid) { const f = p.paid / cost; R.add('path', at.x, .04, at.z + w * .95 * (1 - f), 0, w * 1.9, 1, w * 1.9 * f, 1, .8, .2, .75); }
      const q = w + (on ? .06 : .03) * Math.sin(t * 6);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { R.add('path', at.x + sx * (q - .22), .045, at.z + sz * q, 0, .52, 1, .11, 1, 1, 1, .95); R.add('path', at.x + sx * q, .046, at.z + sz * (q - .22), 0, .11, 1, .52, 1, 1, 1, .95); }
    }
    if (p.k === 'land' && cost && !o.idle) { const y = .15 * Math.sin(t * 4); for (let i = 0; i < 4; i++) { const a = i * 1.571 + .785; R.add('glow', at.x + Math.sin(a) * 1.05, 1 + y, at.z + Math.cos(a) * 1.05, 0, .16, .5, .16, .5, 1, .5, .5); } }
    if (!p.lv || p.base) continue;
    if (p.pile > 0) heapOf(R, run.heap(p), p.pile, t);
    const face = Math.atan2(-p.x, -p.z);
    if (p.k === 'mine') { const s = .85 + p.lv * .07; R.add('mine', p.x, 0, p.z, Math.PI, s, s, s, 1, 1, 1); }
    else if (p.k === 'vault') { const s = 1 + p.lv * .09; R.add('vault', p.x, 0, p.z, Math.PI * .9, s, s, s, 1, 1, 1); }
    else if (p.k === 'barracks' || p.k === 'guard') { const s = .84 + p.lv * .045; R.add('barrack', p.x, 0, p.z, Math.PI * .92, s, s, s, 1, 1, 1); if (p.k === 'guard') R.add('flag', p.x, 1.5 * s, p.z, .3 + Math.sin(t * 3) * .2, 1, 1, 1, 1, .8, .2); }
    else if (p.k === 'fire' || p.k === 'ice') { const c = p.k === 'fire' ? [1, .4, .12] : [.45, .85, 1], cd = run[p.k + 'Cd']; R.add('altar', p.x, 0, p.z, t * .3, .95, .95, .95, ...c); if (!cd) R.add('glow', p.x, 1.4, p.z, 0, .8, 1, .8, ...c, .5 + .2 * Math.sin(t * 4)); }
    else {
      const s = .88 + p.lv * .055, kk = Math.max(0, p.hit) * .12;
      R.add('t_' + p.k, p.x, 0, p.z, 0, s, s, s, 1, 1, 1);
      p.vy = p.vy ?? p.yaw; let d = (p.yaw - p.vy) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; p.vy += d * Math.min(1, dt * 12);
      R.add('th_' + (p.branch || p.k), p.x + Math.sin(p.vy) * kk, 0, p.z + Math.cos(p.vy) * kk, p.vy, s, s, s, 1, 1, 1);
      for (let i = 1; i < p.lv; i++) R.add('band', p.x, s * (.42 + i * .2), p.z, 0, s * .66, .6, s * .66, 1, 1, 1);
      if (p.hit > .75) { const h = p.k === 'arrow' ? 2.42 : 1.95; R.add('glow', p.x - Math.sin(p.vy) * 1.3, h * s, p.z - Math.cos(p.vy) * 1.3, 0, .4, .4, .4, 1, .8, .4, .8); }
    }
  }
  // 敵
  const wv = run.waves[run.wave];
  let boss = null;
  for (const f of run.foes) {
    const a = run.lanes[f.lane] + Math.sin(f.ph) * .1, h = Math.max(0, f.hit) * .6, ph = t * (f.k === 'wolf' ? 15 : 9) + f.ph, i = Math.min(.75, f.slow), fly = D.FOES[f.k].fly;
    const c = f.k === 'eagle' ? [.95, .7, .25] : f.k === 'bat' ? [.62, .32, .8] : RED, m = c.map((v, j) => v * (1 - i) + ICE[j] * i), lunge = Math.max(0, f.atk) * .3;
    if (f.k === 'boss') { boss = f; continue; }
    const s = f.k === 'heavy' || f.k === 'shield' ? 1.1 : f.k === 'priest' || f.k === 'hexer' ? 1.12 : f.k === 'eagle' ? 1.7 : f.k === 'ram' ? .95 : .84 + (f.ph % .12);
    R.add(f.k === 'eagle' ? 'bat' : f.k, f.x - Math.sin(a) * lunge, fly ? 1.9 + Math.sin(t * 3 + f.ph) * .2 : Math.abs(Math.cos(ph)) * .06, f.z - Math.cos(a) * lunge, a, s, s, s, ...m, 1, h + i * .25, fly ? t * 14 + f.ph : ph);
    if (f.sh > 0) R.add('glow', f.x - Math.sin(a) * .5, .8, f.z - Math.cos(a) * .5, a, .7, .85, .3, .6, .85, 1, .3 + .1 * Math.sin(t * 12));
    else if (f.k === 'priest') R.add('disc', f.x, .05, f.z, 0, 4.4, 1, 4.4, .3, 1, .5, .07 + .03 * Math.sin(t * 4)); else if (f.k === 'hexer') R.add('glow', f.x, 1.8, f.z, 0, .4, .4, .4, .8, .4, 1, .5);
    if (run.rally > 0 && f.k !== 'foot') R.add('glow', f.x, .3, f.z, 0, .5, .3, .5, 1, .3, .1, .4);
  }
  if (!o.idle && run.state !== 'won') for (let l = 0; l < run.L; l++) {                    // 出番を待つ後続の大軍
    let n = 0; const w = wv && run.wi < wv.length ? wv : run.waves[run.wave + 1]; if (!w) continue;
    for (let i = w === wv ? run.wi : 0; i < w.length; i++) if (w[i].lane === l && w[i].k !== 'bat') n++;
    n = Math.min(sc.quality > .72 ? 220 : 120, n);
    for (let i = 0; i < n; i++) { const p = run.world(l, G(l) + 9.6 + Math.floor(i / 25) * .66 + hash(i) * .22, (i % 25 - 12) * .66 + hash(i + 5) * .25); R.add('foot', p.x, Math.abs(Math.sin(t * 5 + i)) * .05, p.z, run.lanes[l], .95, .95, .95, ...RED, 1, 0, t * 3 + i); }
  }
  if (boss) {
    if (boss.atk > .95) sc.act = { t: .62, side: (sc.side = !sc.side) };
    sc.boss({ kind: boss.boss, x: boss.x, z: boss.z, hp: boss.hp, max: boss.max, hit: boss.hit, scale: 1.45, yaw: run.lanes[boss.lane], walk: boss.d > 3.6 }, 0);
  }
  // 味方
  for (const q of run.troops) { const p = q.moving ? t * 11 + q.ph : 0, l = Math.max(0, q.sw || 0) * .3; const g = .92 + q.home.lv * .05, c = q.guard ? GUARD : q.home.branch === 'bow' ? BOW : q.home.branch === 'wall' ? NAVY : BLUE; if (q.stun > 0) R.add('coin', q.x, 1.4, q.z, t * 9, .4, .4, .4, 1, 1, 1, 1, .4); R.add('foot', q.x - Math.sin(q.yaw) * l, 0, q.z - Math.cos(q.yaw) * l, q.yaw, g, g, g, ...c, 1, Math.max(0, q.hit) * .5, p); }
  for (const h of run.heroes) if (!(h.down > 0)) { const c = { gail: [.25, .72, .4], bram: [.25, .42, .9], sera: [1, .85, .5] }[h.id], l = Math.max(0, h.sw || 0) * .5; R.add('q_' + h.id, h.x - Math.sin(h.yaw) * l, 0, h.z - Math.cos(h.yaw) * l, h.yaw, 1.15, 1.15, 1.15, ...c, 1.3, Math.max(0, h.hit) * .5, h.moving ? t * 11 : 0); R.add('disc', h.x, .05, h.z, 0, .7, 1, .7, ...c, .35); }
  if (!(k.down > 0)) {
    const mv = Math.hypot(k.vx, k.vz) > .5;
    R.add('king', k.x, mv ? Math.abs(Math.sin(t * 9)) * .1 : 0, k.z, k.yaw, 1.12, 1.12, 1.12, .16, .36, .9, 1, Math.max(0, k.hit) * .5, mv ? t * 12 : 0);
    for (const [q, a] of [[1.12, .9], [1.0, -1]]) if (a > 0) for (let i = 0; i < 20; i++) { const b = i * .314; R.add('path', k.x + Math.cos(b) * q, .05, k.z + Math.sin(b) * q, -b + 1.571, .36, 1, .09, .95, 1, .5, a); }
    if (run.state === 'run' && !o.idle) R.add('disc', k.x, .035, k.z, 0, 7.5, 1, 7.5, 1, 1, .6, .035);
  }
  for (const c of run.coins) { const b = c.home ? .5 + Math.min(.5, c.t) : Math.max(0, Math.min(1, c.t * 3 + (c.t < 0 ? 1 : 0))), s = c.v > 8 ? 1.15 : c.v > 3 ? 1 : c.v > 1 ? .88 : .75; R.add('coin', c.x, .3 + Math.sin(t * 4 + c.x * 3) * .06 + Math.sin(b * 3.14) * .7, c.z, t * 4 + c.z, s, s, s, 1, 1, 1, 1, .12); }
  for (const s of run.shots) {
    const q = Math.min(1, s.t / s.dur), x = s.sx + (s.tx - s.sx) * q, z = s.sz + (s.tz - s.sz) * q, arc = s.r ? 1.5 : .25, y = s.sy + (s.ty - s.sy) * q + Math.sin(q * 3.14) * arc, yaw = Math.atan2(-(s.tx - s.sx), -(s.tz - s.sz));
    if (s.kind === 'arrow' || s.kind === 'bolt') { R.add('arrowS', x, y, z, yaw, 1.2, 1.2, 1.1, 1, 1, 1, 1, .3); R.add('bolt', x + Math.sin(yaw) * .7, y, z + Math.cos(yaw) * .7, yaw, .05, .05, s.kind === 'bolt' ? 2.4 : 1.1, 1, s.kind === 'bolt' ? .75 : .95, s.kind === 'bolt' ? .3 : .75, .5); }
    else { const c = { fireball: [1, .45, .1], iceball: [.5, .85, 1], holy: [1, .95, .6] }[s.kind]; if (s.kind !== 'holy') R.add('shell', x, y, z, yaw, 1.5, 1.5, 1.1, 1, 1, 1); if (c) R.add('glow', x, y, z, 0, .42, .42, .42, ...c, .9); }
  }
  if (k.stun > 0) for (let i = 0; i < 4; i++) { const a = t * 6 + i * 1.571; R.add('coin', k.x + Math.cos(a) * .55, 2.3, k.z + Math.sin(a) * .55, a, .5, .5, .5, 1, 1, 1, 1, .5); }
  for (const w of run.warns) {                              // ボスの予告攻撃
    const q = 1 - w.t / w.dur; R.add('disc', w.x, .05, w.z, 0, w.r, 1, w.r, 1, .16, .1, .4); R.add('disc', w.x, .065, w.z, 0, w.r * q, 1, w.r * q, 1, .35, .1, .4 + .2 * Math.sin(t * 22));
    const x = w.sx + (w.x - w.sx) * q, z = w.sz + (w.z - w.sz) * q, y = 2.5 * (1 - q) + Math.sin(q * 3.14) * 6; R.add('rock', x, y, z, t * 7, .8, .9, .9, .55, .48, .42); if (Math.random() < .4) sc.smoke(x, y, z, 1, .6, [.5, .45, .4]);
  }
  for (const p of run.plots) if (p.lv && run.open(p) && (p.hex > 0 || p.rust > 0)) { const c = p.hex > 0 ? [.75, .3, 1] : [1, .6, .15]; for (let i = 0; i < 5; i++) { const a = t * 2.4 + i * 1.257; R.add('glow', p.x + Math.cos(a) * 1, .5 + i * .5, p.z + Math.sin(a) * 1, 0, .2, .34, .2, ...c, .7); } R.add('disc', p.x, .06, p.z, 0, 1.4, 1, 1.4, ...c, .4); }
  for (const z of run.zones) { if (z.k === 'burn') { for (let i = 0; i < 5; i++) { const a = i * 1.257 + z.x, r = z.r * .6 * hash(i + 2); R.add('glow', z.x + Math.cos(a) * r, .25 + .12 * Math.sin(t * 9 + i * 2), z.z + Math.sin(a) * r, 0, .32, .5 * Math.min(1, z.t), .32, 1, .42, .1, .55); } R.add('disc', z.x, .05, z.z, 0, z.r, 1, z.r, 1, .3, .08, .16); continue; } const c = z.k === 'fire' ? [1, .35, .1] : [.5, .85, 1]; R.add('disc', z.x, .06, z.z, 0, z.r, 1, z.r, ...c, .28 + .08 * Math.sin(t * 15)); if (z.k === 'ice') for (let i = 0; i < 8; i++) { const a = i * .785 + t, r = z.r * (.4 + hash(i) * .5); R.add('glow', z.x + Math.cos(a) * r, .4 + hash(i + 3), z.z + Math.sin(a) * r, 0, .16, .3, .16, .7, .95, 1, .8); } }
  sc.ground(); sc.fx();
  R.render(sc.cam, look.th, sc.sets, 0, t, -9);

  const c = open2d(sc);
  if (o.idle) return;
  for (const p of run.plots) {
    const cost = run.cost(p); if (!cost) continue;
    const at = run.spot(p), q = sc.project(at.x, .05, at.z); if (!q || q.x < -40 || q.x > sc.w + 40 || q.y < 0) continue;
    const s = Math.max(11, q.s * (cost - p.paid > 999 ? .48 : .62)), tx = String(cost - p.paid), w = tx.length * s * .6;
    sc.text(tx, q.x - s * .3, q.y, s, run.gold >= cost - p.paid ? '#fff' : '#ffd0c4', 'rgba(60,34,14,.9)'); coinDot(c, q.x + w * .5 + s * .18, q.y + s * .04, s * .34);
    const near = Math.hypot(run.king.x - at.x, run.king.z - at.z) < 3.4;
    if (near || ((!p.lv || p.base) && Math.hypot(p.x - run.king.x, p.z - run.king.z) < 9)) sc.text(p.k === 'land' ? '領地拡大' : p.base ? D.BASE_UP[run.baseLv] : p.lv ? `強化 Lv${p.lv + 1}` : D.NAMES[p.k], q.x, q.y + q.s * 1.28, Math.max(11, q.s * .36), '#fff');
  }
  for (const f of run.foes) if (f.k !== 'foot' && f.k !== 'boss' && f.hp < f.max && f.k !== 'wolf' && f.k !== 'bat') { if (f.k === 'priest' || f.k === 'hexer') { const q = sc.project(f.x, 2.7, f.z); if (q) sc.text('▼', q.x, q.y, 16, f.k === 'priest' ? '#7dffb0' : '#e2a8ff'); } const p = sc.project(f.x, f.k === 'eagle' ? 3 : 2, f.z); if (p) sc.bar(p.x, p.y, p.s * 1.2, 4, f.hp / f.max, '#ff5252'); }
  for (const p of run.plots) if (p.pile > 9 && run.open(p)) { const h = run.heap(p), q = sc.project(h.x, 1.5 + Math.min(.9, p.pile / 300), h.z); if (q && q.x > -20 && q.x < sc.w + 20 && q.y > 50) { const z = Math.min(24, 13 + p.pile / 60); coinDot(c, q.x - String(p.pile).length * z * .32 - 5, q.y, z * .42); sc.text(num(p.pile), q.x + z * .3, q.y, z, '#ffe34d'); } }
  { const p = sc.project(0, 4.7, 0); if (p) { sc.bar(p.x, p.y, 84, 9, run.rate, run.rate >= .8 ? '#4be37a' : run.rate >= .4 ? '#ffc928' : '#ff4b3a'); sc.text(`本丸 ${Math.ceil(run.rate * 100)}%`, p.x, p.y - 13, 13, '#fff'); } }
  if (!(k.down > 0) && k.hp < k.max * .98) { const p = sc.project(k.x, 2.5, k.z); if (p) sc.bar(p.x, p.y, 46, 6, k.hp / k.max, '#5fb4ff'); }
  // 次の波の予告: どの道に何が来るか
  { const w = run.waves[run.wave + 1], cur = run.waves[run.wave]; if (w && run.state === 'run' && (!cur || run.wi >= cur.length) && run.foes.length < 14) for (let l = 0; l < run.L; l++) {
    const a = w.filter((q) => q.lane === l); if (!a.length) continue; const g = run.gate(l) - 1, S = Math.sin(run.lanes[l]), C = Math.cos(run.lanes[l]); let q = sc.project(S * g, 1.2, C * g); if (!q) continue;
    const kinds = ['boss', 'hexer', 'priest', 'shield', 'eagle', 'ram', 'bat'].filter((k) => a.some((o) => o.k === k)).slice(0, 2).map((k) => (k === 'boss' ? 'ボス' : D.KEY[k][0])), tx = `次 ${a.length}体`, x = Math.max(64, Math.min(sc.w - 64, q.x)), y = Math.max(118, Math.min(sc.h - 150, q.y));
    c.fillStyle = 'rgba(150,24,16,.86)'; c.beginPath(); c.roundRect?.(x - 58, y - 16, 116, kinds.length ? 44 : 30, 10); c.fill(); sc.text(tx, x, y, 16, '#fff'); if (kinds.length) sc.text(kinds.join('・'), x, y + 17, kinds.join('').length > 6 ? 11 : 13, '#ffe34d');
  } }
  // 画面の外から来る敵の方角
  for (let l = 0; l < run.L; l++) {
    const a = run.foes.filter((f) => f.lane === l); if (!a.length) continue;
    let m = a[0]; for (const f of a) if (f.d < m.d) m = f;
    const p = sc.project(m.x, .5, m.z); if (!p || (p.x > 0 && p.x < sc.w && p.y > 60 && p.y < sc.h)) continue;
    const cx = sc.w / 2, cy = sc.h / 2, dx = p.x - cx, dy = p.y - cy, q = Math.min((cx - 30) / Math.abs(dx || 1), (cy - 120) / Math.abs(dy || 1)), x = cx + dx * q, y = cy + dy * q, an = Math.atan2(dy, dx), u = 1 + Math.sin(t * 8) * .1;
    c.save(); c.translate(x, y); c.rotate(an); c.scale(u, u); c.beginPath(); c.moveTo(24, 0); c.lineTo(6, -15); c.lineTo(6, 15); c.closePath(); c.fillStyle = '#e3271c'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); c.fill(); c.restore();
    c.beginPath(); c.arc(x, y, 15, 0, 6.3); c.fillStyle = '#e3271c'; c.fill(); c.stroke(); sc.text(String(a.length), x, y, 14, '#fff', 'rgba(90,0,0,.8)');
  }
  labels(sc); danger(sc, run.rate < .4 && run.state === 'run' ? (.4 - run.rate) * .6 + .06 * Math.sin(t * 6) : 0);
  if (o.stick) { const s = o.stick; c.globalAlpha = .5; c.beginPath(); c.arc(s.x, s.y, 46, 0, 6.3); c.fillStyle = 'rgba(20,24,36,.35)'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); c.beginPath(); c.arc(s.x + s.dx * 46, s.y + s.dy * 46, 21, 0, 6.3); c.fillStyle = '#fff'; c.fill(); c.globalAlpha = 1; }
}

// ════════ 王冠ロード ════════
const off = (z) => { const k = Math.max(0, Math.min(1, (z - 15) / 12)); return 1.3 * k * k * (3 - 2 * k); };
export function fxRoad(sc, ev) {
  let n = 0;
  for (const e of ev) {
    const z = -(e.z ?? 0), x = e.x ?? R2.RX;
    if (e.t === 'gate') { if (n++ < 2) { sc.burst(x, .8, -R2.GATE, 5, [.75, .4, 1], 5, .1, true); sc.label(x, 1.9, -R2.GATE - .5, '+' + num(e.n), e.core ? '#ffe34d' : '#cfe2ff', e.core ? .85 : .62, .55); if (e.core) sc.burst(x, .9, -R2.GATE, 6, [1, .85, .3], 6, .13, true); } }
    else if (e.t === 'bad') { sc.burst(x, .8, -R2.BAD, 8, [1, .25, .2], 5, .12, true); sc.label(x, 1.9, -R2.BAD, '半減', '#ff6a5a', .7, .6); }
    else if (e.t === 'hit') sc.burst(x, .8, z + .8, 3, [.6, .8, 1], 5, .1, true);
    else if (e.t === 'plus') { if (n++ < 6) sc.burst(x + off(e.z), .8, z, 3, [.8, .45, 1], 4, .1, true); }
    else if (e.t === 'take') { sc.burst(e.x ?? R2.RX, 1.2, z, 40, [1, .85, .35], 8, .16, true); sc.burst(R2.RX, .7, z, 18, [.95, .96, 1], 7, .24); sc.flash(R2.RX, 1.2, z, 2.4, [1, .85, .4], .35); sc.label(0, 3.2, -6, R2.REWARDS[e.k].name + '!', '#ffe34d', 1.15, 1.4); sc.labels.at(-1).z = -14; sc.shake = Math.max(sc.shake, .3); }
    else if (e.t === 'door') { sc.burst(R2.RX, 1, -R2.DOOR_Z, 44, [.72, .46, .24], 9, .28); sc.label(R2.RX, 3, -R2.DOOR_Z, '突破! +10ラッシュ', '#ffe34d', 1.1, 1.8); sc.shake = .5; }
    else if (e.t === 'castle') { if (Math.random() < .35) { const X = (Math.random() - .5) * 9; sc.flash(X, 1 + Math.random() * 3, -R2.FAR + .5, .8, [1, .6, .25], .2); sc.burst(X, 1.5, -R2.FAR + .6, 3, [.5, .42, .46], 6, .24); } }
    else if (e.t === 'giant') { sc.burst(e.x, 1, z, e.boss ? 40 : 18, [.9, .25, .18], 8, .24); sc.flash(e.x, 1, z, e.boss ? 3 : 1.6, [1, .6, .3], .35); if (e.boss) sc.landed = false; }
    else if (e.t === 'boar') sc.burst(e.x, .6, z, 14, [.55, .34, .26], 6, .2);
    else if (e.t === 'wall') { if (Math.random() < .3) sc.burst(e.x, .5, -2.4, 3, [.9, .3, .25], 5, .15); sc.shake = Math.max(sc.shake, .12); }
    else if (e.t === 'burn') { if (Math.random() < .7) sc.flash(R2.LX + (Math.random() - .5) * 3, .6, z, 1.5, [1, .5, .12], .4); sc.burst(R2.LX + (Math.random() - .5) * 4, .5, z, 4, [1, .55, .15], 7, .14, true); }
    else if (e.t === 'wing') sc.shake = .4;
    else if (e.t === 'revive') sc.flash(0, 1, -4, 8, [.5, .8, 1], .6);
  }
}
function crowd(sc, a, dir, t, scale, col, seed) {
  const R = sc.r, cap = sc.quality > .72 ? 33 : 22, v = dir > 0 ? 3.2 : 1.75, s = t * v / R2.DZ, w0 = Math.floor(s), fr = s - w0;
  for (let i = 0; i < R2.CELLS; i++) {
    if (!(a[i] > .05)) continue;
    const n = Math.min(cap, Math.ceil(5 * Math.sqrt(a[i] * scale))), id = dir > 0 ? i - w0 : i + w0;      // 歩みに合わせて隊列ごと流れる
    for (let j = 0; j < n; j++) {
      const slot = (j * 7 + ((id * 5) % cap + cap)) % cap, row = Math.floor(slot / 11), h = hash(id * 31 + slot * 7 + seed), zc = R2.zOf(i) + ((row + .5) / (cap / 11) - .5) * R2.DZ + (h - .5) * .2 + (dir > 0 ? fr - .5 : .5 - fr) * R2.DZ;
      const x = R2.LX - off(zc) + (slot % 11 - 5 + (row % 2 - .5) * .45) * .41 + (hash(h * 99) - .5) * .16, sz = .74 + h * .1;
      R.add('foot', x, Math.abs(Math.sin(t * 11 + h * 9)) * .05, -zc, dir > 0 ? 0 : Math.PI, sz, sz, sz, col[0] * (.88 + h * .2), col[1] * (.88 + h * .2), col[2] * (.88 + h * .2), 1, 0, t * 11 + h * 9);
    }
  }
}
function rails(R) {
  const put = (x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / 2)); for (let i = 0; i < n; i++) { const k = (i + .5) / n; R.add('rail', x0 + dx * k, 0, z0 + dz * k, Math.atan2(dx, dz), 1, 1, l / n / 2, 1, 1, 1); } };
  for (const s of [-1, 1]) {
    put(s * 5.75, 8, s * 5.75, -6.5);
    for (let z = 6.5; z < 44; z += 3) { const a = off(z), b = off(z + 3); put(s * (5.55 + a), -z, s * (5.55 + b), -z - 3); put(s * (.35 + a), -z, s * (.35 + b), -z - 3); }
    R.add('pillar', s * 5.6, 0, -6.4, 0, .9, .9, .9, 1, 1, 1); R.add('pillar', s * (5.55 + off(20)), 0, -20, 0, 1, 1, 1, 1, 1, 1);
  }
  R.add('pillar', 0, 0, -6.4, 0, 1, 1, 1, 1, 1, 1); R.add('pillar', .45 + off(19.5), 0, -19.5, 0, 1, 1, 1, 1, 1, 1);
}
export function drawRoad(sc, run, dt, o = {}) {
  sc.tick(dt); sc.scroll = 0;
  const R = sc.r, t = sc.t, un = run.P * 2.2;
  sc.camX += (run.x * .13 - sc.camX) * Math.min(1, dt * 5);
  if (o.idle) camOf(sc, Math.sin(t * .2) * .6, -6, 13, 13, 6.2, -(1 - 2 * o.top / sc.h * .56), 3);
  else camOf(sc, sc.camX, -4.4, 17.6, 11.4, 6.75, -.13, 4.4);
  R.begin(); rails(R);
  R.add('fort', 0, 0, -R2.FAR - 1.8, 0, 1.75, 1.45, 1.5, 1, 1, 1, 1, run.castle < run.maxCastle * .3 ? .15 + .1 * Math.sin(t * 9) : 0);
  if (run.castle < run.maxCastle * .7 && Math.random() < .3) sc.smoke((Math.random() - .5) * 8, 4, -R2.FAR, 1, 2, [.2, .17, .2]);
  crowd(sc, run.blue, 1, t, run.pw / un, BLUE, 1); crowd(sc, run.red, -1, t, 1 / un, RED, 50);
  if (run.clashT > 0) for (let i = 0; i < 5; i++) { const x = R2.LX - off(run.clash) + (Math.random() - .5) * 4.4; if (i < 3) R.add('glow', x, .7, -run.clash - .3 + Math.random() * .8, 0, .34, .34, .34, 1, .85, .55, .8); if (sc.parts.length < 200 && Math.random() < .5) sc.burst(x, .6, -run.clash - .3, 1, Math.random() < .5 ? [.95, .92, .85] : [.9, .25, .2], 5, .16); }
  for (const g of run.giants) {
    const x = g.x - off(g.z);
    if (g.boss) { sc.boss({ kind: ['ogre', 'golem', 'crab', 'mech', 'dragon'][(run.stage / 5 - 1) % 5], x, z: -g.z, hp: g.hp, max: g.max, hit: g.hit, scale: 1.55, walk: !g.fight }, 0); continue; }
    const ph = t * 6 + g.ph; R.add('heavy', x, Math.abs(Math.cos(ph)) * .1, -g.z, Math.PI, 1.65, 1.65, 1.65, ...RED, 1, Math.max(0, g.hit) * .4, g.fight ? Math.sin(t * 9) : ph);
  }
  for (const b of run.boars) { const s = b.big ? 1.9 : 1.15; R.add('boar', b.x, Math.abs(Math.sin(t * 10)) * .08, -b.z, Math.PI + (b.wait > 0 ? Math.sin(t * 40) * .06 : 0), s, s, s, 1, 1, 1, 1, Math.max(0, b.hit) * .5, b.wait > 0 ? 0 : t * 13); }
  // 左のゲート
  const pan = (x, z, w, h, c, a = .62, y = .08) => { R.add('panel', x, y, z, 0, w, h, 1, ...c, a); R.add('path', x, .03, z + .5, 0, w, 1, 1, ...c, .22); };
  { const p = 1 + .03 * Math.sin(t * 5); pan(R2.LX, -R2.GATE, 4.75, 1.45 * p, VIOLET); for (const s of [-1, 1]) R.add('post', R2.LX + s * 2.42, 0, -R2.GATE, 0, .8, .78, .8, .7, .3, 1); }
  if (run.core !== null) { const q = .7 + .3 * Math.sin(t * 7); pan(run.core, -R2.GATE + .06, R2.CORE * 2, 1.5, [1, .78, .15], .5 * q + .2); R.add('glow', run.core, .8, -R2.GATE, 0, .6, .9, .3, 1, .8, .25, .4 * q); }
  if (run.bad) { pan(run.bad.x, -R2.BAD, 1.7, 1.05, [1, .15 + run.badHit * .3, .12], .68); for (const s of [-1, 1]) R.add('post', run.bad.x + s * .88, 0, -R2.BAD, 0, .55, .55, .55, 1, .2, .15); }
  // 右の道
  for (const b of run.blocks) if (b.hp > 0) {
    const f = Math.max(0, b.hit), s = 1 + f * .03, y = 1.27 + Math.abs(Math.sin(t * 2 + b.z)) * .05;
    R.add('numblock', b.x, 0, -b.z, 0, .575 * s, s, s, 1, 1, 1, 1, f * .4); R.add('r_' + b.k, b.x, y, -b.z, Math.sin(t * 1.2 + b.z) * .35, 1.08, 1.08, 1.08, 1, 1, 1, 1, f * .2);
  }
  if (!run.door.open) { const f = Math.max(0, run.door.hit); R.add('doorW', R2.RX + off(R2.DOOR_Z), 0, -R2.DOOR_Z, 0, .92, 1, 1, 1, 1, 1, 1, f * .3); }
  R2.PLUS_Z.forEach((z, i) => { const c = run.door.open ? VIOLET.map((v) => Math.min(1, v + .12 + .1 * Math.sin(t * 9 - i))) : VIOLET; pan(R2.RX + off(z), -z, 4.6, 1.35, c, .6); for (const s of [-1, 1]) R.add('post', R2.RX + off(z) + s * 2.35, 0, -z, 0, .6, .72, .6, .7, .3, 1); });
  // 撃ち出した兵
  for (const s of run.squads) {
    const n = Math.min(s.right && s.n > 40 ? 16 : 9, Math.max(1, Math.round(s.n * .9))), x = s.x + (s.right ? off(s.z) : -off(s.z)), y = Math.max(0, .7 - (s.z - 1.6) * .45);
    for (let i = 0; i < n; i++) { const q = i ? .2 * Math.sqrt(i) : 0, a = i * 2.4; R.add('foot', x + Math.cos(a) * q, y + Math.abs(Math.sin(t * 15 + i)) * .06, -s.z + Math.sin(a) * q, 0, .74, .74, .74, ...BLUE, 1, s.z < 3 ? .5 : 0, t * 15 + i); }
  }
  // 大砲と王
  const rc = Math.max(0, run.cd / run.rate) ** 2 * .22;
  R.add('cannonR', run.x, 0, .55 + rc, (run.tx - run.x) * -.12, 1.15, 1.15, 1.15, 1, 1, 1);
  if (rc > .16) { R.add('glow', run.x, 1.06, -.95, 0, .75, .75, .75, .6, .82, 1, .9); if (Math.random() < .4) sc.smoke(run.x, 1, -1.2, 1, .5, [.85, .9, 1]); }
  if (!o.idle) R.add('path', run.x, .035, -4.2, 0, .7, 1, 7, .6, .85, 1, .16);
  if (run.wings) { const z = -run.wings.z, y = 2.4 + Math.sin(t * 4) * .2; R.add('griffin', R2.LX, y, z, 0, 2, 2, 2, 1, 1, 1); R.add('griffin_w', R2.LX, y, z, 0, 2, 2, 2, 1, 1, 1, 1, 0, t * 9); R.add('glow', R2.LX, .6, z - 2.5, 0, 2.2, 1.2, 2.2, 1, .55, .15, .8); }
  sc.ground(); sc.fx();
  R.render(sc.cam, NIGHT, sc.sets, 0, t, -9);

  const c = open2d(sc);
  const put = (s, x, y, z, k, col = '#fff', st = 'rgba(38,12,70,.92)') => { const p = sc.project(x, y, z); if (p && p.s > 5) sc.text(s, p.x, p.y, Math.min(p.s * k, p.s * 4 / Math.max(2, s.length) * 1.4), col, st); };
  for (let i = R2.PLUS_Z.length; i--;) { const z = R2.PLUS_Z[i]; put('+10', R2.RX + off(z), .78, -z, .95); }
  put('×' + run.mult, R2.LX, .82, -R2.GATE, 1.25);
  if (run.bad) put('÷2', run.bad.x, .62, -R2.BAD, .8, '#fff', 'rgba(110,0,0,.9)');
  if (run.core !== null) put('×1.4', run.core, 2.15, -R2.GATE, .5, '#ffe34d');
  if (o.idle) { for (const b of run.blocks) put(num(b.hp), b.x, .62, -b.z + .7, .8, '#fff', '#1b2230'); return; }
  if (!run.door.open && !run.blocks.some((b) => b.hp > 0)) put(num(run.door.hp), R2.RX + .6, 1, -R2.DOOR_Z + .3, 1.2, '#fff', '#3b2010');
  for (const b of [...run.blocks].reverse()) if (b.hp > 0) put(num(b.hp), b.x, .62, -b.z + .7, .8 * (1 + Math.max(0, b.hit) * .06), '#fff', '#1b2230');
  { const row = run.blocks.find((q) => q.hp > 0)?.row; for (const b of run.blocks) if (b.row === row && b.hp > 0) put(R2.REWARDS[b.k].name, b.x, 2.05, -b.z, .42, '#ffe34d'); }
  for (const b of run.boars) put(num(b.hp), b.x, b.big ? 2 : 1.4, -b.z, .7, '#ffd9c9', '#4a1408');
  for (const g of run.giants) { const p = sc.project(g.x - off(g.z), g.boss ? 4.4 : 3, -g.z); if (p) sc.bar(p.x, p.y, g.boss ? 90 : p.s * 1.5, g.boss ? 9 : 4, g.hp / g.max, '#ff5252'); }
  { const b = run.sum(run.blue), e = run.sum(run.red); if (b > 1) { const z = Math.min(run.front - 1.5, 26); put(num(b), R2.LX - off(z), 1.5, -Math.max(z, 5), .8, '#cfe4ff', 'rgba(8,34,92,.95)'); } if (e > 1) { const z = Math.max(8, Math.min(34, run.front + 3)); put(num(e), R2.LX - off(z), 1.7, -z, .8, '#ffd2cc', 'rgba(92,8,8,.95)'); } }
  { const p = sc.project(run.x, 0, 1.9); if (p) sc.text(`${Math.round(run.pack)}人`, p.x, p.y + 10, 15, '#fff', 'rgba(8,34,92,.95)'); }
  labels(sc);
  const w = run.wall / run.maxWall; danger(sc, run.state === 'run' && w < 1 ? (1 - w) * .3 + (run.front < 5 ? .12 + .06 * Math.sin(t * 9) : 0) : 0);
}
export const bossName = (k) => BOSSES[k].name;
