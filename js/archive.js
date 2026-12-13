/* ============================================================
 * 塔台手册 - AospDialog / AospTabs / AospCard 语义 + AOSP17 EdgeEffect 拉伸
 * 徽记全部取自 MDC MaterialShapes 真源 72 点形状（js/shapes.js），不是自造几何。
 * 文案属叙事扩展，不进 AOSP 基准。
 * ============================================================ */
(function () {
  'use strict';
  var SPECS = window.SPECS, Sh = window.Shapes;
  var TABS = [
    { id: 'aircraft', name: '机型' },
    { id: 'weather', name: '天气与指令' },
    { id: 'records', name: '记录' },
    { id: 'rules', name: '执勤守则' }
  ];
  var layer = null, scrollEl = null, contentEl = null, edge = null, tab = 'aircraft';

  /* 与 MDC pointsToSvgPath 同式：cx + pts[i][0] × R，统一走 WorldUtil.shapeD */
  function shapeD(id) {
    var pts = Sh.SHAPES[id] || Sh.SHAPES.oval;
    return WorldUtil.shapeD(pts, 50, 50, 44);
  }
  function glyphSVG(id, color, size) {
    return '<svg viewBox="0 0 100 100" width="' + (size || 46) + '" height="' + (size || 46) +
      '" aria-hidden="true"><path d="' + shapeD(id) + '" fill="' + color + '"/></svg>';
  }
  function P() { return window.SkyTheme ? SkyTheme.palette() : null; }
  function card(html, cls) { return '<article class="ar-card ' + (cls || '') + '">' + html + '</article>'; }
  function body(title, verse, lore, tag) {
    return '<div class="ar-body"><h3>' + title + '</h3><p class="ar-verse">' + verse + '</p>' +
      '<p class="ar-lore">' + lore + '</p>' + (tag ? '<span class="ar-tag">' + tag + '</span>' : '') + '</div>';
  }

  function renderAircraft() {
    var p = P(), seq = Sh.SEQUENCE;
    return '<p class="ar-intro">' + SPECS.HANDBOOK.aircraftIntro + '</p>' +
      SPECS.AIRCRAFT.map(function (a, i) {
        var col = i % 2 ? (p ? p.tertiary : '#8f6bff') : (p ? p.primary : '#2b86c8');
        return card('<div class="ar-glyph">' + glyphSVG(seq[i % seq.length], col) + '</div>' +
          body(a.glyph + ' ' + a.name + ' <small>' + a.key + '</small>', a.hint, a.lore,
            '+' + a.score + ' 分 · 航速 ×' + a.speedMul + (a.limit ? ' · 限时 ' + a.limit + 's' : '') +
            (a.unlockAt ? ' · ' + a.unlockAt + ' 分解锁' : '')));
      }).join('');
  }
  function renderWeather() {
    var p = P(), seq = Sh.SEQUENCE;
    var w = SPECS.WEATHER.map(function (x, i) {
      var col = i % 2 ? (p ? p.tertiary : '#8f6bff') : (p ? p.primary : '#2b86c8');
      return card('<div class="ar-glyph ar-glyph-text">' + x.glyph + '</div>' +
        body(x.name, x.hint, x.lore, '每 ' + CFG.WEATHER_EVERY + ' 次降落轮换'), 'ar-card-sm');
    }).join('');
    var c = SPECS.COMMANDS.map(function (x, i) {
      var col = p ? p.primary : '#2b86c8';
      return card('<div class="ar-glyph">' + glyphSVG(seq[(i + 3) % seq.length], col) + '</div>' +
        body(x.glyph + ' ' + x.name + ' <small>[' + x.key + ']</small>', x.hint, x.lore, '选中航班后按键'), 'ar-card-sm');
    }).join('');
    return '<p class="ar-intro">' + SPECS.HANDBOOK.weatherIntro + '</p>' + w +
      '<h4 class="ar-sub">塔台指令</h4><p class="ar-intro">' + SPECS.HANDBOOK.commandsIntro + '</p>' + c;
  }
  function renderRecords() {
    var st = Save.stats(), g = window.game;
    var ach = '<h4 class="ar-sub">成就 · ' + st.achievements.length + '/' + SPECS.ACHIEVEMENTS.length + '</h4><div class="ar-upgrid">' +
      SPECS.ACHIEVEMENTS.map(function (a) {
        var got = st.achievements.indexOf(a.id) !== -1;
        return '<div class="ar-up' + (got ? ' got' : '') + '"><b>' + a.glyph + ' ' + a.name + '</b><span>' + a.hint + '</span></div>';
      }).join('') + '</div>';
    var ms = '<h4 class="ar-sub">调度里程碑</h4><div class="ar-upgrid">' +
      SPECS.MILESTONES.map(function (m) {
        return '<div class="ar-up' + (g && g.milestones && g.milestones[m.at] ? ' got' : '') +
          '"><b>' + m.at + ' 分 · ' + m.title + '</b><span>' + m.text + '</span></div>';
      }).join('') + '</div>';
    var stat = '<div class="ar-stat">' +
      '<span>累计降落 <b>' + st.totalLandings + '</b></span>' +
      '<span>累计撞机 <b>' + st.totalCrashes + '</b></span>' +
      '<span>最佳连降 <b>×' + st.bestCombo + '</b></span>' +
      '<span>惊险规避 <b>' + st.dodges + '</b></span></div>';
    return '<p class="ar-intro">' + SPECS.HANDBOOK.intro + '</p>' + stat + ach + ms;
  }
  function renderRules() {
    var p = P(), seq = Sh.SEQUENCE;
    var ev = '<h4 class="ar-sub">空域事件 · 强度曲线</h4>' +
      '<p class="ar-intro">' + SPECS.HANDBOOK.eventsIntro + '</p><div class="ar-upgrid">' +
      SPECS.EVENTS.map(function (e) {
        return '<div class="ar-up ev-' + e.tone + '"><b>' + e.glyph + ' ' + e.name + '</b><span>' +
          e.hint + '</span></div>';
      }).join('') + '</div>';
    var codes = '<h4 class="ar-sub">四色冗余编码</h4>' +
      '<p class="ar-intro">' + SPECS.HANDBOOK.codeIntro + '</p><div class="ar-upgrid">' +
      WorldUtil.BIOMES.map(function (b, i) {
        var col = CFG.AIRPORTS[i] ? CFG.AIRPORTS[i].color : (p ? p.primary : '#2b86c8');
        return '<div class="ar-up code"><b>' + b.key + ' · ' + b.name + ' ' + b.mark +
          '</b><span>形状 ' + b.shape + ' · 纹理 ' + b.pattern + ' · 主色 ' + col + '</span></div>';
      }).join('') + '</div>';
    var layouts = '<h4 class="ar-sub">群岛布局 · 每局按种子抽一种</h4><div class="ar-upgrid">' +
      WorldUtil.LAYOUTS.map(function (l, i) {
        return '<div class="ar-up"><b>' + glyphSVG(seq[i % seq.length], p ? p.primary : '#2b86c8', 18) +
          l.name + '</b><span>' + l.hint + '</span></div>';
      }).join('') + '</div>';
    return '<p class="ar-intro">' + SPECS.HANDBOOK.rulesIntro + '</p>' +
      '<div class="ar-rule">高峰之后必有静默窗口；一次只加压一件事；灰度画面下仍能读出四座机场。首三架航班有隐形引导线，划完即淡出。</div>' +
      ev + codes + layouts;
  }

  function render() {
    contentEl.innerHTML = tab === 'aircraft' ? renderAircraft()
      : tab === 'weather' ? renderWeather()
      : tab === 'rules' ? renderRules() : renderRecords();
    document.querySelectorAll('[data-ar-tab]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.arTab === tab));
    });
    scrollEl.scrollTop = 0;
  }

  function open() {
    if (!layer) return;
    layer.hidden = false;
    var btn = document.getElementById('btn-handbook');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    render();
    if (edge && window.SkyTheme) edge.setReduced(SkyTheme.prefs().reduceMotion);
  }
  function close() {
    if (!layer) return;
    layer.hidden = true;
    var btn = document.getElementById('btn-handbook');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }
  function toggle() { layer && (layer.hidden ? open() : close()); }

  function boot() {
    layer = document.createElement('div');
    layer.id = 'archive-layer'; layer.hidden = true;
    layer.setAttribute('role', 'dialog'); layer.setAttribute('aria-modal', 'true');
    layer.setAttribute('aria-label', '塔台手册');
    layer.innerHTML = '<div class="ar-dialog">' +
      '<div class="ar-head"><h2>塔台手册</h2><button class="ae-close" id="ar-close" aria-label="关闭">×</button></div>' +
      '<div class="ae-tabs ar-tabs" id="ar-tabs" role="tablist" aria-label="手册分页"></div>' +
      '<div class="ar-scroll" id="ar-scroll"><div class="ar-content" id="ar-content"></div></div>' +
      '<div class="ar-foot">AOSP17 真源形状徽记 · M3E 组件 · EdgeEffect 触底拉伸</div>' +
      '</div>';
    document.body.appendChild(layer);
    scrollEl = layer.querySelector('#ar-scroll');
    contentEl = layer.querySelector('#ar-content');
    edge = window.AospEdge ? AospEdge.create(contentEl) : null;
    if (edge && AospEdge.bindScroll) AospEdge.bindScroll(scrollEl, contentEl, edge);
    TABS.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ae-tab'; b.dataset.arTab = t.id;
      b.setAttribute('role', 'tab'); b.textContent = t.name;
      b.onclick = function () { tab = t.id; render(); };
      layer.querySelector('#ar-tabs').appendChild(b);
    });
    layer.querySelector('#ar-close').onclick = close;
    layer.addEventListener('click', function (e) { if (e.target === layer) close(); });
    if (window.SkyTheme) SkyTheme.onChange(function () {
      if (edge) edge.setReduced(SkyTheme.prefs().reduceMotion);
      if (!layer.hidden) render();
    });
  }

  window.Handbook = { open: open, close: close, toggle: toggle, shapeD: shapeD, tabs: TABS,
    edgeDistance: function () { return edge ? edge.distance() : 0; },
    edgeScaleY: function () { return edge ? edge.scaleY() : 1; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
