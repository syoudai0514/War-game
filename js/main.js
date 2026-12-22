// ============================================================
//  main.js — 起動・画面の切り替え・操作
// ============================================================
import * as B from './balance.js';
import { Run } from './sim.js';
import { Meta } from './meta.js';
import { Renderer } from './gl.js';
import { buildMeshes } from './models.js';
import { Scene, levelColor, tier } from './scene.js';
import * as snd from './sound.js';
import * as pwa from './pwa.js';

const $ = (id) => document.getElementById(id);
const sfx = snd.sfx;
const app = $('app');

let store = null;
try { store = window.localStorage; store.getItem('x'); } catch { store = null; }
const meta = new Meta(store);

let renderer, scene;
try {
  const meshes = buildMeshes();
  renderer = new Renderer($('view'), meshes);
  scene = new Scene(renderer, meshes, $('over'));
} catch (e) {
  console.error(e);
  dialog('', '<h2>起動できません</h2><p>このブラウザは3D表示(WebGL2)に対応していません。Safari / Chrome を最新版にするか、別のブラウザで開いてください。</p>');
  throw e;
}

// ── 画面サイズ ──
function resize() {
  const r = app.getBoundingClientRect();
  scene.resize(r.width, r.height, window.devicePixelRatio || 1);
}
new ResizeObserver(resize).observe(app);
resize();

// ── アイコン(3Dモデルから作る)──
const icons = new Map();
function unitIcon(k, lv) {
  const key = k + tier(lv) + '-' + ((lv - 1) % 10);
  if (!icons.has(key)) {
    const c = levelColor(lv), t = tier(lv);
    icons.set(key, k === 'trooper' ? renderer.icon('s_' + ['rifle', 'minigun', 'laser'][t], c, 120, { dist: 3.5, cy: .47, yaw: 2.6 })
      : k === 'tank' ? renderer.icon('tank' + t, c, 120, { dist: 4.8, cy: .42, yaw: 2.3 })
        : renderer.icon('heli' + t, c, 120, { dist: 5.8, cy: .45, yaw: 2.2, extra: [['rotor', 0, .82, -.1, .5, 1, 1, 1, 1, 1, 1]] }));
  }
  return icons.get(key);
}
const gunIcon = (i) => { const k = 'gun' + i; if (!icons.has(k)) icons.set(k, renderer.icon('g_' + B.WEAPONS[i].id, [1, 1, 1], 88, { dist: 3.6, cy: 0, yaw: 1.9 })); return icons.get(k); };

// ── 音 ──
const SPK = '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3z';
function drawMute() { $('mute').innerHTML = SPK + (meta.d.muted ? 'M16 9l5 6m0-6l-5 6" stroke="#fff" stroke-width="2.4"/></svg>' : 'M16.500 12A4.500 4.500 0 0 0 14 8v8a4.500 4.500 0 0 0 2.500-4zM14 3.200v2.100a7 7 0 0 1 0 13.400v2.100a9 9 0 0 0 0-17.600z"/></svg>'); }
snd.setMuted(meta.d.muted);
drawMute();
$('mute').onclick = () => { meta.d.muted = !meta.d.muted; snd.setMuted(meta.d.muted); meta.save(); drawMute(); };
addEventListener('pointerdown', () => snd.unlock(), true);
addEventListener('pointerup', () => snd.unlock(), true);        // iOS は指を離した時でないと許可されないことがある

// ── ダイアログ ──
function dialog(cls, html, binds = {}) {
  const m = $('modal'), c = m.firstElementChild;
  c.className = 'card ' + cls; c.innerHTML = html; m.hidden = false;
  c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
  for (const k in binds) c.querySelector(k).onclick = () => { sfx.tap(); binds[k](); };
}
const closeDialog = () => { $('modal').hidden = true; };

// ════════ 基地 ════════
let screen = 'home', tab = 'merge', dragging = null;
const board = $('board');
for (let i = 0; i < B.BOARD; i++) { const d = document.createElement('div'); d.className = 'cell'; board.append(d); }
const cells = [...board.children];
const rgb = (c, k) => `rgb(${c.map((v) => Math.round(Math.min(1, v * k + (k > 1 ? .12 : 0)) * 255)).join(',')})`;

function unitEl(u, best) {
  const d = document.createElement('div');
  d.className = 'unit' + (best ? ' best' : '');
  const c = levelColor(u.lv).map((v) => v * .4 + .42);
  d.style.setProperty('--c1', rgb(c, 1.15)); d.style.setProperty('--c2', rgb(c, .8));
  d.innerHTML = `<img alt="" src="${unitIcon(u.k, u.lv)}"><b>${u.lv}</b>`;
  d.setAttribute('aria-label', `${B.KINDS[u.k].name} レベル${u.lv}`);
  return d;
}
function drawHome(pop = -1) {
  const d = meta.d, shown = {};
  cells.forEach((c, i) => {
    c.className = 'cell'; c.replaceChildren();
    const u = d.board[i];
    if (!u) return;
    const best = u.lv === meta.best(u.k) && !shown[u.k];
    if (best) shown[u.k] = 1;
    const e = unitEl(u, best);
    if (i === pop) e.classList.add('pop');
    c.append(e);
  });
  $('coins').textContent = B.fmt(d.coins);
  $('world').textContent = B.WORLDS[B.worldOf(d.stage)].name;
  const pair = meta.findPair(), can = !meta.full && d.coins >= meta.crateCost;
  $('buy').lastElementChild.innerHTML = `<i class="c"></i>${B.fmt(meta.crateCost)}`;
  $('buy').querySelector('i').style.cssText = 'border-radius:50%;background:var(--yellow);box-shadow:inset 0 0 0 2px #e59a0c';
  $('buy').firstElementChild.textContent = meta.crateLv > 1 ? `召集 Lv${meta.crateLv}` : 'ユニット召集';
  $('buy').classList.toggle('off', !can);
  $('auto').classList.toggle('off', !pair);
  const upReady = Object.keys(B.UPGRADES).some((k) => d.upg[k] < B.UPGRADES[k].max && d.coins >= meta.upgCost(k));
  document.querySelector('[data-tab=upg]').classList.toggle('dot', upReady && tab !== 'upg');
  document.querySelector('[data-tab=merge]').classList.toggle('dot', (can || !!pair) && tab !== 'merge');
  $('tip').textContent = pair ? '同じユニットを重ねると合体してレベルアップ' : meta.full ? '盤がいっぱい。ユニットを合体させよう' : can ? '召集して仲間を増やそう' : '出撃してコインを集めよう';
  const pity = Math.min(B.PITY_MAX, d.fails) * B.PITY;
  $('go').firstElementChild.textContent = `ステージ${d.stage} 出撃`;
  $('go').lastElementChild.textContent = pity ? `援軍で火力 +${Math.round(pity * 100)}%` : B.isBig(d.stage) ? '大ボス出現・報酬1.8倍' : '';
  $('go').lastElementChild.hidden = !$('go').lastElementChild.textContent;
  $('go').classList.toggle('ready', !can && !pair);
  if (tab === 'upg') drawUpg();
}
function drawUpg() {
  $('tab-upg').replaceChildren(...Object.entries(B.UPGRADES).map(([k, u]) => {
    const lv = meta.d.upg[k], max = lv >= u.max, cost = max ? 0 : meta.upgCost(k);
    const b = document.createElement('button');
    b.className = 'upg' + (!max && meta.d.coins >= cost ? '' : ' off');
    b.innerHTML = `<b>${u.name}<em>Lv${lv}</em></b><span>${u.unit(lv)}${max ? '' : ' → ' + u.unit(lv + 1).replace(/^\S+ /, '')}</span><div class="cost">${max ? '最大' : '<i></i>' + B.fmt(cost)}</div>`;
    b.onclick = () => { if (meta.upgrade(k)) sfx.merge(lv); else sfx.no(); drawHome(); };
    return b;
  }));
}
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => {
  tab = b.dataset.tab; sfx.tap();
  for (const o of document.querySelectorAll('[data-tab]')) o.classList.toggle('on', o === b);
  $('tab-merge').hidden = tab !== 'merge'; $('tab-upg').hidden = tab !== 'upg';
  drawHome();
};
$('buy').onclick = () => { const i = meta.buy(); if (i < 0) sfx.no(); else sfx.buy(); drawHome(i); };
$('auto').onclick = async () => {
  if ($('auto').busy) return;
  if (!meta.findPair()) { sfx.no(); return; }
  $('auto').busy = true;
  for (let p; screen === 'home' && !dragging && (p = meta.findPair());) { mergeAt(p[0], p[1]); await new Promise((r) => setTimeout(r, 130)); }
  $('auto').busy = false;
};
function mergeAt(a, b) {
  const before = { ...Object.fromEntries(Object.keys(B.KINDS).map((k) => [k, meta.best(k)])) };
  const res = meta.drop(a, b);
  if (res === 'merge') {
    const u = meta.d.board[b];
    sfx.merge(u.lv);
    if (u.lv > before[u.k]) scene.burst({ trooper: 0, tank: 1.95, heli: -1.95 }[u.k], 1, .3, 26, levelColor(u.lv), 5, .13, true);
  } else if (res) sfx.tap();
  drawHome(res === 'merge' ? b : -1);
}

// ドラッグで合体
const cellAt = (x, y) => cells.findIndex((c) => { const r = c.getBoundingClientRect(); return x >= r.left - 3 && x <= r.right + 3 && y >= r.top - 3 && y <= r.bottom + 3; });
board.addEventListener('pointerdown', (e) => {
  if (dragging) return;
  const i = cellAt(e.clientX, e.clientY), u = meta.d.board[i];
  if (!u) return;
  const r = cells[i].getBoundingClientRect(), g = unitEl(u, false);
  g.classList.add('lift');
  Object.assign(g.style, { width: r.width + 'px', height: r.height + 'px', inset: 'auto', left: r.left + 'px', top: r.top + 'px' });
  document.body.append(g);
  cells[i].firstElementChild.style.opacity = .25;
  dragging = { i, g, id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
  board.setPointerCapture(e.pointerId);
  meta.d.board.forEach((t, j) => { if (j !== i && t && t.k === u.k && t.lv === u.lv) cells[j].classList.add('can'); });
  sfx.tap();
});
board.addEventListener('pointermove', (e) => {
  if (!dragging || e.pointerId !== dragging.id) return;
  dragging.g.style.left = e.clientX - dragging.dx + 'px'; dragging.g.style.top = e.clientY - dragging.dy + 'px';
  const t = cellAt(e.clientX, e.clientY);
  cells.forEach((c, j) => c.classList.toggle('drop', j === t));
});
const endDrag = (e) => {
  if (!dragging || e.pointerId !== dragging.id) return;
  const { i, g } = dragging; dragging = null; g.remove();
  const t = e.type === 'pointerup' ? cellAt(e.clientX, e.clientY) : -1;
  if (t >= 0 && t !== i) mergeAt(i, t); else drawHome();
};
board.addEventListener('pointerup', endDrag);
board.addEventListener('pointercancel', endDrag);

function goHome() {
  screen = 'home'; app.dataset.screen = 'home'; app.classList.remove('bossing');
  run = null; closeDialog(); scene.reset(); snd.music('home');
  resize(); drawHome();
  applyUpdate();
}

// ════════ 出撃 ════════
let run = null, paused = false, look = null, ended = 0;
$('go').onclick = () => start();
function start() {
  if (dragging) return;
  snd.unlock(); sfx.boss();
  look = { trooper: meta.best('trooper'), tank: meta.best('tank'), heli: meta.best('heli') };
  run = new Run(meta.d.stage, meta.loadout());
  screen = 'run'; app.dataset.screen = 'run'; app.classList.remove('bossing');
  paused = false; ended = 0;
  scene.reset(); closeDialog();
  $('stage-no').textContent = 'ステージ ' + run.stage;
  $('bossbar').classList.remove('on'); $('perks').replaceChildren();
  $('hint').classList.toggle('on', meta.d.plays < 3);
  hudCache.w = -1;
  banner(B.WORLDS[B.worldOf(run.stage)].name + (B.isBig(run.stage) ? '\n大ボス戦' : ''));
  snd.music('battle');
}
function banner(t) { const b = $('banner'); b.innerText = t; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }

// 指の移動量ぶん動かす(指を置いた場所にワープしない)
let steer = null;
const touch = $('touch');
touch.addEventListener('pointerdown', (e) => { if (!run) return; touch.setPointerCapture(e.pointerId); steer = { id: e.pointerId, x: e.clientX, from: run.tx }; });
touch.addEventListener('pointermove', (e) => {
  if (!run || !steer || e.pointerId !== steer.id) return;
  const want = steer.from + (e.clientX - steer.x) / scene.w * 13.5;
  run.steer(want);
  if (run.tx !== want) { steer.from = run.tx; steer.x = e.clientX; }     // 端で折り返した時にすぐ反応させる
  if (Math.abs(e.clientX - steer.x) > 12 || steer.moved) { steer.moved = true; $('hint').classList.remove('on'); }
});
for (const t of ['pointerup', 'pointercancel']) touch.addEventListener(t, (e) => { if (steer?.id === e.pointerId) steer = null; });
const keys = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (!run) return;
  if (e.code === 'Space') { e.preventDefault(); strike(); }
  if (e.code === 'Escape') pause();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function strike() { if (run && !paused && run.strike()) sfx.jet(); }
$('strike').addEventListener('pointerdown', (e) => { e.preventDefault(); strike(); });

function pause() {
  if (!run || paused || run.state === 'won' || run.state === 'lost' || run.state === 'perk') return;
  paused = true;
  dialog('', '<h2>一時停止</h2><button class="btn red" id="p1">つづける</button><button class="btn white" id="p2">基地へ戻る</button><p>ここまでのコインは受け取れます</p>', {
    '#p1': () => { paused = false; closeDialog(); },
    '#p2': () => { run.state = 'lost'; meta.finish(run); goHome(); },
  });
}
$('pause').onclick = pause;

const PERK_ART = {
  power: ['#e8452c', 'M12 2l3 6v9H9V8zM8 19h8v3H8z'],
  rate: ['#f08c00', 'M13 2L4 14h7l-2 8 10-13h-7z'],
  troops: ['#2f8cff', 'M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm9 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM1 20c0-4 3-7 7-7s7 3 7 7zm16 0h6c0-3-2-6-6-6-1 0-1 0-2 .4 1.300 1.500 2 3.500 2 5.600z'],
  blast: ['#d6336c', 'M12 1l2.500 6L20 4l-2 6 5 2-5 2 2 6-5.500-3L12 23l-2.500-6L4 20l2-6-5-2 5-2-2-6 5.500 3z'],
  frost: ['#15aabf', 'M11 1h2v6l4-3 1 2-5 4v1l1 .5 6-2 .6 2-4.600 1.500 4.600 1.500-.6 2-6-2-1 .5v1l5 4-1 2-4-3v6h-2v-6l-4 3-1-2 5-4v-1l-1-.5-6 2-.6-2L8 13l-4.600-1.500.6-2 6 2 1-.5v-1L6 6l1-2 4 3z'],
  shield: ['#3b6fb5', 'M12 1l9 4v7c0 5-4 9-9 11-5-2-9-6-9-11V5z'],
  ally: ['#2b8a3e', 'M3 14h18l1 4-3 3H5l-3-3zM7 8h8l1 5H6zm8 1h8v2h-8z'],
  strike: ['#7048e8', 'M21 16v-2l-8-5V3.500a1.500 1.500 0 0 0-3 0V9l-8 5v2l8-2.500V19l-2 1.500V22l3.500-1 3.500 1v-1.500L13 19v-5.500z'],
};
function showPerks() {
  steer = null;
  dialog('', '<h2>能力を選べ</h2>' + run.offer.map((id) => `<button class="pick" style="--c:${PERK_ART[id][0]}"><svg viewBox="0 0 24 24"><path d="${PERK_ART[id][1]}"/></svg><b>${B.PERKS[id].name}</b><span>${B.PERKS[id].desc}</span></button>`).join(''));
  const at = performance.now();
  $('modal').querySelectorAll('.pick').forEach((b, i) => {
    b.onclick = () => {
      if (performance.now() - at < 260) return;          // 操作中の指での誤タップ防止
      const id = run.offer[i];
      run.choose(i); closeDialog(); sfx.gate(true);
      const s = document.createElement('span'); s.textContent = B.PERKS[id].name; $('perks').append(s);
      drain();
    };
  });
}

function drain() {
  const ev = run.events;
  if (!ev.length) return;
  scene.consume(ev);
  for (const e of ev) {
    if (e.t === 'shot') sfx.shot(e.w);
    else if (e.t === 'kill') sfx.kill();
    else if (e.t === 'tick') sfx.tick(e.good);
    else if (e.t === 'gate') sfx.gate(e.good);
    else if (e.t === 'crate') { if (e.kind === 'tnt') sfx.boom(true); else sfx.crate(); }
    else if (e.t === 'boom') sfx.boom(e.big);
    else if (e.t === 'loss' || e.t === 'smash') sfx.hurt();
    else if (e.t === 'slam') sfx.boom(true);
    else if (e.t === 'warn') sfx.warn();
    else if (e.t === 'perk') showPerks();
    else if (e.t === 'boss') {
      sfx.boss(); snd.music('boss'); app.classList.add('bossing');
      banner(e.big ? '大ボス襲来' : 'ボス襲来');
      $('bossbar').classList.add('on');
      $('bossbar').firstElementChild.textContent = { ogre: '鬼将軍', crab: '甲殻要塞', mech: '重装機兵' }[run.boss.kind];
    } else if (e.t === 'won') { snd.music(null); sfx.boom(true); setTimeout(sfx.win, 900); }
    else if (e.t === 'lost') { snd.music(null); sfx.lose(); }
  }
  ev.length = 0;
}

function result() {
  const r = run, { won, coins } = meta.finish(r);
  const s = `<div class="stats"><div>撃破<b>${r.kills}</b></div><div>最大兵力<b>${r.peak}</b></div><div>${won ? '時間' : '進行度'}<b>${won ? Math.round(r.time) + '秒' : Math.round(r.progress * 100) + '%'}</b></div></div>`;
  const gain = `<div class="gain"><i class="ci"></i>+${B.fmt(coins)}</div>`;
  if (won) dialog('win', `<h2>ステージ${r.stage} クリア</h2>${gain}${s}<button class="btn red" id="r1">基地へ戻って強化</button><button class="btn white" id="r2">このまま次のステージへ</button>`, { '#r1': goHome, '#r2': start });
  else {
    const n = Math.round(Math.min(B.PITY_MAX, meta.d.fails) * B.PITY * 100);
    dialog('lose', `<h2>${r.boss ? 'あと一歩' : '部隊全滅'}</h2>${r.boss ? `<p>ボスの残り体力 ${Math.max(1, Math.ceil(r.boss.hp / r.boss.max * 100))}%</p>` : ''}${gain}${s}<p>次の挑戦は援軍で火力 +${n}%</p><button class="btn red" id="r1">基地で強化する</button><button class="btn white" id="r2">すぐ再挑戦</button>`, { '#r1': goHome, '#r2': start });
  }
  $('modal').querySelector('.ci').style.cssText = 'border-radius:50%;background:var(--yellow);box-shadow:inset 0 0 0 4px #e59a0c';
  sfx.coin();
}

const hudCache = { w: -1 };
function hud() {
  $('prog').firstElementChild.style.width = run.progress * 100 + '%';
  $('run-coins').textContent = B.fmt(run.coins);
  const g = Math.floor(run.gauge);
  if (g !== hudCache.g) { hudCache.g = g; $('strike').style.setProperty('--p', g); $('strike').classList.toggle('on', g >= 100); }
  if (run.weapon !== hudCache.w) { hudCache.w = run.weapon; $('weapon').innerHTML = `<img alt="" src="${gunIcon(run.weapon)}">${B.WEAPONS[run.weapon].name}`; }
  if (run.boss) $('bossbar').querySelector('u').style.width = run.boss.hp / run.boss.max * 100 + '%';
}

// ════════ ループ ════════
let last = performance.now(), slow = 0, frames = 0;
const STEP = 1 / 60;
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.max(0, (now - last) / 1000), dt = Math.min(.05, real);
  last = now;
  // 重い端末では解像度を自動で下げる
  if (real < .2 && ++frames > 90) { slow = slow * .97 + (real > .024 ? .03 : 0); if (slow > .6 && scene.quality > .55) { scene.quality -= .15; slow = 0; frames = 0; resize(); } }

  if (screen === 'home') { scene.drawHome(meta, dt, $('base').offsetTop); return; }
  if (!run) return;
  if (!paused) {
    if (keys.ArrowLeft || keys.KeyA) run.steer(run.tx - 11 * dt);
    if (keys.ArrowRight || keys.KeyD) run.steer(run.tx + 11 * dt);
    acc = Math.min(acc + dt, .1);
    while (acc >= STEP) { acc -= STEP; run.step(STEP); }
    drain();
    if (run.state === 'won' || run.state === 'lost') { ended += dt; if (ended > (run.state === 'won' ? 2.2 : 1.1) && ended < 99) { ended = 99; result(); } }
  }
  if (run) { scene.drawRun(run, look, paused || run.state === 'perk' ? 0 : dt); hud(); }
}

// ── 友達に送る・ホーム画面に追加 ──
let updated = false;
function applyUpdate() { if (updated && screen === 'home' && $('modal').hidden && !dragging) { meta.save(); location.reload(); } }
pwa.register(() => { updated = true; applyUpdate(); });
let menuSeen = true;
try { menuSeen = !!store?.getItem('armyrush.menu'); } catch { /* 印が出ないだけ */ }
$('menu').hidden = !pwa.available;
$('menu').classList.toggle('dot', !menuSeen && !pwa.standalone());
$('menu').onclick = () => {
  sfx.tap();
  try { store?.setItem('armyrush.menu', '1'); } catch { /* 同上 */ }
  $('menu').classList.remove('dot');
  const add = !pwa.standalone();
  dialog('', `<h2>友達と遊ぶ</h2><p>リンクを送れば、友達もすぐ無料で遊べます</p><button class="btn blue" id="m1">友達に送る</button>${add ? '<button class="btn red" id="m2">ホーム画面に追加</button><p>電波がなくても遊べます</p>' : ''}<button class="btn white" id="m3">とじる</button>`, {
    '#m1': async () => {
      const r = await pwa.share(meta.d.stage > 1 ? `群衆大戦でステージ${meta.d.stage}まで進んだ。どこまで行ける?` : '群衆大戦、無料で遊べるよ');
      const b = $('m1');
      if (b && r === 'copied') b.textContent = 'リンクをコピーしました';
      if (b && r === 'failed') { b.style.cssText = 'font-size:12px;user-select:text;-webkit-user-select:text;word-break:break-all'; b.textContent = pwa.shareUrl(); }
    },
    '#m3': closeMenu,
    ...(add && { '#m2': async () => { if (await pwa.install()) closeMenu(); else howTo(); } }),
  });
};
function closeMenu() { closeDialog(); applyUpdate(); }
function howTo() {
  const steps = pwa.inApp ? ['メニューから「ブラウザで開く」を選ぶ', '開いたページで、もう一度このボタンを押す']
    : pwa.isIOS ? ['Safari の共有ボタン(四角から上矢印)を押す', '「ホーム画面に追加」を選ぶ', '右上の「追加」を押す']
      : ['ブラウザのメニュー(︙)を開く', '「ホーム画面に追加」か「アプリをインストール」を選ぶ'];
  dialog('', `<h2>ホーム画面に追加</h2><ol class="steps">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>${pwa.isIOS ? '<p>iPhoneでは、追加したアプリは最初からのスタートになります。先に追加してから遊ぶのがおすすめです</p>' : ''}<button class="btn white" id="m3">とじる</button>`, { '#m3': closeMenu });
}

// ── 放置収入 ──
function idle() {
  const now = Date.now(), c = meta.idle(now);
  if (c > 0 && screen === 'home' && now - meta.d.seen > 10 * 60e3) {
    const m = Math.round((now - meta.d.seen) / 60e3);
    dialog('win', `<h2>おかえり</h2><p>留守のあいだ(${m >= 60 ? Math.floor(m / 60) + '時間' : m + '分'})に部隊が集めたコイン</p><div class="gain"><i class="ci"></i>+${B.fmt(c)}</div><button class="btn red" id="r1">受け取る</button><p>最大${B.IDLE_CAP_H}時間ぶんまで貯まります</p>`,
      { '#r1': () => { meta.claimIdle(Date.now()); sfx.coin(); closeDialog(); drawHome(); } });
    $('modal').querySelector('.ci').style.cssText = 'border-radius:50%;background:var(--yellow);box-shadow:inset 0 0 0 4px #e59a0c';
  } else if (!meta.d.seen || $('modal').hidden) meta.touch(now);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pause(); snd.suspend(); if ($('modal').hidden || screen === 'run') meta.touch(Date.now()); } else { last = performance.now(); if (screen === 'home') idle(); }
});
setInterval(() => { if (!document.hidden && (screen === 'run' || $('modal').hidden)) meta.touch(Date.now()); }, 30e3);
addEventListener('contextmenu', (e) => e.preventDefault());

window.__game = { get run() { return run; }, meta, scene, start, goHome, B };      // 動作確認用
snd.music('home');
drawHome();
idle();
requestAnimationFrame(frame);
