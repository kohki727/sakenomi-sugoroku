/* 効果音（12/11 の答え：鳴らす場面は「サイコロとコマの動き」「止まったマスの発表とカード」「仕掛けとゴール」・マナーモードでは鳴らさない・CC0 の録音を使う）
 * 音は 音/<場面>.mp3。どれも OpenGameArt の CC0（作者の名前を出さなくても使える）
 * iPhone のマナーモードでは鳴らない（Web Audio の既定のまま。navigator.audioSession は触らない）
 * iPhone は画面に触れるまで音を出させないので、最初に触れたときに鳴らす準備をする。読めない・鳴らせない端末では黙って何もしない */
(function () {
  'use strict';
  // 場面の名前 → ファイル。場面と鳴らす所は ui.js の Snd.play を見る
  const NAMES = ['dice', 'step', 'drink', 'good', 'bad', 'talk', 'draw', 'use', 'guard', 'plumdrop', 'plumpick', 'dark', 'erupt', 'crater', 'goal'];
  // 場面ごとの大きさ（音のファイルは一番大きいところを揃えてある。コマの音は何度も鳴るので小さめ）
  const VOL = { dice: 0.8, step: 0.45, drink: 0.85, good: 0.8, bad: 0.8, talk: 0.8, draw: 0.8, use: 0.8, guard: 0.85, plumdrop: 0.7, plumpick: 0.8, dark: 0.8, erupt: 0.9, crater: 0.85, goal: 0.85 };
  let ctx = null;
  const bufs = {};
  const count = {}; // 試験用：場面ごとに鳴らそうとした回数（鳴らせない端末でも数える）

  function load() {
    for (const n of NAMES) {
      fetch(`音/${n}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((a) => new Promise((res, rej) => ctx.decodeAudioData(a, res, rej)))
        .then((b) => { bufs[n] = b; })
        .catch(() => { /* 読めない音は鳴らさない */ });
    }
  }
  function unlock() {
    try {
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        ctx = new C();
        load();
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch (e) { /* 音が使えない端末 */ }
  }
  // 触れたとき（指を離したとき）に準備する。iPhone は指を離した瞬間でないと音を許さない
  for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(ev, unlock, { capture: true, passive: true });

  function play(n) {
    count[n] = (count[n] || 0) + 1;
    try {
      if (!ctx || ctx.state !== 'running' || !bufs[n]) return;
      const src = ctx.createBufferSource();
      src.buffer = bufs[n];
      const g = ctx.createGain();
      g.gain.value = VOL[n] == null ? 0.8 : VOL[n];
      src.connect(g); g.connect(ctx.destination);
      src.start();
    } catch (e) { /* 鳴らなくても遊べる */ }
  }
  // 試験用：鳴らす準備ができたか（音の部品の状態と、読めた音の数）
  const state = () => ({ ctx: ctx ? ctx.state : 'なし', loaded: Object.keys(bufs).length });
  window.SugoSound = { play, unlock, count, NAMES, state };
})();
