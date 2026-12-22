import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { render } from '../scripts/build-sw.mjs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');

test('sw.js が最新(公開ファイルを変えたら npm run sw)', () => assert.equal(read('sw.js'), render(read('sw.js'))));
test('マニフェストのアイコンが存在する', () => { for (const i of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(existsSync(new URL(i.src, root))); });
