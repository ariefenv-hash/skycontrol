/* 云端塔台 SkyControl - 主入口：输入绑定 / HUD / 弹层 / 主循环 */
(function () {
  'use strict';
  var cv = document.getElementById('cv');
  var game = new Game();
  window.game = game; // 调试/测试钩子
  var renderer = new Renderer(cv, game);
  var indCanvas = $('indicator'), indCtx = indCanvas.getContext('2d');
  var indDpr = Math.min(window.devicePixelRatio || 1, 2);
  indCanvas.width = Math.round(44 * indDpr);
  indCanvas.height = Math.round(44 * indDpr);
  var indicator = Shapes.createIndicator();

  var W = 0, H = 0, dpr = 1;
  function resize() {
    W = Math.max(320, window.innerWidth);
    H = Math.max(320, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    game.resize(W, H);
    renderer.resize(W, H, dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  /* ===== DOM 引用 ===== */
  function $(id) { return document.getElementById(id); }
  var hudEl = $('hud'), scoreEl = $('score'), bestLineEl = $('best-line'),
    heartsEl = $('hearts'), comboEl = $('combo'), toastsEl = $('toasts'),
    weatherChip = $('weather-chip'), milestoneChip = $('milestone-chip'),
    broadcastEl = $('broadcast'), bcGlyph = $('bc-glyph'), bcText = $('bc-text'), reportEl = $('report'),
    overlayEl = $('overlay'),
    ovMenu = $('ov-menu'), ovPause = $('ov-pause'), ovOver = $('ov-over');

  var HEART = '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-10-9.3C.6 8 2.6 4.5 6.2 4.5c2.2 0 3.7 1.2 4.8 2.9 1.1-1.7 2.6-2.9 4.8-2.9 3.6 0 5.6 3.5 4.2 7.2C19.5 16.4 12 21 12 21z"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>';
  var ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>';
  var ICON_SOUND = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path class="stroke-only" d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>';
  var ICON_MUTE = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path class="stroke-only" d="M16 9l5 6M21 9l-5 6"/></svg>';
  $('btn-pause').innerHTML = ICON_PAUSE;
  $('btn-mute').innerHTML = ICON_SOUND;

  function refreshMute() {
    $('btn-mute').innerHTML = SFX.muted ? ICON_MUTE : ICON_SOUND;
  }

  /* ===== HUD 同步（仅在变化时写 DOM） ===== */
  var lastScore = -1, lastLives = -1, lastCombo = -1, lastState = '', lastBest = -1,
    lastWeather = '', lastMilestone = '';
  function syncHud(force) {
    if (force || game.score !== lastScore) {
      scoreEl.textContent = game.score;
      lastScore = game.score;
    }
    if (force || game.best !== lastBest) {
      bestLineEl.textContent = '最佳 ' + game.best;
      lastBest = game.best;
    }
    if (force || game.lives !== lastLives) {
      lastLives = game.lives;
      var h = '';
      for (var i = 0; i < CFG.LIVES; i++) {
        h += '<span class="heart-slot">' + HEART.replace('<svg', '<svg class="' + (i < game.lives ? '' : 'lost') + '"') + '</span>';
      }
      heartsEl.innerHTML = h;
    }
    if (force || game.weather.id !== lastWeather) {
      lastWeather = game.weather.id;
      weatherChip.textContent = game.weather.glyph + ' ' + game.weather.name;
      weatherChip.title = game.weather.hint;
    }
    var nextMs = null;
    for (var mi = 0; mi < SPECS.MILESTONES.length; mi++) {
      if (SPECS.MILESTONES[mi].at > game.score) { nextMs = SPECS.MILESTONES[mi]; break; }
    }
    var msText = nextMs ? (nextMs.title + ' · ' + nextMs.at + ' 分') : '云端调度 · 已达标';
    if (force || msText !== lastMilestone) { lastMilestone = msText; milestoneChip.textContent = msText; }
    var showCombo = game.combo >= 2 && game.comboTimer > 0 && game.state === 'playing';
    var c = showCombo ? game.combo : -1;
    if (c !== lastCombo) {
      lastCombo = c;
      if (showCombo) {
        comboEl.textContent = '连降 ×' + game.combo;
        comboEl.classList.remove('hidden');
        comboEl.classList.remove('pop');
        void comboEl.offsetWidth;
        comboEl.classList.add('pop');
      } else {
        comboEl.classList.add('hidden');
      }
    }
  }

  function syncState() {
    if (game.state === lastState) return;
    lastState = game.state;
    document.body.dataset.state = game.state;
    ovMenu.classList.toggle('hidden', game.state !== 'menu');
    ovPause.classList.toggle('hidden', game.state !== 'paused');
    ovOver.classList.toggle('hidden', game.state !== 'over');
    overlayEl.classList.toggle('hidden', game.state === 'playing');
    hudEl.classList.toggle('hidden', game.state === 'menu');
    if (game.state === 'over') {
      broadcastEl.classList.remove('show');
      $('over-score').textContent = game.score;
      $('over-best').textContent = game.best;
      $('new-record').classList.toggle('hidden', !game.newRecord);
      renderReport();
    }
    if (game.state === 'menu') {
      $('menu-best').textContent = '历史最佳：' + game.best + ' 次降落';
      $('btn-resume-run').classList.toggle('hidden', !Save.loadRun());
    }
  }

  /* ===== Toast ===== */
  function toast(msg) {
    var d = document.createElement('div');
    d.className = 'toast';
    d.textContent = msg;
    toastsEl.appendChild(d);
    requestAnimationFrame(function () { d.classList.add('show'); });
    setTimeout(function () {
      d.classList.remove('show');
      setTimeout(function () { d.remove(); }, 400);
    }, 2100);
  }
  game.onToast = toast;

  /* ===== 塔台广播条：事件/里程碑用一条广播带呈现，不堆叠 toast ===== */
  var bcTimer = null;
  function broadcast(item) {
    bcGlyph.textContent = item.glyph || '◆';
    bcText.textContent = item.text;
    broadcastEl.className = 'bc-' + (item.tone || 'neutral');
    void broadcastEl.offsetWidth;
    broadcastEl.classList.add('show');
    clearTimeout(bcTimer);
    bcTimer = setTimeout(function () { broadcastEl.classList.remove('show'); }, 3200);
  }
  game.onBroadcast = broadcast;

  /* ===== 执勤报告：一局的努力只在结算一次性给个总账 ===== */
  function renderReport() {
    var r = game.report;
    if (!r) { reportEl.innerHTML = ''; return; }
    function row(k, v) { return '<span class="rp-k">' + k + '</span><b class="rp-v">' + v + '</b>'; }
    reportEl.innerHTML = '<div class="rp-grid">' +
      row('最高连降', '×' + r.bestCombo) + row('惊险规避', r.dodges) +
      row('经历天气', r.weather.length ? r.weather.join(' / ') : '晴朗') +
      row('空域事件', r.events.length ? r.events.join(' / ') : '无') +
      row('里程碑', r.milestones.length ? r.milestones.join(' / ') : '未达成') +
      row('成就', r.achievements.length + ' 枚') + '</div>' +
      '<div class="rp-seed">种子 ' + (r.seed >>> 0).toString(16).toUpperCase().slice(-6) +
      ' · 本局降落 ' + r.landings + ' 架 · 撞机 ' + r.crashes + ' 次</div>';
  }

  /* ===== 指针输入（划线） ===== */
  var drawing = false;
  function ptFromEvent(e) {
    var r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  cv.addEventListener('pointerdown', function (e) {
    SFX.ensure(); // 用户手势解锁音频
    if (game.state !== 'playing') return;
    var p = ptFromEvent(e);
    var plane = game.grabPlaneAt(p.x, p.y);
    if (plane) {
      drawing = true;
      game.beginDraw(plane);
      SFX.grab();
      if (cv.setPointerCapture) {
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      }
      e.preventDefault();
    }
  });
  cv.addEventListener('pointermove', function (e) {
    var p = ptFromEvent(e);
    if (drawing) {
      game.extendDraw(p.x, p.y);
      e.preventDefault();
    } else if (game.state === 'playing') {
      var over = !!game.grabPlaneAt(p.x, p.y);
      cv.style.cursor = over ? 'grab' : 'default';
    }
  });
  function finishDraw() {
    if (!drawing) return;
    drawing = false;
    game.endDraw();
  }
  cv.addEventListener('pointerup', finishDraw);
  cv.addEventListener('pointercancel', finishDraw);
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ===== 键盘 ===== */
  function togglePause() {
    if (game.state === 'playing') { game.state = 'paused'; SFX.ui(); }
    else if (game.state === 'paused') { game.state = 'playing'; SFX.ui(); }
  }
  function startNew(opts) {
    SFX.ensure();
    SFX.ui();
    game.startGame(opts || {});
    syncHud(true);
    if (opts && opts.daily) toast('每日种子 #' + opts.daily.no + ' · 全球同图');
    if (opts && opts.resume) toast('已沿用上一班种子 #' + (opts.seed >>> 0).toString(16).slice(-6));
  }
  function startDaily() {
    var d = Save.daily();
    startNew({ seed: d.seed, daily: d });
  }
  function resumeRun() {
    var r = Save.loadRun();
    if (r) startNew({ seed: r.seed, resume: true });
  }
  function copyCode() {
    var code = Save.encode({ seed: game.seed, score: game.score,
      best: game.best, landings: game.landings, flags: game.runFlags });
    function done() { toast('种子码已复制'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done, function () { legacyCopy(code, done); });
    } else legacyCopy(code, done);
  }
  function legacyCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，可手动记录种子'); }
    ta.remove();
  }
  window.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    var k = e.key.toLowerCase();
    if (k === 'escape' && window.Handbook && !$('archive-layer').hidden) {
      Handbook.close(); return;
    }
    if (k === 'p' || k === 'escape') {
      togglePause();
    } else if (k === 'h') { game.command('hold');
    } else if (k === 'e') { game.command('expedite');
    } else if (k === 'x') { game.command('cancel');
    } else if (k === '?' || k === '/') { if (window.Handbook) Handbook.toggle();
    } else if (k === 'c') { copyCode();
    } else if (k === ' ' || k === 'enter') {
      if (game.state === 'menu' || game.state === 'over') startNew();
      else if (game.state === 'paused') togglePause();
      e.preventDefault();
    }
  });

  /* ===== 按钮 ===== */
  $('btn-start').addEventListener('click', function () { startNew(); });
  $('btn-restart-1').addEventListener('click', function () { startNew(); });
  $('btn-restart-2').addEventListener('click', function () { startNew(); });
  $('btn-daily').addEventListener('click', startDaily);
  $('btn-resume-run').addEventListener('click', resumeRun);
  $('btn-handbook').addEventListener('click', function () { if (window.Handbook) Handbook.toggle(); });
  $('btn-resume').addEventListener('click', togglePause);
  $('btn-menu').addEventListener('click', function () { game.state = 'menu'; SFX.ui(); });
  $('btn-pause').addEventListener('click', togglePause);
  $('btn-mute').addEventListener('click', function () {
    SFX.setMuted(!SFX.muted);
    refreshMute();
    if (!SFX.muted) SFX.ui();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && game.state === 'playing') game.state = 'paused';
  });

  /* ===== 主循环 ===== */
  var lastT = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    game.update(dt);
    renderer.draw(dt);
    /* AOSP LoadingIndicator 真源形变：spring(200,0.6) 数值积分 + 650ms 换形 */
    Shapes.stepIndicator(indicator, Math.min(0.05, dt));
    indCtx.setTransform(indDpr, 0, 0, indDpr, 0, 0);
    indCtx.clearRect(0, 0, 44, 44);
    var pal = window.SkyTheme ? SkyTheme.palette() : null;
    Shapes.drawIndicator(indCtx, indicator, 22, 22, 40,
      pal ? pal.primary : '#2b86c8', !!(window.SkyTheme && SkyTheme.prefs().reduceMotion));
    syncHud(false);
    syncState();
    requestAnimationFrame(frame);
  }
  syncHud(true);
  syncState();
  requestAnimationFrame(frame);
  /* 开发者句柄：所有依赖已初始化后再挂载 */
  window.Sky = { startDaily: startDaily, resumeRun: resumeRun, copyCode: copyCode,
    startNew: startNew, togglePause: togglePause, indicator: indicator, renderer: renderer,
    broadcast: broadcast, renderReport: renderReport, toast: toast };
})();
