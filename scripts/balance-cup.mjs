// 大会の難易度をボットで測る: node scripts/balance-cup.mjs [週の数]
import { playRun, SKILL } from './balance.mjs';
import * as C from '../js/cup.js';
const W = +(process.argv[2] || 6);
for (const sk of ['bad', 'mid', 'good']) for (let lv = 0; lv < 3; lv++) {
  let o = '';
  for (let i = 0; i < C.COURSES; i++) { let w = 0, sc = 0; for (let k = 0; k < W; k++) { const r = playRun(C.BASE_STAGE[i], C.loadOf(i, lv, 2900 + k), SKILL[sk], k * 31 + 7); if (r.state === 'won') { w++; sc += C.scoreOf(r, lv); } } o += ` ${w}/${W}(${w ? Math.round(sc / w) : '-'})`; }
  console.log(sk, C.LEVELS[lv].name, o);
}
