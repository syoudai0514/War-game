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
import * as P from './premium.js';
import { decide, AUTO } from './auto.js';
import { BOSSES } from './bosses.js';
import { createModes } from './modes.js';
import * as C from './cup.js';
import { rushGuide } from './guide.js';

const $ = (id) => document.getElementById(id);
const sfx = snd.sfx;
const app = $('app');

let store = null;
try { store = window.localStorage; store.getItem('x'); } catch { store = null; }
const meta = new Meta(store);

let renderer, scene;
try {
  const meshes = buildMeshes();
  renderer = new Renderer($('view'), meshes, buildMeshes(true));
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
try { const q = +store?.getItem('armyrush.res'); if (q >= .5 && q < 1) scene.res = Math.min(1, q * 1.12); } catch { /* 初回と同じ */ }      // 前回の計測から始める
new ResizeObserver(resize).observe(app);
resize();

// ── アイコン(3Dモデルから作る)──
const icons = new Map();
function unitIcon(k, lv) {
  const key = k + tier(lv) + '-' + ((lv - 1) % 10);
  if (!icons.has(key)) {
    const c = levelColor(lv), t = tier(lv);
    icons.set(key, k === 'trooper' ? renderer.icon('s_' + ['rifle', 'minigun', 'laser'][t], c, 180, { dist: 3.5, cy: .47, yaw: 2.6 })
      : k === 'tank' ? renderer.icon('tank' + t, c, 180, { dist: 4.8, cy: .42, yaw: 2.3 })
        : renderer.icon('heli' + t, c, 180, { dist: 5.8, cy: .45, yaw: 2.2, extra: [['rotor', 0, .82, -.1, .5, 1, 1, 1, 1, 1, 1]] }));
  }
  return icons.get(key);
}
const gunIcon = (i) => { const k = 'gun' + i; if (!icons.has(k)) icons.set(k, renderer.icon('g_' + B.WEAPONS[i].id, [1, 1, 1], 140, { dist: 3.6, cy: 0, yaw: 1.9 })); return icons.get(k); };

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
let screen = 'lobby', tab = 'merge', dragging = null;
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
  $('world').lastElementChild.textContent = B.WORLDS[B.worldOf(d.stage)].name;
  $('credits').textContent = B.fmt(d.credits);
  $('vip').textContent = 'VIP' + meta.vip; $('vip').hidden = !meta.vip;
  const pair = meta.findPair(), can = !meta.full && d.coins >= meta.crateCost;
  $('buy').lastElementChild.innerHTML = `<i class="c"></i>${B.fmt(meta.crateCost)}`;
  $('buy').querySelector('i').style.cssText = 'border-radius:50%;background:var(--yellow);box-shadow:inset 0 0 0 2px #e59a0c';
  $('buy').firstElementChild.textContent = meta.crateLv > 1 ? `召集 Lv${meta.crateLv}` : 'ユニット召集';
  $('buy').classList.toggle('off', !can);
  $('auto').classList.toggle('off', !pair);
  const upReady = Object.keys(B.UPGRADES).some((k) => d.upg[k] < B.UPGRADES[k].max && d.coins >= meta.upgCost(k));
  document.querySelector('[data-tab=upg]').classList.toggle('dot', upReady && tab !== 'upg');
  document.querySelector('[data-tab=merge]').classList.toggle('dot', (can || !!pair) && tab !== 'merge');
  $('cupleft').textContent = `あと${C.leftDays()}日`;
  $('tip').textContent = pair ? '同じユニットを重ねると合体してレベルアップ' : meta.full ? '盤がいっぱい。ユニットを合体させよう' : can ? '召集して仲間を増やそう' : '出撃してコインを集めよう';
  const pity = Math.min(B.PITY_MAX, d.fails) * B.PITY;
  $('go').firstElementChild.textContent = `ステージ${d.stage} 出撃`;
  $('go').lastElementChild.textContent = pity ? `援軍で火力 +${Math.round(pity * 100)}%` : B.isBig(d.stage) ? '大ボス出現・報酬1.8倍' : '';
  $('go').lastElementChild.hidden = !$('go').lastElementChild.textContent;
  $('go').classList.toggle('ready', !can && !pair);
  if (tab === 'upg') drawUpg();
  if (tab === 'hero') drawHeroes();
  if (tab === 'shop') drawShop();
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
  for (const k of ['merge', 'upg', 'hero', 'shop']) $('tab-' + k).hidden = tab !== k;
  drawHome();
};
// ════════ 英雄・ショップ(クレジットは無料で無限に足せる)════════
const heroIcon = (id) => {
  const k = 'hero' + id;
  if (!icons.has(k)) icons.set(k, renderer.icon('h_' + id, [16, 8, 0].map((b) => (P.HEROES[id].col >> b & 255) / 255), 300, { dist: 4.1, cy: .6, yaw: 2.65 }));
  return icons.get(k);
};
const stars = (n) => `<span class="stars">${'★'.repeat(Math.min(5, n))}${n > 5 ? `<em>+${n - 5}</em>` : ''}</span>`;
const heroCard = (id, star, extra = '') => `<img alt="" src="${heroIcon(id)}"><span class="rk">${P.HEROES[id].rank}</span>${star ? stars(star) : ''}<b>${P.HEROES[id].name}</b>${extra}`;
const price = (n) => `<span class="gemc"><i></i>${n.toLocaleString()}</span>`;
const add = (n) => { meta.addCredits(n); sfx.coin(); drawHome(); drawLobby(); modes.draw(); };

/** 足りなければ追加画面を出す */
function need(n) { if (meta.d.credits >= n) return true; sfx.no(); topup(`あと ${(n - meta.d.credits).toLocaleString()} 足りません`); return false; }
function topup(note = '') {
  const draw = () => {
    dialog('shop', `<h2>クレジット追加</h2><p>${note || '何度でも無料。実際のお金はかかりません'}</p><div class="gain"><i class="gi"></i><span id="now">${meta.d.credits.toLocaleString()}</span></div>${P.TOPUPS.map((n, i) => `<button class="cadd" data-n="${n}" style="--k:${i}"><i class="gi"></i><b>+${n.toLocaleString()}</b><span>無料</span></button>`).join('')}<button class="btn white" id="m3">とじる</button>`, { '#m3': closeMenu });
    $('modal').querySelectorAll('.cadd').forEach((b) => { b.onclick = () => { add(+b.dataset.n); $('now').textContent = meta.d.credits.toLocaleString(); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); }; });
  };
  draw();
}
$('credit').onclick = () => { sfx.tap(); topup(); };

function drawHeroes() {
  const d = meta.d;
  $('tab-hero').innerHTML = `<div class="row"><button class="btn violet" id="g1"><span>1回召集</span>${price(P.PULL)}</button><button class="btn gold" id="g10"><span>10連召集</span>${price(P.PULL10)}</button></div>
    <p class="note">SSR 5%・SR 25%・R 70%。10連はSR以上が1体確定、SSRはあと${P.PITY_SSR - d.pulls}回以内に確定</p>
    <div class="heroes">${Object.keys(P.HEROES).reverse().map((id) => `<button class="hero ${P.HEROES[id].rank}${d.heroes[id] ? '' : ' lock'}${d.hero === id ? ' on' : ''}" data-id="${id}">${heroCard(id, d.heroes[id])}</button>`).join('')}</div>`;
  $('g1').onclick = () => gacha(1); $('g10').onclick = () => gacha(10);
  $('tab-hero').querySelectorAll('.hero').forEach((b) => { b.onclick = () => { sfx.tap(); heroInfo(b.dataset.id); }; });
}
function heroInfo(id) {
  const star = meta.d.heroes[id] || 0, on = meta.d.hero === id, h = P.HEROES[id];
  dialog('', `<div class="hero big ${h.rank}">${heroCard(id, star)}</div><p class="eff">${P.heroText(id, star || 1)}</p><p>${star ? (star < P.MAX_STAR ? `次の★で ${P.heroText(id, star + 1)}` : '★最大') : 'まだ仲間になっていません。召集で出ます'}</p>${star ? `<button class="btn ${on ? 'white' : 'red'}" id="h1">${on ? '出撃メンバーから外す' : 'この英雄で出撃する'}</button>` : ''}<button class="btn white" id="m3">とじる</button>`,
    { '#m3': closeMenu, ...(star && { '#h1': () => { meta.d.hero = on ? null : id; meta.save(); closeMenu(); sfx.merge(6); drawHome(); } }) });
}
function gacha(n) {
  const cost = n === 10 ? P.PULL10 : P.PULL;
  if (!need(cost)) return;
  const got = meta.pull(n), top = got.some((g) => P.HEROES[g.id].rank === 'SSR');
  drawHome();
  dialog('gacha' + (top ? ' ssr' : ''), `<h2>${top ? 'SSR 降臨' : '召集結果'}</h2><div class="got n${n}">${got.map((g, i) => `<div class="hero ${P.HEROES[g.id].rank}" style="--i:${i}">${heroCard(g.id, g.star, g.isNew ? '<u>NEW</u>' : '')}</div>`).join('')}</div><button class="btn gold" id="g2"><span>もう一度</span>${price(cost)}</button><button class="btn white" id="m3">とじる</button>`,
    { '#g2': () => gacha(n), '#m3': closeMenu });
  got.forEach((g, i) => setTimeout(() => (P.HEROES[g.id].rank === 'SSR' ? sfx.win() : sfx.merge(P.HEROES[g.id].rank === 'SR' ? 8 : 2)), i * 110));
}
const skinCss = (k) => { const c = P.SKINS[k].col ?? 0x3d8bff; return '#' + c.toString(16).padStart(6, '0'); };
function skinIcon(k) {
  const c = P.SKINS[k].col ?? 0x3d8bff, key = 'skin' + k;
  if (!icons.has(key)) icons.set(key, renderer.icon('s_minigun', [16, 8, 0].map((b) => (c >> b & 255) / 255), 210, { dist: 3.5, cy: .47, yaw: 2.6, metal: P.SKINS[k].metal }));
  return icons.get(key);
}
function drawShop() {
  const d = meta.d, v = meta.vip, nx = P.VIP_AT[v + 1], b = P.vipBonus(v), top = $('tab-shop').scrollTop;
  $('tab-shop').innerHTML = `<div class="vipbar"><b>VIP ${v}</b><div><u style="width:${nx ? (d.spent - P.VIP_AT[v]) / (nx - P.VIP_AT[v]) * 100 : 100}%"></u><em>${nx ? `あと ${(nx - d.spent).toLocaleString()} 使うとVIP${v + 1}` : '最高ランク'}</em></div>
      <span>${v ? `火力+${v * 5}% コイン+${v * 10}% 兵力+${b.troops} 放置${B.IDLE_CAP_H + b.idleH}時間・オート・2倍速` : 'VIP1でオート操縦と2倍速が使えます'}</span></div>
    <button class="cadd" id="free"><i class="gi"></i><b>クレジット追加</b><span>無料・無制限</span></button>
    ${Object.entries(P.GOODS).map(([k, g]) => `<button class="good" data-k="${k}"><b>${g.name}</b><span>${g.desc}</span>${price(g.cost)}</button>`).join('')}
    <h3>着せ替え<small>1つ持つごとに火力 +4%</small></h3>
    <div class="skins">${Object.entries(P.SKINS).map(([k, s]) => `<button class="skin${d.skin === k ? ' on' : ''}" data-k="${k}" style="--c:${skinCss(k)}"><img alt="" src="${skinIcon(k)}"><b>${s.name}</b>${d.skins.includes(k) ? `<em>${d.skin === k ? '着用中' : '着る'}</em>` : price(s.cost)}</button>`).join('')}</div>`;
  $('tab-shop').scrollTop = top;
  $('free').onclick = () => { sfx.tap(); topup(); };
  $('tab-shop').querySelectorAll('.good').forEach((e) => { e.onclick = () => {
    const k = e.dataset.k;
    if (!need(P.GOODS[k].cost)) return;
    if (meta.buyGood(k)) { sfx.crate(); toast(P.GOODS[k].name + ' を受け取りました'); scene.burst(0, 1, .5, 40, [1, .8, .25], 7, .14, true); } else { sfx.no(); toast(k === 'unit' ? '合体盤に空きがありません' : 'すべて最大です'); }
    drawHome();
  }; });
  $('tab-shop').querySelectorAll('.skin').forEach((e) => { e.onclick = () => {
    const k = e.dataset.k;
    if (!d.skins.includes(k) && !need(P.SKINS[k].cost)) return;
    meta.buySkin(k); sfx.merge(7); drawHome();
  }; });
}
let toastT = 0;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1600); }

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

// ════════ ゲーム選択 ════════
const setScreen = (s) => { screen = s; app.dataset.screen = s; };
const modes = createModes({ store, meta, scene, renderer, sfx, snd, app, dialog, closeDialog, toast, price, need, topup, banner, setScreen, screen: () => screen, lobby: () => lobby() });
function drawLobby() {
  if (screen !== 'lobby') return;
  const m = modes.info(), at = { rush: meta.d.stage, def: m.def.open, road: m.road.open };
  $('l-credits').textContent = B.fmt(meta.d.credits);
  for (const b of document.querySelectorAll('.game')) b.querySelector('em').textContent = 'ステージ ' + at[b.dataset.g];
}
function lobby() {
  clearTimeout(nextT); modes.stop(); run = null; closeDialog(); scene.reset(); app.classList.remove('bossing');
  setScreen('lobby'); snd.music('home'); drawLobby(); applyUpdate();
}
for (const b of document.querySelectorAll('.game')) b.onclick = () => { snd.unlock(); sfx.merge(4); if (b.dataset.g === 'rush') { goHome(); idle(); } else modes.open(b.dataset.g); };
$('l-credit').onclick = () => { sfx.tap(); topup(); };
$('tolobby').onclick = () => { if (dragging) return; sfx.tap(); meta.touch(Date.now()); lobby(); };

function goHome() {
  clearTimeout(nextT);
  screen = 'home'; app.dataset.screen = 'home'; app.classList.remove('bossing');
  run = null; closeDialog(); scene.reset(); snd.music('home');
  resize(); drawHome();
  applyUpdate();
}

// ════════ 出撃 ════════
$('rguide').onclick = () => { sfx.tap(); dialog('guide', `<h2>攻略</h2>${rushGuide()}<button class="btn white" id="gx">とじる</button>`, { '#gx': closeMenu }); };
// ── 戦線突破大会 ──
let cupAt = -1;
function loadCup() { let raw = null; try { raw = JSON.parse(store?.getItem(C.CUP_KEY) || 'null'); } catch { /* 壊れていれば新しく始める */ } return C.sanitizeCup(raw, C.weekOf()); }
let cup = loadCup();
const keepCup = () => { try { store?.setItem(C.CUP_KEY, JSON.stringify(cup)); } catch { /* 保存できなくても遊べる */ } };
const cupMedal = (n) => C.MEDALS.filter((m) => n >= m.at).at(-1);
function openCup() {
  if (cup.week !== C.weekOf()) { cup = loadCup(); keepCup(); }
  const at = cup.at[cup.lv], sum = C.total(cup), next = C.MEDALS.find((m) => sum < m.at), done = at.length >= C.COURSES;
  dialog('cup', `<h2>戦線突破大会</h2><p>今週のコース・あと${C.leftDays()}日。兵力も武器も全員同じ条件。生き残った兵が多いほど高得点</p>
    <div class="seg">${C.LEVELS.map((l, i) => `<button data-l="${i}" class="${cup.lv === i ? 'on' : ''}">${l.name}<small>得点×${l.score}</small></button>`).join('')}</div>
    <ol class="courses">${Array.from({ length: C.COURSES }, (_, i) => `<li><button data-i="${i}" ${i > at.length ? 'disabled' : ''} class="${i === at.length ? 'now' : ''}"><b>${i + 1}</b><span>${B.WORLDS[B.worldOf(C.BASE_STAGE[i])].name}</span><em>${at[i] ? at[i].toLocaleString() + '点' : i === at.length ? '挑戦' : '未開放'}</em></button></li>`).join('')}</ol>
    <div class="cupsum">合計 <b>${sum.toLocaleString()}</b>点${cupMedal(sum) ? `<i class="medal ${'bsg'['銅銀金'.indexOf(cupMedal(sum).name)]}">${cupMedal(sum).name}</i>` : ''}</div><p>${next ? `${next.name}メダルまで あと${(next.at - sum).toLocaleString()}点` : '金メダル達成!'}${cup.best ? `・自己ベスト ${cup.best.toLocaleString()}点` : ''}</p>
    ${done ? '<button class="btn blue" id="cs">友達に自慢する</button>' : `<button class="btn red" id="cg">第${at.length + 1}コースに挑戦</button>`}<button class="btn white" id="cx">とじる</button>`,
  { ...(done ? { '#cs': async () => { const r = await pwa.share(`戦線突破大会(${C.LEVELS[cup.lv].name})で${sum.toLocaleString()}点! 今週の同じコースで勝負しよう`); if (r === 'copied') toast('リンクをコピーしました'); } } : { '#cg': () => start(at.length) }), '#cx': closeMenu });
  $('modal').querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => { cup.lv = +b.dataset.l; keepCup(); sfx.tap(); openCup(); }; });
  $('modal').querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => start(+b.dataset.i); });
}
$('cupb').onclick = () => { if (dragging) return; sfx.tap(); openCup(); };
const FIX = { '赤いゲート': '反対側を通るか、撃って数字を育てる', '強敵との接触': '早めに撃ち始め、すれ違う時は横へ離れる', '敵の大群': '手前から正面で撃つ。多ければ薄い側へ', '爆薬': '遠くで撃つか、触れずに避ける', '箱への衝突': '壊しきれない箱は早めに避ける', 'ボスの攻撃': '赤い予告が満ちる前に外へ出る' };
const review = (r) => { const w = r.worst(); return w ? `<div class="review"><b>${w.at >= 100 ? 'ボス戦' : w.at + '%地点'}で −${w.n}人(${w.why})</b><span>${FIX[w.why]}。ほかは同じ道でもう一度</span></div>` : '<div class="review"><b>損失なし</b><span>この道で兵を増やすことだけ考えよう</span></div>'; };
function cupResult() {
  const r = run, i = cupAt, won = r.state === 'won';
  if (!won) { dialog('lose', `<h2>${r.boss ? 'あと一歩' : '部隊全滅'}</h2>${review(r)}<p>クリア済みのコースはそのまま残っています</p><button class="btn red" id="r1">もう一度</button><button class="btn white" id="r2">大会にもどる</button>`, { '#r1': () => start(i), '#r2': () => { goHome(); openCup(); } }); return; }
  const q = C.record(cup, i, r); keepCup();
  const got = q.first ? C.prize(i, cup.lv) : 0; if (got) meta.addCredits(got);
  dialog('win', `<h2>第${i + 1}コース 突破</h2><div class="gain">${q.score.toLocaleString()}点</div><div class="stats"><div>生存兵<b>${r.troops}</b></div><div>時間<b>${Math.round(r.time)}秒</b></div><div>撃破<b>${r.kills}</b></div></div>${review(r)}<p>${q.better ? (q.first ? `クレジット +${got.toLocaleString()}` : 'コース自己ベスト更新!') : `このコースの最高は ${cup.at[cup.lv][i].toLocaleString()}点`}</p><button class="btn red" id="r1">${i + 1 < C.COURSES ? '次のコースへ' : '結果を見る'}</button><button class="btn white" id="r2">もう一度 点を伸ばす</button>`,
    { '#r1': () => { if (i + 1 < C.COURSES) start(i + 1); else { goHome(); openCup(); } }, '#r2': () => start(i) });
  sfx.coin();
}
let run = null, paused = false, look = null, ended = 0;
$('go').onclick = () => start();
function start(course = -1) {
  if (dragging) return;
  cupAt = course; const inCup = course >= 0;
  snd.unlock(); sfx.boss();
  look = { trooper: meta.best('trooper'), tank: meta.best('tank'), heli: meta.best('heli'), hero: meta.d.hero };
  scene.skin = meta.d.skin === 'normal' ? null : P.SKINS[meta.d.skin];
  if (inCup) look = { trooper: 4 + course * 3, tank: 4 + course * 3, heli: 4 + course * 3, hero: null };
  run = inCup ? new Run(C.BASE_STAGE[course], C.loadOf(course, cup.lv, cup.week), cup.week * 31 + course) : new Run(meta.d.stage, meta.loadout());
  screen = 'run'; app.dataset.screen = 'run'; app.classList.remove('bossing');
  paused = false; ended = 0;
  scene.reset(); closeDialog(); clearTimeout(nextT); autoT = 0; gaveUp = false;
  $('assist').hidden = inCup || meta.vip < P.VIP_AUTO; if (inCup) auto = fast = false; assist();
  $('stage-no').textContent = inCup ? `大会 第${course + 1}コース` : 'ステージ ' + run.stage;
  $('cutin').classList.remove('on'); $('bossbar').classList.remove('on'); $('perks').replaceChildren();
  $('hint').classList.toggle('on', meta.d.plays < 3);
  hudCache.w = -1;
  banner(B.WORLDS[B.worldOf(run.stage)].name + (B.isBig(run.stage) ? '\n大ボス戦' : ''));
  snd.music('battle');
}
// ── オート操縦・2倍速・空爆の補充(課金ユーザーの快適機能)──
let auto = false, fast = false, autoT = 0, nextT = 0, gaveUp = false;
function assist() { $('autoplay').classList.toggle('on', auto); $('fast').classList.toggle('on', fast); }
$('autoplay').onclick = () => { auto = !auto; sfx.tap(); assist(); if (auto && run?.state === 'perk') pickPerk(0); };
$('fast').onclick = () => { fast = !fast; sfx.tap(); assist(); };
$('refill').onclick = () => { if (run && !paused && run.gauge < 100 && cupAt < 0 && meta.spend(P.REFILL)) { run.gauge = 100; sfx.gate(true); } };

// ボス登場カットイン(操作は止めない)
function cutin(b) {
  const D = BOSSES[b.kind], k = 'boss' + b.kind, e = $('cutin');
  if (!icons.has(k)) icons.set(k, renderer.icon(b.kind, [1, 1, 1], 640, { dist: b.kind === 'dragon' ? 9.5 : 8.6, cy: b.kind === 'crab' ? 1.1 : b.kind === 'dragon' ? 1.9 : 1.65, yaw: Math.PI - .38, extra: D.parts.map((p) => [b.kind + '_' + p, 0, 0, 0, Math.PI - .38, 1, 1, 1, 1, 1, 1, 1, 0, p === 'w' ? .5 : p === 'r' ? .28 : .1]) }));
  e.style.setProperty('--b', `rgb(${D.col.map((v) => Math.round(v * 255))})`);
  e.innerHTML = `<div><img alt="" src="${icons.get(k)}"><p><em>${b.big ? '大ボス襲来' : 'ボス襲来'}</em><small>${D.title}</small><b>${D.name.replace(' ', '<br>')}</b></p></div>`;
  e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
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
  dialog('', '<h2>一時停止</h2><button class="btn red" id="p1">つづける</button><button class="btn white" id="p2">基地へ戻る</button>' + (cupAt < 0 ? '<p>ここまでのコインは受け取れます</p>' : '<p>途中でやめると、このコースは最初からになります</p>'), {
    '#p1': () => { paused = false; closeDialog(); },
    '#p2': () => { run.state = 'lost'; if (cupAt < 0) meta.finish(run); goHome(); if (cupAt >= 0) openCup(); },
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
function pickPerk(i) {
  const id = run.offer[i];
  run.choose(i); closeDialog(); sfx.gate(true);
  const s = document.createElement('span'); s.textContent = B.PERKS[id].name; $('perks').append(s);
  drain();
}
function showPerks() {
  steer = null;
  if (auto) { queueMicrotask(() => { if (run?.state === 'perk') pickPerk(0); }); return; }
  dialog('', '<h2>能力を選べ</h2>' + run.offer.map((id) => `<button class="pick" style="--c:${PERK_ART[id][0]}"><svg viewBox="0 0 24 24"><path d="${PERK_ART[id][1]}"/></svg><b>${B.PERKS[id].name}</b><span>${B.PERKS[id].desc}</span></button>`).join(''));
  const at = performance.now();
  $('modal').querySelectorAll('.pick').forEach((b, i) => {
    b.onclick = () => {
      if (performance.now() - at < 260) return;          // 操作中の指での誤タップ防止
      pickPerk(i);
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
    else if (e.t === 'pierce') sfx.gate(true);
    else if (e.t === 'crate') { if (e.kind === 'tnt') sfx.boom(true); else sfx.crate(); }
    else if (e.t === 'boom') sfx.boom(e.big);
    else if (e.t === 'loss' || e.t === 'smash') sfx.hurt();
    else if (e.t === 'slam') sfx.boom(true);
    else if (e.t === 'bolt') sfx.bolt();
    else if (e.t === 'skill') sfx.jet();
    else if (e.t === 'warn') sfx.warn();
    else if (e.t === 'perk') showPerks();
    else if (e.t === 'boss') {
      sfx.boss(); snd.music('boss'); app.classList.add('bossing');
      cutin(run.boss);
      $('bossbar').classList.add('on');
      $('bossbar').firstElementChild.textContent = BOSSES[run.boss.kind].name;
    } else if (e.t === 'won') { snd.music(null); sfx.boom(true); setTimeout(sfx.win, 900); }
    else if (e.t === 'lost') { snd.music(null); sfx.lose(); }
  }
  ev.length = 0;
}

function result() {
  if (cupAt >= 0) { cupResult(); return; }
  if (run.state === 'lost' && !run.revived && !gaveUp && meta.d.credits >= P.REVIVE) {
    dialog('', `<h2>復活する?</h2><p>兵士が戻り、空爆も満タンで続きから再開</p><button class="btn gold" id="r1"><span>復活する</span>${price(P.REVIVE)}</button><button class="btn white" id="r2">あきらめる</button>`, {
      '#r1': () => { if (meta.spend(P.REVIVE) && run.revive()) { ended = 0; closeDialog(); snd.music(run.boss ? 'boss' : 'battle'); } },
      '#r2': () => { gaveUp = true; result(); },
    });
    return;
  }
  const r = run, { won, coins, skip } = meta.finish(r);
  const s = `<div class="stats"><div>撃破<b>${r.kills}</b></div><div>最大兵力<b>${r.peak}</b></div><div>${won ? '時間' : '進行度'}<b>${won ? Math.round(r.time) + '秒' : Math.round(r.progress * 100) + '%'}</b></div></div>`;
  const gain = `<div class="gain"><i class="ci"></i>+${B.fmt(coins)}</div>`;
  if (won) dialog('win', `<h2>ステージ${r.stage} クリア</h2>${skip ? `<p class="skip">圧勝! ${skip}ステージ飛び級</p>` : ''}${gain}${s}<button class="btn red" id="r1">基地へ戻って強化</button><button class="btn white" id="r2">このまま次のステージへ</button>`, { '#r1': goHome, '#r2': () => start() });
  if (won && auto) { $('r2').textContent = 'オートで次へ進みます…'; nextT = setTimeout(() => { if (run === r && auto && !document.hidden) start(); }, 2500); }
  if (!won) {
    const n = Math.round(Math.min(B.PITY_MAX, meta.d.fails) * B.PITY * 100);
    dialog('lose', `<h2>${r.boss ? 'あと一歩' : '部隊全滅'}</h2>${r.boss ? `<p>ボスの残り体力 ${Math.max(1, Math.ceil(r.boss.hp / r.boss.max * 100))}%</p>` : ''}${gain}${s}${review(r)}<p>次の挑戦は援軍で火力 +${n}%</p><button class="btn red" id="r1">基地で強化する</button><button class="btn white" id="r2">すぐ再挑戦</button>`, { '#r1': goHome, '#r2': () => start() });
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
  $('refill').hidden = cupAt >= 0 || !meta.vip || run.gauge >= 100 || meta.d.credits < P.REFILL;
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
  if (real < .2 && ++frames > 90) { slow = slow * .97 + (real > .024 ? .03 : 0); if (slow > .6 && scene.quality > .55) { if (scene.fine > 1.7 && scene.res > .55) scene.res *= .8; else scene.quality -= .15; slow = 0; frames = 0; resize(); try { store?.setItem('armyrush.res', scene.res.toFixed(2)); } catch { /* 次回また測る */ } } }

  if (screen === 'lobby') return;
  if (screen === 'mode' || screen === 'modeRun') { modes.frame(dt, keys); return; }
  if (screen === 'home') { scene.drawHome(meta, dt, $('base').offsetTop); return; }
  if (!run) return;
  if (!paused) {
    if (keys.ArrowLeft || keys.KeyA) run.steer(run.tx - 11 * dt);
    if (keys.ArrowRight || keys.KeyD) run.steer(run.tx + 11 * dt);
    const k = fast ? 2 : 1;
    acc = Math.min(acc + dt * k, .1);
    while (acc >= STEP) {
      acc -= STEP;
      if (auto && !steer && (autoT -= STEP) <= 0) { autoT = .16; run.steer(decide(run, AUTO, Math.random)); if (run.gauge >= 100 && (run.boss ? run.boss.z > -18 : run.enemies.filter((e) => e.z > -26).length > 22)) strike(); }
      run.step(STEP);
    }
    drain();
    if (run.state === 'won' || run.state === 'lost') { ended += dt; if (ended > (run.state === 'won' ? 2.2 : 1.1) && ended < 99) { ended = 99; result(); } }
  }
  if (run) { scene.drawRun(run, look, paused || run.state === 'perk' ? 0 : dt); hud(); }
}

// ── 友達に送る・ホーム画面に追加 ──
let updated = false;
function applyUpdate() { if (updated && ['lobby', 'home', 'mode'].includes(screen) && $('modal').hidden && !dragging) { meta.save(); location.reload(); } }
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
    const m = Math.round(Math.min(meta.idleCap * 60, (now - meta.d.seen) / 60e3));
    dialog('win', `<h2>おかえり</h2><p>留守のあいだ(${m >= 60 ? Math.floor(m / 60) + '時間' : m + '分'})に部隊が集めたコイン</p><div class="gain"><i class="ci"></i>+${B.fmt(c)}</div><button class="btn red" id="r1">受け取る</button><p>最大${meta.idleCap}時間ぶんまで貯まります</p>`,
      { '#r1': () => { meta.claimIdle(Date.now()); sfx.coin(); closeDialog(); drawHome(); } });
    $('modal').querySelector('.ci').style.cssText = 'border-radius:50%;background:var(--yellow);box-shadow:inset 0 0 0 4px #e59a0c';
  } else if (!meta.d.seen || $('modal').hidden) meta.touch(now);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pause(); modes.pause(); snd.suspend(); if (screen === 'run' || (screen === 'home' && $('modal').hidden)) meta.touch(Date.now()); } else { last = performance.now(); if (screen === 'home') idle(); }
});
setInterval(() => { if (!document.hidden && (screen === 'run' || (screen === 'home' && $('modal').hidden))) meta.touch(Date.now()); }, 30e3);
addEventListener('contextmenu', (e) => e.preventDefault());

window.__game = { modes, lobby, get run() { return run; }, meta, scene, start, goHome, B };      // 動作確認用
snd.music('home');
drawHome();
drawLobby();
requestAnimationFrame(frame);
