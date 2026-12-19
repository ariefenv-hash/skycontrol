/* ============================================================
 * 主题层 · 实验田组件应用
 * 内核 theme/m3e-core.js 逐值取自 md3e-try 的 drop-in/aosp 真源
 * (dynamicColor.ts / monetStyleSpec.ts, AOSP android-17.0.0_r1 + MCU)
 * 与 sandtrix-vite 的 src/theme/imagePalette.ts（图片取色）。
 *
 * 组件语义对齐实验田 fw_final/src/aosp/components：
 *   AospButton / AospTabs / AospSwitch / AospSlider / AospSnackbar /
 *   AospCard / AospColorOptionTile / AospWavyProgress
 * 状态层 0.10/0.08、形状 tokens、单调缓动取自 gw_v3/src/aosp/md3Tokens.ts。
 *
 * 默认配置色只是一项偏好；上传图片取色 / 选变体 / 切明暗换啥是啥，不回落默认。
 * 纯静态、零依赖、零联网，file:// 直开可用。
 * ============================================================ */
(function () {
  'use strict';
  var C = window.M3ECore;
  if (!C) { console.error('[塔台主题] 内核未加载'); return; }

  var KEY = 'skycontrol.theme.v2';
  var DEFAULTS = { previewMode: 'three', seed: '#2B86C8', variant: 'tonal_spot', light: 'light', reduceMotion: false, volume: 0.85 };
  var prefs = loadPrefs();
  var cached = null, panelEl = null, chipsEl = null, statusEl = null, listeners = [];

  function loadPrefs() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
    return {
      previewMode: s.previewMode === 'four' ? 'four' : 'three',
      seed: s.seed || DEFAULTS.seed,
      variant: s.variant || DEFAULTS.variant,
      light: s.light || DEFAULTS.light,
      reduceMotion: !!s.reduceMotion,
      volume: s.volume == null ? DEFAULTS.volume : s.volume
    };
  }
  function savePrefs() { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {} }
  function isDark() {
    return prefs.light === 'dark' ||
      (prefs.light === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function theme() { return C.buildM3Theme(prefs.seed, prefs.variant, isDark()); }
  function rgba(hex, a) {
    var n = C.argbFromHex(hex);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* —— 派生 M3 角色 → 深渊语义调色板（canvas 与 DOM 共用一套）—— */
  function palette() {
    if (cached) return cached;
    var t = theme();
    cached = {
      bg: isDark() ? t.surface : t.surface,
      water: t.surfaceContainer,
      rock: t.primary,
      rockLit: t.primaryContainer,
      wave: t.primary,
      wave2: t.tertiary,
      core: t.tertiary,
      beacon: isDark() ? '#7DFFA8' : '#0B6E4F',
      predator: t.error,
      player: isDark() ? t.onSurface : t.onPrimary,
      ink: t.onSurface,
      muted: t.onSurfaceVariant,
      line: t.outlineVariant,
      danger: t.error,
      memory: t.primaryContainer,
      surface: t.surface, surfaceLow: t.surfaceContainerLow, surfaceHigh: t.surfaceContainerHigh,
      primary: t.primary, onPrimary: t.onPrimary, tertiary: t.tertiary,
      secondaryContainer: t.secondaryContainer,
      outline: t.outline, outlineVariant: t.outlineVariant,
      onSurface: t.onSurface, onSurfaceVariant: t.onSurfaceVariant,
      error: t.error, t: t
    };
    return cached;
  }

  /* 官方 Material Symbols 960 域矢量（md3e-try/drop-in/icons/materialSymbols.ts），
     16dp 图标盒；取代此前的字形字符渲染 */
  var ICON_CHECK = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="m382-354 339-339q12-12 28-12t28 12q12 12 12 28.5T777-636L410-268q-12 12-28 12t-28-12L182-440q-12-12-11.5-28.5T183-497q12-12 28.5-12t28.5 12l142 143Z"/></svg>';
  var ICON_X = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="M480-424 284-228q-11 11-28 11t-28-11q-11-11-11-28t11-28l196-196-196-196q-11-11-11-28t11-28q11-11 28-11t28 11l196 196 196-196q11-11 28-11t28 11q11 11 11 28t-11 28L536-480l196 196q11 11 11 28t-11 28q-11 11-28 11t-28-11L480-424Z"/></svg>';

  function shellVars() {
    var p = palette(), st = document.documentElement.style;
    var map = {
      /* ① M3 色彩角色：buildM3Theme 返回的 25 角色中，主 UI 需要的全部显性注入 */
      '--ae-surface': p.surface, '--ae-surface-low': p.surfaceLow, '--ae-surface-high': p.surfaceHigh,
      '--ae-primary': p.primary, '--ae-on-primary': p.onPrimary,
      '--ae-primary-container': p.t.primaryContainer,
      '--ae-on-primary-container': p.t.onPrimaryContainer,
      '--ae-secondary-container': p.secondaryContainer,
      '--ae-on-secondary-container': p.t.onSecondaryContainer,
      '--ae-tertiary': p.tertiary, '--ae-on-tertiary': p.t.onTertiary,
      '--ae-tertiary-container': p.t.tertiaryContainer,
      '--ae-on-tertiary-container': p.t.onTertiaryContainer,
      '--ae-on-surface': p.onSurface, '--ae-on-surface-variant': p.onSurfaceVariant,
      '--ae-outline': p.outline, '--ae-outline-variant': p.outlineVariant,
      '--ae-inverse-surface': p.t.inverseSurface,
      '--ae-inverse-on-surface': p.t.inverseOnSurface,
      '--ae-inverse-primary': p.t.inversePrimary,
      /* buildM3Theme 无 error 角色；取 MDC AAR m3_ref_palette_error* 静态真值
         （m3GalleryShared.tsx errorColors），属官方规范色板而非自造配色 */
      '--ae-error': isDark() ? '#F2B8B5' : '#B3261E',
      '--ae-wave': p.wave, '--ae-wave-2': p.wave2,
      /* ⑤ 状态层内容色：onSurface 派生；filled button 用 onPrimary 派生 */
      '--ae-state-hover': rgba(p.onSurface, 0.08),
      '--ae-state-pressed': rgba(p.onSurface, 0.10),
      '--ae-state-focus': rgba(p.onSurface, 0.10),
      '--ae-state-dragged': rgba(p.onSurface, 0.16),
      '--ae-state-hover-on-primary': rgba(p.onPrimary, 0.08),
      /* scrim：M3 ScrimTokens（m3_sys_scrim = black@0.32，规范静态真值）。
         不能用 onSurface 派生——暗色下 onSurface 变浅，遮罩会反成亮色。 */
      '--ae-scrim': 'rgba(0,0,0,0.32)',
      '--ae-scrim-strong': 'rgba(0,0,0,0.72)',
      /* ElevationTokens（androidx.compose.material3.tokens.ElevationTokens） */
      '--ae-elev': 'none',
      '--ae-elev-1': '0 1px 2px rgba(0,0,0,0.06), 0 1px 3px 1px rgba(0,0,0,0.04)',
      '--ae-elev-2': '0 1px 2px rgba(0,0,0,0.08), 0 2px 6px 2px rgba(0,0,0,0.05)',
      '--ae-elev-3': '0 4px 8px 3px rgba(0,0,0,0.07), 0 1px 3px rgba(0,0,0,0.09)'
    };
    Object.keys(map).forEach(function (k) { st.setProperty(k, map[k]); });
  }

  function notify() { cached = null; shellVars(); listeners.forEach(function (f) { try { f(palette()); } catch (e) {} }); }
  function onChange(f) { listeners.push(f); }

  /* —— M3E 组件层（CSS 见 css/components.css）—— */
  var css = [
    '.ae-fab,.ae-panel,.ae-btn,.ae-chip,.ae-tab,.ae-card,.ae-snackbar{font-family:inherit;-webkit-tap-highlight-color:transparent}',
    '.ae-fab{position:fixed;right:12px;top:12px;z-index:40;height:38px;padding:0 16px;',
    ' display:flex;align-items:center;gap:8px;border:1px solid var(--ae-outline-variant);',
    ' border-radius:12px;background:var(--ae-surface-low);color:var(--ae-on-surface);',
    ' font-size:12px;letter-spacing:.12em;cursor:pointer}',
    '.ae-fab:hover{background:var(--ae-surface-high)}',
    '.ae-panel{position:fixed;right:12px;top:58px;z-index:41;width:min(330px,calc(100vw - 24px));',
    ' max-height:min(74vh,640px);overflow:auto;box-sizing:border-box;padding:18px;',
    ' border:1px solid var(--ae-outline-variant);border-radius:18px;background:var(--ae-surface-low);',
    ' color:var(--ae-on-surface);overscroll-behavior:contain}',
    '.ae-panel[hidden]{display:none}',
    '.ae-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}',
    '.ae-title{font-size:15px;letter-spacing:.16em;margin:0}',
    '.ae-close{width:30px;height:30px;border:1px solid var(--ae-outline-variant);border-radius:9px;',
    ' background:transparent;color:var(--ae-on-surface);font-size:16px;cursor:pointer}',
    '.ae-sec{margin:12px 0 8px;font-size:11px;letter-spacing:.14em;color:var(--ae-on-surface-variant)}',
    '.ae-row{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 10px}',
    '.ae-chip,.ae-btn,.ae-tab{border:1px solid var(--ae-outline-variant);border-radius:10px;',
    ' background:transparent;color:var(--ae-on-surface);font-size:11px;padding:7px 11px;',
    ' cursor:pointer;letter-spacing:.05em}',
    '.ae-chip:hover,.ae-btn:hover,.ae-tab:hover{background:var(--ae-state-hover)}',
    '.ae-chip[aria-pressed="true"],.ae-tab[aria-pressed="true"]{background:var(--ae-primary);',
    ' border-color:var(--ae-primary);color:var(--ae-on-primary)}',
    '.ae-btn-filled{background:var(--ae-primary);border-color:var(--ae-primary);color:var(--ae-on-primary)}',
    '.ae-seed{width:26px;height:26px;padding:0;border:2px solid transparent;border-radius:50%;',
    ' cursor:pointer;background-clip:padding-box}',
    '.ae-seed[aria-pressed="true"]{border-color:var(--ae-on-surface);box-shadow:inset 0 0 0 2px var(--ae-surface-low)}',
    '.ae-drop{border:1px dashed var(--ae-outline-variant);border-radius:12px;padding:10px 12px;',
    ' font-size:11px;color:var(--ae-on-surface-variant);cursor:pointer;text-align:center}',
    '.ae-drop.over{border-color:var(--ae-primary);color:var(--ae-on-surface)}',
    '.ae-drop input[type=file]{position:absolute;width:1px;height:1px;opacity:0}',
    '.ae-preview{display:flex;align-items:center;gap:12px;margin:0 0 8px}',
    '.ae-view{margin:0 0 12px;gap:6px}',
    '.ae-preview svg{width:44px;height:44px;flex:none;border-radius:50%}',
    '.ae-meta{font-size:11px;line-height:1.6;color:var(--ae-on-surface-variant)}',
    '.ae-status{font-size:11px;line-height:1.5;color:var(--ae-on-surface-variant);min-height:1.5em;margin:0}',
    '.ae-foot{margin-top:12px;padding-top:12px;border-top:1px solid var(--ae-outline-variant);',
    ' font-size:10px;color:var(--ae-on-surface-variant);letter-spacing:.05em}',
    /* Md3Switch：52×32 轨道 / 2dp 描边；手柄恒 24（按压 28），
       关闭态贴左 2dp、开启态 22dp（Md3Switch.tsx targetOffsetX 真值）；
       勾叉为官方 Material Symbols 矢量，非字符；状态层 40dp，hover 0.08 / pressed 0.10。
       几何不做过渡，避免逐帧写尺寸与 CSS 过渡叠加（试验田第 26/28 轮根修口径） */
    '.ae-switch{position:relative;width:52px;height:32px;flex:none;border-radius:16px;',
    ' border:2px solid var(--ae-outline);background:transparent;cursor:pointer;padding:0;',
    ' transition:background-color 200ms cubic-bezier(0.05,0.7,0.1,1),border-color 200ms cubic-bezier(0.05,0.7,0.1,1)}',
    '.ae-switch[aria-checked="true"]{background:var(--ae-primary);border-color:var(--ae-primary)}',
    '.ae-switch-thumb{position:absolute;top:50%;left:2px;width:24px;height:24px;border-radius:50%;',
    ' transform:translateY(-50%);background:var(--ae-outline);color:var(--ae-surface-low);',
    ' display:flex;align-items:center;justify-content:center;transition:background-color 150ms linear}',
    '.ae-switch-thumb svg{width:16px;height:16px;display:block;fill:currentColor}',
    '.ae-switch-thumb::before{content:"";position:absolute;top:50%;left:50%;width:40px;height:40px;',
    ' transform:translate(-50%,-50%);border-radius:50%;background:var(--ae-on-surface);',
    ' opacity:0;pointer-events:none;transition:opacity 150ms linear}',
    '.ae-switch:hover .ae-switch-thumb::before{opacity:.08}',
    '.ae-switch:active .ae-switch-thumb::before{opacity:.10}',
    '.ae-switch[aria-checked="true"] .ae-switch-thumb{left:22px;background:var(--ae-on-primary);color:var(--ae-primary)}',
    '.ae-switch[aria-checked="true"] .ae-switch-thumb::before{background:var(--ae-primary)}',
    /* 按压 28dp：左缘 0 / 20，圆心仍 14 / 34，与 24dp 态同心 */
    '.ae-switch:active .ae-switch-thumb{width:28px;height:28px;left:0}',
    '.ae-switch:active[aria-checked="true"] .ae-switch-thumb{left:20px}',
    /* AospExpressiveSlider / SLIDER_SPEC：44dp 竖手柄 4dp 宽（按压 2dp）、16dp 轨道；
       active 填充块与 inactive 轨道按 6dp thumbTrackGap 分裂，纯色分层不用渐变；
       outerRadius 8 / innerRadius 2，尾端 4dp stop indicator 在碰撞时隐藏。 */
    '.ae-slider-wrap{position:relative;width:100%;height:44px;display:flex;align-items:center}',
    '.ae-slider-active,.ae-slider-inactive{position:absolute;top:50%;height:16px;transform:translateY(-50%);pointer-events:none}',
    '.ae-slider-active{left:0;width:max(0px,calc((100% - 4px) * var(--ae-fill,.85) - 6px));',
    ' background:var(--ae-primary);border-radius:8px 2px 2px 8px}',
    '.ae-slider-inactive{left:calc((100% - 4px) * var(--ae-fill,.85) + 10px);right:0;',
    ' background:var(--ae-secondary-container);border-radius:2px 8px 8px 2px}',
    '.ae-slider-stop{position:absolute;top:50%;right:6px;width:4px;height:4px;border-radius:50%;',
    ' transform:translateY(-50%);background:var(--ae-primary);pointer-events:none}',
    '.ae-slider-wrap.at-end .ae-slider-stop{display:none}',
    '.ae-slider{position:absolute;inset:0;width:100%;height:44px;-webkit-appearance:none;appearance:none;',
    ' background:transparent;cursor:pointer;margin:0;z-index:1}',
    '.ae-slider::-webkit-slider-runnable-track{height:16px;background:transparent}',
    '.ae-slider::-webkit-slider-thumb{-webkit-appearance:none;width:4px;height:44px;margin-top:-14px;',
    ' border:0;border-radius:2px;background:var(--ae-primary)}',
    '.ae-slider:active::-webkit-slider-thumb{width:2px}',
    '.ae-slider::-moz-range-track{height:16px;background:transparent}',
    '.ae-slider::-moz-range-thumb{width:4px;height:44px;border:0;border-radius:2px;background:var(--ae-primary)}',
    '.ae-slider:active::-moz-range-thumb{width:2px}',
    /* AospSnackbar：信号条，非左侧彩条 */
    '.ae-snackbar{position:fixed;left:50%;bottom:22px;z-index:60;transform:translateX(-50%);',
    ' min-width:min(340px,calc(100vw - 28px));padding:12px 16px;border-radius:12px;',
    ' background:var(--ae-surface-high);color:var(--ae-on-surface);font-size:12px;letter-spacing:.04em;',
    ' display:flex;align-items:center;gap:10px;opacity:0;pointer-events:none;',
    ' transition:opacity 200ms cubic-bezier(0.05,0.7,0.1,1),transform 200ms cubic-bezier(0.05,0.7,0.1,1)}',
    '.ae-snackbar.on{opacity:1;transform:translateX(-50%) translateY(0)}',
    '.ae-snackbar i{width:6px;height:6px;border-radius:50%;background:var(--ae-primary);flex:none}',
    /* 窄屏避让 HUD 右侧按钮组 */
    '@media (max-width:480px){.ae-fab{top:104px}}'
  ].join('\n');

  var snackTimer = null;
  function showSnack(text) {
    var el = document.querySelector('.ae-snackbar');
    if (!el) return;
    el.textContent = '';
    var i = document.createElement('i'); i.className = '';
    el.appendChild(i); el.appendChild(document.createTextNode(text));
    el.classList.add('on');
    clearTimeout(snackTimer);
    snackTimer = setTimeout(function () { el.classList.remove('on'); }, 1900);
  }
  window.Snackbar = { show: showSnack };

  function buildPanel() {
    var st = document.createElement('style'); st.id = 'ae-theme-css'; st.textContent = css;
    document.head.appendChild(st);
    var fab = document.createElement('button');
    fab.className = 'ae-fab'; fab.type = 'button'; fab.setAttribute('aria-label', '主题设置');
    fab.setAttribute('aria-expanded', 'false'); fab.innerHTML = '◐ 塔台设置';
    var panel = document.createElement('section');
    panel.className = 'ae-panel'; panel.hidden = true;
    panel.setAttribute('aria-label', '主题设置');
    panel.innerHTML = [
      '<div class="ae-head"><h2 class="ae-title">塔台 · 主题</h2>',
      '<button class="ae-close" type="button" aria-label="关闭">×</button></div>',
      '<div class="ae-preview"><span id="ae-preview"></span><div class="ae-meta" id="ae-meta"></div></div>',
      '<div class="ae-row ae-view" id="ae-view" role="group" aria-label="拼盘查看"></div>',
      '<div class="ae-sec">配色方案</div><div class="ae-row" id="ae-variants" role="group" aria-label="配色方案"></div>',
      '<div class="ae-sec">明暗</div><div class="ae-row" id="ae-light" role="group" aria-label="明暗"></div>',
      '<div class="ae-sec">从图片取色</div>',
      '<label class="ae-drop" id="ae-drop">点选或拖入图片 · 仅本地解析<input type="file" accept="image/*" aria-label="上传图片取色"></label>',
      '<div class="ae-row" id="ae-seeds" role="group" aria-label="图片候选种子"></div>',
      '<div class="ae-sec">组件设置</div>',
      '<div class="ae-row" style="align-items:center;justify-content:space-between">',
      '<span style="font-size:11px">减少动效</span>',
      '<button class="ae-switch" type="button" role="switch" data-ae="motion" aria-checked="false"><span class="ae-switch-thumb"></span></button></div>',
      '<div class="ae-row"><div class="ae-slider-wrap">',
      '<span class="ae-slider-active"></span><span class="ae-slider-inactive"></span><span class="ae-slider-stop"></span>',
      '<input class="ae-slider" type="range" min="0" max="100" value="85" data-ae="volume" aria-label="主音量"></div></div>',
      '<p class="ae-status" id="ae-status" role="status"></p>',
      '<div class="ae-foot">配色基于 AOSP17 动态色</div>'
    ].join('');
    var sb = document.createElement('div'); sb.className = 'ae-snackbar'; document.body.appendChild(sb);
    document.body.appendChild(fab); document.body.appendChild(panel);
    panelEl = panel; chipsEl = panel.querySelector('#ae-seeds'); statusEl = panel.querySelector('#ae-status');
    var pv = panel.querySelector('#ae-preview');

    fab.addEventListener('click', function () {
      panel.hidden = !panel.hidden;
      fab.setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) render();
    });
    panel.querySelector('.ae-close').addEventListener('click', function () {
      panel.hidden = true; fab.setAttribute('aria-expanded', 'false');
    });

    var box = panel.querySelector('#ae-variants');
    C.SCHEME_VARIANTS.forEach(function (v) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ae-chip';
      b.textContent = v.name; b.title = v.hint; b.dataset.variant = v.id;
      b.addEventListener('click', function () { prefs.variant = v.id; savePrefs(); notify(); render(); });
      box.appendChild(b);
    });
    var reset = document.createElement('button'); reset.type = 'button'; reset.className = 'ae-chip';
    reset.dataset.action = 'reset'; reset.textContent = '恢复默认';
    reset.addEventListener('click', function () {
      prefs.seed = DEFAULTS.seed; prefs.variant = DEFAULTS.variant; prefs.light = DEFAULTS.light;
      savePrefs(); notify(); render(); status('已恢复默认配置色');
    });
    box.appendChild(reset);
    var viewBox = panel.querySelector('#ae-view');
    [['three', '三色拼盘'], ['four', '完整四色']].forEach(function (p) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ae-chip';
      b.textContent = p[1]; b.dataset.view = p[0];
      b.addEventListener('click', function () {
        prefs.previewMode = p[0]; savePrefs(); render();
        status(p[0] === 'four' ? '已切至完整四色查看' : '已回到三色拼盘');
      });
      viewBox.appendChild(b);
    });

    [['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']].forEach(function (p) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ae-chip';
      b.textContent = p[1]; b.dataset.light = p[0];
      b.addEventListener('click', function () { prefs.light = p[0]; savePrefs(); notify(); render(); });
      panel.querySelector('#ae-light').appendChild(b);
    });

    var sw = panel.querySelector('[data-ae=motion]');
    sw.addEventListener('click', function () {
      prefs.reduceMotion = !prefs.reduceMotion; savePrefs();
      document.documentElement.classList.toggle('ae-reduce-motion', prefs.reduceMotion);
      syncSwitch(); status(prefs.reduceMotion ? '已减少动效' : '动效已恢复');
      notify();   /* 订阅者（档案拉伸 / 徽章 / 画布）需要实时同步偏好 */
    });
    function syncSwitch() {
      sw.setAttribute('aria-checked', String(prefs.reduceMotion));
      sw.querySelector('.ae-switch-thumb').innerHTML = prefs.reduceMotion ? ICON_CHECK : ICON_X;
    }
    var sl = panel.querySelector('[data-ae=volume]');
    sl.value = Math.round(prefs.volume * 100);
    /* active/inactive 与 stop indicator 跟手同步：AOSP halfGap = handleW/2 + 6，
       stop 中心内缩 trackHeight/2 = 8，碰撞阈值 halfGap + stopR + 1 = 11。
       几何无过渡，拖动即重算，与真源 invalidate 同义。 */
    function syncSlider() {
      var wrap = sl.parentNode;
      var r = (Number(sl.value) - Number(sl.min)) / (Number(sl.max) - Number(sl.min));
      wrap.style.setProperty('--ae-fill', r);
      var W = wrap.clientWidth;
      var thumbCenter = 2 + r * (W - 4);
      var stopCenter = W - 8;
      wrap.classList.toggle('at-end', r > 0.999 || Math.abs(stopCenter - thumbCenter) <= 11);
    }
    sl.addEventListener('input', function () {
      prefs.volume = Number(sl.value) / 100; savePrefs();
      if (window.SFX && window.SFX.setVolume) window.SFX.setVolume(prefs.volume);
      syncSlider();
    });
    syncSlider();
    window.addEventListener('resize', syncSlider);

    var drop = panel.querySelector('#ae-drop'), input = drop.querySelector('input');
    input.addEventListener('change', function () { if (input.files[0]) handleFile(input.files[0]); input.value = ''; });
    ['dragenter', 'dragover'].forEach(function (e) {
      drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (e) {
      drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.remove('over'); });
    });
    drop.addEventListener('drop', function (ev) {
      var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (f) handleFile(f);
    });
    function status(s) { statusEl.textContent = s; }
    async function handleFile(file) {
      if (!/^image\//.test(file.type)) { status('请选择图片文件'); return; }
      status('解析中…');
      try {
        var a = await C.analyzeImage(file);
        chipsEl.innerHTML = '';
        a.seeds.forEach(function (s) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'ae-seed';
          b.style.background = s.hex; b.title = s.hex + ' · 占比 ' + s.population;
          b.setAttribute('aria-label', '图片取色 ' + s.hex);
          b.addEventListener('click', function () { prefs.seed = s.hex; savePrefs(); notify(); render(); });
          chipsEl.appendChild(b);
        });
        prefs.seed = a.dominant; savePrefs(); notify(); render();
        status('已取样 ' + a.sampled + ' 像素 · ' + a.seeds.length + ' 枚候选 · 主色 ' + a.dominant);
      } catch (e) { status('图片解析失败，换一张试试'); }
    }

    function render() {
      var d = isDark(), t = palette();
      pv.innerHTML = previewSVG(previewColors());
      var meta = panel.querySelector('#ae-meta');
      if (meta) meta.textContent =
        (C.SCHEME_VARIANTS.filter(function (v) { return v.id === prefs.variant; })[0] || {}).name +
        ' · ' + prefs.seed + ' · ' + (d ? '深色' : '浅色') + ' · 主色 ' + t.primary;
      document.querySelectorAll('[data-variant]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.variant === prefs.variant));
      });
      document.querySelectorAll('[data-light]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.light === prefs.light));
      });
      Array.prototype.forEach.call(chipsEl.children, function (b) {
        var hex = (b.getAttribute('aria-label') || '').split(' ').pop();
        b.setAttribute('aria-pressed', String(hex.toLowerCase() === prefs.seed.toLowerCase()));
      });
      document.querySelectorAll('[data-view]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.view === (prefs.previewMode || 'three')));
      });
      syncSwitch();
      syncSlider();
    }
    panel.__render = render;
    panel.__status = status;
  }

  /* 拼盘查看态：默认三色（ColorProviderUtil getLight/DarkThreeColorPreview，c0==c1 合上半）；
     完整四色态把浅/深两套真源 accent1 分列四象限，c2 / a3 同源于真源，
     不是自造拆色，也不是未纳入的 getPresetColorPreview（其数据源为 stub APK）。 */
  function previewColors() {
    var style = C.THEME_STYLE_SPECS[prefs.variant] ? prefs.variant : 'tonal_spot';
    var light = C.buildSchemePreviewColors(prefs.seed, style, false).colors;
    if (prefs.previewMode !== 'four') {
      return isDark() ? C.buildSchemePreviewColors(prefs.seed, style, true).colors : light;
    }
    var dark = C.buildSchemePreviewColors(prefs.seed, style, true).colors;
    return [light[0], dark[0], light[2], light[3]];
  }

  function previewSVG(colors) {
    var c = colors;
    return '<svg viewBox="0 0 40 40" aria-hidden="true">' +
      '<path d="M20 20 L20 0 A20 20 0 0 1 40 20 Z" fill="' + c[1] + '"/>' +
      '<path d="M20 20 L20 0 A20 20 0 0 0 0 20 Z" fill="' + c[0] + '"/>' +
      '<path d="M20 20 L0 20 A20 20 0 0 0 20 40 Z" fill="' + c[2] + '"/>' +
      '<path d="M20 20 L40 20 A20 20 0 0 1 20 40 Z" fill="' + c[3] + '"/></svg>';
  }

  function boot() {
    buildPanel(); shellVars();
    document.documentElement.classList.toggle('ae-reduce-motion', prefs.reduceMotion);
    if (window.SFX && window.SFX.setVolume) window.SFX.setVolume(prefs.volume);
    if (window.matchMedia) {
      var mq = matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', function () { if (prefs.light === 'auto') notify(); });
    }
    window.SkyTheme = {
      palette: palette, prefs: function () { return Object.assign({}, prefs); },
      set: function (patch) { Object.assign(prefs, patch); savePrefs(); notify(); },
      onChange: onChange, notify: notify, isDark: isDark, core: C
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
