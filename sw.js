/* 最初の1回にネットで入れたら、あとは電波が無くても動くように、ファイルを携帯にしまっておく。
 * 中身を直したら VERSION の数字を上げる（上げないと携帯は古いままになる） */
const VERSION = 'sugo-v6'; // 12/11 Gemini の3枚の絵を盤の下に敷いた
const FILES = ['./', './index.html', './style.css', './game.js', './plan_table.js', './ui.js', './manifest.webmanifest', './icon-180.png', './icon-512.png', './絵/梅酒の梅林_ゆるめ.jpg', './絵/酒蔵の迷路_ふつう.jpg', './絵/テキーラ火山_激しめ.jpg'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
