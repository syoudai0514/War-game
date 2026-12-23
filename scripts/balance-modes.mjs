// 「王国防衛戦」「王冠ロード」の難易度をボットで測る: node scripts/balance-modes.mjs [def|road] [ステージ数]
import { Defense, decideDef, gearCost, hammers, consolation } from '../js/defense.js';

export function playDef(stage, gear, seed, react = .18) {
  const r = new Defense(stage, gear, seed); let n = 0, next = 0; r.lag = react;
  while ((r.state === 'run' || r.state === 'pick') && n++ < 30 * 420) { if (r.state === 'pick' || r.time >= next) { next = r.time + react; decideDef(r); } r.step(1 / 30); r.events.length = 0; }
  return r;
}
export function upGear(g, ham) { for (;;) { const k = Object.keys(g).sort((a, b) => g[a] - g[b])[0], c = gearCost(g[k]); if (ham < c) return ham; ham -= c; g[k]++; } }

if (process.argv[1]?.endsWith('balance-modes.mjs')) {
  const [mode = 'def', N = 20, react = .18] = process.argv.slice(2);
  if (mode === 'def') {
    const g = { weapon: 0, glove: 0, coat: 0, boots: 0 }; let ham = 0, s = 1, tries = 0, all = 0;
    while (s <= +N && all < +N * 6) {
      tries++; all++;
      const r = playDef(s, g, all * 31, +react), won = r.state === 'won';
      if (won) ham += hammers(s); else { ham += consolation(s, r.wave); if (tries % 3 === 0 && s > 1) ham += hammers(s - 1); }     // 3回負けたら手前をくり返す
      ham = upGear(g, ham);
      if (won) { console.log(`st${s} 挑戦${tries} ★${r.stars} 本丸${Math.round(r.rate * 100)}% ${Math.round(r.time)}秒 撃破${r.kills} 金${r.goldT} 残${r.gold} 装備${Object.values(g).join('/')} 波${r.waves.length} 領${r.ring} 味${r.troops.length} 塔${r.plots.map((p) => p.lv).join('')}`); s++; tries = 0; }
      else if (process.env.V) console.log(`  st${s} 負 波${r.wave + 1} ${Math.round(r.time)}秒 金${r.goldT} 波${r.waves.length} 領${r.ring} 味${r.troops.length} 塔${r.plots.map((p) => p.lv).join('')} ${r.state}`);
    }
    console.log(`平均挑戦 ${(all / (s - 1)).toFixed(2)}`);
  } else (await import('./balance-road.mjs')).main(+N);
}
