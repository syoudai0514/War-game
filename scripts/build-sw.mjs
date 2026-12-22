// 配信ファイルの中身からバージョンを計算して sw.js に書き込む: npm run sw
// 公開するファイルを変えたら必ず実行する(忘れるとテストが落ちる)。
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
export function compute() {
  const files = ['index.html', 'manifest.webmanifest', ...['css', 'js', 'icons'].flatMap((d) => readdirSync(new URL(d, root)).sort().map((f) => `${d}/${f}`))]
    .filter((f) => f !== 'icons/og.png');
  const h = createHash('sha256');
  for (const f of files) h.update(f).update(readFileSync(new URL(f, root)));
  return { version: h.digest('hex').slice(0, 12), files };
}
export function render(src) {
  const { version, files } = compute();
  return src.replace(/const VERSION = .*;/, `const VERSION = '${version}';`).replace(/const FILES = .*;/, `const FILES = ${JSON.stringify(files)};`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const p = new URL('sw.js', root);
  writeFileSync(p, render(readFileSync(p, 'utf8')));
  console.log('sw.js', compute().version);
}
