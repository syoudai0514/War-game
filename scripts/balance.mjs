// ボットに何十ステージも遊ばせて難易度を測る: npm run balance [-- ステージ数 人数]
// 腕前ごとに別プロセスで並列に走らせる。
import { spawn } from 'node:child_process';
import { Run } from '../js/sim.js';
import { Meta } from '../js/meta.js';
import { rng } from '../js/stage.js';
import * as B from '../js/balance.js';
import { decide } from '../js/auto.js';

// 腕前: react=判断の間隔(秒) miss=ゲートの左右を間違える率 dodge=予告攻撃を避ける率 aim=狙いのずれ
export const SKILL = {
  bad:  { react: 0.55, miss: 0.35, dodge: 0.45, aim: 0.9, strike: 0.4 },
  mid:  { react: 0.32, miss: 0.12, dodge: 0.8,  aim: 0.45, strike: 0.8 },
  good: { react: 0.16, miss: 0.02, dodge: 0.97, aim: 0.15, strike: 1 },
};

export function playRun(stage, load, sk, seed, dt = 1 / 30) {
  const run = new Run(stage, load, seed);
  const r = rng(seed ^ 0x5bd1e995);
  let next = 0, guard = 0;
  while (run.state !== 'won' && run.state !== 'lost' && guard++ < 30 * 400) {
    if (run.state === 'perk') { run.choose(Math.floor(r() * run.offer.length)); continue; }
    if (run.time >= next) {
      next = run.time + sk.react * (0.7 + 0.6 * r());
      run.steer(decide(run, sk, r));
      if (run.gauge >= 100 && r() < sk.strike && (run.boss || run.enemies.filter((e) => e.z > -30).length > 18)) run.strike();
    }
    run.step(dt);
    run.events.length = 0;
  }
  return run;
}

// コインの使い方: 合体を優先し、安い強化も買う
export function spend(m) {
  for (let g = 0; g < 2000; g++) {
    const p = m.findPair();
    if (p) { m.drop(p[0], p[1]); continue; }
    const up = Object.keys(B.UPGRADES).filter((k) => m.d.upg[k] < B.UPGRADES[k].max).sort((a, b) => m.upgCost(a) - m.upgCost(b))[0];
    if (up && m.upgCost(up) <= m.crateCost * 1.6) { if (!m.upgrade(up)) return; continue; }
    if (m.buy() < 0) return;
  }
}

export function campaign(sk, stages, seed) {
  const r = rng(seed), m = new Meta(null, r), log = [];
  let secs = 0;
  spend(m);
  while (m.d.stage <= stages && m.d.plays < stages * 12) {
    const st = m.d.stage, run = playRun(st, m.loadout(), sk, Math.floor(r() * 1e9));
    const l = (log[st] ??= { tries: 0, time: 0, troops: 0, weapon: 0, fail: [] });
    l.tries++;
    if (run.state === 'lost') l.fail.push(run.boss ? 'B' : Math.round(run.progress * 100));
    else { l.time = run.time; l.troops = run.peak; l.weapon = run.weapon; }
    secs += run.time;
    m.finish(run);
    spend(m);
    l.lv = m.best('trooper');
  }
  return { log, plays: m.d.plays, secs, reached: m.d.stage };
}

function report(name, N, seeds) {
  const cs = Array.from({ length: seeds }, (_, i) => campaign(SKILL[name], N, 100 + i));
  const avg = (f) => cs.reduce((s, c) => s + (f(c) || 0), 0) / seeds;
  let out = `\n[${name}] 1ステージ平均 ${(avg((c) => c.plays) / N).toFixed(2)}回挑戦 / 到達 ${avg((c) => c.reached).toFixed(0)} / 合計 ${(avg((c) => c.secs) / 60).toFixed(0)}分\n`;
  for (let s = 1; s <= N; s++) {
    if (s > 10 && s % 5 > 1) continue;
    const l = cs.map((c) => c.log[s]).filter(Boolean);
    if (!l.length) break;
    const a = (k) => l.reduce((q, w) => q + w[k], 0) / l.length;
    out += `  st${String(s).padStart(3)}${B.isBig(s) ? '★' : ' '} 挑戦${a('tries').toFixed(1)} ${a('time').toFixed(0)}秒 最大${a('troops').toFixed(0)}人 武器${a('weapon').toFixed(1)} 歩兵Lv${a('lv').toFixed(1)}  負け:${l.flatMap((w) => w.fail).slice(0, 10).join(',')}\n`;
  }
  process.stdout.write(out);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [N = 30, seeds = 4, only] = process.argv.slice(2);
  if (only) report(only, +N, +seeds);
  else for (const k in SKILL) spawn(process.execPath, [process.argv[1], N, seeds, k], { stdio: ['ignore', 'inherit', 'inherit'] });
}
