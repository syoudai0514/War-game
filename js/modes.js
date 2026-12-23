// ============================================================
//  modes.js — 「王国防衛戦」「王冠ロード」の画面・操作・セーブ
//  main.js から道具一式(ctx)を受け取って動く。
// ============================================================
import * as D from './defense.js';
import * as R from './road.js';
import { drawDef, drawRoad, fxDef, fxRoad, bossName } from './modeview.js';
import { BOSSES } from './bosses.js';
import { fmt } from './balance.js';
import * as P from './premium.js';
import { defGuide, roadGuide } from './guide.js';

const KEY = 'armyrush.modes.v1', $ = (id) => document.getElementById(id);
const int = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.floor(+v))) : d);

export function sanitizeModes(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}, one = (q, keys) => {
    const s = q && typeof q === 'object' ? q : {}, up = {}, stars = {};
    for (const k of keys) up[k] = int(s.up?.[k], 0, 999, 0);
    for (let i = 1; i <= 80; i++) { const v = int(s.stars?.[i], 0, 3, 0); if (v) stars[i] = v; }
    const open = int(s.open, 1, 80, 1), hard = [{}, {}], met = {};
    for (const j of [0, 1]) for (let i = 1; i <= 80; i++) { const v = int(s.hard?.[j]?.[i], 0, 3, 0); if (v) hard[j][i] = v; }
    for (const k in D.KEY) if (s.met?.[k]) met[k] = 1;
    return { hard, met, diff: int(s.diff, 0, 2, 0), open, stage: int(s.stage, 1, open, open), up, stars, mat: int(s.mat, 0, 1e12, 0), plays: int(s.plays, 0, 1e9, 0) };
  };
  return { def: one(o.def, Object.keys(D.GEAR)), road: one(o.road, Object.keys(R.UP)) };
}

const MODE = {
  def: {
    title: '王国防衛戦', mat: 'ハンマー', names: D.GEAR, cost: D.gearCost, mul: D.gearBonus,
    effect: { weapon: '王の攻撃・体力', glove: '塔の攻撃', coat: '兵の攻撃・体力', boots: '英雄の攻撃・体力' },
    make: (s, up, boost, diff = 0) => new D.Defense(s, up, undefined, { gold: boost ? 30 : 0, diff }), decide: D.decideDef, draw: drawDef, fx: fxDef, boost: '軍資金 +30',
    about: (s) => [`敵 約${D.waves(s).flat().length}体・${D.wavesOf(s)}波`, '【' + D.mapOf(s).name + '】', D.lanesOf(s) + '方向から来る'].join(' / '),
    win: D.hammers, lose: (r) => D.consolation(r.stage, r.wave),
    hint: 'コインの山に近づくと一気に回収!<br>緑のマスで領地が広がる',
  },
  road: {
    title: '王冠ロード', mat: '王冠', names: R.UP, cost: R.upCost, mul: R.upMul,
    effect: { pack: '1発の兵の数', rate: '撃つ速さ', power: '兵の強さ', wall: '城壁の体力', wing: '必殺技の威力' },
    make: (s, up, boost, diff = 0) => new R.Road(s, up, undefined, { power: boost ? 1.3 : 1, diff }), decide: (r) => R.decideRoad(r, { near: 17, miss: 0 }), draw: drawRoad, fx: fxRoad, boost: '兵の強さ +30%',
    about: (s) => `【${R.ARMY[R.armyOf(s)].name}】 ${R.ARMY[R.armyOf(s)].tip}`,
    win: R.crowns, lose: (r) => R.consolation(r.stage, 1 - r.castle / r.maxCastle),
    hint: '左=ゲートの金色を通すと1.4倍<br>右=並んだ強化のどちらかを選ぶ',
  },
};
const STEP = 1 / 60;

export function createModes(ctx) {
  const { store, meta, scene, renderer, sfx, snd, app, dialog, closeDialog, toast, price, need, topup } = ctx;
  let save;
  try { save = sanitizeModes(JSON.parse(store?.getItem(KEY) || 'null')); } catch { save = sanitizeModes(null); }
  const keep = () => { try { store?.setItem(KEY, JSON.stringify(save)); } catch { /* 保存できなくても遊べる */ } };
  let id = 'def', run = null, demo = null, playing = false, paused = false, ended = 0, acc = 0, stick = null, drag = null, auto = false, fast = false, autoT = 0, nextT = 0, boost = false, gaveUp = false, skillT = 0, hintT = 0;
  const M = () => MODE[id], S = () => save[id];

  // ── 準備画面 ──
  function open(k) {
    id = k; playing = false; run = null; boost = false; clearTimeout(nextT); closeDialog(); scene.reset(); scene.fx0 = undefined;
    preview();
    ctx.setScreen('mode'); snd.music('home'); draw();
  }
  /** 準備画面の背景: 選んだステージのマップを見せる */
  function preview() {
    demo = M().make(id === 'def' ? S().stage : Math.max(S().stage, 6), {}, 0);
    if (id === 'def') { demo.baseLv = 2; demo.ring = Math.min(1, demo.maxRing); demo.coins = []; for (const p of demo.plots) if (!p.base && p.ring < 2) { p.lv = p.k === 'fire' || p.k === 'ice' ? 1 : 2; if (p.k === 'mine' || p.k === 'vault') p.pile = 260; } }
    else demo.blue.fill(0);
  }
  /** 難易度ごとの★。ハードはノーマルを、ナイトメアはハードをクリアすると開く */
  const starsOf = (s, d = s.diff) => (d ? s.hard[d - 1] : s.stars), can = (s, d) => !d || !!starsOf(s, d - 1)[s.stage];
  const face = (k) => icon(k === 'eagle' ? 'bat' : k, k === 'eagle' ? [.95, .7, .25] : [.886, .227, .172], ({ foot: 3.6, bat: 3.7, wolf: 4.6, ram: 6, heavy: 5, eagle: 3.7 })[k] || (k in D.KEY ? 4.8 : 9), k in D.KEY ? .7 : 1.6, k in D.KEY ? 150 : 260);
  function guide() {
    sfx.tap(); const s = S();
    dialog('guide', `<h2>攻略</h2>${id === 'def' ? defGuide(s.stage, face) : roadGuide(s.stage)}<button class="btn white" id="gx">とじる</button>`, { '#gx': closeDialog });
  }
  $('m-guide').onclick = guide; $('m-foes').onclick = guide;
  function draw() {
    if (ctx.screen() !== 'mode') return;
    while (!can(S(), S().diff)) S().diff--;
    const s = S(), m = M(), n = s.stage, st = starsOf(s)[n] || 0;
    $('m-title').textContent = m.title; $('m-mat').textContent = fmt(s.mat); $('m-credit').lastElementChild.previousElementSibling.textContent = fmt(meta.d.credits);
    $('m-matl').className = 'mat ' + id; $('m-matl').setAttribute('aria-label', m.mat);
    $('m-stage').innerHTML = `ステージ ${n}<span>${[1, 2, 3].map((i) => `<i class="${i <= st ? 'on' : ''}">★</i>`).join('')}</span>`;
    $('m-prev').disabled = n <= 1; $('m-next').disabled = n >= s.open;
    $('m-about').textContent = m.about(n);
    $('m-diff').replaceChildren(...D.DIFF.map((d, i) => { const b = document.createElement('button'), ok = can(s, i); b.className = (s.diff === i ? 'on' : '') + (ok ? '' : ' off'); b.innerHTML = `${d.name}${i ? `<small>${ok ? '報酬×' + d.pay : '★1で開放'}</small>` : ''}`; b.onclick = () => { if (!ok) { sfx.no(); toast(`このステージの${D.DIFF[i - 1].name}をクリアすると開きます`); return; } s.diff = i; keep(); sfx.tap(); draw(); }; return b; }));
    $('m-foes').hidden = id !== 'def';
    if (id === 'def') { const l = D.threats(n), bo = D.bossOf(n); $('m-foes').innerHTML = [bo, ...l].filter(Boolean).slice(0, 5).map((k) => `<span class="${k === bo ? 'boss' : ''}"><img alt="" src="${face(k)}">${k === bo ? 'ボス' : D.KEY[k][0]}</span>`).join(''); }
    $('m-ups').replaceChildren(...Object.keys(m.names).map((k) => {
      const lv = s.up[k], c = m.cost(lv), b = document.createElement('button');
      b.className = 'mup' + (s.mat >= c ? '' : ' off');
      b.innerHTML = `<b>${m.names[k]}</b><span><em>Lv${lv}</em>${m.effect[k]}<br>×${m.mul(lv).toFixed(2)} → ×${m.mul(lv + 1).toFixed(2)}</span><u><i class="mat ${id}"></i>${fmt(c)}</u>`;
      b.onclick = () => { if (s.mat < c) { sfx.no(); return; } s.mat -= c; s.up[k]++; keep(); sfx.merge(lv); draw(); };
      return b;
    }));
    const pack = packOf(), able = Object.keys(m.names).some((k) => s.mat >= m.cost(s.up[k]));
    $('m-all').classList.toggle('off', !able);
    $('m-buy').innerHTML = `<span><i class="mat ${id}"></i>+${fmt(pack)}</span>${price(500)}`;
    $('m-boost').classList.toggle('on', boost); $('m-boost').innerHTML = `<span>${boost ? '✓ ' : ''}${m.boost}</span>${price(100)}`;
  }
  const packOf = () => M().win(S().open) * 5;
  $('m-back').onclick = () => { sfx.tap(); ctx.lobby(); };
  $('m-prev').onclick = () => { S().stage = Math.max(1, S().stage - 1); keep(); sfx.tap(); preview(); draw(); };
  $('m-next').onclick = () => { S().stage = Math.min(S().open, S().stage + 1); keep(); sfx.tap(); preview(); draw(); };
  $('m-credit').onclick = () => { sfx.tap(); topup(); };
  $('m-buy').onclick = () => { if (!need(500)) return; meta.spend(500); S().mat += packOf(); keep(); sfx.crate(); toast(`${M().mat} +${fmt(packOf())}`); draw(); };
  $('m-boost').onclick = () => { if (!boost && !need(100)) return; boost = !boost; sfx.tap(); draw(); };
  $('m-all').onclick = () => {
    const s = S(), m = M(); let n = 0;
    for (; n < 5000; n++) { const k = Object.keys(m.names).sort((a, b) => s.up[a] - s.up[b])[0], c = m.cost(s.up[k]); if (s.mat < c) break; s.mat -= c; s.up[k]++; }
    if (n) { sfx.merge(8); toast(`${n}段階 強化しました`); } else sfx.no();
    keep(); draw();
  };
  $('m-go').onclick = () => start();

  // ── 出撃 ──
  function start() {
    clearTimeout(nextT); snd.unlock(); sfx.boss();
    const s = S(), b = boost && meta.spend(100);
    while (!can(s, s.diff)) s.diff--;
    run = M().make(s.stage, s.up, b, s.diff); s.plays++; keep();
    if (boost && meta.d.credits < 100) boost = false;
    playing = true; paused = false; ended = 0; acc = 0; stick = drag = null; gaveUp = false; skillT = 0;
    scene.reset(); scene.fx0 = undefined; scene.bossDead = null; closeDialog(); ctx.setScreen('modeRun'); $('mhud').dataset.mode = id;
    $('mh-assist').hidden = meta.vip < P.VIP_AUTO; assist(); snd.music('battle');
    $('mh-hint').innerHTML = M().hint; $('mh-hint').classList.toggle('on', s.plays < 4); hintT = 9;
    $('mh-skills').innerHTML = id === 'road' ? '<button class="sk wing" data-k="wing"><b>グリフォン</b></button>' : '<button class="sk fire" data-k="fire" hidden><b>隕石</b></button><button class="sk ice" data-k="ice" hidden><b>凍結</b></button>';
    $('mh-skills').querySelectorAll('.sk').forEach((e) => { e.addEventListener('pointerdown', (v) => { v.preventDefault(); if (run && !paused) useSkill(e.dataset.k); }); });
    ctx.banner(`ステージ ${s.stage}${s.diff ? '\n' + D.DIFF[s.diff].name : ''}`); tipQ.length = 0; tipT = 0;
  }
  const useSkill = (k) => { if (k === 'wing' ? run.skill() : run.skill(k)) sfx.jet(); };
  function assist() { $('mh-auto').classList.toggle('on', auto); $('mh-fast').classList.toggle('on', fast); }
  $('mh-auto').onclick = () => { auto = !auto; sfx.tap(); assist(); if (!auto && run) id === 'def' ? run.move(0, 0) : 0; if (auto && run?.state === 'pick') { run.choose(0); closeDialog(); } };
  $('mh-fast').onclick = () => { fast = !fast; sfx.tap(); assist(); };
  $('mh-next').onclick = () => { if (run && !paused) { run.nextWave(); sfx.tap(); } };
  function pause() {
    if (!playing || paused || !run || run.state !== 'run') return;
    paused = true; stick = drag = null;
    dialog('', '<h2>一時停止</h2><button class="btn red" id="p1">つづける</button><button class="btn white" id="p2">やめて戻る</button>', { '#p1': () => { paused = false; closeDialog(); }, '#p2': () => open(id) });
  }
  $('mh-pause').onclick = pause;

  // 操作
  const touch = $('touch');
  touch.addEventListener('pointerdown', (e) => {
    if (!playing || !run || paused) return;
    const b = touch.getBoundingClientRect(); try { touch.setPointerCapture(e.pointerId); } catch { /* 離れた指 */ }
    if (id === 'def') stick = { id: e.pointerId, x: e.clientX - b.left, y: e.clientY - b.top, dx: 0, dy: 0, l: b.left, t: b.top };
    else drag = { id: e.pointerId, x: e.clientX, from: run.tx };
  });
  touch.addEventListener('pointermove', (e) => {
    if (!run) return;
    if (stick?.id === e.pointerId) {
      let dx = e.clientX - stick.l - stick.x, dy = e.clientY - stick.t - stick.y; const l = Math.hypot(dx, dy);
      if (l > 70) { stick.x += dx * (1 - 70 / l); stick.y += dy * (1 - 70 / l); }        // 指について来る
      const k = l > 46 ? 1 / l : 1 / 46; stick.dx = dx * k; stick.dy = dy * k;
      if (l > 14) $('mh-hint').classList.remove('on');
    }
    if (drag?.id === e.pointerId) { const w = drag.from + (e.clientX - drag.x) / scene.w * 13.5; run.steer(w); if (run.tx !== w) { drag.from = run.tx; drag.x = e.clientX; } if (Math.abs(e.clientX - drag.x) > 14) $('mh-hint').classList.remove('on'); }
  });
  for (const t of ['pointerup', 'pointercancel']) touch.addEventListener(t, (e) => { if (stick?.id === e.pointerId) { stick = null; run?.move?.(0, 0); } if (drag?.id === e.pointerId) drag = null; });
  addEventListener('keydown', (e) => { if (!playing || !run) return; if (e.code === 'Escape') pause(); if (e.code === 'Space') { e.preventDefault(); if (!paused) $('mh-skills').querySelectorAll('.sk').forEach((b) => useSkill(b.dataset.k)); } });

  function control(keys) {
    if (id === 'def') {
      const x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), y = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
      if (stick) run.move(Math.hypot(stick.dx, stick.dy) < .16 ? 0 : stick.dx, Math.hypot(stick.dx, stick.dy) < .16 ? 0 : stick.dy);
      else if (x || y) run.move(x, y); else if (auto) { if ((autoT -= STEP) <= 0) { autoT = .12; M().decide(run); } } else run.move(0, 0);
    } else {
      const x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
      if (x) run.steer(run.tx + x * 11 * STEP); else if (auto && !drag && (autoT -= STEP) <= 0) { autoT = .2; M().decide(run); }
    }
  }

  function showPick() {
    const k = run.pick; if (!k) return;
    if (auto) { run.choose(0); return; }
    stick = null; run.move(0, 0);
    const list = k.kind === 'hero' ? k.options.map((h) => ({ n: D.HEROES3[h].name, d: D.HEROES3[h].desc, i: icon('q_' + h, { gail: [.25, .72, .4], bram: [.25, .42, .9], sera: [1, .85, .5] }[h], 4.2, .7) }))
      : D.BRANCH[k.plot.k].map((b) => ({ n: b.name, d: b.desc, i: k.plot.k === 'barracks' ? icon(b.id === 'bow' ? 'q_gail' : 'q_bram', b.id === 'bow' ? [.18, .68, .42] : [.12, .3, .7], 4.2, .7) : icon('th_' + b.id, [1, 1, 1], 5.4, 2.1) }));
    dialog('', `<h2>${k.kind === 'hero' ? '守護英雄を選べ' : k.plot.k === 'barracks' ? '兵の進化を選べ' : '塔の進化を選べ'}</h2>${list.map((o) => `<button class="pick img"><img alt="" src="${o.i}"><b>${o.n}</b><span>${o.d}</span></button>`).join('')}`);
    const at = performance.now();
    $('modal').querySelectorAll('.pick').forEach((b, i) => { b.onclick = () => { if (performance.now() - at < 260) return; run.choose(i); closeDialog(); sfx.gate(true); }; });
  }
  const icons = new Map(), tipQ = []; let tipT = 0;
  const icon = (n, c, dist, cy, size = 220) => { const q = n + c; if (!icons.has(q)) icons.set(q, renderer.icon(n, BOSSES[n] ? [1, 1, 1] : c, size, { dist, cy, phase: n === 'bat' ? -.7 : 0, yaw: BOSSES[n] ? Math.PI - .38 : 2.6, extra: (BOSSES[n]?.parts || []).map((p) => [n + '_' + p, 0, 0, 0, Math.PI - .38, 1, 1, 1, 1, 1, 1, 1, 0, p === 'w' ? .5 : .1]) })); return icons.get(q); };
  /** 初めて出会った敵は、弱点を短く知らせる(操作は止めない) */
  function meet(dt) {
    const s = S();
    if (id === 'def') for (const f of run.foes) if (f.k !== 'foot' && D.KEY[f.k] && !s.met[f.k] && f.d < run.gate(f.lane) + 6) { s.met[f.k] = 1; keep(); tipQ.push(f.k); }
    if ((tipT -= dt) > 0) return;
    const k = tipQ.shift(), e = $('mh-tip'); e.classList.toggle('on', !!k); if (!k) { tipT = 0; return; }
    e.innerHTML = `<img alt="" src="${face(k)}"><div><b>新しい敵 ${D.KEY[k][0]}</b><span>${D.KEY[k][1]}</span></div>`; tipT = 5.5; $('mh-hint').classList.remove('on'); sfx.warn();
  }

  function drain() {
    const ev = run.events; if (!ev.length) return;
    M().fx(scene, ev);
    for (const e of ev) {
      const t = e.t;
      if (t === 'kill') { if (e.k === 'boss') { sfx.boom(true); snd.music('battle'); } else sfx.kill(); }
      else if (t === 'shot') sfx.shot('rifle');
      else if (t === 'tower') { if (e.k === 'cannon') sfx.shot('rocket'); }
      else if (t === 'coin') sfx.pickup();
      else if (t === 'pay') sfx.tick(true);
      else if (t === 'expand') { sfx.win(); sfx.boom(true); } else if (t === 'sweep') { if (e.n > 30) sfx.coin(); }
      else if (t === 'build' || t === 'take') sfx.crate();
      else if (t === 'boom' || t === 'hit') { if (t === 'boom') sfx.boom(false); else sfx.tick(false); }
      else if (t === 'meteor' || t === 'door' || t === 'giant') sfx.boom(true);
      else if (t === 'gate') sfx.tick(true);
      else if (t === 'basehit' || t === 'wall' || t === 'bad') sfx.hurt();
      else if (t === 'wave') { ctx.banner(e.n === run.waves.length - 1 ? '最後の波' : `第${e.n + 1}波`); sfx.warn(); }
      else if (t === 'surge') { if (e.n > 1) sfx.warn(); }
      else if (t === 'rush') { ctx.banner('総攻撃!'); sfx.win(); }
      else if (t === 'bossSkill') { sfx.boss(); if (e.k === 'golem' || e.k === 'mech') sfx.warn(); } else if (t === 'slam') sfx.boom(true); else if (t === 'stun') sfx.hurt(); else if (t === 'hex') sfx.no();
      else if (t === 'boss') { sfx.boss(); snd.music('boss'); ctx.banner(e.kind ? bossName(e.kind) : 'ボス襲来'); }
      else if (t === 'pick') showPick();
      else if (t === 'won') { snd.music(null); sfx.boom(true); setTimeout(sfx.win, 500); }
      else if (t === 'lost') { snd.music(null); sfx.lose(); }
    }
    ev.length = 0;
  }

  function result() {
    const r = run, s = S(), m = M(), won = r.state === 'won';
    if (!won && !r.revived && !gaveUp && meta.d.credits >= P.REVIVE) {
      dialog('', `<h2>復活する?</h2><p>近くの敵を追い払い、${id === 'def' ? '本丸' : '城壁'}を60%まで直して再開</p><button class="btn gold" id="r1"><span>復活する</span>${price(P.REVIVE)}</button><button class="btn white" id="r2">あきらめる</button>`, {
        '#r1': () => { if (meta.spend(P.REVIVE) && r.revive()) { ended = 0; closeDialog(); snd.music('battle'); } }, '#r2': () => { gaveUp = true; result(); } });
      return;
    }
    const wall = id === 'def' ? r.rate : r.wall / r.maxWall, st = !won ? 0 : wall >= .8 ? 3 : wall >= .4 ? 2 : 1, rec = starsOf(s), pay = D.DIFF[s.diff].pay, more = Math.max(0, st - (rec[r.stage] || 0));
    const got = Math.round((won ? m.win(r.stage) * (1 + .2 * more) : m.lose(r)) * pay);
    s.mat += got;
    if (won) { rec[r.stage] = Math.max(rec[r.stage] || 0, st); if (r.stage === s.open && s.open < 80) s.open++; if (s.stage < s.open) s.stage++; }
    keep();
    const row = `<div class="gain"><i class="mat ${id}"></i>+${fmt(got)}</div><div class="stats"><div>撃破<b>${fmt(r.kills)}</b></div><div>${id === 'def' ? '本丸' : '城壁'}<b>${Math.ceil(wall * 100)}%</b></div><div>時間<b>${Math.round(r.time)}秒</b></div></div>`;
    if (won) {
      dialog('win', `<h2>ステージ${r.stage} クリア</h2><div class="bigstars">${[1, 2, 3].map((i) => `<i class="${i <= st ? 'on' : ''}" style="--i:${i}">★</i>`).join('')}</div>${row}<p>${st < 3 ? `${id === 'def' ? '本丸' : '城壁'}を${st < 2 ? 40 : 80}%以上残すと★${st + 1}` : '完全勝利!'}</p><button class="btn red" id="r1">${r.stage < 80 ? '次のステージへ' : 'もう一度'}</button><button class="btn white" id="r2">強化する</button>`, { '#r1': start, '#r2': () => open(id) });
      if (auto) { $('r1').textContent = 'オートで次へ進みます…'; nextT = setTimeout(() => { if (run === r && auto && !document.hidden) start(); }, 2500); }
    } else dialog('lose', `<h2>${id === 'def' ? '本丸 陥落' : '城壁 突破'}</h2>${row}<p>${m.mat}で強化すると、ぐっと楽になります</p><button class="btn red" id="r1">強化する</button><button class="btn white" id="r2">すぐ再挑戦</button>`, { '#r1': () => open(id), '#r2': start });
    sfx.coin();
  }

  const txt = (e, v) => { if (e.textContent !== v) e.textContent = v; };
  function hud(dt) {
    if (hintT > 0 && (hintT -= dt) <= 0) $('mh-hint').classList.remove('on');
    if (id === 'def') {
      const w = run.waves[run.wave], left = run.total - run.spawned + run.foes.length, rest = run.wave < run.waves.length - 1 && (!w || run.wi >= w.length) && run.rest > .5 && run.state === 'run' && run.foes.length < 6;
      txt($('mh-label'), run.wave < 0 ? `準備中 あと${Math.ceil(run.rest)}秒` : `第${run.wave + 1}波 / ${run.waves.length}　残り ${left}`);
      $('mh-bar').style.width = (1 - left / run.total) * 100 + '%'; txt($('mh-gold'), fmt(run.gold));
      $('mh-next').hidden = !rest; if (rest) txt($('mh-next'), `次の波を呼ぶ(${Math.ceil(run.rest)})`);
      for (const k of ['fire', 'ice']) { const b = $('mh-skills').querySelector('.' + k), p = run.plots.find((q) => q.k === k && q.lv), cd = run[k + 'Cd']; b.hidden = !p; b.style.setProperty('--p', 100 - cd / 45 * 100); b.classList.toggle('on', !!p && !cd); }
    } else {
      txt($('mh-label'), `敵の城 ${fmt(Math.ceil(run.castle))}`); $('mh-bar').style.width = run.castle / run.maxCastle * 100 + '%';
      const w = run.wall / run.maxWall; txt($('mh-walln'), `城壁 ${Math.ceil(w * 100)}%`); $('mh-wallb').style.width = w * 100 + '%';
      const b = $('mh-skills').firstElementChild; b.style.setProperty('--p', run.charge * 100); b.classList.toggle('on', run.charge >= 1);
      txt($('mh-info'), run.plusT > 0 ? `+10ゲート開放中 ${run.plusT.toFixed(1)}秒` : run.pierce > 0 ? `貫通弾 ${run.pierce.toFixed(1)}秒` : '');
    }
  }

  /** 毎フレーム */
  function frame(dt, keys) {
    if (!playing) {
      if (demo) { const top = $('mpanel').offsetTop; if (id === 'def') { demo.time += dt; } M().draw(scene, demo, dt, { idle: true, top }); }
      return;
    }
    if (!run) return;
    if (!paused) {
      acc = Math.min(acc + dt * (fast ? 2 : 1), .1);
      while (acc >= STEP && run.state === 'run') {
        acc -= STEP; control(keys);
        if (auto && (skillT -= STEP) <= 0) { skillT = .5; if (id === 'road' && run.charge >= 1) M().decide(run); }
        run.step(STEP);
      }
      if (run.state !== 'run') acc = 0;
      drain();
      if (run.state === 'won' || run.state === 'lost') { ended += dt; if (ended > 1.3 && ended < 99) { ended = 99; result(); } }
    }
    if (!paused && run.state === 'run') meet(dt);
    M().draw(scene, run, paused || run.state === 'pick' ? 0 : dt, { stick }); hud(paused ? 0 : dt);
  }
  return { open, draw, frame, pause, start, get run() { return run; }, get playing() { return playing; }, stop() { playing = false; run = demo = null; clearTimeout(nextT); }, save: () => save, set auto(v) { auto = v; }, info: () => ({ def: save.def, road: save.road }) };
}
