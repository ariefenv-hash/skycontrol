/* ============================================================
 * 触底/触顶拉伸 - AOSP17 frameworks/base/core/java/android/widget/EdgeEffect.java
 * TYPE_STRETCH，逐值对应实验田 fw_final/src/aosp/components/AospStretchList.tsx
 * 与 graphite-workshop-v3 的 Md3StretchContainer(mode='scroll') 同一档位：
 *   onPullDistance(deltaPx / height) → distance(0..1)
 *   dampStretchVector：LINEAR 0.016 / EXP 0.016 / SCROLL_DIST 0.33
 *   scaleY = 1 + |stretchVec|*1.35 + |distance|*1.35*0.01（上限 ≈ +5.7%）
 *   回弹 ω=24.657 / ζ=0.98 近临界；静止 140ms 视为抬手
 *   只有 scaleY 锚点拉伸，无 translateY；静止不写 transform / will-change
 * ============================================================ */
(function () {
  'use strict';
  var K = Object.freeze({
    LINEAR: 0.016, EXP: 0.016, SCROLL_DIST: 0.33,
    OMEGA: 24.657, ZETA: 0.98, INTENSITY: 1.35
  });
  var STIFFNESS = K.OMEGA * K.OMEGA;
  var SPRING_C = 2 * K.ZETA * Math.sqrt(STIFFNESS);

  function dampStretchVector(distance) {
    var sign = distance >= 0 ? 1 : -1, abs = Math.min(1, Math.abs(distance));
    var linear = K.LINEAR * abs;
    var expScale = Math.E / K.SCROLL_DIST;
    var exp = K.EXP * (1 - Math.exp(-abs * expScale));
    return sign * (linear + exp);
  }

  function create(el, opt) {
    opt = opt || {};
    var s = {
      el: el, height: Math.max(120, el.clientHeight || 320),
      maxStretch: opt.maxStretch == null ? 1 : opt.maxStretch,
      value: 0, velocity: 0, target: 0,
      state: 'IDLE', raf: 0, releaseTimer: 0, last: performance.now(),
      reduced: false
    };
    function frame(now) {
      var dt = Math.min(0.05, Math.max(0.001, (now - s.last) / 1000));
      s.last = now;
      var steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
      for (var i = 0; i < steps; i++) {
        var a = -STIFFNESS * (s.value - s.target) - SPRING_C * s.velocity;
        s.velocity += a * h; s.value += s.velocity * h;
      }
      apply();
      if (Math.abs(s.value) < 0.0005 && Math.abs(s.velocity) < 0.01) {
        s.value = 0; s.velocity = 0; s.state = 'IDLE'; s.raf = 0; apply(); return;
      }
      s.raf = requestAnimationFrame(frame);
    }
    function kick() {
      if (s.reduced || s.raf) return;
      s.last = performance.now();
      s.raf = requestAnimationFrame(frame);
    }
    function apply() {
      if (s.reduced) { s.el.style.transform = ''; s.el.style.willChange = ''; return; }
      var abs = Math.min(1, Math.abs(s.value));
      var scaleY = 1 + Math.abs(dampStretchVector(s.value)) * K.INTENSITY + abs * K.INTENSITY * 0.01;
      var stretched = scaleY > 1.0005;
      s.el.style.transformOrigin = s.value >= 0 ? '50% 0%' : '50% 100%';
      s.el.style.transform = stretched ? 'scaleY(' + scaleY.toFixed(5) + ')' : '';
      s.el.style.willChange = stretched ? 'transform' : '';
    }
    /* deltaPx>0 触顶 / <0 触底，与真源带符号 distance 一致 */
    function onPull(deltaPx) {
      if (s.reduced) return;
      s.height = Math.max(120, s.el.clientHeight || s.height);
      var next = Math.max(-s.maxStretch, Math.min(s.maxStretch, s.value + deltaPx / s.height));
      s.value = next; s.target = next; s.velocity = 0; s.state = 'PULL';
      apply();
      if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
      clearTimeout(s.releaseTimer);
      s.releaseTimer = setTimeout(release, 140);
    }
    function release() {
      clearTimeout(s.releaseTimer); s.releaseTimer = 0;
      if (s.state !== 'PULL') return;
      s.state = 'RECEDE'; s.target = 0; kick();
    }
    function setReduced(v) {
      s.reduced = !!v;
      if (s.reduced) {
        clearTimeout(s.releaseTimer);
        if (s.raf) cancelAnimationFrame(s.raf); s.raf = 0;
        s.value = 0; s.target = 0; s.velocity = 0; s.state = 'IDLE';
      }
      apply();
    }
    return { onPull: onPull, release: release, setReduced: setReduced,
      distance: function () { return s.value; },
      scaleY: function () { if (s.reduced) return 1; var abs = Math.min(1, Math.abs(s.value));
        return 1 + Math.abs(dampStretchVector(s.value)) * K.INTENSITY + abs * K.INTENSITY * 0.01; },
      constants: K };
  }

  /* 接原生滚动：到边界后把 wheel/touch 溢出量喂给 onPull */
  function bindScroll(scrollEl, contentEl, edge) {
    var lastY = null;
    scrollEl.addEventListener('wheel', function (e) {
      var atTop = scrollEl.scrollTop <= 0, atBottom = scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 1;
      if ((atTop && e.deltaY < 0) || (atBottom && e.deltaY > 0)) {
        edge.onPull(-e.deltaY);
        e.preventDefault();
      }
    }, { passive: false });
    scrollEl.addEventListener('touchstart', function (e) { lastY = e.touches[0] ? e.touches[0].clientY : null; }, { passive: true });
    scrollEl.addEventListener('touchmove', function (e) {
      if (lastY == null || !e.touches[0]) return;
      var y = e.touches[0].clientY, dy = y - lastY; lastY = y;
      var atTop = scrollEl.scrollTop <= 0, atBottom = scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 1;
      if ((atTop && dy > 0) || (atBottom && dy < 0)) edge.onPull(dy);
    }, { passive: true });
    scrollEl.addEventListener('touchend', function () { lastY = null; edge.release(); }, { passive: true });
  }

  window.AospEdge = { create: create, bindScroll: bindScroll, dampStretchVector: dampStretchVector, constants: K };
})();
