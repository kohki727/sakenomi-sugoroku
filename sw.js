/* 最初の1回にネットで入れたら、あとは電波が無くても動くように、ファイルを携帯にしまっておく。
 * 中身を直したら VERSION の数字を上げる（上げないと携帯は古いままになる） */
const VERSION = 'sugo-v9'; // 12/11 BGM（ステージごとに1曲・音/bgm_*）と設定の音量バーを入れた。その前の v8 は効果音を入れた（音/・sound.js）。その前の v7 は iPhone で遊んだ指摘（キーボード・2人・ボタンの字・指名をやめた）
const FILES = ['./', './index.html', './style.css', './game.js', './plan_table.js', './ui.js', './sound.js', './manifest.webmanifest', './icon-180.png', './icon-512.png', './絵/梅酒の梅林_ゆるめ.jpg', './絵/酒蔵の迷路_ふつう.jpg', './絵/テキーラ火山_激しめ.jpg', './音/dice.mp3', './音/step.mp3', './音/drink.mp3', './音/good.mp3', './音/bad.mp3', './音/talk.mp3', './音/draw.mp3', './音/use.mp3', './音/guard.mp3', './音/plumdrop.mp3', './音/plumpick.mp3', './音/dark.mp3', './音/erupt.mp3', './音/crater.mp3', './音/goal.mp3', './音/bgm_yurume.mp3', './音/bgm_futsu.mp3', './音/bgm_hageshime.mp3'];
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
