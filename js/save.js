/* ============================================================
 * 存档码 / 每日种子 / 统计与成就
 * 存档码：ver(1) + seed(4) + score(2) + best(2) + landings(2)
 *         + flags(1) + FNV 校验(2) = 14 字节 → base64url
 * localStorage 失败一律降级内存，不报错、不阻断 file:// 直开。
 * ============================================================ */
(function () {
  'use strict';
  var RNG = window.RNG;
  var mem = {};
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function b64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(str) {
    var s = String(str).trim().replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), out = [];
    for (var i = 0; i < bin.length; i++) out.push(bin.charCodeAt(i));
    return out;
  }
  function encode(st) {
    var seed = st.seed >>> 0, score = clamp(st.score | 0, 0, 65535);
    var best = clamp(st.best | 0, 0, 65535), land = clamp(st.landings | 0, 0, 65535);
    var b = [1, (seed >>> 24) & 255, (seed >>> 16) & 255, (seed >>> 8) & 255, seed & 255,
             (score >>> 8) & 255, score & 255, (best >>> 8) & 255, best & 255,
             (land >>> 8) & 255, land & 255, st.flags | 0];
    var h = RNG.fnv1a(b.join(','));
    b.push((h >>> 8) & 255, h & 255);
    return b64url(b);
  }
  function decode(code) {
    try {
      var b = unb64url(code);
      if (b.length !== 14 || b[0] !== 1) return null;
      var h = RNG.fnv1a(b.slice(0, 12).join(','));
      if (((h >>> 8) & 255) !== b[12] || (h & 255) !== b[13]) return null;
      return {
        seed: ((b[1] << 24) | (b[2] << 16) | (b[3] << 8) | b[4]) >>> 0,
        score: (b[5] << 8) | b[6], best: (b[7] << 8) | b[8],
        landings: (b[9] << 8) | b[10], flags: b[11]
      };
    } catch (e) { return null; }
  }

  var SKEY = 'skycontrol.stats.v2';
  var EMPTY = { totalLandings: 0, totalCrashes: 0, bestCombo: 0, dodges: 0, achievements: [] };
  function stats() {
    var s = {};
    try { s = JSON.parse(get(SKEY) || '{}'); } catch (e) {}
    return {
      totalLandings: s.totalLandings | 0, totalCrashes: s.totalCrashes | 0,
      bestCombo: s.bestCombo | 0, dodges: s.dodges | 0,
      achievements: Array.isArray(s.achievements) ? s.achievements.slice() : []
    };
  }
  function saveStats(s) { set(SKEY, JSON.stringify(s)); }
  function bump(field, n) {
    var s = stats(); s[field] = (s[field] | 0) + (n == null ? 1 : n); saveStats(s); return s;
  }
  function hasAchievement(id) { return stats().achievements.indexOf(id) !== -1; }
  function grant(id) {
    var s = stats();
    if (s.achievements.indexOf(id) !== -1) return false;
    s.achievements.push(id); saveStats(s); return true;
  }

  function daily() {
    var seed = RNG.dailySeed();
    var t = new Date();
    return {
      seed: seed, no: seed % 9000 + 1000,
      key: t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2)
    };
  }
  function saveRun(st) { set('skycontrol.run', encode(st)); }
  function loadRun() { return decode(get('skycontrol.run') || ''); }
  function clearRun() { set('skycontrol.run', ''); }

  window.Save = {
    encode: encode, decode: decode, daily: daily,
    stats: stats, saveStats: saveStats, bump: bump,
    hasAchievement: hasAchievement, grant: grant,
    saveRun: saveRun, loadRun: loadRun, clearRun: clearRun
  };
})();
