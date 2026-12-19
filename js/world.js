/* ============================================================
 * 空域地貌 - 种子化群岛布局 / 浅滩分层 / 航道走廊 / 地标 / 冗余编码
 * 创意参考：multi-island map styles（Archipelago / Ring / Strait / Mainland）、
 *   分层设色地形图（按深度带用明度阶梯）、M3 Expressive 颜色角色层次、
 *   冗余编码（颜色之外再用形状 / 字母 / 图案 / 明度传达同一信息）。
 * 全部纯色分层，无渐变；整岛包围盒强制在视口内，杜绝「只露一角」。
 * ============================================================ */
(function () {
  'use strict';

  /* 四种布局风格：同一套机场坐标，装饰岛与航道按风格重组，每局不同 */
  var LAYOUTS = Object.freeze([
    Object.freeze({ id: 'archipelago', name: '星散群岛', hint: '小岛散落在机场之间，留白多、航道松' }),
    Object.freeze({ id: 'ring', name: '环礁', hint: '装饰岛绕中心成环，中央是开阔调度区' }),
    Object.freeze({ id: 'strait', name: '双海峡', hint: '岛链沿对角分出两道水道，动线收紧' }),
    Object.freeze({ id: 'mainland', name: '主陆离岛', hint: '一侧大岛压场，另一侧疏点小岛，明暗对比强' })
  ]);

  /* 机场地貌：色相只是第一重信号，形状 / 字母 / 纹理 / 明度是冗余编码 */
  var BIOMES = Object.freeze([
    Object.freeze({ key: 'A', name: '苔原浅滩', shape: 'shoal', label: '浅滩环', mark: '✦', pattern: 'dot', tone: 0.10 }),
    Object.freeze({ key: 'B', name: '珊瑚礁', shape: 'reef', label: '珊瑚枝', mark: '◈', pattern: 'dash', tone: -0.04 }),
    Object.freeze({ key: 'C', name: '琥珀沙洲', shape: 'sandbar', label: '琥珀菱', mark: '▲', pattern: 'cross', tone: 0.20 }),
    Object.freeze({ key: 'D', name: '紫岩高地', shape: 'highland', label: '锯齿峰', mark: '⬟', pattern: 'ring', tone: -0.14 })
  ]);

  function hexToRgb(h) {
    h = String(h).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.startsWith('rgb')) {
      var m = h.match(/\d+/g);
      return m ? [+m[0], +m[1], +m[2]] : [120, 160, 190];
    }
    var n = parseInt(h, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgb(c) { return 'rgb(' + c.map(function (v) { return Math.round(Math.max(0, Math.min(255, v))); }).join(',') + ')'; }
  function mix(a, b, t) {
    var x = hexToRgb(a), y = hexToRgb(b);
    return rgb([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
  }
  function shade(c, amt) {
    var x = hexToRgb(c), f = 1 + amt;
    return rgb([x[0] * f, x[1] * f, x[2] * f]);
  }
  function lighten(c, t) { return mix(c, '#ffffff', t); }
  function darken(c, t) { return mix(c, '#08243e', t); }

  /** 岛屿外接半径：与 airport.resize 的边距必须同源，避免岛被视口切掉一角 */
  function islandRadius(S) { return (CFG.LANDING_R * S * 1.9 + 20 * S) * 1.08; }

  /** 真源形状路径统一公式：cx + pts[i][0] × R（与 MDC pointsToSvgPath 同式） */
  function shapePath(ctx, pts, cx, cy, R) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var x = cx + pts[i][0] * R, y = cy + pts[i][1] * R;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  function shapeD(pts, cx, cy, R) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      out.push((i ? 'L' : 'M') + (cx + pts[i][0] * R).toFixed(2) + ' ' + (cy + pts[i][1] * R).toFixed(2));
    }
    return out.join(' ') + 'Z';
  }
  function shapeBox(pts, cx, cy, R) {
    var xs = pts.map(function (p) { return cx + p[0] * R; });
    var ys = pts.map(function (p) { return cy + p[1] * R; });
    return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys),
      right: Math.max.apply(null, xs), bottom: Math.max.apply(null, ys) };
  }

  function World() {
    this.layout = LAYOUTS[0];
    this.islands = [];
    this.lanes = [];
    this.landmarks = [];
    this.shoals = [];
    this.W = 0; this.H = 0; this.S = 1;
    this.pal = null;
  }

  World.prototype.biome = function (i) { return BIOMES[i % BIOMES.length]; };

  /** 取 M3 主题调色板派生画布色；无主题时回落到明亮海岛基调 */
  World.prototype.palette = function () {
    var p = window.SkyTheme ? SkyTheme.palette() : null;
    var night = window.game ? game.nightFactor() : 0;
    var base = p ? p : {
      primary: '#2F628C', tertiary: '#7A5BA8', surface: '#EAF5FC',
      surfaceContainer: '#CDE7F6', onSurface: '#143A5C',
      onSurfaceVariant: '#5A7E9C', outlineVariant: '#B9D9ED', error: '#D84343'
    };
    var sea = p ? p.surfaceContainer : '#3E96CE';
    var seaDeep = darken(p ? p.primary : '#2B86C8', 0.10 + night * 0.34);
    var seaTop = lighten(mix(p ? p.primary : '#59BCED', p ? p.tertiary : '#8F6BFF', 0.14), 0.12 - night * 0.12);
    return {
      /* 分层设色：浅滩 → 海面 → 深海 用明度阶梯而非单一蓝 */
      seaTop: seaTop, sea: sea, seaDeep: seaDeep,
      shoal: lighten(mix(seaTop, '#ffffff', 0.38), 0.08),
      shoalEdge: lighten(mix(seaTop, '#ffffff', 0.62), 0.04),
      sand: lighten(p ? p.surface : '#ECDCA6', night ? -0.22 : 0),
      sandDark: shade(lighten(p ? p.surface : '#ECDCA6', 0), -0.12 - night * 0.2),
      grass: mix('#8ED08A', darken(p ? p.primary : '#2B86C8', 0.18), 0.18 + night * 0.5),
      grassLight: lighten(mix('#8ED08A', p ? p.tertiary : '#8F6BFF', 0.12), 0.1 - night * 0.1),
      tree: darken(mix('#2F7D52', p ? p.primary : '#2B86C8', 0.22), night * 0.45),
      ink: p ? p.onSurface : '#143A5C',
      muted: p ? p.onSurfaceVariant : '#5A7E9C',
      line: p ? p.outlineVariant : '#B9D9ED',
      primary: p ? p.primary : '#2B86C8',
      tertiary: p ? p.tertiary : '#8F6BFF',
      error: p ? p.error : '#D84343',
      night: night
    };
  };

  /** 造一座岛：不规则超椭圆采样 + 沙边 + 浅滩环 + 树/礁；半径整岛在界内 */
  World.prototype.makeIsland = function (x, y, R, rnd, opt) {
    opt = opt || {};
    var W = this.W, H = this.H, S = this.S;
    var n = opt.sides || (9 + ((rnd() * 4) | 0));
    var verts = [], maxR = 0;
    for (var k = 0; k < n; k++) {
      var ang = (k / n) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
      var rr = R * (0.76 + rnd() * 0.30);
      verts.push({ x: Math.cos(ang) * rr, y: Math.sin(ang) * rr });
      maxR = Math.max(maxR, rr);
    }
    /* 浅滩环最外，按最大顶点算外接，clamp 中心使整岛 + 浅滩不越界 */
    var outer = maxR * 1.42;
    var pad = 10 * S;
    x = Math.min(Math.max(x, outer + pad), W - outer - pad);
    y = Math.min(Math.max(y, outer + pad), H - outer - pad);
    var trees = [];
    var tn = opt.trees == null ? 5 : opt.trees;
    for (k = 0; k < tn; k++) {
      var ta = rnd() * Math.PI * 2, tr = maxR * (0.25 + rnd() * 0.5);
      trees.push({ x: Math.cos(ta) * tr, y: Math.sin(ta) * tr, r: (2.2 + rnd() * 1.8) * S });
    }
    var rocks = [];
    for (k = 0; k < (opt.rocks == null ? 3 : opt.rocks); k++) {
      var ra = rnd() * Math.PI * 2, rrad = maxR * (0.72 + rnd() * 0.24);
      rocks.push({ x: Math.cos(ra) * rrad, y: Math.sin(ra) * rrad, r: (1.6 + rnd() * 2.2) * S });
    }
    return { x: x, y: y, verts: verts, maxR: maxR, outer: outer,
      trees: trees, rocks: rocks, biome: opt.biome || null, ap: opt.ap || null,
      decor: !!opt.decor };
  };

  /** HUD 禁区：装饰岛不能压在左上仪表 / 右上按钮 / 底部广播带下面 */
  World.prototype.uiRects = function () {
    var W = this.W, H = this.H, S = this.S;
    return [
      { x: 0, y: 0, w: 232 * S, h: 152 * S },
      { x: W - 170 * S, y: 0, w: 170 * S, h: 116 * S },
      { x: W / 2 - 270, y: H - 76, w: 540, h: 76 }
    ];
  };
  World.prototype.hitsUI = function (isl) {
    var rs = this.uiRects(), r = isl.outer;
    for (var i = 0; i < rs.length; i++) {
      var q = rs[i];
      var nx = Math.max(q.x, Math.min(isl.x, q.x + q.w));
      var ny = Math.max(q.y, Math.min(isl.y, q.y + q.h));
      if (Math.hypot(isl.x - nx, isl.y - ny) < r * 0.92) return true;
    }
    return false;
  };

  /** 主入口：按种子选布局，生成机场岛 + 装饰岛 + 航道 + 地标 */
  World.prototype.build = function (W, H, S, seed, airports) {
    this.W = W; this.H = H; this.S = S;
    this.pal = this.palette();
    var R = RNG.make(seed >>> 0).fork('archipelago');
    var rnd = R.next;
    this.layout = LAYOUTS[R.int(0, LAYOUTS.length - 1)];
    var style = this.layout.id;
    var IR = islandRadius(S);
    var short = Math.min(W, H);

    /* 机场岛：半径按短边与 S 联动，四座各配地貌 */
    this.islands = [];
    for (var i = 0; i < airports.length; i++) {
      var ap = airports[i];
      var R = Math.min(IR / 1.08, short * (0.075 + rnd() * 0.018));
      var isl = this.makeIsland(ap.x, ap.y, R, rnd,
        { sides: 10 + (i % 3), biome: this.biome(i), ap: ap, trees: 5 });
      /* 机场中心与岛中心必须重合：反写 ap 坐标（已 clamp，保证整岛在界内） */
      ap.x = isl.x; ap.y = isl.y;
      this.islands.push(isl);
    }

    /* 装饰岛：按布局风格分布，全部整岛在界内（不再贴 0.07/0.93 角落） */
    var spots = [];
    if (style === 'ring') {
      for (i = 0; i < 5; i++) {
        var a = (i / 5) * Math.PI * 2 + 0.3;
        spots.push({ fx: 0.5 + Math.cos(a) * 0.33, fy: 0.5 + Math.sin(a) * 0.33,
          R: short * (0.045 + rnd() * 0.02) });
      }
    } else if (style === 'strait') {
      for (i = 0; i < 4; i++) {
        spots.push({ fx: 0.18 + i * 0.21, fy: 0.30 + (i % 2 ? 0.38 : 0),
          R: short * (0.05 + rnd() * 0.02) });
      }
    } else if (style === 'mainland') {
      spots.push({ fx: 0.22, fy: 0.26, R: short * 0.105 });
      spots.push({ fx: 0.78, fy: 0.74, R: short * 0.052 });
      spots.push({ fx: 0.30, fy: 0.80, R: short * 0.038 });
    } else {
      spots.push({ fx: 0.18, fy: 0.22, R: short * (0.05 + rnd() * 0.02) });
      spots.push({ fx: 0.80, fy: 0.24, R: short * (0.04 + rnd() * 0.02) });
      spots.push({ fx: 0.24, fy: 0.78, R: short * (0.04 + rnd() * 0.02) });
      spots.push({ fx: 0.78, fy: 0.76, R: short * (0.05 + rnd() * 0.02) });
    }
    for (i = 0; i < spots.length; i++) {
      var sp = spots[i], d = null, clash = true;
      /* 最多重抽 4 次：避开机场岛与 HUD 禁区，杜绝「只露一角」 */
      for (var tryN = 0; tryN < 4 && clash; tryN++) {
        var fx = tryN ? Math.min(0.86, Math.max(0.14, sp.fx + (rnd() - 0.5) * 0.34)) : sp.fx;
        var fy = tryN ? Math.min(0.86, Math.max(0.14, sp.fy + (rnd() - 0.5) * 0.34)) : sp.fy;
        d = this.makeIsland(fx * W, fy * H, sp.R, rnd,
          { biome: this.biome(i + 1), trees: 3, rocks: 2, decor: true });
        clash = this.hitsUI(d);
        for (var j = 0; j < this.islands.length && !clash; j++) {
          var o = this.islands[j];
          if (Math.hypot(o.x - d.x, o.y - d.y) < (o.outer + d.outer) * 0.86) clash = true;
        }
      }
      if (!clash) this.islands.push(d);
    }

    /* 航道走廊：机场之间的种子化虚线航路（动线可读，也是地标导航） */
    this.lanes = [];
    var active = airports.filter(function (a) { return a.unlocked; });
    for (i = 0; i < active.length; i++) {
      for (j = i + 1; j < active.length; j++) {
        var A = active[i], B = active[j];
        var mx = (A.x + B.x) / 2 + (rnd() - 0.5) * short * 0.18;
        var my = (A.y + B.y) / 2 + (rnd() - 0.5) * short * 0.18;
        this.lanes.push({ ax: A.x, ay: A.y, bx: B.x, by: B.y, mx: mx, my: my,
          key: A.key + '-' + B.key });
      }
    }

    /* 地标：1–2 座远处可见的灯浮标，配颜色分区做方位参照 */
    this.landmarks = [];
    var lm = [{ fx: 0.08, fy: 0.76 }, { fx: 0.92, fy: 0.24 }];
    for (i = 0; i < lm.length; i++) {
      this.landmarks.push({ x: lm[i].fx * W, y: lm[i].fy * H,
        r: 7 * S + rnd() * 3 * S, phase: rnd() * Math.PI * 2,
        color: i ? this.pal.tertiary : this.pal.primary });
    }
    return this;
  };

  /** 自检：所有岛（含浅滩环）包围盒在视口内 */
  World.prototype.checkBounds = function () {
    var bad = [];
    for (var i = 0; i < this.islands.length; i++) {
      var s = this.islands[i], o = s.outer;
      if (s.x - o < -0.5 || s.y - o < -0.5 || s.x + o > this.W + 0.5 || s.y + o > this.H + 0.5)
        bad.push(i);
    }
    return bad;
  };

  window.World = World;
  window.WorldUtil = {
    LAYOUTS: LAYOUTS, BIOMES: BIOMES,
    islandRadius: islandRadius, shapePath: shapePath, shapeD: shapeD, shapeBox: shapeBox,
    mix: mix, shade: shade, lighten: lighten, darken: darken, hexToRgb: hexToRgb, rgb: rgb
  };
})();
