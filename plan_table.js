/* 自動で書き出した表（盤の計画の表を書き出す.js・2026-12-10）。手で直さない */
var SUGO_PLAN_TABLE = {
 "ゆるめ": {
  "2": {
   "nMasu": 34,
   "shotR": 0.0485,
   "takaraR": 0.0625,
   "est": {
    "min": 30.68,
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
    "min": 30.32,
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
    "min": 30.82,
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
   "nMasu": 42,
   "shotR": 0.1576,
   "takaraR": 0.1094,
   "est": {
    "min": 30.5,
    "turns": 12.87,
    "shot": 2.5,
    "takara": 1.61,
    "card": 1.61,
    "extraShot": 0,
    "extraGui": 0,
    "eruptions": 0,
    "nearShare": 0.48
   }
  },
  "3": {
   "nMasu": 31,
   "shotR": 0.2505,
   "takaraR": 0.1484,
   "est": {
    "min": 31.03,
    "turns": 9.23,
    "shot": 2.63,
    "takara": 1.5,
    "card": 1.5,
    "extraShot": 0,
    "extraGui": 0,
    "eruptions": 0,
    "nearShare": 0.49
   }
  },
  "4": {
   "nMasu": 25,
   "shotR": 0.3574,
   "takaraR": 0.1875,
   "est": {
    "min": 31.78,
    "turns": 7.44,
    "shot": 2.7,
    "takara": 1.53,
    "card": 1.53,
    "extraShot": 0,
    "extraGui": 0,
    "eruptions": 0,
    "nearShare": 0.5
   }
  }
 },
 "激しめ": {
  "2": {
   "nMasu": 44,
   "shotR": 0.3152,
   "takaraR": 0.1094,
   "est": {
    "min": 30.1,
    "turns": 14.09,
    "shot": 4.01,
    "takara": 1.43,
    "card": 1.63,
    "extraShot": 1.5,
    "extraGui": 0.44,
    "eruptions": 1,
    "nearShare": 0.54
   }
  },
  "3": {
   "nMasu": 32,
   "shotR": 0.4959,
   "takaraR": 0.1465,
   "est": {
    "min": 31.59,
    "turns": 10.57,
    "shot": 4.14,
    "takara": 1.46,
    "card": 1.68,
    "extraShot": 1.52,
    "extraGui": 0.61,
    "eruptions": 1,
    "nearShare": 0.5
   }
  },
  "4": {
   "nMasu": 25,
   "shotR": 0.6635,
   "takaraR": 0.1412,
   "est": {
    "min": 30.79,
    "turns": 8.54,
    "shot": 4.15,
    "takara": 1.33,
    "card": 1.56,
    "extraShot": 1.5,
    "extraGui": 0.88,
    "eruptions": 1,
    "nearShare": 0.5
   }
  }
 }
};
if (typeof module !== 'undefined' && module.exports) module.exports = SUGO_PLAN_TABLE;
