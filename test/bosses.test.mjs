import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../js/balance.js';
import { BOSSES, armPhase } from '../js/bosses.js';
import { buildMeshes } from '../js/models.js';

test('全ワールドに専用ボスがいて、造形が壊れていない', () => {
  assert.equal(new Set(B.WORLDS.map((w) => w.boss)).size, B.WORLDS.length);
  for (const lite of [false, true]) {
    const o = buildMeshes(lite);
    for (const w of B.WORLDS) for (const k of ['', ...BOSSES[w.boss].parts.map((p) => '_' + p)]) {
      const v = o[w.boss + k];
      assert.ok(v?.length, w.boss + k); assert.equal(v.length % 36, 0); assert.ok(v.every(Number.isFinite), w.boss + k);
    }
    for (const k in o) assert.ok(o[k].every(Number.isFinite), k);
  }
  assert.ok(Number.isFinite(armPhase(9)) && Number.isFinite(armPhase(-9)));
});
