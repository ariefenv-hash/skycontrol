/* 云端塔台 SkyControl - 渲染器（海面 / 岛屿 / 机场 / 航线 / 飞机 / 昼夜循环） */
(function () {
  'use strict';

  /* ===== 工具 ===== */
  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixColor(c1, c2, t) {
    var a = hexToRgb(c1), b = hexToRgb(c2);
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' +
      Math.round(a[1] + (b[1] - a[1]) * t) + ',' +
      Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  }
  function shade(hex, amt) {
    var c = hexToRgb(hex);
    var f = 1 + amt;
    return 'rgb(' +
      Math.round(Math.min(255, Math.max(0, c[0] * f))) + ',' +
      Math.round(Math.min(255, Math.max(0, c[1] * f))) + ',' +
      Math.round(Math.min(255, Math.max(0, c[2] * f))) + ')';
  }
  /* AOSP ExpressiveMotionTokens emphasized decelerate：单调收敛，不越过终点 */
  function easeOutDecel(t) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3); }
  function roundedRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  /* 昼夜关键帧：白昼 → 黄昏 → 夜晚 → 清晨 */
  var PHASES = [
    { top: '#59bced', bot: '#2b86c8' },
    { top: '#f0a066', bot: '#9a5a8f' },
    { top: '#1a3763', bot: '#0c1d40' },
    { top: '#f7bd8e', bot: '#82b3d8' }
  ];

  function Renderer(canvas, game) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.game = game;
    this.W = 0;
    this.H = 0;
    this.S = 1;
    this.time = 0;
    this.stars = [];
    this.waves = [];
    this.clouds = [];
    this.islands = [];
    this.vignette = null;
  }

  Renderer.prototype.resize = function (W, H, dpr) {
    this.W = W;
    this.H = H;
    this.S = this.game.S;
    var ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.buildDeco();
    this.vignette = ctx.createRadialGradient(
      W / 2, H / 2, Math.min(W, H) * 0.45,
      W / 2, H / 2, Math.max(W, H) * 0.75);
    this.vignette.addColorStop(0, 'rgba(10,30,55,0)');
    this.vignette.addColorStop(1, 'rgba(10,30,55,0.22)');
  };

  /* 装饰元素：星星 / 海浪 / 云 / 岛屿（种子固定，形状稳定） */
  Renderer.prototype.buildDeco = function () {
    var W = this.W, H = this.H, S = this.S, g = this.game;
    var rnd = mulberry32(20250601);
    this.stars = [];
    for (var i = 0; i < 70; i++) {
      this.stars.push({ x: rnd() * W, y: rnd() * H, r: 0.6 + rnd() * 1.3, tw: rnd() * Math.PI * 2 });
    }
    rnd = mulberry32(901);
    this.waves = [];
    for (i = 0; i < 48; i++) {
      this.waves.push({
        x: rnd() * W, y: rnd() * H,
        len: (9 + rnd() * 20) * S,
        sp: 5 + rnd() * 10,
        a: (rnd() - 0.5) * 0.5
      });
    }
    rnd = mulberry32(777);
    this.clouds = [];
    for (i = 0; i < 6; i++) {
      var s = 0.8 + rnd() * 0.9;
      this.clouds.push({
        x: rnd() * W, y: rnd() * H, s: s,
        sp: (7 + rnd() * 12) * s,
        puffs: [
          { dx: -18, dy: 2, r: 16 },
          { dx: 2, dy: -6, r: 20 },
          { dx: 22, dy: 3, r: 15 },
          { dx: 6, dy: 6, r: 13 }
        ]
      });
    }
    // 机场各配一座岛 + 两座装饰小岛
    this.islands = [];
    for (i = 0; i < g.airports.length; i++) {
      var a = g.airports[i];
      var rnd2 = mulberry32(1234 + i * 77);
      var verts = [];
      for (var k = 0; k < 11; k++) {
        var ang = (k / 11) * Math.PI * 2;
        var rr = (a.r * 1.9 + 20 * S) * (0.78 + rnd2() * 0.3);
        verts.push({ x: Math.cos(ang) * rr, y: Math.sin(ang) * rr });
      }
      var trees = [];
      for (k = 0; k < 5; k++) {
        var ta = rnd2() * Math.PI * 2;
        var tr = a.r * (1.25 + rnd2() * 0.5);
        trees.push({ x: Math.cos(ta) * tr, y: Math.sin(ta) * tr, r: (2.4 + rnd2() * 1.6) * S });
      }
      this.islands.push({ x: a.x, y: a.y, verts: verts, trees: trees });
    }
    var deco = [{ fx: 0.07, fy: 0.12, r: 46 }, { fx: 0.93, fy: 0.88, r: 40 }];
    for (i = 0; i < deco.length; i++) {
      var d = deco[i];
      var rnd3 = mulberry32(500 + i * 31);
      var vs = [];
      for (k = 0; k < 10; k++) {
        var ang2 = (k / 10) * Math.PI * 2;
        var rr2 = d.r * S * (0.75 + rnd3() * 0.35);
        vs.push({ x: Math.cos(ang2) * rr2, y: Math.sin(ang2) * rr2 });
      }
      var ts = [];
      for (k = 0; k < 3; k++) {
        var ta2 = rnd3() * Math.PI * 2;
        var tr2 = d.r * S * (0.2 + rnd3() * 0.5);
        ts.push({ x: Math.cos(ta2) * tr2, y: Math.sin(ta2) * tr2, r: 2.6 * S });
      }
      this.islands.push({ x: d.fx * W, y: d.fy * H, verts: vs, trees: ts });
    }
  };

  Renderer.prototype.skyColors = function () {
    var t = this.game.cycleT;
    var seg = Math.floor(t * 4) % 4;
    var f = t * 4 - Math.floor(t * 4);
    var a = PHASES[seg], b = PHASES[(seg + 1) % 4];
    var night = 0;
    if (seg === 1) night = f;
    else if (seg === 2) night = 1 - f;
    return {
      top: mixColor(a.top, b.top, f),
      bot: mixColor(a.bot, b.bot, f),
      night: night
    };
  };

  Renderer.prototype.draw = function (dt) {
    this.time += dt;
    var ctx = this.ctx, g = this.game, S = this.S, W = this.W, H = this.H;
    var sky = this.skyColors();
    // 云漂移
    for (var ci = 0; ci < this.clouds.length; ci++) {
      var cl = this.clouds[ci];
      cl.x += cl.sp * dt;
      if (cl.x > W + 120) cl.x = -120;
    }
    ctx.save();
    if (g.shake > 0) {
      ctx.translate((Math.random() * 2 - 1) * 9 * g.shake, (Math.random() * 2 - 1) * 9 * g.shake);
    }
    // 海面
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, sky.top);
    grad.addColorStop(1, sky.bot);
    ctx.fillStyle = grad;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    // 海浪
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (var wi = 0; wi < this.waves.length; wi++) {
      var w = this.waves[wi];
      w.x += w.sp * dt;
      if (w.x > W + 30) w.x = -30;
      var dx = Math.cos(w.a) * w.len, dy = Math.sin(w.a) * w.len * 0.4;
      ctx.beginPath();
      ctx.moveTo(w.x - dx, w.y - dy);
      ctx.lineTo(w.x + dx, w.y + dy);
      ctx.stroke();
    }
    // 太阳与月亮（左侧，昼夜交替淡入淡出）
    var cx = W * 0.085, cy = H * 0.5;
    var sunA = Math.max(0, Math.min(1, 1.4 - sky.night * 2));
    if (sunA > 0.02) {
      ctx.globalAlpha = sunA;
      var gg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 60 * S);
      gg.addColorStop(0, 'rgba(255,225,140,0.85)');
      gg.addColorStop(1, 'rgba(255,225,140,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(cx, cy, 60 * S, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd76e';
      ctx.beginPath();
      ctx.arc(cx, cy, 22 * S, 0, Math.PI * 2);
      ctx.fill();
    }
    var moonA = Math.max(0, Math.min(1, (sky.night - 0.4) * 2));
    if (moonA > 0.02) {
      ctx.globalAlpha = moonA;
      ctx.fillStyle = '#e9eef7';
      ctx.beginPath();
      ctx.arc(cx, cy, 17 * S, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(180,195,215,0.7)';
      ctx.beginPath();
      ctx.arc(cx - 5 * S, cy - 3 * S, 3.4 * S, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 4 * S, cy + 5 * S, 2.4 * S, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 6 * S, cy - 6 * S, 1.8 * S, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 星星（夜间浮现）
    if (sky.night > 0.03) {
      ctx.fillStyle = '#dfe9ff';
      for (var si = 0; si < this.stars.length; si++) {
        var st = this.stars[si];
        ctx.globalAlpha = sky.night * (0.45 + 0.55 * Math.abs(Math.sin(this.time * 1.6 + st.tw)));
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // 云影
    ctx.fillStyle = 'rgba(15,45,75,0.07)';
    for (ci = 0; ci < this.clouds.length; ci++) {
      this.drawCloudShape(this.clouds[ci], 24 * S, 30 * S, 1);
    }
    // 岛屿
    this.drawIslands(ctx, sky.night);
    // 天气层（侧风 / 雷暴 / 薄雾）
    this.drawWeather(ctx, sky);
    // 机场
    for (var ai = 0; ai < g.airports.length; ai++) {
      var ap = g.airports[ai];
      if (ap.unlocked) this.drawAirport(ctx, ap, sky.night);
    }
    // 航线
    for (var pi = 0; pi < g.planes.length; pi++) {
      if (!g.planes[pi].dead) this.drawPath(ctx, g.planes[pi]);
    }
    // 飞机
    for (pi = 0; pi < g.planes.length; pi++) {
      if (!g.planes[pi].dead) this.drawPlane(ctx, g.planes[pi]);
    }
    // 冲突预测（前瞻轨迹交叉点）
    this.drawConflicts(ctx);
    // 险情警示
    this.drawWarnings(ctx);
    // 特效
    fx.draw(ctx);
    // 高空云层（俯视，盖在最上面）
    for (ci = 0; ci < this.clouds.length; ci++) {
      this.drawCloudShape(this.clouds[ci], 0, 0, 0.22);
    }
    ctx.restore();
    // 暗角
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, W, H);
  };

  Renderer.prototype.drawCloudShape = function (c, ox, oy, alpha) {
    var ctx = this.ctx;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    for (var i = 0; i < c.puffs.length; i++) {
      var p = c.puffs[i];
      ctx.beginPath();
      ctx.ellipse(c.x + p.dx * c.s + ox, c.y + p.dy * c.s + oy, p.r * c.s, p.r * 0.72 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  Renderer.prototype.drawIslands = function (ctx, night) {
    var grass = mixColor('#8ed08a', '#46806a', Math.min(1, night * 0.9));
    for (var i = 0; i < this.islands.length; i++) {
      var isl = this.islands[i];
      // 沙滩外圈
      ctx.beginPath();
      for (var k = 0; k < isl.verts.length; k++) {
        var vx = isl.x + isl.verts[k].x * 1.08;
        var vy = isl.y + isl.verts[k].y * 1.08;
        if (k === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fillStyle = '#ecdca6';
      ctx.fill();
      // 草地
      ctx.beginPath();
      for (k = 0; k < isl.verts.length; k++) {
        var gx = isl.x + isl.verts[k].x;
        var gy = isl.y + isl.verts[k].y;
        if (k === 0) ctx.moveTo(gx, gy);
        else ctx.lineTo(gx, gy);
      }
      ctx.closePath();
      ctx.fillStyle = grass;
      ctx.fill();
      // 树
      ctx.fillStyle = '#2f7d52';
      for (k = 0; k < isl.trees.length; k++) {
        ctx.beginPath();
        ctx.arc(isl.x + isl.trees[k].x, isl.y + isl.trees[k].y, isl.trees[k].r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  Renderer.prototype.drawAirport = function (ctx, a, night) {
    var S = this.S;
    var pop = a.popT < 1 ? easeOutDecel(a.popT) : 1;
    ctx.save();
    ctx.translate(a.x, a.y);
    var sc = Math.max(0.01, pop);
    ctx.scale(sc, sc);
    // 夜间信标光晕
    if (night > 0.05) {
      var blink = Math.sin(a.beacon * 2) > 0.2 ? 1 : 0.25;
      ctx.globalAlpha = night * 0.5 * blink;
      var gg = ctx.createRadialGradient(0, 0, a.r * 0.3, 0, 0, a.r * 1.7);
      gg.addColorStop(0, a.color);
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(0, 0, a.r * 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // 停机坪
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.beginPath();
    ctx.arc(0, 0, a.r, 0, Math.PI * 2);
    ctx.fill();
    // 跑道
    ctx.save();
    ctx.rotate(a.runwayAngle);
    ctx.fillStyle = '#c3d3de';
    ctx.fillRect(-a.r * 0.74, -4.5 * S, a.r * 1.48, 9 * S);
    ctx.fillStyle = '#ffffff';
    var dashW = 8 * S, gap = 7 * S;
    for (var x = -a.r * 0.62; x + dashW <= a.r * 0.62; x += dashW + gap) {
      ctx.fillRect(x, -1.6 * S, dashW, 3.2 * S);
    }
    ctx.restore();
    // 彩色外环 + 中心点
    ctx.lineWidth = 4 * S;
    ctx.strokeStyle = a.color;
    ctx.beginPath();
    ctx.arc(0, 0, a.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = a.color;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5 * S, 0, Math.PI * 2);
    ctx.fill();
    // 标签
    ctx.font = '900 ' + Math.round(14 * S) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 3 * S;
    ctx.strokeStyle = 'rgba(20,50,80,0.55)';
    ctx.strokeText(a.key, 0, a.r + 6 * S);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(a.key, 0, a.r + 6 * S);
    /* MDC MaterialShapes 真源形状徽记：四座机场各配一枚，形状不再是自造几何 */
    this.shapeGlyph(ctx, Shapes.SEQUENCE[a.index % Shapes.SEQUENCE.length],
      0, a.r + 23 * S, 7 * S, shade(a.color, -0.28));
    ctx.restore();
  };

  Renderer.prototype.drawPath = function (ctx, p) {
    var S = this.S;
    if (!p.path.length && !p.selected) return;
    var pts = [{ x: p.x, y: p.y }].concat(p.path);
    ctx.save();
    ctx.strokeStyle = p.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (p.selected) {
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 3 * S;
      ctx.setLineDash([]);
    } else {
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 2.4 * S;
      ctx.setLineDash([8 * S, 7 * S]);
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.setLineDash([]);
    // 终点标记
    var last = pts[pts.length - 1];
    if (p.dest && p.dest.unlocked) {
      if (p.dest.color === p.color) {
        var rr = 7 * S + Math.sin(this.time * 6) * 1.6 * S;
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 2.2 * S;
        ctx.strokeStyle = p.color;
        ctx.beginPath();
        ctx.arc(last.x, last.y, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(last.x, last.y, 2.6 * S, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 颜色不匹配：红叉提示
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 2.6 * S;
        ctx.strokeStyle = '#e84545';
        var d2 = 5 * S;
        ctx.beginPath();
        ctx.moveTo(last.x - d2, last.y - d2);
        ctx.lineTo(last.x + d2, last.y + d2);
        ctx.moveTo(last.x + d2, last.y - d2);
        ctx.lineTo(last.x - d2, last.y + d2);
        ctx.stroke();
      }
    } else if (p.selected && p.path.length) {
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(last.x, last.y, 3 * S, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  Renderer.prototype.drawPlane = function (ctx, p) {
    var S = this.S;
    // 白色航迹
    if (p.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = 2 * S;
      ctx.strokeStyle = '#ffffff';
      for (var i = 1; i < p.trail.length; i++) {
        ctx.globalAlpha = (i / p.trail.length) * 0.4;
        ctx.beginPath();
        ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 投影
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#08243e';
    ctx.beginPath();
    ctx.ellipse(p.x + 4 * S, p.y + 7 * S, p.r * 1.05, p.r * 0.8, p.heading, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // 机身
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.heading);
    var k = S;
    ctx.lineWidth = 1.6 * k;
    ctx.strokeStyle = 'rgba(18,44,70,0.5)';
    var dark = shade(p.color, -0.18);
    var paths = this.planePaths(k);
    var kind = p.spec.id === 'cargo' ? 'cargo' : (p.jet ? 'jet' : 'liner');
    ctx.fillStyle = p.color;
    ctx.fill(paths[kind]);
    ctx.stroke();
    ctx.fillStyle = dark;
    if (p.jet) ctx.fill(paths.jetTail);
    else if (p.spec.id === 'cargo') ctx.fill(paths.cargoWings);
    else ctx.fill(paths.wings);
    /* 螺旋桨（减速偏好下静止） */
    if (!p.jet && paths) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.4 * k;
      var pa = (window.SkyTheme && SkyTheme.prefs().reduceMotion) ? 0 : this.time * 26;
      ctx.beginPath();
      ctx.moveTo((p.spec.id === 'cargo' ? 15 : 13.5) * k + Math.cos(pa) * 5 * k, Math.sin(pa) * 5 * k);
      ctx.lineTo((p.spec.id === 'cargo' ? 15 : 13.5) * k - Math.cos(pa) * 5 * k, -Math.sin(pa) * 5 * k);
      ctx.stroke();
    }
    // 驾驶舱
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc((p.jet ? 6 : 7) * k, 0, 2.1 * k, 0, Math.PI * 2);
    ctx.fill();
    /* 紧急航班：闪烁优先灯 */
    if (p.spec.id === 'priority' && Math.sin(this.time * 9) > 0) {
      ctx.fillStyle = '#fff2a8';
      ctx.beginPath(); ctx.arc(-6 * k, 0, 2.6 * k, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    /* 紧急航班倒计时弧：一眼读出还剩多少时间 */
    if (p.spec.id === 'priority' && p.spec.limit > 0) {
      var left = Math.max(0, 1 - p.age / p.spec.limit);
      ctx.save();
      ctx.strokeStyle = left > 0.3 ? '#ffd23e' : '#ff6b5a';
      ctx.lineWidth = 2.2 * S;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 8 * S, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
      ctx.stroke();
      ctx.restore();
    }
    // 抓取高亮
    if (p.selected) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2 * S;
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([4 * S, 4 * S]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 7 * S + Math.sin(this.time * 5) * 1.5 * S, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // 无航线提示气泡
    if (!p.path.length && !p.selected && p.age > 3.5) {
      var bob = Math.sin(this.time * 3 + p.x * 0.05) * 2 * S;
      var bx = p.x, by = p.y - p.r - 16 * S + bob;
      var bw = 19 * S, bh = 17 * S;
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = 'rgba(30,60,90,0.35)';
      ctx.lineWidth = 1.2;
      roundedRectPath(ctx, bx - bw / 2, by - bh, bw, bh, 5 * S);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx - 3 * S, by);
      ctx.lineTo(bx + 3 * S, by);
      ctx.lineTo(bx, by + 5 * S);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#33526b';
      ctx.font = '900 ' + Math.round(11 * S) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', bx, by - bh / 2 + 1);
      ctx.restore();
    }
  };

  Renderer.prototype.drawWarnings = function (ctx) {
    var g = this.game, S = this.S;
    if (!g.nearPairs.length) return;
    var seen = [];
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < g.nearPairs.length; i++) {
      var pr = g.nearPairs[i];
      if (pr[0].dead || pr[1].dead) continue;
      // 两机之间的红色虚线
      ctx.setLineDash([5 * S, 5 * S]);
      ctx.lineWidth = 1.8 * S;
      ctx.strokeStyle = 'rgba(255,70,60,0.6)';
      ctx.beginPath();
      ctx.moveTo(pr[0].x, pr[0].y);
      ctx.lineTo(pr[1].x, pr[1].y);
      ctx.stroke();
      // 每架飞机的脉动红圈
      for (var j = 0; j < 2; j++) {
        var p = pr[j];
        if (seen.indexOf(p) !== -1) continue;
        seen.push(p);
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 2.4 * S;
        ctx.strokeStyle = '#ff4638';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 9 * S + Math.sin(this.time * 12) * 2 * S, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  };


  /* ===== 深化层：真源形状 / Path2D 缓存 / 天气 / 冲突预测 ===== */
  /** MDC MaterialShapes 逐值形状：cx + pts[i][0] * R（与 pointsToSvgPath 同式） */
  Renderer.prototype.shapeGlyph = function (ctx, id, cx, cy, R, color) {
    var pts = Shapes.SHAPES[id] || Shapes.SHAPES.oval;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var x = cx + pts[i][0] * R, y = cy + pts[i][1] * R;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  /** 飞机矢量 Path2D 缓存：原造型逐值保留，只把即时路径换成可复用路径对象 */
  Renderer.prototype.planePaths = function (k) {
    if (this._pp && this._pp.k === k) return this._pp;
    function poly(parts) {
      var path = new Path2D();
      parts.forEach(function (part) {
        path.moveTo(part[0][0] * k, part[0][1] * k);
        for (var i = 1; i < part.length; i++) path.lineTo(part[i][0] * k, part[i][1] * k);
        path.closePath();
      });
      return path;
    }
    var liner = new Path2D(); liner.ellipse(0, 0, 13 * k, 4.8 * k, 0, 0, Math.PI * 2);
    var cargo = new Path2D(); cargo.ellipse(0, 0, 15 * k, 6.2 * k, 0, 0, Math.PI * 2);
    var jet = poly([[[14, 0], [-9, -8.5], [-4.5, 0], [-9, 8.5]]]);
    var wings = poly([
      [[4, -1], [-4, -13], [-10, -12], [-5, -1]],
      [[4, 1], [-4, 13], [-10, 12], [-5, 1]],
      [[-9, 0], [-14, -6], [-16, -5], [-12, 0]],
      [[-9, 0], [-14, 6], [-16, 5], [-12, 0]]
    ]);
    var jetTail = poly([[[-6, 0], [-12, -4.5], [-13.5, 0], [-12, 4.5]]]);
    var cargoWings = poly([
      [[5, -2], [-3, -15], [-11, -14], [-6, -2]],
      [[5, 2], [-3, 15], [-11, 14], [-6, 2]],
      [[-10, 0], [-16, -7], [-18, -6], [-13, 0]],
      [[-10, 0], [-16, 7], [-18, 6], [-13, 0]]
    ]);
    this._pp = { k: k, liner: liner, cargo: cargo, jet: jet, wings: wings, jetTail: jetTail, cargoWings: cargoWings };
    return this._pp;
  };

  Renderer.prototype.drawWeather = function (ctx, sky) {
    var g = this.game, S = this.S, W = this.W, H = this.H, w = g.weather;
    var pal = window.SkyTheme ? SkyTheme.palette() : null;
    /* 薄雾：远景罩一层白，机场/飞机在其后绘制，不受影响 */
    if (w.fog > 0) {
      ctx.save();
      ctx.globalAlpha = w.fog * (0.6 + 0.4 * sky.night);
      ctx.fillStyle = '#e9f4ff';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    /* 侧风：几组飘移的风向标 */
    if (w.wind) {
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = pal ? pal.primary : '#ffffff';
      ctx.lineWidth = 1.6 * S;
      ctx.lineCap = 'round';
      for (var i = 0; i < 7; i++) {
        var yy = ((i + 0.5) / 7) * H;
        var xx = ((this.time * 16 + i * 137) % (W + 120)) - 60;
        var L = 22 * S;
        ctx.beginPath();
        ctx.moveTo(xx - L, yy); ctx.lineTo(xx + L, yy);
        ctx.moveTo(xx + L - 7 * S, yy - 5 * S); ctx.lineTo(xx + L, yy);
        ctx.lineTo(xx + L - 7 * S, yy + 5 * S);
        ctx.stroke();
      }
      ctx.restore();
    }
    /* 雷暴圈：虚线边界 + 斜雨线 + 闪电符号 */
    var st = g.storm;
    if (st) {
      ctx.save();
      ctx.setLineDash([7 * S, 6 * S]);
      ctx.lineWidth = 2.4 * S;
      ctx.strokeStyle = 'rgba(255,196,77,0.9)';
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = '#dfe9ff';
      ctx.lineWidth = 1.2 * S;
      for (var n = 0; n < 14; n++) {
        var a = (n / 14) * Math.PI * 2 + this.time * 0.25;
        var r1 = st.r * (0.2 + (n % 3) * 0.22), r2 = r1 + st.r * 0.28;
        ctx.beginPath();
        ctx.moveTo(st.x + Math.cos(a) * r1, st.y + Math.sin(a) * r1);
        ctx.lineTo(st.x + Math.cos(a) * r2 - 6 * S, st.y + Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#ffd23e';
      ctx.font = '900 ' + Math.round(22 * S) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('⚡', st.x, st.y);
      ctx.restore();
    }
  };

  /** 冲突预测：未来轨迹交叉点画琥珀菱形，与既有红色“险情”区分 */
  Renderer.prototype.drawConflicts = function (ctx) {
    var raw = this.game.conflicts, S = this.S;
    if (!raw || !raw.length) return;
    /* 近邻合并：多个采样点落在同一冲突区时只留一个，避免标签叠印 */
    var list = [];
    for (var q = 0; q < raw.length; q++) {
      var dup = false;
      for (var z = 0; z < list.length; z++) {
        if (Math.hypot(list[z].x - raw[q].x, list[z].y - raw[q].y) < 30 * S) { dup = true; break; }
      }
      if (!dup) list.push(raw[q]);
    }
    var reduced = window.SkyTheme && SkyTheme.prefs().reduceMotion;
    ctx.save();
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.a.dead || c.b.dead) continue;
      ctx.globalAlpha = 0.35;
      ctx.setLineDash([4 * S, 5 * S]);
      ctx.lineWidth = 1.4 * S;
      ctx.strokeStyle = '#ffc44d';
      ctx.beginPath();
      ctx.moveTo(c.a.x, c.a.y); ctx.lineTo(c.x, c.y); ctx.lineTo(c.b.x, c.b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.95;
      var q = 7 * S + (reduced ? 0 : Math.sin(this.time * 7 + i) * 1.6 * S);
      ctx.translate(c.x, c.y); ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = '#ffc44d'; ctx.lineWidth = 2.4 * S;
      ctx.strokeRect(-q, -q, q * 2, q * 2);
      ctx.rotate(-Math.PI / 4); ctx.translate(-c.x, -c.y);
      ctx.fillStyle = '#ffc44d';
      ctx.font = '800 ' + Math.round(10 * S) + 'px "PingFang SC",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText('预计冲突', c.x, c.y - q - 5 * S);
    }
    ctx.restore();
  };

  window.Renderer = Renderer;
})();
