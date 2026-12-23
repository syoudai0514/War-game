// オフライン起動用の Service Worker。VERSION と FILES は `npm run sw` が書き込む。
// 全ファイルを1つの版としてまとめて保存するので、新旧のファイルが混ざらない。
const VERSION = '21f42d599234';
const FILES = ["index.html","manifest.webmanifest","css/style.css","js/auto.js","js/balance.js","js/bosses.js","js/castle.js","js/cup.js","js/defense.js","js/gl.js","js/guide.js","js/main.js","js/meta.js","js/models.js","js/modes.js","js/modeview.js","js/premium.js","js/pwa.js","js/road.js","js/scene.js","js/sim.js","js/sound.js","js/stage.js","icons/g-def.jpg","icons/g-road.jpg","icons/g-rush.jpg","icons/icon-192.png","icons/icon-512.png"];
// 同じドメイン(github.io)に別のアプリもあるため、自分のキャッシュだけを触る
const PREFIX = 'armyrush-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), base = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return;
  const path = u.pathname.slice(base.pathname.length) || 'index.html';
  if (!FILES.includes(path)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(path)).then((r) => r || fetch(e.request)));
});
