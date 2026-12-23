// ============================================================
//  stage.js — ステージ番号から道中の配置を作る(同じ番号なら毎回同じ配置)
// ============================================================
import { ROAD, SEG, stageHp, segRamp } from './balance.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// G=ゲート H=大群 C=武器箱+大群 T=爆薬+大群 E=強敵 W=箱の壁 R=突撃隊 P=能力選択
// K=檻の味方+大群 B=貫通弾と樽の列 S=分かれ道(増える側ほど敵が多い)
const SCRIPT = {
  1: 'GHCPGHGH',
  2: 'GHCTGPKGHGH',
  3: 'GHCGBPHSTHGC',
  4: 'GHCSKPHGTCHPGEHG',
};
const PATTERNS = [
  'GHCGRPKGTCSPGEHG',
  'GCHSTHPGBHCPGKEG',
  'GHKCEPSRHCTPGWHG',
  'GTHCGBPWGRCSPGEG',
  'GHBCGPHSRCKPGETG',
  'GCSHKPGWHCRPBGEG',
];

/** seed を渡すと大会用の別コースになる */
export function buildStage(stage, seed = 0) {
  const r = rng(seed || stage * 7919 + 13);
  const script = (!seed && SCRIPT[stage]) || PATTERNS[Math.floor(r() * PATTERNS.length)];
  const hp0 = stageHp(stage);
  const out = [], perks = [];
  let z = 26, combat = 0, gateNo = 0;
  const side = () => (r() < 0.5 ? -1 : 1);

  const add = (o) => out.push(o);
  const enemy = (type, x, dz) => add({
    t: 'enemy', type, z: z + dz, x: Math.max(-ROAD + 0.4, Math.min(ROAD - 0.4, x)),
    hp: hp0 * segRamp(combat) * { grunt: 1, runner: 0.65, brute: 13 }[type],
  });
  const block = (type, n, cx, width, dz = 0, gap = 0.72) => {
    const cols = Math.max(1, Math.floor(width / gap));
    for (let i = 0; i < n; i++) {
      const c = i % cols, row = Math.floor(i / cols);
      enemy(type, cx + (c - (cols - 1) / 2) * gap + (r() - 0.5) * 0.3, dz + row * gap + (r() - 0.5) * 0.3);
    }
  };
  const crate = (x, w, hpMul, reward, dz = 0) => add({
    t: 'crate', x, w, z: z + dz, hp: hp0 * segRamp(combat) * hpMul, reward,
  });
  const size = () => Math.min(80, Math.round(15 + combat * 5.2 + Math.min(stage, 12) * 0.7));

  for (const ch of script) {
    if (ch === 'G') {
      const big = 3 + Math.round(gateNo * 1.3);
      const roll = r();
      let a, b;
      if (gateNo === 0) { a = { op: 'add', v: 3 }; b = { op: 'add', v: 6 }; }
      else if (roll < 0.34) { a = { op: 'add', v: -(6 + gateNo * 2) }; b = { op: 'add', v: big }; }
      else if (roll < 0.56) { a = { op: 'mul', v: 1.5 }; b = { op: 'add', v: big + 3 }; }
      else if (roll < 0.76) { a = { op: 'rate', v: 12 }; b = { op: 'add', v: big + 1 }; }
      else if (roll < 0.88) { a = { op: 'power', v: 12 }; b = { op: 'add', v: big }; }
      else { a = { op: 'add', v: -4 }; b = { op: 'add', v: -(10 + gateNo * 2) }; }  // 両方赤 → 撃って育てる
      if (r() < 0.5) [a, b] = [b, a];
      add({ t: 'gate', z, a, b });
      gateNo++;
    } else if (ch === 'H') {
      const n = size(), f = r();
      if (f < 0.4) block('grunt', n, 0, 6.6);
      else if (f < 0.7) { const s = side(); block('grunt', n >> 1, s * 2.4, 3.4); block('grunt', n >> 1, -s * 2.4, 3.4, 6); }
      else block('grunt', n, side() * 1.6, 3.6);
      combat++;
    } else if (ch === 'K') {
      // 檻の味方。強敵が見張っている
      const s = side();
      crate(s * 2.3, 2.3, 10, { kind: 'troops', cage: 1, n: 9 + combat * 2 }, 2);
      if (combat > 2) enemy('brute', s * 2.3, -1.5);
      block('grunt', Math.round(size() * 0.6), -s * 2, 4, 1);
      combat++;
    } else if (ch === 'B') {
      // 手前の貫通弾を取ると、後ろに並ぶ樽をまとめて割れる
      const s = side();
      crate(s * 2.6, 1.7, 5, { kind: 'pierce' }, -2);
      for (let i = 0; i < 4; i++) crate(s * 2.6, 1.7, 6 + i * 2.5, { kind: i === 3 ? 'weapon' : 'troops', barrel: 1, n: 3 + i * 2 + (combat >> 1) }, 4 + i * 3);
      block('grunt', Math.round(size() * 0.6), -s * 2.4, 3.4, 5);
      combat++;
    } else if (ch === 'S') {
      // 大きく増える側には大群、少しだけ増える側は手薄
      const s = side(), big = { op: 'mul', v: 1.5 }, small = { op: 'add', v: 4 + gateNo };
      add({ t: 'wall', z: z - 2, len: 17 });
      block('grunt', Math.round(size() * 1.05), s * 2.4, 3.2, 1);
      block('grunt', Math.round(size() * 0.22), -s * 2.4, 3.2, 4);
      const gz = z; z += 14; add({ t: 'gate', z, a: s < 0 ? big : small, b: s < 0 ? small : big }); z = gz + 3;
      gateNo++; combat++;
    } else if (ch === 'R') {
      block('runner', Math.round(size() * 0.9), side() * 1.5, 5);
      combat++;
    } else if (ch === 'C') {
      const s = side();
      crate(s * 2.5, 2.6, 15, { kind: 'weapon' });
      block('grunt', Math.round(size() * 0.55), -s * 2.4, 3, 3);
      combat++;
    } else if (ch === 'T') {
      const s = side();
      crate(s * 1.8, 1.3, 3.5, { kind: 'tnt' }, 3);
      crate(-s * 1.8, 1.3, 3.5, { kind: 'tnt' }, 6.5);
      block('grunt', Math.round(size() * 1.25), 0, 7, 1.5, 0.8);
      combat++;
    } else if (ch === 'E') {
      enemy('brute', -1.7, 0);
      if (stage > 6) enemy('brute', 1.7, 1.5);
      block('grunt', Math.round(size() * 0.6), 0, 6.6, 4);
      combat++;
    } else if (ch === 'W') {
      // 3つの箱が道をふさぐ。弱い箱=少ない兵士、硬い箱=武器
      const kinds = [
        { m: 6, reward: { kind: 'troops', n: 5 + combat } },
        { m: 17, reward: { kind: 'weapon' } },
        { m: 10, reward: { kind: 'troops', n: 9 + combat * 2 } },
      ];
      kinds.sort(() => r() - 0.5);
      kinds.forEach((k, i) => crate((i - 1) * 3.06, 2.9, k.m, k.reward));
      combat++;
    } else if (ch === 'P') {
      perks.push(z - SEG * 0.45);
      continue;
    }
    z += SEG;
  }
  out.sort((p, q) => p.z - q.z);
  return { events: out, perks, length: z + 2, combat };
}
