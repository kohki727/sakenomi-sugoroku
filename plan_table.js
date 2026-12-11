/* 自動で書き出した表（盤の計画の表を書き出す.js・2026-12-11）。手で直さない */
var SUGO_PLAN_TABLE = {
 "ゆるめ": {
  "2": {
   "nMasu": 34,
   "shotR": 0.0485,
   "takaraR": 0.0625,
   "est": {
    "min": 30.59,
    "turns": 10.52,
    "shot": 1.04,
    "takara": 0.72,
    "card": 1.5,
    "extraShot": 0,
    "extraGui": 0,
    "eruptions": 0,
    "nearShare": 0.48
   }
  },
  "3": {
   "nMasu": 25,
   "shotR": 0.1002,
   "takaraR": 0.1484,
   "est": {
    "min": 30.16,
    "turns": 7.65,
    "shot": 1.25,
    "takara": 1.24,
    "card": 1.62,
    "extraShot": 0,
    "extraGui": 0,
    "eruptions": 0,
    "nearShare": 0.5
   }
  },
  "4": {
   "nMasu": 20,
   "shotR": 0.127,
   "takaraR": 0.2109,
   "est": {
    "min": 30.62,
    "turns": 6.11,
    "shot": 1.13,
    "takara": 1.28,
    "card": 1.52,
    "extraShot": 0,
    "extraGui": 0,
    "eruptions": 0,
    "nearShare": 0.49
   }
  }
 },
 "ふつう": {
  "2": {
   "nMasu": 41,
   "shotR": 0.1576,
   "takaraR": 0.1094,
   "est": {
    "min": 30.33,
    "turns": 12.62,
    "shot": 2.51,
    "takara": 1.69,
    "card": 1.69,
    "extraShot": 0,
    "extraGui": 0,
    "eruptions": 0,
    "nearShare": 0.5
   }
  },
  "3": {
   "nMasu": 31,
   "shotR": 0.2553,
   "takaraR": 0.1719,
   "est": {
    "min": 31.84,
    "turns": 9.22,
    "shot": 2.63,
    "takara": 1.66,
    "card": 1.66,
    "extraShot": 0,
    "extraGui": 0,
    "eruptions": 0,
    "nearShare": 0.49
   }
  },
  "4": {
   "nMasu": 24,
   "shotR": 0.3597,
   "takaraR": 0.1953,
   "est": {
    "min": 30.3,
    "turns": 7.15,
    "shot": 2.7,
    "takara": 1.51,
    "card": 1.51,
    "extraShot": 0,
    "extraGui": 0,
    "eruptions": 0,
    "nearShare": 0.52
   }
  }
 },
 "激しめ": {
  "2": {
   "nMasu": 42,
   "shotR": 0.3318,
   "takaraR": 0.1172,
   "est": {
    "min": 30.37,
    "turns": 13.68,
    "shot": 4.11,
    "takara": 1.47,
    "card": 1.68,
    "extraShot": 1.47,
    "extraGui": 0.43,
    "eruptions": 1,
    "nearShare": 0.5
   }
  },
  "3": {
   "nMasu": 31,
   "shotR": 0.5162,
   "takaraR": 0.1539,
   "est": {
    "min": 30.93,
    "turns": 10.24,
    "shot": 4.12,
    "takara": 1.45,
    "card": 1.68,
    "extraShot": 1.48,
    "extraGui": 0.66,
    "eruptions": 1,
    "nearShare": 0.52
   }
  },
  "4": {
   "nMasu": 25,
   "shotR": 0.6563,
   "takaraR": 0.1423,
   "est": {
    "min": 30.44,
    "turns": 8.54,
    "shot": 4.16,
    "takara": 1.32,
    "card": 1.56,
    "extraShot": 1.5,
    "extraGui": 0.87,
    "eruptions": 1,
    "nearShare": 0.5
   }
  }
 }
};
if (typeof module !== 'undefined' && module.exports) module.exports = SUGO_PLAN_TABLE;
