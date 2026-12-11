/* 酒飲みすごろく（友だちの飲み会用）の中身：盤づくり・30分に合わせる計算・遊びの決まり。
 * 画面は ui.js。決まりの出どころは ../設計_決まったことと未決の分かれ道.md（2026-12-10）。
 * ブラウザでは window.Sugo、node では module.exports で使う。 */
(function (root) {
  'use strict';

  // ---------- 乱数 ----------
  function makeRng(seed) {
    if (seed === undefined || seed === null || seed === '') return Math.random;
    let s = Number(seed) >>> 0;
    return function () { // mulberry32
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randInt(rng, a, b) { return a + Math.floor(rng() * (b - a + 1)); }
  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // ---------- マスと秒数 ----------
  // 秒数は前の紙の盤の計算の道具（KIHON・JIKAN）を写した見積り。実測ではない
  const KIHON = 20;
  const JIKAN = {
    'ぐい': 15, 'ショット': 30, 'サイコロ': 20, 'エピソード': 90, '恥ずかしい話': 90, '何でも質問': 60,
    '飲みゲーム': 150, '指名': 40, '進む': 5, '戻る': 5, '宝箱': 30, '何もない': 0, '火口': 0,
  };
  const UGOKU = ['進む', '戻る'];
  // 指名は 12/11 にやめた（指名のマスと火口の2の目。2人で遊ぶと選ぶ相手がいないため）
  const OTHER_KINDS = ['ぐい', '飲みゲーム', 'エピソード', '恥ずかしい話', '何でも質問', 'サイコロ', '進む', '戻る', '何もない'];
  // 仕掛けの秒数（私の見積り・実測ではない）。火口はサイコロの目ごと
  const GIM_SEC = { plumDrop: 5, plumGet: 30, erupt: 45, crater: { 1: 30, 2: 40, 3: 20, 4: 10, 5: 20, 6: 30 } };

  // ステージ（12/10：遊ぶ前に選ぶ・何もないマスは基本無し・ショットの回数の目標 1／2.5／4）
  // others はショットと宝箱以外の比率（％）。ショットと宝箱の比率は人数ごとに目標に合わせて計算で決める
  // gimmick はステージの仕掛け（12/10「梅酒の梅林→酒蔵の迷路→テキーラ火山」「噴火と、別で火口のますを作る」）。
  //   数は12/10 夜の決裁（設計メモの D1〜D3）：梅の実は2回りごとに1つ／暗闇は盤の真ん中の3分の1／噴火は先頭が半分を越えたら1回。
  //   火口の場所（盤の6割・越えても必ず止まる）とサイコロの6つの目は、12/10 夜の 3-5 の答え「火口の場所と6つの目は見本のとおり」で決まり
  const DEFAULT_SETTINGS = {
    targetMin: 30,
    stages: {
      'ゆるめ': { place: '梅酒の梅林', gimmick: { kind: '梅の実', every: 2 }, shotTarget: 1, cardTarget: 1.5, others: { 'ぐい': 12, '飲みゲーム': 12, 'エピソード': 18, '恥ずかしい話': 12, '何でも質問': 17, 'サイコロ': 6, '進む': 9, '戻る': 8, '何もない': 0 } },
      'ふつう': { place: '酒蔵の迷路', gimmick: { kind: '暗闇', from: 1 / 3, to: 2 / 3 }, shotTarget: 2.5, cardTarget: 1.5, others: { 'ぐい': 14, '飲みゲーム': 12, 'エピソード': 10, '恥ずかしい話': 9, '何でも質問': 9, 'サイコロ': 12, '進む': 8, '戻る': 8, '何もない': 0 } },
      '激しめ': { place: 'テキーラ火山', gimmick: { kind: '火山', eruptAt: [0.5], craterAt: 0.6 }, shotTarget: 4, cardTarget: 1.5, others: { 'ぐい': 21, '飲みゲーム': 16, 'エピソード': 3, '恥ずかしい話': 5, '何でも質問': 2, 'サイコロ': 11, '進む': 3, '戻る': 2, '何もない': 0 } },
    },
  };
  // ---------- 分かれ道（12/11「分かれ道は番の人が押して選ぶ」・盤の形は段6の見本） ----------
  // 盤の並び（game.board の番号）：本線の前 a マス → 近道 nn マス → 遠回り nf マス → 本線の後 d マス
  // コマは「選んだ道に沿った位置」pos（-1＝スタート〜道の長さ＝ゴール）と道 route（null・'near'・'far'）で持つ
  // ✎ 近道は4マス（ショット3・サイコロの目で変わる1。12/11 までは指名1）。遠回りは6マス（ショット・動くマス・火口なし。ほかはステージの比率から）
  // ✎ 本線のマスは、見本の道の長さの比（分かれ道の前 824：合流の後 1126）で前と後に分ける
  // ✎ 30分に合わせるのは本線のマスの数（plan.nMasu）。2本の道は決まった長さ
  const FORK = { near: 4, far: 6, nearKinds: ['ショット', 'ショット', 'ショット', 'サイコロ'], farBan: ['ショット', '進む', '戻る'], split: 824 / (824 + 1126) };
  function layoutFor(nMasu, fork) {
    if (!fork) return { a: nMasu, nn: 0, nf: 0, d: 0 };
    const a = Math.max(1, Math.min(nMasu - 1, Math.round(nMasu * FORK.split)));
    return { a, nn: FORK.near, nf: FORK.far, d: nMasu - a };
  }
  // 道の長さ（スタートの次のマスからゴールの手前まで）。道を選ぶ前は近道で数える
  function routeLen(L, route) { return L.a + (route === 'far' ? L.nf : L.nn) + L.d; }
  // 道に沿った位置 → 盤の番号（スタートとゴールは -1）
  function cellIdx(L, pos, route) {
    if (pos < 0 || pos >= routeLen(L, route)) return -1;
    if (pos < L.a) return pos;
    const b = route === 'far' ? L.nf : L.nn;
    if (pos < L.a + b) return route === 'far' ? L.a + L.nn + (pos - L.a) : pos;
    return L.a + L.nn + L.nf + (pos - L.a - b);
  }
  // 盤の番号 → その道に沿った位置（その道に無いマスは null）
  function pathPos(L, i, route) {
    if (i < L.a) return i;
    if (i < L.a + L.nn) return route === 'far' ? null : i;
    if (i < L.a + L.nn + L.nf) return route === 'far' ? L.a + (i - L.a - L.nn) : null;
    return L.a + (route === 'far' ? L.nf : L.nn) + (i - L.a - L.nn - L.nf);
  }
  // ✎ 「先頭」「いちばん後ろ」は、ゴールまでの残りのマスの数で比べる（道を選ぶ前は近道で数える）
  function remainOn(L, pos, route) { return routeLen(L, route) - pos; }
  // 進み具合＝近道の長さ − 残り（噴火・梅の実を落とす所で使う）
  function progressOn(L, pos, route) { return routeLen(L, 'near') - remainOn(L, pos, route); }
  // そのマスに立ったときの進み具合
  function cellProgress(L, i) { return i >= L.a + L.nn && i < L.a + L.nn + L.nf ? progressOn(L, pathPos(L, i, 'far'), 'far') : pathPos(L, i, 'near'); }
  // 本線の何番目のマスか（分かれ道の2本は -1）
  function mainIdx(L, i) { return i < L.a ? i : i >= L.a + L.nn + L.nf ? i - L.nn - L.nf : -1; }
  // 遠回りの比率：ステージの比率からショットと動くマスを抜く
  function farRatios(ratios) { const w = {}; for (const k in ratios) if (FORK.farBan.indexOf(k) < 0) w[k] = ratios[k]; return w; }
  // 盤の上の火口の場所（盤の番号）。✎ 近道で数えて6割の所で、合流のあとの本線に置く
  function craterIndex(L, g) {
    if (!g || g.kind !== '火山' || !g.craterAt) return -1;
    if (typeof L === 'number') L = layoutFor(L, false);
    const nt = routeLen(L, 'near');
    const prog = Math.max(L.nn ? L.a + L.nn : 0, Math.min(nt - 1, Math.floor(nt * g.craterAt)));
    return cellIdx(L, prog, 'near');
  }
  const STAGE_KEYS = ['ゆるめ', 'ふつう', '激しめ'];
  // 宝箱の比率の出発点（12/10 ⑤：2人10%・3人15%・4人20%くらい）
  const TAKARA_START = { 2: 0.10, 3: 0.15, 4: 0.20 };

  function ratiosFor(stage, shotR, takaraR) {
    const t = OTHER_KINDS.reduce((a, k) => a + (stage.others[k] || 0), 0);
    const rest = Math.max(0, 1 - shotR - takaraR);
    const w = {};
    for (const k of OTHER_KINDS) w[k] = t > 0 ? (stage.others[k] || 0) / t * rest : 0;
    w['ショット'] = shotR;
    w['宝箱'] = takaraR;
    return w;
  }

  // 比率どおりの数を作る。端数は大きい順に配る（Python の make_board と同じ）
  function makeCounts(nMasu, ratios) {
    const keys = Object.keys(ratios);
    const total = keys.reduce((a, k) => a + ratios[k], 0);
    const want = {}, count = {};
    for (const k of keys) { want[k] = total > 0 ? ratios[k] * nMasu / total : 0; count[k] = Math.floor(want[k]); }
    let rest = nMasu - keys.reduce((a, k) => a + count[k], 0);
    const order = keys.slice().sort((a, b) => (want[b] - count[b]) - (want[a] - count[a]));
    for (let i = 0; i < rest; i++) count[order[i % order.length]] += 1;
    return count;
  }

  // ---------- 30分に合わせる計算（Python の play と同じ決まり） ----------
  // 1人目がゴールしたら終わり。動くマスの数はそこで 1〜3 を振る。移った先が動くマスなら何もしない
  // g（ステージの仕掛け）か fork（分かれ道）を渡すと simPlay で数える。
  // どちらも無いときは仕掛けを足す前と同じ数え方・同じ乱数の使い方（Python との突き合わせを保つ）
  function simGame(nMasu, n, ratios, rng, g, fork) {
    if (g || fork) return simPlay(nMasu, n, ratios, rng, g || null, !!fork);
    const count = makeCounts(nMasu, ratios);
    const board = [];
    for (const k in count) for (let i = 0; i < count[k]; i++) board.push(k);
    shuffle(board, rng);
    const pos = new Array(n).fill(-1);
    const turns = new Array(n).fill(0);
    const shot = new Array(n).fill(0);
    const takara = new Array(n).fill(0);
    let sec = 0;
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const result = () => { const r = { min: sec / 60, turns: mean(turns), shot: mean(shot), takara: mean(takara) }; r.card = r.takara; return r; };
    const stop = (p, k) => { sec += JIKAN[k]; if (k === 'ショット') shot[p]++; if (k === '宝箱') takara[p]++; };
    for (let guard = 0; guard < 100000; guard++) {
      for (let p = 0; p < n; p++) {
        sec += KIHON; turns[p]++;
        pos[p] += randInt(rng, 1, 6);
        if (pos[p] >= nMasu) return result();
        const k = board[pos[p]];
        stop(p, k);
        if (k === '進む' || k === '戻る') {
          const s = randInt(rng, 1, 3);
          pos[p] = k === '進む' ? pos[p] + s : Math.max(0, pos[p] - s);
          if (pos[p] >= nMasu) return result();
          const k2 = board[pos[p]];
          if (k2 !== '進む' && k2 !== '戻る') stop(p, k2);
        }
      }
    }
    return result();
  }

  // 30分の計算で使う盤（マスの種類だけ）。並びは game.board と同じ（本線の前・近道・遠回り・本線の後）
  function simBoard(nMasu, ratios, rng, L) {
    const count = makeCounts(nMasu, ratios);
    const main = [];
    for (const k in count) for (let i = 0; i < count[k]; i++) main.push(k);
    shuffle(main, rng);
    if (!L.nn) return main;
    const fc = makeCounts(L.nf, farRatios(ratios));
    const far = [];
    for (const k in fc) for (let i = 0; i < fc[k]; i++) far.push(k);
    return main.slice(0, L.a).concat(shuffle(FORK.nearKinds.slice(), rng), shuffle(far, rng), main.slice(L.a));
  }

  // 仕掛け（梅の実・噴火・火口）と分かれ道を入れて数える。暗闇は数に効かない（マスを選ばないので）。
  // ✎ 分かれ道では近道と遠回りを半々で選ぶと置く（人の選び方は分からないので仮定）
  function simPlay(nMasu, n, ratios, rng, g, fork) {
    const L = layoutFor(nMasu, fork);
    const board = simBoard(nMasu, ratios, rng, L);
    const gim = g && (g.kind === '梅の実' || g.kind === '火山') ? g : null;
    const crater = craterIndex(L, gim);
    if (crater >= 0) board[crater] = '火口';
    const nt = routeLen(L, 'near');
    const pos = new Array(n).fill(-1), route = new Array(n).fill(null);
    const turns = new Array(n).fill(0);
    const shot = new Array(n).fill(0);
    const takara = new Array(n).fill(0);
    const extraCard = new Array(n).fill(0), extraShot = new Array(n).fill(0), extraGui = new Array(n).fill(0), hand = new Array(n).fill(0);
    const plums = new Set();
    let sec = 0, round = 0, erupted = 0, eruptions = 0, picks = 0, nearPicks = 0;
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const at = (p) => cellIdx(L, pos[p], route[p]);
    const goal = (p) => pos[p] >= routeLen(L, route[p]);
    const prog = (p) => progressOn(L, pos[p], route[p]);
    const result = () => {
      const r = { min: sec / 60, turns: mean(turns), shot: mean(shot), takara: mean(takara) };
      Object.assign(r, { card: r.takara + mean(extraCard), extraShot: mean(extraShot), extraGui: mean(extraGui), eruptions });
      if (L.nn) r.nearShare = picks ? nearPicks / picks : 0;
      return r;
    };
    const stop = (p, k) => { sec += JIKAN[k]; if (k === 'ショット') shot[p]++; if (k === '宝箱') { takara[p]++; hand[p]++; } };
    const back = (p, s, floor) => { pos[p] = Math.max(floor, pos[p] - s); if (pos[p] < L.a) route[p] = null; };
    const craterEvent = (p) => {
      const d = randInt(rng, 1, 6);
      sec += GIM_SEC.crater[d];
      if (d === 1) extraShot[p]++;
      else if (d === 2) extraShot[randInt(rng, 0, n - 1)]++; // 全員でじゃんけん。負けた1人（本人も入る）
      else if (d === 3) for (let q = 0; q < n; q++) extraGui[q]++;
      else if (d === 4) for (let q = 0; q < n; q++) back(q, 2, -1);
      else if (d === 5) { if (hand[p] > 0) hand[p]--; else extraShot[p]++; }
      else { extraCard[p]++; hand[p]++; }
    };
    // 前へ進む。分かれ道を越えるなら道を選ぶ。火口を越えるなら火口で止まる（必ず止まる）
    const forward = (p, s) => {
      if (L.nn && route[p] === null && pos[p] < L.a && pos[p] + s >= L.a) { route[p] = rng() < 0.5 ? 'near' : 'far'; picks++; if (route[p] === 'near') nearPicks++; }
      if (crater >= 0) { const cp = pathPos(L, crater, route[p] || 'near'); if (pos[p] < cp && pos[p] + s >= cp) { pos[p] = cp; return true; } }
      pos[p] += s;
      return false;
    };
    const erupt = () => {
      if (!gim || !gim.eruptAt) return;
      let lead = -1;
      for (let q = 0; q < n; q++) lead = Math.max(lead, prog(q));
      while (erupted < gim.eruptAt.length && lead >= nt * gim.eruptAt[erupted]) { erupted++; eruptions++; sec += GIM_SEC.erupt; for (let q = 0; q < n; q++) extraShot[q]++; }
    };
    for (let guard = 0; guard < 100000; guard++) {
      for (let p = 0; p < n; p++) {
        sec += KIHON; turns[p]++;
        if (forward(p, randInt(rng, 1, 6))) { craterEvent(p); erupt(); continue; }
        if (goal(p)) return result();
        const k = board[at(p)];
        stop(p, k);
        if (k === '進む' || k === '戻る') {
          const s = randInt(rng, 1, 3);
          if (k === '進む') { if (forward(p, s)) { craterEvent(p); erupt(); continue; } } else back(p, s, 0);
          if (goal(p)) return result();
          const k2 = board[at(p)];
          if (k2 === '火口') { craterEvent(p); erupt(); continue; }
          if (k2 !== '進む' && k2 !== '戻る') stop(p, k2);
        }
        if (gim && plums.has(at(p))) { plums.delete(at(p)); extraCard[p]++; hand[p]++; sec += GIM_SEC.plumGet; }
        erupt();
      }
      round++;
      if (gim && gim.kind === '梅の実' && round % (gim.every || 1) === 0) {
        let last = Infinity;
        const occ = [];
        for (let q = 0; q < n; q++) { last = Math.min(last, prog(q)); occ.push(at(q)); }
        const cand = [];
        for (let i = 0; i < board.length; i++) if (cellProgress(L, i) > last && !plums.has(i) && board[i] !== '進む' && board[i] !== '戻る' && board[i] !== '火口' && occ.indexOf(i) < 0) cand.push(i);
        if (cand.length) { plums.add(cand[randInt(rng, 0, cand.length - 1)]); sec += GIM_SEC.plumDrop; }
      }
    }
    return result();
  }

  function average(nMasu, n, ratios, rng, K, g, fork) {
    const a = {};
    for (let i = 0; i < K; i++) {
      const r = simGame(nMasu, n, ratios, rng, g, fork);
      for (const k in r) a[k] = (a[k] || 0) + r[k];
    }
    for (const k in a) a[k] /= K;
    return a;
  }

  // 平均の時間が目安を初めて超えるマスの数（時間はマスの数とともに増えるので2分探索）。分かれ道があるときは本線のマスの数
  function masuFor(targetMin, n, ratios, rng, K, g, fork) {
    let lo = fork ? 10 : 6, hi = 150, best = null;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      const a = average(m, n, ratios, rng, K, g, fork);
      if (a.min >= targetMin) { best = { nMasu: m, est: a }; hi = m - 1; } else lo = m + 1;
    }
    if (!best) best = { nMasu: 150, est: average(150, n, ratios, rng, K, g, fork) };
    return best;
  }

  function bisect(lo, hi, iters, enough) {
    // enough(x) が true になる一番小さい x を探す
    let ans = hi;
    for (let i = 0; i < iters; i++) {
      const mid = (lo + hi) / 2;
      if (enough(mid)) { ans = mid; hi = mid; } else lo = mid;
    }
    return ans;
  }

  // 人数とステージから、ショットと宝箱の比率と、30分に合うマスの数を決める
  // fork（分かれ道）は、false を渡したときだけ無し（12/11 から3つのステージ全部に1つ）
  function planBoard(settings, stageKey, n, rng, K, fork) {
    K = K || 250;
    rng = rng || Math.random;
    fork = fork !== false;
    const stage = settings.stages[stageKey];
    const target = settings.targetMin;
    const g = stage.gimmick || null;
    // 比率を探すときと最後に数えるときに同じ乱数の列を使う（数えるたびのぶれで、探した比率が目標を割らないように）
    const seed = Math.floor(rng() * 4294967296);
    const est = (ratios) => masuFor(target, n, ratios, makeRng(seed), K, g, fork);
    let takaraR = stage.cardTarget > 0 ? (TAKARA_START[n] || 0.15) : 0;
    let shotR = 0;
    // ショットの目標は、本線のショットのマスと近道のショットのマスを合わせて数える
    const findShot = () => {
      if (stage.shotTarget <= 0) return 0;
      return bisect(0, Math.max(0, 0.95 - takaraR), 7, (r) => est(ratiosFor(stage, r, takaraR)).est.shot >= stage.shotTarget);
    };
    // カードの目標は、宝箱と仕掛け（梅の実・火口の6）でもらう分を合わせて数える
    const findTakara = () => {
      if (stage.cardTarget <= 0) return 0;
      return bisect(0, Math.max(0, Math.min(0.5, 0.95 - shotR)), 6, (r) => est(ratiosFor(stage, shotR, r)).est.card >= stage.cardTarget);
    };
    // ショットを減らすと長い種類のマスが増えて番の数が減り、カードも減る（ゆるめ）ので、交互に2回ずつ合わせる。最後はショットに合わせる
    shotR = findShot();
    takaraR = findTakara();
    shotR = findShot();
    takaraR = findTakara();
    shotR = findShot();
    const ratios = ratiosFor(stage, shotR, takaraR);
    const m = est(ratios);
    return { stageKey, n, shotR, takaraR, nMasu: m.nMasu, est: m.est, ratios, gimmick: g, fork };
  }

  // ---------- 盤を作る ----------
  // 動くマスの行き先は動くマスにしない・戻る先はスタートより前に出ない（前の紙の盤 11/27 の決まり）
  // 火山のステージでは、盤の決まった所（craterAt）を火口のマスにする。火口は動くマスにしない
  // g は渡したときだけ使う。L（分かれ道の並び）を渡さなければ一本道
  function makeBoard(plan, rng, g, L) {
    L = L || layoutFor(plan.nMasu, false);
    const count = makeCounts(plan.nMasu, plan.ratios);
    const kinds = [];
    for (const k in count) for (let i = 0; i < count[k]; i++) kinds.push(k);
    const far = [];
    if (L.nn) { const fc = makeCounts(L.nf, farRatios(plan.ratios)); for (const k in fc) for (let i = 0; i < fc[k]; i++) far.push(k); }
    const crater = craterIndex(L, g);
    const put = () => {
      shuffle(kinds, rng);
      const ks = L.nn ? kinds.slice(0, L.a).concat(shuffle(FORK.nearKinds.slice(), rng), shuffle(far.slice(), rng), kinds.slice(L.a)) : kinds.slice();
      const board = ks.map((k) => ({ kind: k, step: UGOKU.includes(k) ? randInt(rng, 1, 3) : 0 }));
      if (crater >= 0) board[crater] = { kind: '火口', step: 0 };
      return board;
    };
    for (let attempt = 0; attempt < 500; attempt++) {
      const board = put();
      if (boardOk(board, L)) return board;
    }
    // 500回で並ばなければ、ぶつかる動くマスをぐいに替える（人数・比率が極端なときだけ）
    const board = put();
    for (let i = 0; i < board.length; i++) if (!cellOk(board, i, L)) board[i] = { kind: 'ぐい', step: 0 };
    return board;
  }
  // 動くマスの行き先：スタートより前に出ない・行き先が動くマスでない。分かれ道の前後のマスは、2本の道のどちらで数えても守る
  function cellOk(board, i, L) {
    const c = board[i];
    if (!UGOKU.includes(c.kind)) return true;
    L = L || layoutFor(board.length, false);
    for (const route of ['near', 'far']) {
      const pp = pathPos(L, i, route);
      if (pp === null) continue;
      const to = pp + (c.kind === '進む' ? c.step : -c.step);
      if (to < 0) return false;
      if (to >= routeLen(L, route)) continue; // ゴール
      if (UGOKU.includes(board[cellIdx(L, to, route)].kind)) return false;
    }
    return true;
  }
  function boardOk(board, L) {
    for (let i = 0; i < board.length; i++) if (!cellOk(board, i, L)) return false;
    return true;
  }

  // ---------- 文 ----------
  // ショットなし（12/10 ③）：ショットを全部ぐいに置き換える（マス・カード・罰とも）
  // 2人で遊ぶとき、ほかの人が1人しかいないのに「好きな人」「相談して」と書かない（12/11）
  const FOR_TWO = [['ほかの人が相談して', '相手が'], ['好きな人を1人指名。その人が', '相手が'], ['好きな人を指名して', '相手が'], ['好きな人', '相手']];
  function forTwo(game, text) {
    if (!game || !game.players || game.players.length !== 2) return text;
    for (const [a, b] of FOR_TWO) text = text.split(a).join(b);
    return text;
  }
  function S(game, text) {
    if (!game || game.shotOn) return text;
    return text.replace(/ショット1杯/g, 'ぐい').replace(/ショット/g, 'ぐい');
  }

  const CELL = {
    'ぐい': { title: 'ぐい', icon: '🍺', short: 'ぐい', text: 'ぐい！手元のお酒を好きなだけ（量は自由）' },
    'ショット': { title: 'ショット', icon: '🥃', short: 'ショット', text: 'ショット1杯' },
    '飲みゲーム': { title: '飲みゲーム', icon: '🎮', short: 'ゲーム', text: 'みんなで飲みゲーム。種目は携帯がサイコロで決める。負けた人がショット' },
    'エピソード': { title: 'エピソード', icon: '💬', short: '話', text: 'とっておきの話を1つ。すべったら（場が笑わなかったら）ぐい' },
    '恥ずかしい話': { title: '恥ずかしい話', icon: '🙈', short: '恥', text: '恥ずかしい話を1つ。話せなければショット' },
    '何でも質問': { title: '何でも質問', icon: '🎤', short: '質問', text: 'ほかの人が相談して何でも1つ質問。答えられなければショット' },
    'サイコロ': { title: 'サイコロの目で変わる', icon: '🎲', short: '運', text: 'もう1回振る。1・2：ショット／3・4：ぐい／5・6：3マス進む' },
    '指名': { title: '指名', icon: '👉', short: '指名', text: '好きな人を1人指名。その人がショット1杯' }, // 12/11 にやめた。前にしまった試合の盤のために残す
    '進む': { title: '追い風', icon: '⏩', short: '進む', text: '追い風！{n}マス進む' },
    '戻る': { title: '落とし穴', icon: '⏪', short: '戻る', text: '落とし穴！{n}マス戻る' },
    '宝箱': { title: '宝箱', icon: '🎁', short: '宝箱', text: '宝箱！カードを1枚引く（本人だけが見る）' },
    '何もない': { title: 'ひと休み', icon: '☁️', short: '休み', text: '何も起きない' },
    // テキーラ火山の火口（12/10「噴火と、別で火口のますを作る」）。目は紙の盤の火山を1人1コマに読み替えた（私の読み）。
    // 4 は紙の盤では「噴火」だが、別に作る噴火と名前がかぶるので「地鳴り」にした（中身は同じ・私の判断）
    '火口': { title: 'テキーラ火山の火口', icon: '🌋', short: '火口', text: '必ず止まる。サイコロを振る。1：ショット1杯／2：全員でじゃんけん。負けた人がショット1杯／3：全員ぐい／4：地鳴りで全員2マス戻る／5：カードを1枚なくす（無ければショット1杯）／6：カードを1枚もらう' },
  };
  const HIDDEN_VIEW = { title: '暗闇', icon: '🌑', short: '？', text: '暗くて見えない。止まると分かる' };
  function cellView(game, cell) {
    const c = CELL[cell.kind];
    let kind = cell.kind;
    let title = c.title, icon = c.icon, short = c.short, text = c.text.replace('{n}', cell.step);
    if (!game.shotOn && kind === 'ショット') { title = 'ぐい'; icon = '🍺'; short = 'ぐい'; text = CELL['ぐい'].text; }
    if (kind === '進む' || kind === '戻る') short = (kind === '進む' ? '+' : '−') + cell.step;
    return { title: S(game, title), icon, short: S(game, short), text: S(game, forTwo(game, text)) };
  }
  // 盤の i マス目の見え方。暗闇でまだ誰も止まっていないマスは「？」
  function cellViewAt(game, i) {
    if (isHidden(game, i)) return Object.assign({}, HIDDEN_VIEW);
    return cellView(game, game.board[i]);
  }

  // 飲みゲームの表（前の紙の盤の盤の端の表・サイコロで決める）
  const GAMES = ['イントロドン', '山手線ゲーム', 'どすこい', 'たけのこニョッキ', 'じゃんけん', '外来語禁止'];

  // ---------- カード（12/10「カードは叩き台のまま」） ----------
  // 守り5割・攻め3割・トリッキー2割。種類の中の重みは前の紙の盤の枚数
  const CARDS = {
    '盾': { type: '守り', w: 4, text: '自分のショットを1回なしにする（自動）' },
    'ライムひと切れ': { type: '守り', w: 5, text: '自分のショットを、ぐいに軽くする（自動）' },
    '黙秘権': { type: '守り', w: 2, text: '話す・質問に答えるマスを1回パスする（自動）' },
    'ロープ': { type: '守り', w: 1, text: '戻るマスや戻される効果を1回なしにする（自動）' },
    '跳ね返しの鏡': { type: '守り', w: 1, text: '自分に使われた攻めのカードを、使った人に返す（自動）' },
    'テキーラの差し入れ': { type: '攻め', w: 3, target: true, text: '好きな人にショット1杯' },
    '向かい風': { type: '攻め', w: 2, target: true, text: '好きな人を2マス戻す' },
    '眠り': { type: '攻め', w: 2, target: true, text: '好きな人の次の番を1回休みにする' },
    '尋問': { type: '攻め', w: 2, target: true, text: '好きな人に何でも1つ質問。答えなければショット' },
    '振り直し': { type: 'トリッキー', w: 3, target: false, text: '振る前に使う。出た目が気に入らなければ1回振り直せる' },
    '双子のサイコロ': { type: 'トリッキー', w: 1, target: false, text: 'サイコロを2個振って、好きな方の目で進む' },
    '入れ替えの魔法': { type: 'トリッキー', w: 1, target: true, text: '好きな人とコマの場所を入れ替える' },
  };
  const TYPE_W = { '守り': 0.5, '攻め': 0.3, 'トリッキー': 0.2 };
  function cardText(game, name) { return S(game, forTwo(game, CARDS[name].text)); }
  function deckFor(game) {
    // ショットなしのとき、ライムひと切れ（ショットをぐいに軽くする）は意味が無いので抜き、重みは盾へ（私の判断）
    const names = Object.keys(CARDS).filter((k) => game.shotOn || k !== 'ライムひと切れ');
    const w = {};
    for (const k of names) {
      const t = CARDS[k].type;
      const tw = names.filter((x) => CARDS[x].type === t).reduce((a, x) => a + CARDS[x].w + (!game.shotOn && x === '盾' ? CARDS['ライムひと切れ'].w : 0), 0);
      w[k] = TYPE_W[t] * (CARDS[k].w + (!game.shotOn && k === '盾' ? CARDS['ライムひと切れ'].w : 0)) / tw;
    }
    return w;
  }
  function drawCardName(game, rng) {
    const w = deckFor(game);
    let x = rng() * Object.values(w).reduce((a, b) => a + b, 0);
    for (const k in w) { x -= w[k]; if (x <= 0) return k; }
    return Object.keys(w)[0];
  }

  // ---------- ゲームの状態 ----------
  const COLORS = ['#ff5a5f', '#2d9cdb', '#6fcf52', '#f6c343'];

  // opts.gimmick（ステージの仕掛け）を渡したときだけ仕掛けが入る。画面 ui.js は 12/10 夜の作り直しから渡す
  // 分かれ道は opts.fork === false のときだけ無し（plan.nMasu は本線のマスの数）
  function newGame(opts) {
    const rng = opts.rng || Math.random;
    const plan = opts.plan;
    const g = opts.gimmick || null;
    const L = layoutFor(plan.nMasu, opts.fork !== false);
    const game = {
      v: 2,
      stageKey: opts.stageKey,
      shotOn: opts.shotOn !== false,
      plan: { nMasu: plan.nMasu, shotR: plan.shotR, takaraR: plan.takaraR, ratios: plan.ratios, est: plan.est },
      lay: L,
      board: makeBoard(plan, rng, g, L),
      round: 0, // 何回り目か（全員が1回ずつ番を終えると1つ増える）
      players: opts.names.map((name, i) => ({
        name, color: COLORS[i % COLORS.length], pos: -1, route: null, hand: [], skip: 0,
        stat: { shot: 0, gui: 0, blocked: 0, cards: 0, turns: 0 },
      })),
      cur: 0,
      phase: 'kanpai', // kanpai → turn → over
      usedCard: false, // この番にカードを使ったか（1回の番に1枚・私の判断）
      armed: { reroll: false, twin: false },
      winner: null, punished: [],
      startedAt: Date.now(),
    };
    game.gim = setupGim(game, g);
    return game;
  }

  // ---------- ステージの仕掛け（12/10・数は 12/10 夜の決裁 D1〜D3） ----------
  function setupGim(game, g) {
    if (!g) return null;
    const L = game.lay;
    const nMain = L.a + L.d;
    if (g.kind === '梅の実') return { kind: g.kind, every: g.every || 1, plums: [], lastDrop: -1 };
    // ✎ 暗闇は本線の真ん中の3分の1だけ（本線の番号で持つ）。分かれ道の2本は暗くしない（ボタンに中身を書くため）
    if (g.kind === '暗闇') return { kind: g.kind, from: Math.floor(nMain * g.from), to: Math.floor(nMain * g.to), revealed: [] };
    if (g.kind === '火山') return { kind: g.kind, eruptAt: (g.eruptAt || []).slice(), erupted: 0, crater: craterIndex(L, g) };
    return null;
  }
  // 暗闇：まだ誰も止まっていない真ん中のマスは見えない。止まったら見えたままになる（i は盤の番号）
  function isHidden(game, i) {
    const m = game.gim;
    if (!m || m.kind !== '暗闇') return false;
    const k = mainIdx(game.lay, i);
    return k >= m.from && k < m.to && m.revealed.indexOf(i) < 0;
  }
  function reveal(game, i) {
    if (!isHidden(game, i)) return false;
    game.gim.revealed.push(i);
    return true;
  }
  // コマの立つマス（盤の番号。スタートとゴールは -1）・ゴールしたか・残り・進み具合
  function cellOf(game, pi) { const p = game.players[pi]; return cellIdx(game.lay, p.pos, p.route); }
  function atGoal(game, pi) { const p = game.players[pi]; return p.pos >= routeLen(game.lay, p.route); }
  function remainOf(game, pi) { const p = game.players[pi]; return remainOn(game.lay, p.pos, p.route); }
  function progressOf(game, pi) { const p = game.players[pi]; return progressOn(game.lay, p.pos, p.route); }
  function hasFork(game) { return !!(game.lay && game.lay.nn); }
  // 前へ進む歩数。分かれ道を越えるなら手前のマスで止まり（fork）、道を選んでから残り（rest）を進む。
  // 火口を越えるなら火口で止まる（必ず止まる）。戻るときはそのまま
  function forwardSteps(game, pi, d) {
    const m = game.gim;
    const L = game.lay;
    const p = game.players[pi];
    if (d > 0 && L.nn && p.route === null && p.pos < L.a && p.pos + d >= L.a) {
      const steps = L.a - 1 - p.pos;
      return { steps, crater: false, fork: true, rest: d - steps };
    }
    if (d > 0 && m && m.kind === '火山' && m.crater >= 0) {
      const cp = pathPos(L, m.crater, p.route || 'near');
      if (p.pos < cp && p.pos + d >= cp) return { steps: cp - p.pos, crater: true, fork: false, rest: 0 };
    }
    return { steps: d, crater: false, fork: false, rest: 0 };
  }
  // 分かれ道で道を選ぶ（'near' 近道・'far' 遠回り）
  function chooseRoute(game, pi, route) {
    if (route !== 'near' && route !== 'far') throw new Error('道は near か far');
    game.players[pi].route = route;
  }
  // 分かれ道の2本のマス（盤の番号）
  function forkCells(game, route) {
    const L = game.lay;
    const out = [];
    if (!L.nn) return out;
    const from = route === 'far' ? L.a + L.nn : L.a, len = route === 'far' ? L.nf : L.nn;
    for (let i = 0; i < len; i++) out.push(from + i);
    return out;
  }
  // 噴火まで先頭があと何マスか（噴火したあとは -1）
  function eruptRest(game) {
    const m = game.gim;
    if (!m || m.kind !== '火山' || m.erupted >= m.eruptAt.length) return -1;
    const th = routeLen(game.lay, 'near') * m.eruptAt[m.erupted];
    const lead = Math.max(...game.players.map((p, i) => progressOf(game, i)));
    return Math.max(0, Math.ceil(th - lead));
  }
  // カードを1枚もらう（梅の実・火口の6）。本人だけが見る画面は画面の側が出す
  function giveCard(game, pi, rng) {
    const name = drawCardName(game, rng || Math.random);
    game.players[pi].hand.push(name);
    game.players[pi].stat.cards++;
    return name;
  }
  // 梅の実：止まったマスに実があれば拾う（true を返す。カードは giveCard で渡す）
  function pickPlum(game, pi) {
    const m = game.gim;
    if (!m || m.kind !== '梅の実') return false;
    const k = m.plums.indexOf(cellOf(game, pi));
    if (k < 0) return false;
    m.plums.splice(k, 1);
    return true;
  }
  // 梅の実：いちばん後ろの人より前（進み具合で比べる）の、動くマスでも人のいるマスでもない所に1つ落とす
  function dropPlum(game, rng) {
    const m = game.gim;
    const L = game.lay;
    const n = game.board.length;
    const last = Math.min(...game.players.map((p, q) => progressOf(game, q)));
    const occ = game.players.map((p, q) => cellOf(game, q));
    const cand = [];
    for (let i = 0; i < n; i++) {
      if (cellProgress(L, i) <= last) continue;
      if (m.plums.indexOf(i) >= 0 || UGOKU.includes(game.board[i].kind) || game.board[i].kind === '火口') continue;
      if (occ.indexOf(i) >= 0) continue;
      cand.push(i);
    }
    if (!cand.length) return -1;
    const i = cand[randInt(rng || Math.random, 0, cand.length - 1)];
    m.plums.push(i);
    m.lastDrop = i;
    return i;
  }
  // 番を次の人へ（nextTurn）。一回りが終わったら、回りで起きる仕掛け（梅の実）を動かす
  function advanceTurn(game, rng) {
    const before = game.round || 0;
    const msgs = nextTurn(game);
    const m = game.gim;
    if (m && m.kind === '梅の実') {
      for (let r = before + 1; r <= (game.round || 0); r++) {
        if (r % m.every !== 0) continue;
        const i = dropPlum(game, rng);
        if (i >= 0) msgs.push('梅の実が1つ落ちた'); // 落ちたマスは game.gim.lastDrop
      }
    }
    return msgs;
  }
  // 噴火：先頭の人が盤の決まった所（eruptAt）を初めて越えたら、全員ショット1杯。守りのカードは効く
  function checkEruption(game) {
    const m = game.gim;
    if (!m || m.kind !== '火山') return [];
    const n = routeLen(game.lay, 'near');
    const lead = Math.max(...game.players.map((p, i) => progressOf(game, i)));
    const msgs = [];
    while (m.erupted < m.eruptAt.length && lead >= n * m.eruptAt[m.erupted]) {
      m.erupted++;
      msgs.push(S(game, 'テキーラ火山が噴火！全員ショット1杯'));
      for (let q = 0; q < game.players.length; q++) msgs.push(...drinkShot(game, q));
    }
    return msgs;
  }
  // 火口のマス：サイコロの目 d で決まる。follow は画面がもう1手聞くもの（じゃんけんで負けた人・本人だけが見るカード）
  const CRATER_FACE = { 1: 'ショット1杯', 2: 'じゃんけんで負けた人がショット1杯', 3: '全員ぐい', 4: '地鳴り', 5: '溶岩', 6: '火山の贈り物' };
  function craterRoll(game, pi, d, rng) {
    const p = game.players[pi];
    const msgs = [];
    let follow = null;
    if (d === 1) msgs.push(...drinkShot(game, pi));
    else if (d === 2) follow = { kind: 'じゃんけん', who: pi };
    else if (d === 3) for (let q = 0; q < game.players.length; q++) msgs.push(...drinkGui(game, q));
    else if (d === 4) {
      for (let q = 0; q < game.players.length; q++) {
        const pl = game.players[q];
        if (pl.pos < 0) continue;
        if (take(game, q, 'ロープ')) msgs.push(`${pl.name}さんのロープが発動！戻らない`);
        else { moveBy(game, q, -2); msgs.push(`${pl.name}さんが2マス戻る`); }
      }
    } else if (d === 5) {
      if (p.hand.length) { p.hand.splice(randInt(rng || Math.random, 0, p.hand.length - 1), 1); msgs.push(`${p.name}さんのカードが1枚、溶岩に落ちた`); }
      else msgs.push(...drinkShot(game, pi));
    } else follow = { kind: 'カード', who: pi };
    return { face: S(game, `${d}：${CRATER_FACE[d]}`), msgs, follow };
  }

  function other(game, pi) { return game.players.map((p, i) => i).filter((i) => i !== pi); }
  function has(game, pi, card) { return game.players[pi].hand.indexOf(card); }
  function take(game, pi, card) { const i = has(game, pi, card); if (i >= 0) game.players[pi].hand.splice(i, 1); return i >= 0; }

  // 飲む。守りのカードは自動（12/10）。ショットには 盾 → ライムひと切れ の順
  // ショットなしのときは全部ぐいで、盾はどのぐいにも効く（私の判断）
  function drinkShot(game, pi) {
    const p = game.players[pi];
    if (take(game, pi, '盾')) { p.stat.blocked++; return [S(game, `${p.name}さんの盾が発動！ショットはなし`)]; }
    if (game.shotOn && take(game, pi, 'ライムひと切れ')) { p.stat.gui++; return [`${p.name}さんのライムひと切れが発動！ショットがぐいに`]; }
    if (game.shotOn) { p.stat.shot++; return [`${p.name}さんがショット1杯`]; }
    p.stat.gui++; return [`${p.name}さんがぐい`];
  }
  function drinkGui(game, pi) {
    const p = game.players[pi];
    if (!game.shotOn && take(game, pi, '盾')) { p.stat.blocked++; return [`${p.name}さんの盾が発動！ぐいはなし`]; }
    p.stat.gui++; return [`${p.name}さんがぐい`];
  }
  function useSilence(game, pi) {
    if (take(game, pi, '黙秘権')) return [`${game.players[pi].name}さんの黙秘権が発動！このマスはパス`];
    return null;
  }

  // 動く。ゴールはぴったりでなくてよい。戻るときはスタート（-1）より前に出ない。
  // 戻って分かれ道より手前に出たら道は消える（次に越えるときにまた選ぶ）。道を選ばずに分かれ道は越えない（手前で止まる）
  function moveBy(game, pi, delta) {
    const p = game.players[pi];
    const L = game.lay;
    const end = routeLen(L, p.route); // ゴール
    let to = Math.max(-1, Math.min(end, p.pos + delta));
    if (L.nn && p.route === null && to >= L.a) to = L.a - 1;
    p.pos = to;
    if (to < L.a) p.route = null;
    return { pos: to, goal: to >= routeLen(L, p.route) };
  }

  // 攻め・トリッキーのカードを使う。戻り値：{msgs, follow}（follow は画面がもう1手聞くもの）
  function useCard(game, pi, card, target) {
    const p = game.players[pi];
    if (!take(game, pi, card)) return { msgs: ['そのカードは持っていません'], follow: null };
    game.usedCard = true;
    const msgs = [`${p.name}さんが「${card}」を使った！` + (target !== undefined && target !== null ? `（相手：${game.players[target].name}さん）` : '')];
    let to = target;
    if (CARDS[card].type === '攻め' && to !== undefined && to !== null && take(game, to, '跳ね返しの鏡')) {
      msgs.push(`${game.players[to].name}さんの跳ね返しの鏡が発動！${p.name}さんに返ってきた`);
      to = pi;
    }
    let follow = null;
    if (card === 'テキーラの差し入れ') msgs.push(...drinkShot(game, to));
    else if (card === '向かい風') {
      if (take(game, to, 'ロープ')) msgs.push(`${game.players[to].name}さんのロープが発動！戻らない`);
      else { moveBy(game, to, -2); msgs.push(`${game.players[to].name}さんが2マス戻る`); }
    } else if (card === '眠り') { game.players[to].skip += 1; msgs.push(`${game.players[to].name}さんは次の番を1回休み`); }
    else if (card === '尋問') {
      const s = useSilence(game, to);
      if (s) msgs.push(...s);
      else follow = { kind: '尋問', who: to };
    } else if (card === '振り直し') { game.armed.reroll = true; msgs.push('このあと出た目が気に入らなければ、1回振り直せる'); }
    else if (card === '双子のサイコロ') { game.armed.twin = true; msgs.push('このあとサイコロを2個振って、好きな方の目で進む'); }
    else if (card === '入れ替えの魔法') {
      // ✎ 場所と道を入れ替える
      const P = game.players[pi], Q = game.players[target];
      const a = P.pos, ra = P.route;
      P.pos = Q.pos; P.route = Q.route; Q.pos = a; Q.route = ra;
      msgs.push(`${p.name}さんと${game.players[target].name}さんのコマが入れ替わった`);
    }
    return { msgs, follow };
  }

  // 番を次の人へ。休みの人は飛ばす（休みは1回で消える）
  function nextTurn(game) {
    const msgs = [];
    game.usedCard = false;
    game.armed = { reroll: false, twin: false };
    for (let i = 0; i < game.players.length * 3; i++) {
      game.cur = (game.cur + 1) % game.players.length;
      if (game.cur === 0) game.round = (game.round || 0) + 1;
      const p = game.players[game.cur];
      if (p.skip > 0) { p.skip -= 1; msgs.push(`${p.name}さんは眠っているので1回休み`); continue; }
      break;
    }
    return msgs;
  }

  // 1人目がゴールしたら終わり。いちばん後ろの人がショット1杯（同じ位置なら全員・私の判断）。守りのカードは罰にも効く（私の判断）
  // ✎ いちばん後ろ＝ゴールまでの残りがいちばん多い人（道を選ぶ前は近道で数える）
  function finish(game, winner) {
    game.phase = 'over';
    game.winner = winner;
    const rest = other(game, winner);
    const maxRem = Math.max(...rest.map((i) => remainOf(game, i)));
    game.punished = rest.filter((i) => remainOf(game, i) === maxRem);
    const msgs = [`${game.players[winner].name}さんがゴール！`];
    for (const i of game.punished) {
      msgs.push(`罰：いちばん後ろは${game.players[i].name}さん → ` + drinkShot(game, i).join(' '));
    }
    return msgs;
  }

  function nameList(game) { return game.players.map((p) => p.name); }

  const api = {
    makeRng, randInt, shuffle, KIHON, JIKAN, UGOKU, OTHER_KINDS, DEFAULT_SETTINGS, STAGE_KEYS, TAKARA_START, GIM_SEC,
    ratiosFor, makeCounts, simGame, simPlay, average, masuFor, planBoard, makeBoard, boardOk, cellOk, craterIndex,
    FORK, layoutFor, routeLen, cellIdx, pathPos, remainOn, progressOn, cellProgress, mainIdx, farRatios,
    cellOf, atGoal, remainOf, progressOf, hasFork, chooseRoute, forkCells, eruptRest,
    S, forTwo, CELL, cellView, cellViewAt, GAMES, CARDS, deckFor, drawCardName, cardText, COLORS,
    newGame, other, has, take, drinkShot, drinkGui, useSilence, moveBy, useCard, nextTurn, finish, nameList,
    setupGim, isHidden, reveal, forwardSteps, giveCard, pickPlum, dropPlum, advanceTurn, checkEruption, CRATER_FACE, craterRoll,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sugo = api;
})(typeof window !== 'undefined' ? window : globalThis);
