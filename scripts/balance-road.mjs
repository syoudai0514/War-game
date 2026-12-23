import { Road, decideRoad, upCost, crowns, consolation, FAR } from '../js/road.js';
export function playRoad(stage, up, seed, sk) {
  const r = new Road(stage, up, seed); let next = 0;
  while (r.state === 'run' && r.time < 400) { if (r.time >= next) { next = r.time + (sk.react || .3); decideRoad(r, sk); } r.step(1 / 30); r.events.length = 0; }
  return r;
}
export const SK = { good: { near: 17, miss: 0, react: .25 }, mid: { near: 20, miss: .08, react: .6 }, bad: { near: 23, miss: .2, react: 1 } };
export function main(N) {
  for (const [name, sk] of Object.entries(SK)) {
    const up = { pack: 0, rate: 0, power: 0, wall: 0, wing: 0 }; let c = 0, s = 1, all = 0, tr = 0; const L = [];
    while (s <= N && all < N * 6) {
      all++; tr++; const r = playRoad(s, up, all * 17, sk), won = r.state === 'won';
      c += won ? crowns(s) : consolation(s, 1 - r.castle / r.maxCastle);
      for (;;) { const k = Object.keys(up).sort((a, b) => up[a] - up[b])[0]; if (c < upCost(up[k])) break; c -= upCost(up[k]++); }
      if (process.env.V) console.log(name, s, r.state, Math.round(r.time), 'castle', (r.castle / r.maxCastle).toFixed(2), 'wall', (r.wall / r.maxWall).toFixed(2), 'x' + r.mult, 'pack', r.pack.toFixed(0), 'cyc', r.cycle, 'kills', Math.round(r.kills), Object.values(up).join('/'));
      if (won) { L.push(`${s}:${tr}回${Math.round(r.time)}秒`); s++; tr = 0; }
    }
    console.log(name, '平均挑戦', (all / Math.max(1, s - 1)).toFixed(2), '到達', s - 1, L.join(' '));
  }
}
