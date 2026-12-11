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
      if (ctx.state !== 'running') ctx.resume().then(bgmTry).catch(() => {}); else bgmTry();
    } catch (e) { /* 音が使えない端末 */ }
  }
  // 触れたとき（指を離したとき）に準備する。iPhone は指を離した瞬間でないと音を許さない
  for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(ev, unlock, { capture: true, passive: true });

  // 音量（12/11 の答え：設定の画面に BGM と効果音の音量バーを1本ずつ）。バーは 0〜100、耳に揃うよう2乗して掛ける。0 は鳴らさない
  const VOL_DEFAULT = { bgm: 70, se: 100 };
  const curve = (v) => { const x = Math.max(0, Math.min(100, Number(v))) / 100; return v != null && v !== '' && isFinite(x) ? x * x : 1; };
  let seMul = curve(VOL_DEFAULT.se), bgmMul = curve(VOL_DEFAULT.bgm);
  function play(n) {
    count[n] = (count[n] || 0) + 1;
    try {
      if (!ctx || ctx.state !== 'running' || !bufs[n] || seMul <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = bufs[n];
      const g = ctx.createGain();
      g.gain.value = (VOL[n] == null ? 0.8 : VOL[n]) * seMul;
      src.connect(g); g.connect(ctx.destination);
      src.start();
    } catch (e) { /* 鳴らなくても遊べる */ }
  }
  // ---------- BGM（12/11 の答え：ステージごとに1曲・試合のあいだ繰り返す・タイトルと準備では鳴らさない） ----------
  // 音は 音/bgm_<ステージ>.mp3（yurume・futsu・hageshime）。読むのは今のステージの1曲だけ（ほどいた音は大きいので、前の曲は捨てる）
  // 流すステージと曲の名前。BGMをアプリに入れる.py が書く（入れたステージだけ。無いステージは鳴らさず、取りにも行かない）
  const BGM_FILE = {'ゆるめ': 'yurume', 'ふつう': 'futsu', '激しめ': 'hageshime'};
  const BGM_MAX = 0.6; // バーが 100 のとき。既定の 70 で 0.29（効果音より小さく）
  let bgmAsk = null, bgmWant = null, bgmNow = null, bgmSrc = null, bgmGain = null, bgmBuf = null, bgmBufKey = null, bgmLoading = null;
  const bgmLog = { started: 0, stopped: 0 }; // 試験用
  // 曲の頭と終わりの無音（mp3 にすると足される）を飛ばして、切れ目なく繰り返す所を探す
  function loopPoints(b) {
    const d = b.getChannelData(0), th = 0.002;
    let i = 0, j = d.length - 1;
    while (i < d.length && Math.abs(d[i]) < th) i++;
    while (j > i && Math.abs(d[j]) < th) j--;
    return [i / b.sampleRate, (j + 1) / b.sampleRate];
  }
  function bgmTry() {
    if (!ctx || ctx.state !== 'running' || !bgmWant || bgmNow === bgmWant) return;
    const key = BGM_FILE[bgmWant];
    if (!key) return;
    if (bgmBufKey !== key) {
      if (bgmLoading === key) return;
      bgmLoading = key; bgmBuf = null; bgmBufKey = null;
      fetch(`音/bgm_${key}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((a) => new Promise((res, rej) => ctx.decodeAudioData(a, res, rej)))
        .then((b) => { if (bgmLoading !== key) return; bgmBuf = b; bgmBufKey = key; bgmLoading = null; bgmTry(); })
        .catch(() => { if (bgmLoading === key) bgmLoading = null; });
      return;
    }
    bgmHalt(0.05);
    try {
      const src = ctx.createBufferSource();
      src.buffer = bgmBuf; src.loop = true;
      const [ls, le] = loopPoints(bgmBuf);
      if (le - ls > 1) { src.loopStart = ls; src.loopEnd = le; }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, ctx.currentTime);
      g.gain.linearRampToValueAtTime(BGM_MAX * bgmMul, ctx.currentTime + 1.2);
      src.connect(g); g.connect(ctx.destination);
      src.start(0, ls);
      bgmSrc = src; bgmGain = g; bgmNow = bgmWant; bgmLog.started++;
    } catch (e) { /* 鳴らなくても遊べる */ }
  }
  function bgmHalt(fade) {
    if (!bgmSrc) return;
    const src = bgmSrc, g = bgmGain;
    bgmSrc = null; bgmGain = null; bgmNow = null; bgmLog.stopped++;
    try {
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade);
      src.stop(t + fade + 0.05);
    } catch (e) { /* もう止まっている */ }
  }
  // 画面を描くたびに呼ぶ。stage が null なら止める。同じステージなら何もしない。音量が 0 なら読まずに止める
  function bgm(stage) {
    bgmAsk = stage || null;
    bgmApply();
  }
  function bgmApply() {
    const want = bgmAsk && BGM_FILE[bgmAsk] && bgmMul > 0 ? bgmAsk : null;
    if (want === bgmWant) { if (want && !bgmNow) bgmTry(); return; }
    bgmWant = want;
    if (!want) { bgmHalt(0.8); return; }
    bgmTry();
  }
  // 音量を変える（設定のバーを動かしている間も呼ぶ。鳴っている BGM はすぐその大きさへ寄せる）
  function setVol(v) {
    v = v || {};
    seMul = curve(v.se == null ? VOL_DEFAULT.se : v.se);
    bgmMul = curve(v.bgm == null ? VOL_DEFAULT.bgm : v.bgm);
    if (bgmGain && ctx) {
      try { const t = ctx.currentTime; bgmGain.gain.cancelScheduledValues(t); bgmGain.gain.setValueAtTime(bgmGain.gain.value, t); bgmGain.gain.linearRampToValueAtTime(BGM_MAX * bgmMul, t + 0.15); } catch (e) { /* なし */ }
    }
    bgmApply();
  }

  // 試験用：鳴らす準備ができたか（音の部品の状態と、読めた音の数）
  const state = () => ({ ctx: ctx ? ctx.state : 'なし', loaded: Object.keys(bufs).length, bgm: bgmNow, bgmWant, bgmStarted: bgmLog.started, bgmStopped: bgmLog.stopped, se: seMul, bgmGain: bgmGain ? bgmGain.gain.value : null });
  window.SugoSound = { play, unlock, count, NAMES, state, bgm, setVol, VOL_DEFAULT, BGM_STAGES: Object.keys(BGM_FILE) };
})();
