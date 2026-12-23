// ============================================================
//  auto.js — 自動操縦。難易度測定のボットと、ゲーム内の「オート」で共用
// ============================================================
import * as B from './balance.js';

export const AUTO = { react: 0.2, miss: 0, dodge: 1, aim: 0.15 };

/** 部隊をどこへ動かすかを返す。sk=腕前 r=乱数 */
export function decide(run, sk, r) {
  const jitter = (r() - 0.5) * 2 * sk.aim;
  if (run.zones.length) {
    for (const z of run.zones) z.seen ??= r() < sk.dodge;
    const seen = run.zones.filter((z) => z.seen && z.t < 1.3);
    if (seen.length) {
      let best = run.x, bs = -1e9;
      for (let x = -3.6; x <= 3.6; x += 0.4) {
        let s = -Math.abs(x - run.x) * 0.1;
        for (const z of seen) s += Math.min(0, Math.abs(z.x - x) - (z.kind === 'circle' ? z.r : z.w / 2) - run.radius * 0.6) * 4;
        if (s > bs) { bs = s; best = x; }
      }
      return best;
    }
  }
  const gate = run.gates.find((g) => !g.done);
  const val = (s) => s.op === 'add' ? s.v + 5 : s.op === 'mul' ? run.troops * (s.v - 1) + 3 : s.v * 0.5 + run.troops * 0.12;
  const near = run.enemies.reduce((m, e) => (e.z > (m?.z ?? -99) && e.z < 0 ? e : m), null);
  if (gate && gate.z > -22 && !(near && near.z > -6)) {
    gate.pick ??= (val(gate.a) > val(gate.b)) !== (r() < sk.miss) ? -1 : 1;
    return gate.pick * 2 + jitter * 0.5;
  }
  if (near && near.z > -13) return near.x + jitter;
  const c = run.crates.filter((q) => q.z < 0).sort((a, b) => b.z - a.z)[0];
  if (c) {
    const secs = -c.z / B.SPEED;
    if (c.hp < run.squadDps * secs * 0.8) return c.x + jitter * 0.5;
    if (c.z > -12) return c.x > 0 ? c.x - c.w / 2 - 2.6 : c.x + c.w / 2 + 2.6;
  }
  if (near) return near.x + jitter;
  if (gate) return 2 + jitter;
  return run.boss ? run.boss.x + jitter : jitter;
}
