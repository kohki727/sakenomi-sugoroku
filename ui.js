/* 酒飲みすごろく（友だちの飲み会用）の画面。中身の決まりは game.js。
 * 形の出どころ（../設計_決まったことと未決の分かれ道.md）：
 *   3-1 携帯は机の真ん中・番の人が押す・カードと宝箱だけ本人が手に取る
 *   3-2 確認の画面と OK を無くす・持っているカードの枚数を盤に出す
 *   3-4 盤は1画面に全部・マスは色と絵文字だけ・発表は上下に2つで上は逆さ（D4）
 *   3-5 押して確かめる見本の7つの流れ・発表は6秒で直前の帯に縮む（押すとすぐ）
 * 試験用の URL のつけ足し：?seed=数字（乱数を固定）・?fast=1（動きを速くする）・?nosw=1（電波なし用の控えを置かない）・?ann=ミリ秒（発表が縮むまでの時間・撮る試験用） */
(function () {
  'use strict';
  const G = window.Sugo;
  const PLAN_TABLE = window.SUGO_PLAN_TABLE || null;
  const app = document.getElementById('app');
  const params = new URLSearchParams(location.search);
  const rng = G.makeRng(params.get('seed'));
  const FAST = params.get('fast') === '1';
  const T_ANN = Number(params.get('ann')) || (FAST ? 30 : 6000); // 発表が縮むまで（12/10 夜「6秒で直前の帯に縮む・押すとすぐ縮む」）。?ann= は撮る試験だけで使う
  const LS = { game: 'sugo_game_v3', settings: 'sugo_settings_v1', last: 'sugo_last_v1', vol: 'sugo_vol_v1' }; // game は 12/11 に分かれ道を入れて v3（前の版の試合は読まない）

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, FAST ? Math.min(ms, 4) : ms));
  const roll = () => G.randInt(rng, 1, 6);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  // 効果音（sound.js）。発表に snd を付けると、その発表が画面に出たときに鳴る
  const Snd = window.SugoSound || { play() {}, VOL_DEFAULT: { bgm: 70, se: 100 } };
  const annSound = (a) => { if (a && a.snd) Snd.play(a.snd); };
  function load(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } }
  function store(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 保存できなくても遊べる */ } }

  // 前の版で保存した設定には場所と仕掛けが無いので、最初の値で埋める
  function fillSettings(s) {
    if (!s || !s.stages) return clone(G.DEFAULT_SETTINGS);
    for (const k of G.STAGE_KEYS) {
      const d = G.DEFAULT_SETTINGS.stages[k];
      if (!s.stages[k]) s.stages[k] = clone(d);
      if (!s.stages[k].place) s.stages[k].place = d.place;
      if (!('gimmick' in s.stages[k])) s.stages[k].gimmick = clone(d.gimmick);
    }
    return s;
  }
  let settings = fillSettings(load(LS.settings, null));
  let game = load(LS.game, null);
  let last = load(LS.last, null) || { n: 3, names: ['', '', '', ''], stageKey: 'ふつう', shotOn: true };
  // 音量（12/11 の答え：設定の画面で BGM と効果音を別々に）。0〜100
  const fillVol = (v) => {
    const d = Snd.VOL_DEFAULT, n = (x, f) => (x != null && x !== '' && isFinite(Number(x)) ? Math.max(0, Math.min(100, Math.round(Number(x)))) : f); // null は 0 にせず最初の値
    return { bgm: n(v && v.bgm, d.bgm), se: n(v && v.se, d.se) };
  };
  let vol = fillVol(load(LS.vol, null));
  const applyVol = (v) => { if (Snd.setVol) Snd.setVol(v); };
  applyVol(vol);
  let screen = 'title';
  let busy = false;
  const saveGame = () => store(LS.game, game);
  const isDefaultSettings = () => JSON.stringify(settings) === JSON.stringify(G.DEFAULT_SETTINGS);

  // ステージの見え方（場所は12/10「梅酒の梅林→酒蔵の迷路→テキーラ火山」）
  const STAGE_LOOK = {
    // 絵（D5）は 12/11 に Gemini で作った3枚（元は ステージの絵_Geminiで作った元_12-11/）。替えるときは img と sw.js の FILES を直し VERSION を上げる（盤の絵は boardSvg が道の下に敷く）
    // icon は ICON の名前（12/10 夜「絵文字みたいなの使っててチープ」で描いた絵に換えた）
    'ゆるめ': { icon: 'plum', img: '絵/梅酒の梅林_ゆるめ.jpg', gim: '梅の実でカード', mood: '話すマス多め', bg: 'linear-gradient(170deg,#6f9a3c 0%,#3f6a26 45%,#22401a 100%)' },
    'ふつう': { icon: 'barrel', img: '絵/酒蔵の迷路_ふつう.jpg', gim: '迷路の奥は暗い', mood: 'まんべんなく', bg: 'linear-gradient(170deg,#5a4636 0%,#3a2c26 45%,#1c1a24 100%)' },
    '激しめ': { icon: 'volcano', img: '絵/テキーラ火山_激しめ.jpg', gim: '火口と噴火', mood: 'ショット多め', bg: 'linear-gradient(170deg,#a4401c 0%,#6a2412 45%,#2a0e08 100%)' },
  };
  // カードの印：種類の色の四角に1字（12/10 夜に絵文字をやめた。色は .t-def／.t-atk／.t-trk）
  const CARD_MARK = {
    '盾': '盾', 'ライムひと切れ': '柑', '黙秘権': '黙', 'ロープ': '綱', '跳ね返しの鏡': '鏡',
    'テキーラの差し入れ': '差', '向かい風': '風', '眠り': '眠', '尋問': '問',
    '振り直し': '振', '双子のサイコロ': '双', '入れ替えの魔法': '替',
  };
  const CARD_SHORT = { 'テキーラの差し入れ': '差し入れ', '入れ替えの魔法': '入れ替え' };
  const TYPE_LABEL = { '守り': '守り・自動で効く', '攻め': '攻め・相手を選ぶ', 'トリッキー': 'トリッキー' };
  const TYPE_CLS = { '守り': 'def', '攻め': 'atk', 'トリッキー': 'trk' };
  const GUARD = { '盾': ['🛡️', '盾で防いだ'], 'ライムひと切れ': ['🍋', 'ライムで軽く'], 'ロープ': ['🪢', 'ロープで防いだ'], '黙秘権': ['🤐', '黙秘権でパス'], '跳ね返しの鏡': ['🪞', '鏡で返した'] }; // 頭の絵文字は lead() が色の印に換える
  const KIND_LABEL = { 'ぐい': 'ぐい', '飲みゲーム': '飲みゲーム', 'エピソード': 'エピソード', '恥ずかしい話': '恥ずかしい話', '何でも質問': '何でも質問', 'サイコロ': 'サイコロの目で変わる', '指名': '指名', '進む': '進む', '戻る': '戻る', '何もない': '何もない' };

  // ---------- 盤の計画（設定が初期のままなら表、変えたら携帯で計算） ----------
  const planCache = {};
  function tablePlan(stageKey, n) {
    if (!isDefaultSettings() || !PLAN_TABLE || !PLAN_TABLE[stageKey] || !PLAN_TABLE[stageKey][n]) return null;
    const t = PLAN_TABLE[stageKey][n];
    return { stageKey, n, nMasu: t.nMasu, shotR: t.shotR, takaraR: t.takaraR, est: t.est, ratios: G.ratiosFor(settings.stages[stageKey], t.shotR, t.takaraR), fork: true };
  }
  function cachedPlan(stageKey, n) {
    return tablePlan(stageKey, n) || planCache[JSON.stringify([settings.targetMin, settings.stages[stageKey], n])] || null;
  }
  function computePlan(stageKey, n) {
    const key = JSON.stringify([settings.targetMin, settings.stages[stageKey], n]);
    if (!planCache[key]) planCache[key] = G.planBoard(settings, stageKey, n, rng, 250);
    return planCache[key];
  }

  // ---------- 遊んでいるあいだの画面の状態（保存しない） ----------
  const U = {
    view: 'board',   // board（机の上）・hand（本人の手の中）・back（机に戻してから押す）
    ann: null,       // 出ている発表 {l1,l2,l3,last,cls}
    annTimed: false, // 押すか6秒で縮む発表か（false は答えを待つ発表）
    annDone: null, annEnd: 0, annMs: 0, annTimer: null,
    queue: [],       // 番が終わったあとに順に出す発表（次の人は待たずに振れる）
    inputs: null,    // 答えを待つときの下のボタン
    dice: null, hl: null, flash: null, drop: null, hand: null, menu: null, ending: false,
    whole: false,    // 盤の全体を見ているか（「全体を見る」で切り替え、番が変わると寄る形に戻る）
    fork: false,     // 分かれ道で道を選んでいるか
  };
  let pending = [];  // 番の途中でたまった発表（答えを待つ前と番の終わりに出す）
  let waiter = null;
  let lastPress = 0;
  function waitPress() { return new Promise((res) => { waiter = res; }); }
  const SAN = (pi) => `${game.players[pi].name}さん`;
  const S = (t) => G.S(game, t);
  const A = (o) => { const r = Object.assign({}, o); for (const k of ['l1', 'l2', 'l3', 'last']) if (r[k]) r[k] = S(r[k]); return r; };
  const setLast = (s) => { if (s && game) game.lastMsg = S(s); };
  // 手札の枚数が変わった人の欄を2秒だけ光らせる
  let flashTimer = null;
  function flashChip(pi) { U.flash = pi; clearTimeout(flashTimer); flashTimer = setTimeout(() => { U.flash = null; }, 2000); }

  // ---------- 発表 ----------
  // 押すか6秒で縮むまで待つ（番の途中で使う）
  function showAnn(a) {
    return new Promise((res) => {
      if (a.quiet) { setLast(a.last); res(); return; }
      clearTimeout(U.annTimer);
      U.ann = a; U.annTimed = true; U.annMs = T_ANN; U.annEnd = Date.now() + T_ANN; annSound(a);
      U.annDone = () => { clearTimeout(U.annTimer); U.annDone = null; U.ann = null; setLast(a.last); draw(); res(); };
      U.annTimer = setTimeout(() => U.annDone && U.annDone(), T_ANN);
      draw();
    });
  }
  const post = (a) => pending.push(a);
  async function flushPending() { while (pending.length) await showAnn(pending.shift()); }
  // 番の終わり：たまった発表を順に出す。次の人のボタンはもう押せる
  function startQueue() { U.queue = U.queue.concat(pending); pending = []; if (!U.ann) playNext(); }
  function playNext() {
    while (U.queue.length && U.queue[0].quiet) setLast(U.queue.shift().last);
    if (!U.queue.length) { U.ann = null; U.annDone = null; return; }
    const a = U.queue.shift();
    U.ann = a; U.annTimed = true; U.annMs = T_ANN; U.annEnd = Date.now() + T_ANN; annSound(a);
    U.annDone = () => { clearTimeout(U.annTimer); U.annDone = null; U.ann = null; setLast(a.last); playNext(); draw(); };
    U.annTimer = setTimeout(() => U.annDone && U.annDone(), T_ANN);
  }
  // 次の人が振る・カードを使うときは、残りの発表を全部たたむ
  function flushQueue() {
    clearTimeout(U.annTimer);
    if (U.ann && U.annTimed) setLast(U.ann.last);
    for (const a of U.queue) setLast(a.last);
    U.queue = []; U.ann = null; U.annDone = null;
  }
  // 答えを待つ発表。inputs は下に出すボタン
  async function ask(a, inputs) {
    await flushPending();
    U.ann = a; U.annTimed = false; U.inputs = inputs; annSound(a);
    draw();
    const v = await waitPress();
    U.ann = null; U.inputs = null;
    draw();
    return v;
  }
  const nameInputs = (list) => list.map((i) => ({ arg: String(i), label: SAN(i), color: game.players[i].color, name: true }));

  // 守りのカードと、game.js の文を短くする
  function guardOf(msgs) {
    for (const m of msgs) { const r = /^(.+?)さんの(盾|ライムひと切れ|ロープ|黙秘権|跳ね返しの鏡)が発動/.exec(m); if (r) return { who: r[1], g: r[2] }; }
    return null;
  }
  function short(m) {
    let r;
    if ((r = /^(.+?)さんがショット1杯$/.exec(m))) return `${r[1]}さん 1杯`;
    if ((r = /^(.+?)さんがぐい$/.exec(m))) return `${r[1]}さん ぐい`;
    if ((r = /^(.+?)さんの盾が発動/.exec(m))) return `${r[1]}さん 0杯`;
    if ((r = /^(.+?)さんのライムひと切れが発動/.exec(m))) return `${r[1]}さん ぐい`;
    if ((r = /^(.+?)さんのロープが発動/.exec(m))) return `${r[1]}さん 戻らない`;
    if ((r = /^(.+?)さんの黙秘権が発動/.exec(m))) return `${r[1]}さん パス`;
    if ((r = /^(.+?)さんが(\d+)マス戻る/.exec(m))) return `${r[1]}さん ${r[2]}マス戻る`;
    if ((r = /^(.+?)さんは次の番を1回休み/.exec(m))) return `${r[1]}さん 次は休み`;
    return m;
  }
  const guardNote = (msgs) => msgs.map((m) => { const g = guardOf([m]); return g ? `${g.who}さんは${g.g}が自動で効いた` : null; }).filter(Boolean).join('。');
  // 1人が飲む発表。守りが効いたら見出しを守りにする
  function drinkAnn(head, msgs, l3) {
    const gd = guardOf(msgs);
    const main = msgs[msgs.length - 1] || '';
    const l1 = gd ? `${GUARD[gd.g][0]} ${GUARD[gd.g][1]}` : head;
    const l2 = short(main);
    return A({ l1, l2, l3: gd ? `${l3}。${gd.who}さんの${gd.g}が自動で効いた` : l3, last: `${l1.replace(/^\S+\s/, '')}：${l2}`, snd: gd ? 'guard' : 'drink' });
  }

  // ---------- サイコロと動き ----------
  async function showDice(vals, note) {
    U.dice = { vals, note, rolling: true }; draw(); Snd.play('dice');
    await sleep(520);
    U.dice.rolling = false; draw();
    await sleep(650);
    U.dice = null; draw();
  }
  async function animateMove(pi, delta) {
    const p = game.players[pi];
    const dir = Math.sign(delta);
    for (let i = 0; i < Math.abs(delta); i++) {
      const before = p.pos;
      G.moveBy(game, pi, dir);
      if (p.pos === before) break;
      Snd.play('step');
      U.hl = null;
      draw();
      await sleep(190);
      if (G.atGoal(game, pi)) return true;
    }
    return G.atGoal(game, pi);
  }
  // 前へ進む。分かれ道を越えるなら手前で止まって道を選ぶ。火口を越えるなら火口で止まる（game.js の forwardSteps）
  async function forward(pi, d, depth) {
    const f = G.forwardSteps(game, pi, d);
    if (await animateMove(pi, f.steps)) return 'goal';
    if (f.fork) { await forkFlow(pi); return forward(pi, f.rest, depth); }
    if (f.crater) { await craterFlow(pi); return null; }
    return resolveCell(pi, depth);
  }
  // 分かれ道（12/11「分かれ道は番の人が押して選ぶ」）：盤は2本の道を光らせ、下の2つのボタンで選ぶ
  // ボタンの字のための数：ショットのマスの数（ショットなしのときは、ぐいに換わったショットと元からのぐいを合わせて数える）
  function forkInfo(route) {
    const cells = G.forkCells(game, route).map((i) => game.board[i].kind);
    const shots = cells.filter((k) => k === 'ショット' || (!game.shotOn && k === 'ぐい')).length;
    return { len: cells.length, shots };
  }
  async function forkFlow(pi) {
    const far = forkInfo('far'), near = forkInfo('near');
    const sh = (k) => (k ? `${S('ショット')}${k}つ` : `${S('ショット')}無し`);
    U.fork = true; U.hl = null;
    const r = await ask(A({ l1: '分かれ道', l2: `${SAN(pi)}、どっちに進む？`, l3: '' }),
      [{ arg: 'far', fork: 'safe', label: '安全な遠回り', sub: `${far.len}マス・${sh(far.shots)}` }, { arg: 'near', fork: 'risk', label: '危険な近道', sub: `${near.len}マス・${sh(near.shots)}` }]);
    U.fork = false;
    G.chooseRoute(game, pi, r);
    setLast(`${SAN(pi)}：${r === 'far' ? '安全な遠回り' : '危険な近道'}を選んだ`);
  }

  // カードをもらう流れ（宝箱・梅の実・火口の6）：手に取って「カードを引く」→「決めた」→ 机に戻して「進む」
  async function drawFlow(pi, a) {
    await ask(a, [{ arg: 'draw', tall: true, label: '🎁 カードを引く' }]);
    const name = G.giveCard(game, pi, rng);
    Snd.play('draw');
    U.view = 'hand'; U.hand = { who: pi, mode: 'draw', drawn: name }; draw();
    await waitPress();
    U.view = 'back'; U.hand = null; draw();
    await waitPress();
    U.view = 'board'; flashChip(pi);
    const k = game.players[pi].hand.length;
    post(A({ l1: '🎁 カード', l2: `${SAN(pi)} +1枚`, l3: `${SAN(pi)}の手札は${k}枚。中身は${SAN(pi)}だけが知っている`, last: `${SAN(pi)}：カードを1枚`, cls: 'gotcard' }));
  }

  // 止まったマス
  async function resolveCell(pi, depth) {
    const at = G.cellOf(game, pi);
    if (at < 0) return null;
    U.hl = at;
    let dark = '';
    if (G.isHidden(game, at)) {
      G.reveal(game, at); draw(); Snd.play('dark');
      await sleep(1100);
      dark = '暗闇の中は「' + G.cellView(game, game.board[at]).title + '」だった。';
    }
    const cell = game.board[at];
    if (cell.kind === '火口') { await craterFlow(pi); return null; }
    const v = G.cellView(game, cell);
    const kind = (!game.shotOn && cell.kind === 'ショット') ? 'ぐい' : cell.kind;
    const head = `${v.icon} ${v.title}`;
    if (depth >= 1 && G.UGOKU.includes(cell.kind)) {
      post(A({ l1: head, l2: SAN(pi), l3: dark + '動いた先のマスなので、ここでは動かない', last: `${SAN(pi)}：${v.title}（動かない）` }));
      return null;
    }
    switch (kind) {
      case 'ぐい': post(drinkAnn('🍺 ぐい', G.drinkGui(game, pi), dark + v.text)); return null;
      case 'ショット': post(drinkAnn('🥃 ショット', G.drinkShot(game, pi), dark + '盾かライムひと切れを持っていれば、自動で効く')); return null;
      case '飲みゲーム': {
        const g = roll();
        await flushPending();
        await showDice([g], '種目を決めるサイコロ');
        const gname = G.GAMES[g - 1];
        const how = gname === '外来語禁止' ? '次に外来語を言った人がショット1杯。言った人を下で押す' : '負けた人を下で押す。その人がショット1杯';
        const ans = await ask(A({ l1: '🎮 飲みゲーム', l2: gname, l3: dark + how, snd: 'talk' }), nameInputs(game.players.map((x, i) => i)));
        post(drinkAnn('🎮 ' + gname, G.drinkShot(game, Number(ans)), `飲みゲーム（${gname}）`));
        return null;
      }
      case 'エピソード': case '恥ずかしい話': case '何でも質問': {
        const s = G.useSilence(game, pi);
        if (s) { post(A({ l1: '🤐 黙秘権でパス', l2: SAN(pi), l3: `${dark}${v.title}のマス。${SAN(pi)}の黙秘権が自動で効いた`, last: `${SAN(pi)}：黙秘権でパス`, snd: 'guard' })); return null; }
        const labels = kind === 'エピソード' ? ['ウケた', 'すべった（ぐい）'] : kind === '恥ずかしい話' ? ['話した', '話せない（ショット）'] : ['答えた', '答えられない（ショット）'];
        const ans = await ask(A({ l1: head, l2: SAN(pi), l3: dark + v.text, snd: 'talk' }), [{ arg: 'ok', label: S(labels[0]) }, { arg: 'ng', label: S(labels[1]), cls: 'b2' }]);
        if (ans === 'ng') post(kind === 'エピソード' ? drinkAnn(head, G.drinkGui(game, pi), `${v.title}：すべった`) : drinkAnn(head, G.drinkShot(game, pi), `${v.title}：${labels[1].replace(/（.*/, '')}`));
        else setLast(`${SAN(pi)}：${v.title}（${labels[0]}）`);
        return null;
      }
      case 'サイコロ': {
        await ask(A({ l1: '🎲 サイコロ', l2: `${SAN(pi)} もう1回`, l3: dark + v.text }), [{ arg: 'go', label: '🎲 もう1回振る' }]);
        const r = roll();
        await showDice([r], 'サイコロの目で変わる');
        if (r <= 2) { post(drinkAnn(`🎲 ${r}の目`, G.drinkShot(game, pi), 'サイコロの1・2：ショット1杯')); return null; }
        if (r <= 4) { post(drinkAnn(`🎲 ${r}の目`, G.drinkGui(game, pi), 'サイコロの3・4：ぐい')); return null; }
        await showAnn(A({ l1: `🎲 ${r}の目`, l2: `${SAN(pi)} 3マス進む`, l3: 'サイコロの5・6：3マス進む', last: `${SAN(pi)}：3マス進む`, snd: 'good' }));
        return forward(pi, 3, depth + 1);
      }
      case '指名': {
        const os = G.other(game, pi);
        if (os.length === 1) { post(drinkAnn('👉 指名', G.drinkShot(game, os[0]), '指名のマス：相手がショット1杯')); return null; }
        const ans = await ask(A({ l1: '👉 指名', l2: `${SAN(pi)}が指名`, l3: dark + '指名された人がショット1杯。下で名前を押す' }), nameInputs(os));
        post(drinkAnn('👉 指名', G.drinkShot(game, Number(ans)), `${SAN(pi)}が指名した`));
        return null;
      }
      case '進む': {
        await showAnn(A({ l1: head, l2: `${SAN(pi)} ${cell.step}マス進む`, l3: dark + v.text, last: `${SAN(pi)}：${cell.step}マス進む`, snd: 'good' }));
        return forward(pi, cell.step, depth + 1);
      }
      case '戻る': {
        if (G.take(game, pi, 'ロープ')) { post(A({ l1: '🪢 ロープで防いだ', l2: `${SAN(pi)} 戻らない`, l3: `${dark}落とし穴。${SAN(pi)}のロープが自動で効いた`, last: `${SAN(pi)}：ロープで戻らない`, snd: 'guard' })); return null; }
        await showAnn(A({ l1: head, l2: `${SAN(pi)} ${cell.step}マス戻る`, l3: dark + v.text, last: `${SAN(pi)}：${cell.step}マス戻る`, snd: 'bad' }));
        await animateMove(pi, -cell.step);
        return resolveCell(pi, depth + 1);
      }
      case '宝箱':
        await drawFlow(pi, A({ l1: '🎁 宝箱', l2: `${SAN(pi)} 1枚`, l3: `${dark}${SAN(pi)}が携帯を手に取って、下のボタンを押す。引いたカードは${SAN(pi)}だけが見る`, snd: 'good' }));
        return null;
      default:
        post(A({ l1: head, l2: SAN(pi), l3: dark + v.text, last: `${SAN(pi)}：${v.title}` }));
        return null;
    }
  }

  // テキーラ火山の火口（12/10 夜「火口の場所と6つの目は見本のとおり」）
  const CRATER_RULE = '越えずに必ず止まる。もう1回振って、目で決まる：1 ショット／2 じゃんけんで負けた人が1杯／3 全員ぐい／4 全員2マス戻る／5 カードを1枚なくす／6 カードを1枚もらう';
  const craterRule = () => CRATER_RULE;
  async function craterFlow(pi) {
    U.hl = G.cellOf(game, pi);
    await ask(A({ l1: '🌋 火口', l2: `${SAN(pi)} 振る`, l3: craterRule(), snd: 'crater' }), [{ arg: 'go', label: '🎲 火口のサイコロを振る' }]);
    const d = roll();
    await showDice([d], '火口のサイコロ');
    const r = G.craterRoll(game, pi, d, rng);
    if (d === 1) post(drinkAnn('🥃 1の目', r.msgs, '火口の1：ショット1杯'));
    else if (d === 2) {
      // 12/11 に指名をやめ、全員でじゃんけんにした（私の判断・2人でもできる）
      const t = Number(await ask(A({ l1: '🎮 2の目', l2: '全員でじゃんけん', l3: '負けた人を下で押す。その人がショット1杯', snd: 'talk' }), nameInputs(game.players.map((x, i) => i))));
      post(drinkAnn('🎮 2の目', G.drinkShot(game, t), `火口の2：じゃんけんで${SAN(t)}が負けた`));
    } else if (d === 3) {
      const gn = guardNote(r.msgs);
      post(A({ l1: '🍺 3の目', l2: '全員 ぐい', l3: '火口の3：全員ぐい' + (gn ? `。${gn}` : ''), last: '火口：全員ぐい', snd: 'drink' }));
    } else if (d === 4) {
      const ropes = r.msgs.filter((m) => m.includes('ロープ')).map((m) => short(m)).join('・');
      post(A({ l1: '⏪ 4の目', l2: '全員 2マス戻る', l3: '地鳴り。' + (ropes ? `${ropes}（ロープが自動で効いた）` : 'ロープを持っている人は自動で戻らない'), last: '火口：地鳴りで全員2マス戻る', snd: 'bad' }));
      U.hl = null; draw();
    } else if (d === 5) {
      if (r.msgs[0] && r.msgs[0].includes('溶岩')) { flashChip(pi); post(A({ l1: '🔥 5の目', l2: `${SAN(pi)} −1枚`, l3: `溶岩。${SAN(pi)}のカードが1枚落ちた`, last: `火口：${SAN(pi)}のカードが1枚落ちた`, snd: 'bad' })); }
      else post(drinkAnn('🔥 5の目', r.msgs, '溶岩。カードが無いのでショット1杯'));
    } else {
      await drawFlow(pi, A({ l1: '🎁 6の目', l2: `${SAN(pi)} 1枚`, l3: `火山の贈り物。${SAN(pi)}が携帯を手に取って、下のボタンを押す`, snd: 'good' }));
    }
  }

  // ---------- 番の進み ----------
  async function onRoll() {
    if (busy || !game || game.phase !== 'turn' || U.view !== 'board') return;
    flushQueue();
    busy = true;
    const pi = game.cur;
    const p = game.players[pi];
    p.stat.turns++;
    U.hl = null; U.whole = false; draw();
    let d;
    if (game.armed.twin) {
      const a = roll(), b = roll();
      await showDice([a, b], `${SAN(pi)}（双子のサイコロ）`);
      d = Number(await ask(A({ l1: '🎲 双子のサイコロ', l2: `${a} か ${b}`, l3: '好きな方の目で進む' }), [{ arg: String(a), label: `${a} で進む` }, { arg: String(b), label: `${b} で進む`, cls: 'b1' }]));
    } else {
      d = roll();
      await showDice([d], SAN(pi));
      if (game.armed.reroll) {
        const a = await ask(A({ l1: `🔁 ${d}が出た`, l2: '振り直す？', l3: '振り直しのカードを使っている。1回だけ振り直せる' }), [{ arg: 'keep', label: `${d} で進む` }, { arg: 'again', label: '🔁 振り直す', cls: 'b2' }]);
        if (a === 'again') { d = roll(); await showDice([d], `${SAN(pi)}（振り直し）`); }
      }
    }
    game.armed = { reroll: false, twin: false };
    if ((await forward(pi, d, 0)) === 'goal') return endGame(pi);
    await endTurn(pi);
  }

  async function endTurn(pi) {
    // 梅の実（止まったマスに実があれば拾う）→ 噴火（先頭が半分を越えたら）の順。試合の計算 simGame と同じ
    if (G.pickPlum(game, pi)) {
      draw();
      await drawFlow(pi, A({ l1: '🟡 梅の実', l2: `${SAN(pi)} 1枚`, l3: `梅の実を拾った。${SAN(pi)}が携帯を手に取って、下のボタンでカードを1枚引く`, snd: 'plumpick' }));
    }
    const em = G.checkEruption(game);
    if (em.length) {
      const gn = guardNote(em);
      post(A({ l1: '🌋 噴火！', l2: game.shotOn ? '全員 1杯' : '全員 ぐい', l3: '先頭が盤の半分を越えた（噴火は1回だけ）' + (gn ? `。${gn}` : ''), last: '噴火：全員ショット1杯', snd: 'erupt' }));
    }
    const msgs = G.advanceTurn(game, rng);
    for (const m of msgs) {
      if (m.includes('梅の実') && game.gim && game.gim.lastDrop >= 0) { U.drop = game.gim.lastDrop; Snd.play('plumdrop'); setTimeout(() => { U.drop = null; }, 1200); post({ quiet: true, last: m }); }
      else if (m.includes('休み')) post(A({ l1: '😴 1回休み', l2: m.replace(/は眠っているので1回休み/, ''), l3: '眠りのカードで、この番は休み', last: m, snd: 'bad' }));
      else post({ quiet: true, last: m });
    }
    U.hl = null;
    startQueue();
    busy = false; saveGame(); draw();
  }

  // カードを使う（3-2）：手に取って「カードを使う」→ すぐ手札 → カード（攻めは相手も）→「決めた」→ 机に戻して「進む」→ 発表
  async function onCard() {
    if (busy || !game || game.phase !== 'turn' || U.view !== 'board') return;
    const pi = game.cur;
    const p = game.players[pi];
    if (game.usedCard || !p.hand.length) return;
    flushQueue();
    busy = true;
    U.view = 'hand'; U.hand = { who: pi, mode: 'use', sel: null, tgt: null }; draw();
    for (;;) {
      const v = await waitPress();
      if (v === 'back') { U.view = 'board'; U.hand = null; busy = false; draw(); return; }
      if (v.startsWith('c:')) { const os = G.other(game, pi); U.hand.sel = Number(v.slice(2)); U.hand.tgt = os.length === 1 ? os[0] : null; draw(); continue; } // 2人なら相手に決まる
      if (v.startsWith('t:')) { U.hand.tgt = Number(v.slice(2)); draw(); continue; }
      if (v === 'ok') break;
    }
    const card = p.hand[U.hand.sel];
    const tgt = G.CARDS[card].target ? U.hand.tgt : null;
    U.view = 'back'; U.hand = null; draw();
    await waitPress();
    U.view = 'board';
    const r = G.useCard(game, pi, card, tgt);
    flashChip(pi);
    const head = `${CARD_SHORT[card] || card}`;
    if (r.follow && r.follow.kind === '尋問') {
      const w = r.follow.who;
      const mirror = w === pi ? `${SAN(tgt)}の跳ね返しの鏡で、${SAN(pi)}に返ってきた。` : '';
      const a = await ask(A({ l1: mirror ? '🪞 鏡で返した' : '🔦 尋問', l2: `${SAN(w)}に質問`, l3: `${SAN(pi)}が「尋問」を使った。${mirror}ほかの人が何でも1つ質問。答えなければショット1杯`, snd: mirror ? 'guard' : 'use' }), [{ arg: 'ok', label: '答えた' }, { arg: 'ng', label: S('答えなかった（ショット）'), cls: 'b2' }]);
      if (a === 'ng') post(drinkAnn('🔦 尋問', G.drinkShot(game, w), `${SAN(pi)}の尋問に答えなかった`));
      else setLast(`${SAN(pi)}→${SAN(w)}：尋問に答えた`);
    } else {
      const rest = r.msgs.slice(1);
      const gd = guardOf(rest);
      const main = rest[rest.length - 1] || '';
      const l1 = gd ? `${GUARD[gd.g][0]} ${GUARD[gd.g][1]}` : head;
      let l2 = short(main);
      if (card === '振り直し' || card === '双子のサイコロ') l2 = `${SAN(pi)} このあと振る`;
      if (card === '入れ替えの魔法' && !gd) l2 = `${SAN(pi)}と${SAN(tgt)}`;
      const l3 = `${SAN(pi)}が「${card}」を使った` + (gd ? `。${gd.who}さんの${gd.g}が自動で効いた` : '') + (card === '振り直し' || card === '双子のサイコロ' ? `。${main}` : '');
      post(A({ l1, l2, l3, last: `${SAN(pi)}：${CARD_SHORT[card] || card}を使った`, snd: gd ? 'guard' : 'use' }));
    }
    startQueue();
    busy = false; saveGame(); draw();
  }

  async function endGame(pi) {
    const msgs = G.finish(game, pi);
    saveGame();
    U.ending = true;
    await ask(A({ l1: '🏁 ゴール！', l2: `${SAN(pi)}の勝ち`, l3: msgs.slice(1).join('　'), snd: 'goal' }), [{ arg: 'ok', label: '結果を見る' }]);
    U.ending = false;
    busy = false;
    releaseAwake();
    render();
  }

  // ---------- 盤の画面（12/11 段6：紙の盤に寄せた見本を写した） ----------
  // 盤は 390×520 の決まった座標で描き、見せ方（番の人に寄る・全体・分かれ道）は viewBox だけで変える（6-2「盤は番の人に寄り、上の帯で進み具合」）
  // 道：スタート → 本線の前（main1）→ 分かれ道 → 危険な近道（near）／安全な遠回り（far）→ 合流 → 本線の後（main2）→ ゴール
  const WW = 390, WH = 520;
  const PS = [30, 498], PF = [62, 316], PM = [356, 262], PG = [62, 40];
  const PLAZA_S = [PS[0] + 6, PS[1] - 4], PLAZA_G = [PG[0] - 8, PG[1] - 2];
  const ROADS = {
    main1: [PS, [92, 490], [162, 498], [232, 484], [300, 494], [350, 470], [370, 440], [346, 410], [282, 404], [212, 414], [142, 400], [80, 410], [44, 388], [36, 352], PF],
    near: [PF, [140, 302], [215, 289], [290, 275], PM],
    far: [PF, [90, 346], [142, 358], [194, 340], [248, 360], [302, 348], [350, 328], [366, 296], PM],
    main2: [PM, [368, 226], [318, 206], [250, 214], [180, 204], [112, 214], [58, 198], [40, 164], [64, 134], [122, 126], [190, 120], [258, 128], [318, 116], [364, 96], [350, 60], [280, 54], [206, 62], [136, 52], PG],
  };
  const ROAD_ORDER = ['main1', 'far', 'near', 'main2'];
  function catmull(P, n) {
    const out = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((d) => 0.5 * ((2 * p1[d]) + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
      }
    }
    out.push(P[P.length - 1].slice());
    return out;
  }
  function measure(pts) {
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return acc;
  }
  function pointAt(pts, acc, s) {
    let i = 1;
    while (i < acc.length - 1 && acc[i] < s) i++;
    const a = acc[i - 1], b = acc[i], t = b > a ? (s - a) / (b - a) : 0;
    return { x: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, y: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, ang: Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) * 180 / Math.PI };
  }
  // マスの数で道に等しい間で置く。マスの大きさは、いちばん詰まった道の間に合わせる（見本は間56・マス40）
  const geoCache = {};
  function boardGeo(L) {
    const key = [L.a, L.nn, L.nf, L.d].join(',');
    if (geoCache[key]) return geoCache[key];
    const spec = { main1: [L.a, 30, 24], near: [L.nn, 26, 26], far: [L.nf, 26, 26], main2: [L.d, 24, 34] };
    const R = {};
    let sp = Infinity;
    for (const nm of ['main1', 'near', 'far', 'main2']) {
      const [n, padA, padB] = spec[nm];
      const pts = catmull(ROADS[nm], 14), acc = measure(pts), usable = acc[acc.length - 1] - padA - padB;
      const cells = [];
      for (let i = 0; i < n; i++) cells.push(pointAt(pts, acc, padA + usable * (i + 0.5) / n));
      R[nm] = { pts, cells };
      if (n > 0) sp = Math.min(sp, usable / n);
    }
    const z = Math.max(22, Math.min(40, sp * 0.72));
    const where = []; // 盤の番号 → マスの真ん中（game.board の並びと同じ：本線の前・近道・遠回り・本線の後）
    for (const nm of ['main1', 'near', 'far', 'main2']) R[nm].cells.forEach((c, i) => where.push({ road: nm, idx: i, c }));
    return (geoCache[key] = { R, z, where });
  }
  // マスの色・字（2行は |）・寄ったときの小さい字・字の色（紙の盤に寄せた）
  const TILE = {
    'ショット': ['#e8333a', 'ショット', '1杯'], 'ぐい': ['#f2902a', 'ぐい', '好きなだけ', '#3a2400'], '宝箱': ['#f4c231', '宝箱', 'カード1枚', '#3a2400'],
    '飲みゲーム': ['#16968a', '飲み|ゲーム', '負けたら1杯'], 'エピソード': ['#8a4fd0', 'エピ|ソード', '滑ったらぐい'], '恥ずかしい話': ['#d6418f', '恥ずか|しい話', '無理なら1杯'],
    '何でも質問': ['#6a4fd6', '何でも|質問', '無理なら1杯'], 'サイコロ': ['#2d6fd0', 'サイ|コロ', '目で決まる'], '指名': ['#244fa8', '指名', '1人に1杯'],
    '進む': ['#3a9e45', '{n}マス|進む', ''], '戻る': ['#5f7480', '{n}マス|戻る', ''], '何もない': ['#6b6b7a', 'ひと|休み', ''], '火口': ['#8a1c0a', '火口', '必ず止まる'], '暗闇': ['#17141f', '？', ''],
  };
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = (v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
    return '#' + [f(r), f(g), f(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  const f1 = (v) => v.toFixed(1);
  function tile(i, c, kind, step, z, zoom, ring) {
    const t = TILE[kind] || TILE['何もない'];
    const col = t[0], ink = t[3] || '#fff';
    const label = t[1].replace('{n}', step);
    const sub = game.shotOn ? t[2] : t[2].replace('1杯', 'ぐい');
    let ang = ((c.ang + 540) % 180) - 90;
    if (ang > 90) ang -= 180;
    ang = Math.max(-16, Math.min(16, ang * 0.35)) + (((i * 37) % 9) - 4); // 紙の盤のように少し傾ける
    const k = z / 40, h = z / 2, lines = label.split('|');
    const big = zoom >= 1.5 && sub;
    const fs = (lines.length > 1 ? 10.2 : (label.length >= 4 ? 10 : 12.5)) * k;
    const y0 = big ? -3.5 * k : 0;
    const txt = lines.map((s, j) => `<text y="${f1(y0 + (j - (lines.length - 1) / 2) * (fs + k) + fs * 0.36)}" font-size="${f1(kind === '暗闇' ? 22 * k : fs)}">${esc(s)}</text>`).join('');
    const sfs = Math.min(6 * k, (z - 5) / Math.max(1, sub.length));
    return `<g class="tile" transform="translate(${f1(c.x)},${f1(c.y)}) rotate(${f1(ang)})">` + // tile は試験がマスを数える印
      (kind === '火口' ? `<circle r="${f1(z * 0.78)}" fill="#ff6d00" opacity=".5"/>` : '') +
      `<rect x="${f1(-h + 1.5 * k)}" y="${f1(-h + 4.5 * k)}" width="${f1(z)}" height="${f1(z)}" rx="${f1(8 * k)}" fill="#0005"/>` +
      `<rect x="${f1(-h)}" y="${f1(-h + 3 * k)}" width="${f1(z)}" height="${f1(z)}" rx="${f1(8 * k)}" fill="${shade(col, -0.35)}"/>` +
      `<rect x="${f1(-h)}" y="${f1(-h)}" width="${f1(z)}" height="${f1(z)}" rx="${f1(8 * k)}" fill="${col}" stroke="#fff" stroke-width="${f1(2.4 * k)}"/>` +
      `<rect x="${f1(-h + 3 * k)}" y="${f1(-h + 3 * k)}" width="${f1(z - 6 * k)}" height="${f1(z * 0.36)}" rx="${f1(5 * k)}" fill="#fff" opacity=".14"/>` +
      (ring ? `<rect class="ring" x="${f1(-h - 5 * k)}" y="${f1(-h - 5 * k)}" width="${f1(z + 10 * k)}" height="${f1(z + 10 * k)}" rx="${f1(12 * k)}" fill="none" stroke="#ffd43b" stroke-width="${f1(3.5 * k)}"/>` : '') +
      `<g text-anchor="middle" font-weight="900" fill="${ink}" letter-spacing="-.3">${txt}</g>` +
      (big ? `<text y="${f1(h - 5 * k)}" text-anchor="middle" font-size="${f1(sfs)}" font-weight="700" fill="${ink}" opacity=".92">${esc(sub)}</text>` : '') +
      '</g>';
  }
  const roadPath = (pts) => 'M' + pts.map((p) => f1(p[0]) + ' ' + f1(p[1])).join(' L');
  function chevrons(cells) {
    let g = '';
    for (let i = 0; i < cells.length - 1; i++) {
      const a = cells[i], b = cells[i + 1];
      g += `<path d="M-3 -4 L2 0 L-3 4" transform="translate(${f1((a.x + b.x) / 2)},${f1((a.y + b.y) / 2)}) rotate(${f1(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI)})" fill="none" stroke="#9a7442" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    return g;
  }
  function plaza(p, t, r) {
    return `<g transform="translate(${p[0]},${p[1]})"><circle r="${r + 3}" fill="#0004" cy="3"/><circle r="${r}" fill="#1f7a52" stroke="#fff" stroke-width="2.6"/><text y="${t.length > 3 ? 3 : 4}" text-anchor="middle" font-size="${t.length > 3 ? 8.6 : 10.5}" font-weight="900" fill="#fff">${t}</text></g>`;
  }
  function tag(x, y, t, col, sc) {
    const w = t.length * 8.4 + 12;
    return `<g transform="translate(${f1(x)},${f1(y)}) scale(${f1(sc || 1)})"><rect x="${-w / 2}" y="-8.5" width="${w}" height="17" rx="8.5" fill="${col}" stroke="#fff" stroke-width="1.8"/><text y="3.4" font-size="9" fill="#fff">${t}</text></g>`;
  }
  // コマ（6-5「コマは頭から立つマスへ尾を伸ばす」）：頭（色の丸に名前の1字）から、立っているマスへ尾を伸ばす。tx,ty＝尾の先、hx,hy＝頭の真ん中
  function pin(tx, ty, hx, hy, pl, big, k) {
    const r = (big ? 12.5 : 9.5) * k;
    const dx = hx - tx, dy = hy - ty, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, w = r * 0.58;
    return '<g>' +
      `<ellipse cx="${f1(tx)}" cy="${f1(ty + 2)}" rx="${f1(r * 0.8)}" ry="${f1(r * 0.3)}" fill="#000" opacity=".45"/>` +
      `<path d="M${f1(tx)} ${f1(ty)} L${f1(hx + nx * w)} ${f1(hy + ny * w)} L${f1(hx - nx * w)} ${f1(hy - ny * w)} Z" fill="${shade(pl.color, -0.3)}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>` +
      (big ? `<circle cx="${f1(hx)}" cy="${f1(hy)}" r="${f1(r + 4.5 * k)}" fill="#ffd43b" opacity=".95"/>` : '') +
      `<circle cx="${f1(hx)}" cy="${f1(hy)}" r="${f1(r)}" fill="${pl.color}" stroke="#fff" stroke-width="2.4"/>` +
      `<text x="${f1(hx)}" y="${f1(hy + r * 0.4)}" text-anchor="middle" font-size="${f1(r * 1.12)}" font-weight="900" fill="#fff" style="paint-order:stroke;stroke:#0007;stroke-width:2px">${esc(Array.from(pl.name)[0] || '?')}</text>` +
      '</g>';
  }
  // 盤の番号のマス（スタートは -1、ゴールは -2）の真ん中
  function spotOf(geo, i) {
    if (i === -1) return { x: PLAZA_S[0], y: PLAZA_S[1], ang: 0, plaza: true };
    if (i === -2) return { x: PLAZA_G[0], y: PLAZA_G[1], ang: 0, plaza: true };
    return geo.where[i].c;
  }
  const playerSpot = (pi) => (G.atGoal(game, pi) ? -2 : G.cellOf(game, pi));
  // 見せ方：全体（U.whole）・分かれ道（U.fork）・番の人に寄る（ふだん）
  const ZOOM = 1.85;
  // 全体を見る形で収める範囲（下の段のマスの傾きと影が縁を越えるので、下と左右を少し足す）
  const WHOLE_BOX = [-12, 0, WW + 12, WH + 16];
  // 寄る形で見せてよい範囲（スタート・ゴール・端の段に寄ったとき、コマの頭が枠の外や上の欄の下に出ないように。絵は縁の外 40 まで敷く）
  const VIEW_BOX = [-24, -30, WW + 24, WH + 24];
  // 見本（12/11「この方向で進める」）はマス40を1.85倍で見せた。マスが小さい盤（2人の盤は28〜37）は、
  // 画面の上のマスが見本と同じ大きさに見えるまで強く寄る（✎ 私の判断・上限2.7倍）
  const zoomFor = (z) => Math.min(2.7, ZOOM * 40 / z);
  function viewBox(geo, W, H) {
    let zoom = zoomFor(geo.z), fx, fy;
    if (U.whole) {
      const [x0, y0, x1, y1] = WHOLE_BOX;
      const k = Math.min(W / (x1 - x0), H / (y1 - y0)), vw = W / k, vh = H / k;
      return { zoom: k, vb: [(x0 + x1 - vw) / 2, (y0 + y1 - vh) / 2, vw, vh] };
    }
    if (U.fork) zoom = 1.2;
    const vw = W / zoom, vh = H / zoom;
    if (U.fork) { fx = 6 + vw / 2; fy = 196 + vh / 2; } // 分かれ道の画面（見本の #fork と同じ寄り方）
    else {
      const c = spotOf(geo, U.hl != null ? U.hl : playerSpot(game.cur));
      fx = c.x; fy = c.y - 10;
    }
    const [x0, y0, x1, y1] = VIEW_BOX;
    const cx = vw >= x1 - x0 ? (x0 + x1) / 2 : Math.max(x0 + vw / 2, Math.min(x1 - vw / 2, fx));
    const cy = vh >= y1 - y0 ? (y0 + y1) / 2 : Math.max(y0 + vh / 2, Math.min(y1 - vh / 2, fy));
    return { zoom, vb: [cx - vw / 2, cy - vh / 2, vw, vh] };
  }
  function boardSvg(W, H) {
    const geo = boardGeo(game.lay);
    const { R, z, where } = geo;
    const k = z / 40;
    const { zoom, vb } = viewBox(geo, W, H);
    const look = STAGE_LOOK[game.stageKey] || STAGE_LOOK['ふつう'];
    let g = '';
    if (look.img) g += `<image href="${look.img}" x="-40" y="-40" width="${WW + 80}" height="${WH + 80}" preserveAspectRatio="xMidYMid slice"/><rect x="-40" y="-40" width="${WW + 80}" height="${WH + 80}" fill="#1a0e05" opacity=".18"/>`;
    // 道（縁・光・本体・向きの「＞」）
    ROAD_ORDER.forEach((nm) => { g += `<path d="${roadPath(R[nm].pts)}" fill="none" stroke="#5c3d1c" stroke-width="31" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>`; });
    if (U.fork) ['near', 'far'].forEach((nm) => { g += `<path d="${roadPath(R[nm].pts)}" fill="none" stroke="#ffd43b" stroke-width="40" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`; });
    ROAD_ORDER.forEach((nm) => { g += `<path d="${roadPath(R[nm].pts)}" fill="none" stroke="${U.fork && nm !== 'main1' && nm !== 'main2' ? '#fff4d2' : '#efd8a6'}" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/>`; });
    ROAD_ORDER.forEach((nm) => { g += chevrons(R[nm].cells); });
    g += '<g font-weight="900" text-anchor="middle">' +
      `<circle cx="${PF[0]}" cy="${PF[1]}" r="13" fill="#fff" stroke="#5c3d1c" stroke-width="2"/><text x="${PF[0]}" y="${PF[1] + 2.6}" font-size="6.4" fill="#5c3d1c">分かれ道</text>` +
      `<circle cx="${PM[0]}" cy="${PM[1]}" r="11" fill="#fff" stroke="#5c3d1c" stroke-width="2"/><text x="${PM[0]}" y="${PM[1] + 2.6}" font-size="7" fill="#5c3d1c">合流</text></g>`;
    g += plaza(PLAZA_S, 'スタート', 22) + plaza(PLAZA_G, 'ゴール', 26);
    // マス（番の人の立つマスか、いま止まったマスに黄色の枠）
    const ringAt = U.hl != null ? U.hl : G.cellOf(game, game.cur);
    game.board.forEach((cell, i) => {
      const hidden = G.isHidden(game, i);
      const kind = hidden ? '暗闇' : (!game.shotOn && cell.kind === 'ショット') ? 'ぐい' : cell.kind;
      g += tile(i, where[i].c, kind, cell.step, z, zoom, ringAt === i);
    });
    // 梅の実（マスの右下）
    const plums = game.gim && game.gim.kind === '梅の実' ? game.gim.plums : [];
    plums.forEach((i) => {
      const c = where[i].c, s = z * 0.85;
      g += `<g transform="translate(${f1(c.x + z * 0.42)},${f1(c.y + z * 0.36)})"><g class="${U.drop === i ? 'drop' : ''}"><circle r="${f1(s * 0.26)}" fill="#c9d94a" stroke="#5d6b12" stroke-width="1.6"/><path d="M0 ${f1(-s * 0.24)} q${f1(s * 0.14)} ${f1(-s * 0.18)} ${f1(s * 0.28)} ${f1(-s * 0.09)} q${f1(-s * 0.12)} ${f1(s * 0.12)} ${f1(-s * 0.28)} ${f1(s * 0.09)}z" fill="#3f8a2a"/></g></g>`;
    });
    // 分かれ道の札（各道の最初のマスに旗のように付ける。近道は上・遠回りは下）。寄る形では札を小さくして、となりの道のマスを隠さない
    const nb = R.near.cells[0], fb = R.far.cells[0];
    const tsc = Math.min(1, 1.25 / zoom);
    if (nb && fb) g += '<g font-weight="900" text-anchor="middle">' + tag(nb.x + 4, nb.y - 25 * tsc - 2, '危険な近道', '#d92b2b', tsc) + tag(fb.x + 4, fb.y + 27 * tsc + 2, '安全な遠回り', '#23843a', tsc) + '</g>';
    // コマ（同じマスの人は頭をずらす。番の人は最後に描いて上に出す）
    const pk = Math.max(0.8, k);
    const spots = game.players.map((pl, pi) => playerSpot(pi));
    const groups = {};
    spots.forEach((s, pi) => { (groups[s] = groups[s] || []).push(pi); });
    const order = game.players.map((p, i) => i).sort((a, b) => (a === game.cur) - (b === game.cur));
    order.forEach((pi) => {
      const grp = groups[spots[pi]], j = grp.indexOf(pi);
      const c = spotOf(geo, spots[pi]);
      const big = pi === game.cur, sp = j - (grp.length - 1) / 2;
      const vert = !c.plaza && Math.abs(Math.sin(c.ang * Math.PI / 180)) > 0.6; // 道が縦のところは頭を盤の内側へ逃がす
      const side = c.x < WW / 2 ? 1 : -1;
      const tx = c.x + (vert ? side * 9 * k : sp * 5), ty = c.y - (vert ? 4 * k : (c.plaza ? 8 : 11 * k));
      const hx = vert ? tx + side * (big ? 26 : 22) * pk + sp * 16 * pk : tx + sp * 17 * pk;
      const hy = vert ? ty - 16 * pk : ty - (big ? 27 : 22) * pk;
      g += big ? `<g class="curpin">${pin(tx, ty, hx, hy, game.players[pi], big, pk)}</g>` : pin(tx, ty, hx, hy, game.players[pi], big, pk); // curpin は撮る試験が見る
    });
    return `<svg viewBox="${vb.map(f1).join(' ')}" width="${W}" height="${H}">${g}</svg>`;
  }

  // ---------- 上の帯・小さい絵（絵文字の代わりに描いた絵） ----------
  const ICON = {
    card: (s) => `<svg width="${Math.round(s * 0.8)}" height="${s}" viewBox="0 0 13 16" class="ic"><rect x=".8" y=".8" width="11.4" height="14.4" rx="2.2" fill="#fff" stroke="#0006"/><rect x="3" y="3" width="7" height="10" rx="1.2" fill="#e8333a"/></svg>`,
    die: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" class="ic"><rect x="2" y="2" width="20" height="20" rx="5" fill="#fff" stroke="#3a2400" stroke-width="1.6"/><circle cx="8" cy="8" r="2" fill="#3a2400"/><circle cx="16" cy="16" r="2" fill="#3a2400"/><circle cx="12" cy="12" r="2" fill="#e8333a"/></svg>`,
    dark: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 18 18" class="ic"><circle cx="9" cy="9" r="7.5" fill="#17141f" stroke="#fff" stroke-width="1.4"/><text x="9" y="13" text-anchor="middle" font-size="11" font-weight="900" fill="#fff">?</text></svg>`,
    plum: (s) => `<svg width="${s}" height="${s}" viewBox="-10 -10 20 20" class="ic"><circle r="8" fill="#c9d94a" stroke="#5d6b12" stroke-width="1.5"/><path d="M0 -8 q4 -5 8 -2 q-3 3 -8 2z" fill="#3f8a2a"/></svg>`,
    volcano: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 20 20" class="ic"><path d="M2 18 L8 6 H12 L18 18 Z" fill="#6b3a22" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/><path d="M8 6 L10 9 L12 6 Z" fill="#ff6d00"/><circle cx="7" cy="3" r="1.6" fill="#ff9a3c"/><circle cx="12.5" cy="2.4" r="1.2" fill="#ff9a3c"/></svg>`,
    barrel: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 20 20" class="ic"><ellipse cx="10" cy="10" rx="7.5" ry="8.5" fill="#8a5a2b" stroke="#fff" stroke-width="1.2"/><path d="M3 6.5 H17 M3 13.5 H17" stroke="#3a2400" stroke-width="1.6"/><rect x="8" y="1.5" width="4" height="17" fill="#a8743c" opacity=".6"/></svg>`,
    mug: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" class="ic"><path d="M17 9 h2.5 a2.5 2.5 0 0 1 2.5 2.5 v2 a2.5 2.5 0 0 1 -2.5 2.5 H17" fill="none" stroke="#fff" stroke-width="2"/><rect x="4" y="6" width="13" height="16" rx="2" fill="#f4c231" stroke="#fff" stroke-width="1.6"/><path d="M3.5 7 q2 -4.5 7 -3.5 q4 -1.5 7 2 v2.5 h-14z" fill="#fff"/><path d="M8 10 v9 M12.5 10 v9" stroke="#fff" stroke-width="1.2" opacity=".55"/></svg>`,
    trophy: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" class="ic"><path d="M6 3 h12 v5 a6 6 0 0 1 -12 0z" fill="#f4c231" stroke="#fff" stroke-width="1.4"/><path d="M6 5 H3 v2 a3.5 3.5 0 0 0 3.5 3.5 M18 5 h3 v2 a3.5 3.5 0 0 1 -3.5 3.5" fill="none" stroke="#f4c231" stroke-width="1.8"/><rect x="10.5" y="13.5" width="3" height="4" fill="#d9a514"/><rect x="7" y="17.5" width="10" height="4" rx="1" fill="#8a5a2b" stroke="#fff" stroke-width="1.2"/></svg>`,
    sleep: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 18 18" class="ic"><circle cx="9" cy="9" r="8" fill="#5f7480" stroke="#fff" stroke-width="1.2"/><text x="9" y="12.6" text-anchor="middle" font-size="10" font-weight="900" fill="#fff">休</text></svg>`,
  };
  // 進み具合の帯（6-2）：スタートからゴールまで（近道で数える）の線に、みんなの頭と仕掛けの印を置く
  function progHtml() {
    const L = game.lay, nt = G.routeLen(L, 'near');
    const Wp = Math.max(120, document.documentElement.clientWidth - 28 - 104 - 8), x0 = 24, x1 = Wp - 22;
    const X = (pr) => x0 + (x1 - x0) * Math.max(0, Math.min(nt + 1, pr + 1)) / (nt + 1);
    let marks = '';
    const m = game.gim;
    if (m && m.kind === '暗闇') {
      const cells = game.board.map((c, i) => i).filter((i) => { const k = G.mainIdx(L, i); return k >= m.from && k < m.to; }).map((i) => G.cellProgress(L, i));
      if (cells.length) marks += `<line x1="${f1(X(Math.min(...cells)) - 3)}" y1="17" x2="${f1(X(Math.max(...cells)) + 3)}" y2="17" stroke="#17141f" stroke-width="9" stroke-linecap="round"/>`;
    }
    if (m && m.kind === '火山') {
      const cx = X(G.cellProgress(L, m.crater));
      marks += `<path d="M${f1(cx - 6)} 13 L${f1(cx)} 3 L${f1(cx + 6)} 13 Z" fill="#8a1c0a" stroke="#fff" stroke-width="1.2"/>`;
      if (m.erupted < m.eruptAt.length) { const ex = X(nt * m.eruptAt[m.erupted]); marks += `<line x1="${f1(ex)}" y1="4" x2="${f1(ex)}" y2="30" stroke="#ff6d00" stroke-width="3" stroke-dasharray="3 2"/>`; }
    }
    if (m && m.kind === '梅の実') m.plums.forEach((i) => { marks += `<circle cx="${f1(X(G.cellProgress(L, i)))}" cy="28" r="4" fill="#c9d94a" stroke="#5d6b12" stroke-width="1.2"/>`; });
    const pins = game.players.map((p, i) => ({ i, p, x: X(G.atGoal(game, i) ? nt : G.progressOf(game, i)) }));
    const seen = {};
    pins.forEach((q) => { const key = Math.round(q.x); q.k = seen[key] = (seen[key] || 0) + 1; q.key = key; });
    const draw1 = (q) => {
      // 同じ所の頭は14ずつ並べ、並びの端が線の端（S・G の字）を越えないように寄せる
      const on = q.i === game.cur, r = on ? 11 : 9, n = seen[q.key];
      const x = Math.max(x0, Math.min(x1 - (n - 1) * 14, q.x - (n - 1) / 2 * 14)) + (q.k - 1) * 14;
      return `<circle cx="${f1(x)}" cy="17" r="${r}" fill="${q.p.color}" stroke="${on ? '#ffd43b' : '#fff'}" stroke-width="${on ? 3.5 : 2.2}"/><text x="${f1(x)}" y="${on ? 21.3 : 20.8}" text-anchor="middle" font-size="${on ? 12 : 10.5}" font-weight="900" fill="#fff" style="paint-order:stroke;stroke:#0007;stroke-width:2px">${esc(Array.from(q.p.name)[0] || '?')}</text>`;
    };
    return `<div class="prog"><svg viewBox="0 0 ${Wp} 34" width="${Wp}" height="34"><line x1="${x0}" y1="17" x2="${x1}" y2="17" stroke="#efd8a6" stroke-width="7" stroke-linecap="round"/>${marks}` +
      `<text x="0" y="21" font-size="10" font-weight="800" fill="#fff">S</text><text x="${Wp}" y="21" text-anchor="end" font-size="10" font-weight="800" fill="#fff">G</text>` +
      pins.filter((q) => q.i !== game.cur).map(draw1).join('') + pins.filter((q) => q.i === game.cur).map(draw1).join('') +
      `</svg><button class="allbtn" data-act="whole">全体を見る</button></div>`;
  }
  // 全体を見るときの仕掛けの帯（3-4「上に…仕掛けの帯」）。右に「寄る」
  function gimLine() {
    const m = game.gim;
    let body = '';
    if (m && m.kind === '火山') {
      const rest = G.eruptRest(game);
      body = rest < 0 ? `${ICON.volcano(20)}噴火した（1試合に1回だけ）` : `${ICON.volcano(20)}噴火まで あと${rest}マス`;
    } else if (m && m.kind === '暗闇') body = `${ICON.dark(18)}迷路の奥は暗い（止まると分かる）`;
    else if (m && m.kind === '梅の実') body = `${ICON.plum(18)}梅の実 拾うとカード1枚`;
    return `<div class="gim"><span class="gtx fit">${body}</span><button class="allbtn" data-act="whole">寄る</button></div>`;
  }
  function turnButtons() {
    const p = game.players[game.cur];
    const c = p.hand.length;
    const label = game.usedCard ? 'カードは1回の番に1枚まで' : `カードを使う（${c}枚）`; // 12/11 ボタンの字を「カードを使う」に揃えた
    return `<button class="b1" data-act="roll"><span class="fit">${ICON.die(26)} サイコロを振る</span></button><button class="b2${game.usedCard || !c ? ' off' : ''}" data-act="use" ${game.usedCard || !c ? 'disabled' : ''}>${label}</button>`;
  }
  // 発表とボタンの頭の絵文字は、字の前の色の四角に換える（12/10 夜「絵文字みたいなの使っててチープ」）。文の中の絵文字は消す
  const LEAD_COLOR = {
    '🍺': '#f2902a', '🥃': '#e8333a', '🎁': '#f4c231', '🎮': '#16968a', '💬': '#8a4fd0', '🙈': '#d6418f', '🎤': '#6a4fd6', '🎲': '#2d6fd0', '👉': '#244fa8',
    '⏩': '#3a9e45', '⏪': '#5f7480', '☁️': '#6b6b7a', '🌋': '#b3261e', '🔥': '#b3261e', '🟡': '#9bb31f', '🏁': '#1f7a52', '😴': '#5f7480', '🌑': '#17141f',
    '🛡️': '#1f7a52', '🍋': '#1f7a52', '🪢': '#1f7a52', '🤐': '#1f7a52', '🪞': '#1f7a52',
    '🌬️': '#c0392b', '🔦': '#c0392b', '🔁': '#7b4bc4', '🔄': '#7b4bc4',
  };
  const EMOJI_RE = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:️|‍(?:\p{Extended_Pictographic}))*/gu;
  function lead(text) {
    const s = String(text || '');
    const m = /^(\S+)\s+([\s\S]*)$/.exec(s);
    if (m && m[1].replace(EMOJI_RE, '') === '') return { col: LEAD_COLOR[m[1]] || '#5c3d1c', text: m[2].replace(EMOJI_RE, '') };
    return { col: null, text: s.replace(EMOJI_RE, '') };
  }
  const noEmoji = (s) => String(s || '').replace(EMOJI_RE, '').replace(/^\s+/, '');
  function inputsHtml(list) {
    if (list.length && list.every((b) => b.name)) {
      return `<div class="names n${list.length}">${list.map((b) => `<button class="nmb" data-act="w" data-arg="${esc(b.arg)}" style="background:${b.color}"><span class="fit">${esc(b.label)}</span></button>`).join('')}</div>`;
    }
    if (list.length && list.every((b) => b.fork)) {
      return `<div class="forkbtns">${list.map((b) => `<button class="${b.fork}" data-act="w" data-arg="${esc(b.arg)}"><span class="fit">${esc(b.label)}</span><small>${esc(b.sub)}</small></button>`).join('')}</div>`;
    }
    return list.map((b) => {
      const l = lead(b.label);
      const ic = /^🎲|^🔁/.test(b.label) ? ICON.die(b.tall ? 34 : 26) + ' ' : /^🎁/.test(b.label) ? ICON.card(b.tall ? 34 : 26) + ' ' : '';
      return `<button class="${b.cls || 'b1'}${b.tall ? ' tall' : ''}" data-act="w" data-arg="${esc(b.arg)}">${b.sub ? `<small>${esc(b.sub)}</small>` : ''}<span class="fit">${ic}${esc(l.text)}</span></button>`;
    }).join('');
  }
  function annHtml(a, timed) {
    const act = timed ? ' data-act="skip"' : '';
    const bar = timed ? '<div class="tbar"><div></div></div>' : '';
    const l = lead(a.l1);
    const l1 = `${l.col ? `<i class="kdot" style="background:${l.col}"></i>` : ''}${esc(l.text)}`;
    const top = l.col ? ` style="border-top-color:${l.col}"` : '';
    return (U.fork ? '' : `<div class="dim"${act}></div>`) +
      `<div class="ann flip ${a.cls || ''}"${act}${top}><div class="l1 fit">${l1}</div>${a.l2 ? `<div class="l2 fit">${esc(noEmoji(a.l2))}</div>` : ''}${bar}</div>` +
      `<div class="ann near ${a.cls || ''}"${act}${top}><div class="l1 fit">${l1}</div>${a.l2 ? `<div class="l2 fit">${esc(noEmoji(a.l2))}</div>` : ''}${a.l3 ? `<div class="l3">${esc(noEmoji(a.l3))}</div>` : ''}${bar}</div>`;
  }
  const PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
  const dieSvg = (d) => `<svg viewBox="0 0 100 100" width="140" height="140"><rect x="3" y="3" width="94" height="94" rx="18" fill="#fff" stroke="#2a1a0a" stroke-width="3"/>${PIPS[d].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${d === 1 ? 11 : 8.5}" fill="${d === 1 ? '#e53935' : '#2a1a0a'}"/>`).join('')}</svg>`;
  function diceHtml() {
    const d = U.dice;
    const vals = d.rolling ? d.vals.map(() => 1 + Math.floor(Math.random() * 6)) : d.vals;
    return `<div class="dim2"></div><div class="dicebox${d.rolling ? ' rolling' : ''}">${vals.map(dieSvg).join('')}</div><div class="dnote">${esc(noEmoji(d.note || ''))}${d.rolling ? '' : `<br>${d.vals.join(' と ')}`}</div>`;
  }
  function handHtml() {
    const h = U.hand;
    const p = game.players[h.who];
    let body;
    if (h.mode === 'draw') {
      const c = G.CARDS[h.drawn];
      body = `<div class="htitle">${esc(p.name)}さんが引いたカード</div><div class="bigcard t-${TYPE_CLS[c.type]}"><div class="ce"><b>${CARD_MARK[h.drawn]}</b></div><div class="cn">${esc(h.drawn)}</div><div class="ct">${TYPE_LABEL[c.type]}</div><div class="cx">${esc(G.cardText(game, h.drawn))}</div></div><div class="hnote">手札は全部で${p.hand.length}枚。自分の番に「カードを使う」で見られる</div>`;
      return `<div class="hand"><div class="hbody">${body}</div><div class="hbtns"><button class="hb1" data-act="w" data-arg="ok">決めた</button></div></div>`;
    }
    const usable = p.hand.some((nm) => G.CARDS[nm].type !== '守り');
    body = `<div class="htitle">${esc(p.name)}さんのカード</div><div class="hsub">${usable ? '使うカードを押す' : '今使えるカードは無い（守りは持っているだけで自動で効く）'}</div><div class="clist">` +
      p.hand.map((nm, i) => {
        const c = G.CARDS[nm], can = c.type !== '守り';
        return `<div class="card t-${TYPE_CLS[c.type]}${h.sel === i ? ' sel' : ''}${can ? '' : ' auto'}"${can ? ` data-act="w" data-arg="c:${i}"` : ''}><div class="ce"><b>${CARD_MARK[nm]}</b></div><div><div class="cn">${esc(nm)}<span class="ct">${TYPE_LABEL[c.type]}</span></div><div class="cx">${esc(G.cardText(game, nm))}</div></div></div>`;
      }).join('') + '</div>';
    const selName = h.sel !== null ? p.hand[h.sel] : null;
    if (selName && G.CARDS[selName].target && G.other(game, h.who).length === 1) {
      body += `<div class="who">${esc(game.players[G.other(game, h.who)[0]].name)}さんに使う</div>`;
    } else if (selName && G.CARDS[selName].target) {
      body += `<div class="who">だれに使う？</div><div class="tg">${G.other(game, h.who).map((i) => `<button class="tgb${h.tgt === i ? ' sel' : ''}" data-act="w" data-arg="t:${i}" style="--pc:${game.players[i].color}"><span class="fit">${esc(game.players[i].name)}さん${h.tgt === i ? ' ✓' : ''}</span></button>`).join('')}</div>`;
    }
    const ready = selName && (!G.CARDS[selName].target || h.tgt !== null);
    return `<div class="hand"><div class="hbody">${body}</div><div class="hbtns"><button class="hb1${ready ? '' : ' off'}" ${ready ? 'data-act="w" data-arg="ok"' : 'disabled'}>決めた</button><button class="hb2" data-act="w" data-arg="back">使わずに戻す</button></div></div>`;
  }
  const backHtml = () => '<div class="backv"><div class="bk1">携帯を<br>机の真ん中に<br>戻してから押す</div><button class="bkgo" data-act="w" data-arg="go"><svg width="22" height="24" viewBox="0 0 11 12" class="ic"><path d="M1 1 L10 6 L1 11 Z" fill="currentColor"/></svg> 進む</button><div class="bk2">押すと、みんなに発表が出る</div></div>';
  function menuHtml() {
    if (U.menu === 'rules') return `<div class="menuv"><div class="mpanel scrollable">${rulesHtml()}<button class="mbtn" data-act="menuClose">閉じる</button></div></div>`;
    if (U.menu === 'quit') return '<div class="menuv"><div class="mpanel"><h2>ゲームをやめる？</h2><p>今のゲームは消える</p><button class="mbtn danger" data-act="menuQuitYes">やめる</button><button class="mbtn ghost" data-act="menuClose">続ける</button></div></div>';
    return '<div class="menuv"><div class="mpanel"><h2>メニュー</h2><button class="mbtn" data-act="menuRules">遊び方</button><button class="mbtn" data-act="menuQuit">ゲームをやめる</button><button class="mbtn ghost" data-act="menuClose">閉じる</button></div></div>';
  }

  function renderBoard() {
    const cur = game.players[game.cur];
    const n4 = game.players.length === 4;
    const chips = game.players.map((pl, i) => `<div class="chip${i === game.cur ? ' on' : ''}${U.flash === i ? ' flash' : ''}" style="background:${pl.color}${n4 ? '66' : '2a'}"><i style="background:${pl.color}"></i><span class="cnm fit">${esc(pl.name)}</span>${pl.skip > 0 ? ICON.sleep(n4 ? 15 : 18) : ''}<span class="cc">${ICON.card(n4 ? 14 : 16)}${pl.hand.length}</span></div>`).join('');
    const look = STAGE_LOOK[game.stageKey] || STAGE_LOOK['ふつう'];
    let btns = '';
    if (U.view === 'board') {
      if (U.inputs) btns = inputsHtml(U.inputs);
      else if (!busy && game.phase === 'turn') btns = turnButtons();
      else if (U.ann && U.annTimed) btns = '<div class="hint">発表を押すと、すぐ先へ進む</div>';
    }
    // 上の帯：寄る形では進み具合（6-2）、全体を見る形では仕掛けの帯
    let h = `<div class="gs"><div class="bg" style="background:${look.bg}"></div>` +
      `<div class="top"><div class="turn"><i style="background:${cur.color}"></i><span class="fit">${esc(cur.name)}さんの番</span><button class="menu" data-act="menu" aria-label="メニュー">≡</button></div><div class="chips n${game.players.length}">${chips}</div>${U.whole ? gimLine() : progHtml()}</div>` +
      '<div class="bw" id="bw"></div>' +
      `<div class="lastb${U.ann || !game.lastMsg ? ' hide' : ''}"><span class="fit">${game.lastMsg ? '直前：' + esc(noEmoji(game.lastMsg)) : '　'}</span></div>` +
      `<div class="btns" id="btns">${btns}</div>`;
    if (U.view === 'board' && U.ann) h += annHtml(U.ann, U.annTimed);
    if (U.view === 'board' && U.dice) h += diceHtml();
    if (U.view === 'hand' && U.hand) h += handHtml();
    if (U.view === 'back') h += backHtml();
    if (U.menu) h += menuHtml();
    h += '</div>';
    app.innerHTML = h;
    const bw = document.getElementById('bw');
    const W = Math.round(bw.clientWidth), H = Math.round(bw.clientHeight);
    if (W > 50 && H > 50) bw.innerHTML = boardSvg(W, H);
    const bh = document.getElementById('btns').offsetHeight;
    app.querySelectorAll('.ann.near').forEach((el) => { el.style.bottom = (bh + 8) + 'px'; });
    app.querySelectorAll('.dim').forEach((el) => { el.style.bottom = bh + 'px'; });
    if (U.annTimed && U.ann) {
      const rem = Math.max(0, U.annEnd - Date.now());
      app.querySelectorAll('.tbar div').forEach((el) => {
        el.style.width = (rem / U.annMs * 100) + '%';
        void el.offsetWidth;
        el.style.transition = `width ${rem}ms linear`;
        el.style.width = '0%';
      });
    }
    fitAll();
  }
  // 字が枠からはみ出すときだけ小さくする
  function fitAll() {
    app.querySelectorAll('.fit').forEach((el) => {
      let fs = parseFloat(getComputedStyle(el).fontSize);
      el.style.display = 'inline-block'; el.style.maxWidth = '100%'; el.style.whiteSpace = 'nowrap';
      while (el.scrollWidth > el.clientWidth + 1 && fs > 12) { fs -= 1; el.style.fontSize = fs + 'px'; }
    });
  }

  // ---------- ほかの画面 ----------
  function render() {
    // BGM：試合の画面（乾杯のあと・ゴールの前）だけ、そのステージの曲を繰り返す
    if (Snd.bgm) Snd.bgm(screen === 'game' && game && game.phase === 'turn' ? game.stageKey : null);
    if (screen === 'setup') return renderSetup();
    if (screen === 'settings') return renderSettings();
    if (screen === 'rules') return renderRules();
    if (screen === 'game' && game) {
      if (game.phase === 'kanpai') return renderKanpai();
      if (game.phase === 'over' && !U.ending) return renderResult();
      return renderBoard();
    }
    screen = 'title';
    return renderTitle();
  }
  const draw = () => render();

  function renderTitle() {
    const cont = game && game.phase !== 'over';
    app.innerHTML = `<div class="screen title-screen">
      <div><div class="title-mark">${ICON.die(68)}${ICON.mug(68)}</div><h1>酒飲みすごろく</h1><div class="title-sub">友だちの飲み会用・2〜4人・1回約${esc(settings.targetMin)}分</div>
      <div class="title-stages">${G.STAGE_KEYS.map((k) => `<span>${esc(settings.stages[k].place || k)}</span>`).join('')}</div></div>
      <div>
        ${cont ? `<button class="btn primary big" data-act="continue">続きから（${esc(game.players[game.cur].name)}さんの番）</button>` : ''}
        <button class="btn ${cont ? 'sub' : 'primary big'}" data-act="toSetup">${cont ? '新しく始める' : 'はじめる'}</button>
        <div class="row" style="margin-top:10px"><button class="btn ghost" data-act="toRules">遊び方</button><button class="btn ghost" data-act="toSettings">設定</button></div>
      </div></div>`;
  }

  function captureNames() {
    for (let i = 0; i < 4; i++) { const el = document.getElementById('nm' + i); if (el) last.names[i] = el.value; }
  }
  function renderSetup(warn) {
    const n = last.n;
    const plan = cachedPlan(last.stageKey, n);
    app.innerHTML = `<div class="screen"><div class="scroll">
      <h2>準備</h2>
      <div class="label">何人で遊ぶ？</div>
      <div class="seg">${[2, 3, 4].map((k) => `<button class="${k === n ? 'on' : ''}" data-act="setN" data-arg="${k}">${k}人</button>`).join('')}</div>
      <div class="label">名前（この順に回る）</div>
      <div class="names-in">${Array.from({ length: n }, (_, i) => `<div class="namewrap"><span class="dot" style="background:${G.COLORS[i]}"></span><input id="nm${i}" maxlength="8" autocomplete="off" placeholder="${i + 1}人目の名前" value="${esc(last.names[i] || '')}"></div>`).join('')}</div>
      <div class="label">ステージ</div>
      <div class="stages">${G.STAGE_KEYS.map((k) => {
        const st = settings.stages[k], lk = STAGE_LOOK[k];
        return `<button class="${k === last.stageKey ? 'on' : ''}" data-act="setStage" data-arg="${k}" style="--sbg:${lk.bg}"><b>${ICON[lk.icon](22)} ${k}</b><em>${esc(st.place || '')}</em><span>${lk.mood}・${lk.gim}</span><span>${last.shotOn ? 'ショット' : 'ぐい'}のマス 1人約${esc(st.shotTarget)}回</span></button>`;
      }).join('')}</div>
      <div class="label">ショット</div>
      <div class="seg"><button class="${last.shotOn ? 'on' : ''}" data-act="setShot" data-arg="1">あり</button><button class="${!last.shotOn ? 'on' : ''}" data-act="setShot" data-arg="0">なし（全部ぐい）</button></div>
      <div class="plan-line">${plan ? `この人数だと ${plan.nMasu + 4}〜${plan.nMasu + 6}マス（道で変わる）・約${Math.round(plan.est.min)}分` : '設定を変えたので、はじめるときに盤を計算する'}</div>
    </div>
    <div class="warn">${esc(warn || '')}</div>
    <div class="row"><button class="btn ghost" data-act="toTitle" style="flex:1">戻る</button><button class="btn primary" data-act="start" style="flex:2">はじめる</button></div>
    </div>`;
  }

  function renderKanpai() {
    const st = settings.stages[game.stageKey] || {};
    app.innerHTML = `<div class="screen title-screen">
      <div><div class="title-mark">${ICON.mug(70)}${ICON.mug(70)}</div><h1 style="font-size:30px">みんなで乾杯して出発！</h1>
      <div class="title-sub">${esc(st.place || game.stageKey)}（${esc(game.stageKey)}）<br>${G.routeLen(game.lay, 'near')}〜${G.routeLen(game.lay, 'far')}マス（分かれ道で変わる）・${game.shotOn ? 'ショットあり' : 'ショットなし'}・${game.players.length}人</div>
      <div class="title-sub">1人目がゴールしたら終わり。<br>そのとき、いちばん後ろの人が${esc(S('ショット1杯'))}</div>
      <div class="title-sub">携帯は机の真ん中に置き、番の人が押す。<br>カードと宝箱のときだけ、本人が携帯を手に取る</div></div>
      <div><button class="btn primary big" data-act="kanpai">乾杯した！</button></div></div>`;
  }

  // 位置は「ゴールまであとNマス」（分かれ道で道の長さが違うので、マス目の番号では比べない）
  function posLabel(pi) { const p = game.players[pi]; return G.atGoal(game, pi) ? 'ゴール' : p.pos < 0 ? 'スタート' : `あと${G.remainOf(game, pi)}`; }
  function renderResult() {
    const order = game.players.map((p, i) => ({ p, i })).sort((a, b) => G.remainOf(game, a.i) - G.remainOf(game, b.i));
    const shotCol = game.shotOn;
    const rows = order.map(({ p, i }) => `<tr><td><span style="color:${p.color}">●</span> ${esc(p.name)}${i === game.winner ? ' <b class="tagw">勝ち</b>' : ''}${game.punished.includes(i) ? ' <b class="tagp">罰</b>' : ''}</td><td>${posLabel(i)}</td>${shotCol ? `<td>${p.stat.shot}</td>` : ''}<td>${p.stat.gui}</td><td>${p.stat.blocked}</td></tr>`).join('');
    app.innerHTML = `<div class="screen result-screen"><div class="scroll">
      <div class="title-mark" style="margin-top:4vh">${ICON.trophy(76)}</div>
      <h1 style="font-size:28px">${esc(game.players[game.winner].name)}さんの勝ち！</h1>
      <table><tr><th style="text-align:left">名前</th><th>ゴールまで</th>${shotCol ? '<th>ショット</th>' : ''}<th>ぐい</th><th>防いだ</th></tr>${rows}</table>
      <div class="muted" style="font-size:13px">この携帯でボタンを押した分だけ数えた回数</div>
    </div>
    <button class="btn primary big" data-act="again">同じメンバーでもう一回</button>
    <button class="btn ghost" data-act="toTitleClear">最初の画面へ</button></div>`;
  }

  function rulesHtml() {
    const st = settings.stages;
    return `<div class="rules"><h2>遊び方</h2><ul>
      <li>2〜4人。携帯は机の真ん中に置き、名前の順に、番の人が手を伸ばして「サイコロを振る」を押す</li>
      <li>止まったマスの発表が上下に2つ出る（上は向かいの人のために逆さ）。6秒で下の「直前」の帯に小さくなる。発表を押すとすぐ小さくなる</li>
      <li>1人目がゴールしたら終わり。そのとき いちばん後ろの人がショット1杯（ショットなしならぐい）</li>
      <li>宝箱のマスでは、本人が携帯を手に取って「カードを引く」→「決めた」→ 机に戻して「進む」。引いたカードは本人だけが見る</li>
      <li>守りのカードは持っているだけで自動で効く。攻め・トリッキーのカードは、自分の番のサイコロの前に、本人が携帯を手に取って「カードを使う」を押す（1回の番に1枚）</li>
      <li>名前の横の${ICON.card(16)}は持っているカードの枚数</li>
      <li>盤は番の人に寄って見せる。上の帯はスタートからゴールまでのみんなの位置。「全体を見る」で盤の全部が見える</li>
      <li>分かれ道では番の人が道を選ぶ。安全な遠回り（6マス・ショット無し）か、危険な近道（4マス・ショット3つ）</li>
      <li>${esc(st['ゆるめ'].place || 'ゆるめ')}：2回りごとに梅の実が落ちる。止まって拾うとカード1枚</li>
      <li>${esc(st['ふつう'].place || 'ふつう')}：迷路の奥（盤の真ん中の3分の1）は「？」。止まると中身が出て、そのあとずっと見える</li>
      <li>${esc(st['激しめ'].place || '激しめ')}：火口は越えずに必ず止まり、もう1回振る（1 ショット／2 じゃんけんで負けた人が1杯／3 全員ぐい／4 全員2マス戻る／5 カードを1枚なくす／6 カードを1枚もらう）。先頭が盤の半分を越えると噴火で全員ショット1杯（1回だけ）</li>
      <li>1人がショットのマスに止まる回数の目安は ゆるめ約${esc(st['ゆるめ'].shotTarget)}回・ふつう約${esc(st['ふつう'].shotTarget)}回・激しめ約${esc(st['激しめ'].shotTarget)}回（30分あたり）</li>
    </ul></div>`;
  }
  function renderRules() {
    app.innerHTML = `<div class="screen"><div class="scroll">${rulesHtml()}</div><button class="btn primary" data-act="toTitle">戻る</button></div>`;
  }

  function renderSettings() {
    const num = (id, v, step) => `<input id="${id}" type="number" inputmode="decimal" min="0" step="${step || 1}" value="${esc(v)}">`;
    const stages = G.STAGE_KEYS.map((k) => {
      const st = settings.stages[k];
      return `<div class="set-stage"><h2 style="font-size:18px;margin-bottom:6px">${k}（${esc(st.place || '')}）</h2>
        <div class="set-row"><span>1人がショットのマスに止まる回数</span>${num(`s_${k}_shot`, st.shotTarget, 0.5)}</div>
        <div class="set-row"><span>1人が手に入れるカードの枚数</span>${num(`s_${k}_card`, st.cardTarget, 0.5)}</div>
        <div class="muted" style="font-size:12px;margin:8px 0 2px">ほかのマスの割合（合計しなくてよい・比で使う）</div>
        ${G.OTHER_KINDS.map((kind) => `<div class="set-row"><span>${KIND_LABEL[kind]}</span>${num(`s_${k}_${kind}`, st.others[kind] || 0)}</div>`).join('')}
      </div>`;
    }).join('');
    const bar = (id, label, v) => `<div class="set-row vol"><span>${label}</span><input id="${id}" type="range" min="0" max="100" step="5" value="${v}" data-vol="${id}" aria-label="${label}の音量"><b id="${id}_n">${v}</b></div>`;
    app.innerHTML = `<div class="screen"><div class="scroll"><h2>設定</h2>
      <div class="set-stage"><h2 style="font-size:18px;margin-bottom:6px">音量</h2>
        ${bar('v_bgm', 'BGM', vol.bgm)}
        ${bar('v_se', '効果音', vol.se)}
        <div class="muted" style="font-size:12px;margin-top:4px">0 にすると鳴らない。マナーモードのときはどちらも鳴らない</div>
      </div>
      <div class="set-stage"><div class="set-row"><span>1回の目安の時間（分）</span>${num('s_min', settings.targetMin)}</div></div>
      ${stages}
      <div class="muted" style="font-size:12px;margin-bottom:10px">ショットと宝箱の割合は、人数ごとに上の回数・枚数に合うよう携帯が計算する（仕掛けの分も入れて）</div>
      <button class="btn ghost" data-act="resetSettings">最初の値に戻す</button>
    </div><div class="row" style="margin-top:10px"><button class="btn ghost" data-act="toTitle" style="flex:1">保存しない</button><button class="btn primary" data-act="saveSettings" style="flex:2">保存して戻る</button></div></div>`;
  }

  // ---------- 画面の操作 ----------
  let wakeLock = null;
  async function keepAwake() { try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* 使えない端末はそのまま */ } }
  function releaseAwake() { try { if (wakeLock) wakeLock.release(); } catch (e) { /* なし */ } wakeLock = null; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && screen === 'game' && game && game.phase === 'turn') keepAwake(); });
  addEventListener('resize', () => { if (screen === 'game' && game && game.phase === 'turn') draw(); });
  // キーボードが出ても入れている字が見えるように（12/11）。
  // 体（body）は動かない作りなので、iPhone がキーボードの分だけ見える所を縮めたりずらしたりしても、画面はついてこない。
  // 見えている高さと位置（visualViewport）に #app を合わせ、押した欄をその中の真ん中へ寄せる
  const vv = window.visualViewport;
  function fitVisible() {
    if (!vv) return;
    const kb = innerHeight - vv.height > 80; // キーボードが出ている
    app.style.height = kb ? vv.height + 'px' : '';
    app.style.transform = kb && vv.offsetTop ? `translateY(${vv.offsetTop}px)` : '';
    const el = document.activeElement;
    if (kb && el && el.tagName === 'INPUT') el.scrollIntoView({ block: 'center' });
  }
  if (vv) { vv.addEventListener('resize', fitVisible); vv.addEventListener('scroll', fitVisible); }
  document.addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT') setTimeout(fitVisible, 350); });

  function resetUi() {
    clearTimeout(U.annTimer);
    Object.assign(U, { view: 'board', ann: null, annTimed: false, annDone: null, queue: [], inputs: null, dice: null, hl: null, flash: null, drop: null, hand: null, menu: null, ending: false, whole: false, fork: false });
    pending = []; waiter = null; busy = false;
  }
  const ACT = {
    toTitle: () => { applyVol(vol); screen = 'title'; render(); }, // 設定で動かした音量は「保存しない」で前に戻す
    toTitleClear: () => { game = null; store(LS.game, null); screen = 'title'; render(); },
    toSetup: () => { screen = 'setup'; render(); },
    toRules: () => { screen = 'rules'; render(); },
    toSettings: () => { screen = 'settings'; render(); },
    continue: () => { resetUi(); screen = 'game'; render(); keepAwake(); },
    setN: (a) => { captureNames(); last.n = Number(a); renderSetup(); },
    setStage: (a) => { captureNames(); last.stageKey = a; renderSetup(); },
    setShot: (a) => { captureNames(); last.shotOn = a === '1'; renderSetup(); },
    start: async () => {
      captureNames();
      const names = last.names.slice(0, last.n).map((s) => (s || '').trim());
      if (names.some((s) => !s)) return renderSetup('名前を全員ぶん入れてね');
      if (new Set(names).size !== names.length) return renderSetup('同じ名前があるよ。少し変えてね');
      store(LS.last, last);
      let plan = cachedPlan(last.stageKey, last.n);
      if (!plan) {
        app.innerHTML = '<div class="screen title-screen"><div><div class="title-mark">${ICON.die(64)}</div><h1 style="font-size:26px">盤を作っています…</h1><div class="title-sub">設定に合わせて計算中</div></div></div>';
        await new Promise((r) => setTimeout(r, 50));
        plan = computePlan(last.stageKey, last.n);
      }
      game = G.newGame({ names, stageKey: last.stageKey, shotOn: last.shotOn, plan, rng, gimmick: settings.stages[last.stageKey].gimmick || null });
      game.lastMsg = '';
      resetUi();
      saveGame(); screen = 'game'; render(); keepAwake();
    },
    kanpai: () => { game.phase = 'turn'; saveGame(); render(); },
    roll: () => onRoll(),
    use: () => onCard(),
    again: () => {
      last.n = game.players.length;
      last.names = game.players.map((p) => p.name).concat(['', '', '', '']).slice(0, 4);
      last.stageKey = game.stageKey; last.shotOn = game.shotOn;
      store(LS.last, last);
      game = null; store(LS.game, null); screen = 'setup'; render();
    },
    menu: () => { if (busy) return; flushQueue(); U.menu = 'main'; draw(); },
    whole: () => { U.whole = !U.whole; draw(); },
    menuRules: () => { U.menu = 'rules'; draw(); },
    menuQuit: () => { U.menu = 'quit'; draw(); },
    menuClose: () => { U.menu = null; draw(); },
    menuQuitYes: () => { resetUi(); game = null; store(LS.game, null); screen = 'title'; releaseAwake(); render(); },
    resetSettings: () => { settings = clone(G.DEFAULT_SETTINGS); store(LS.settings, null); vol = fillVol(null); store(LS.vol, null); applyVol(vol); renderSettings(); },
    saveSettings: () => {
      const val = (id) => { const x = Number(document.getElementById(id).value); return isFinite(x) && x >= 0 ? x : 0; };
      const ns = clone(settings);
      ns.targetMin = Math.max(5, val('s_min'));
      for (const k of G.STAGE_KEYS) {
        ns.stages[k].shotTarget = val(`s_${k}_shot`);
        ns.stages[k].cardTarget = val(`s_${k}_card`);
        for (const kind of G.OTHER_KINDS) ns.stages[k].others[kind] = val(`s_${k}_${kind}`);
      }
      settings = ns;
      if (isDefaultSettings()) store(LS.settings, null); else store(LS.settings, settings);
      vol = fillVol({ bgm: document.getElementById('v_bgm').value, se: document.getElementById('v_se').value });
      store(LS.vol, vol); applyVol(vol);
      screen = 'title'; render();
    },
  };
  const volDraft = () => fillVol({ bgm: document.getElementById('v_bgm').value, se: document.getElementById('v_se').value });
  app.addEventListener('input', (e) => {
    const id = e.target.dataset && e.target.dataset.vol;
    if (!id || screen !== 'settings') return;
    document.getElementById(id + '_n').textContent = e.target.value;
    applyVol(volDraft());
    if (id === 'v_bgm' && Snd.bgm) Snd.bgm(Number(e.target.value) > 0 ? (last.stageKey || 'ふつう') : null);
  });
  app.addEventListener('change', (e) => {
    if (e.target.dataset && e.target.dataset.vol === 'v_se' && screen === 'settings') Snd.play('good');
  });
  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled || b.classList.contains('off')) return;
    const act = b.dataset.act;
    if (act === 'w') {
      // 同じ所を2回続けて押したときに、次の画面のボタンまで押さないように少し待つ
      if (!FAST && Date.now() - lastPress < 350) return;
      if (waiter) { lastPress = Date.now(); const w = waiter; waiter = null; w(b.dataset.arg); }
      return;
    }
    if (act === 'skip') { if (U.annDone) U.annDone(); return; }
    const fn = ACT[act];
    if (fn) fn(b.dataset.arg);
  });

  // 試験から中を見るための窓口（画面の動きには使わない）
  window.__sugo = { get game() { return game; }, get screen() { return screen; }, get busy() { return busy; }, get ui() { return U; }, get waiting() { return !!waiter; } };

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !params.get('nosw')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* 置けなくても遊べる */ });
  }
  render();
})();
