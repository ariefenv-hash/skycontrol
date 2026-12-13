/* ============================================================
 * 种子化随机 - mulberry32 + FNV-1a，按名字派生互不干扰的子流
 * 参考：实验田 md3e-try / 调研报告 §三；算法本身无许可问题。
 * 全局唯一随机源：cave / spawn / upgrade / echo / fx 各走一支 fork。
 * ============================================================ */
(function () {
  'use strict';

  function fnv1a(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function make(seed) {
    var root = typeof seed === 'number' ? seed >>> 0 : fnv1a(String(seed));
    var f = mulberry32(root);
    var api = {
      seed: root,
      hex: function () { return ('00000000' + root.toString(16)).slice(-8); },
      next: f,
      rand: function (a, b) { return a + f() * (b - a); },
      int: function (a, b) { return Math.floor(a + f() * (b - a + 1)); },
      pick: function (arr) { return arr[Math.floor(f() * arr.length)]; },
      chance: function (p) { return f() < p; },
      /* 子流：同名同种子永远同序列，调参不会污染别的流 */
      fork: function (name) { return make(root ^ fnv1a(name)); }
    };
    return api;
  }

  function dailySeed(d) {
    var t = d || new Date();
    var key = t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate();
    return fnv1a('skycontrol/daily/' + key);
  }

  function seedFromText(s) { return fnv1a(String(s)); }

  window.RNG = { make: make, fnv1a: fnv1a, dailySeed: dailySeed, seedFromText: seedFromText };
})();
