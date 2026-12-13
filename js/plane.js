/* 云端塔台 SkyControl - 飞机（航迹跟随 / 出界回转 / 着陆判定）
 * 深化：机型表 / 侧风漂移 / 雷暴减速 / 盘旋等待 / 加速进近
 */
(function () {
  'use strict';
  var NEXT_ID = 1;
  function turnToward(a, target, maxStep) {
    var d = target - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + Math.max(-maxStep, Math.min(maxStep, d));
  }
  function Plane(game, x, y, heading, color, spec) {
    this.id = NEXT_ID++;
    this.game = game;
    this.x = x;
    this.y = y;
    this.heading = heading;
    this.color = color;
    this.spec = spec || SPECS.AIRCRAFT[0];
    this.jet = this.spec.id === 'jet';
    this.r = (this.jet ? CFG.JET_R : CFG.PLANE_R) * game.S * this.spec.rMul;
    this.speed = (this.jet ? CFG.JET_SPEED : CFG.PLANE_SPEED) * game.S *
      (1 + Math.min(game.score, 60) * 0.004) * this.spec.speedMul;
    this.path = [];       // 待飞航点
    this.dest = null;     // 航线终点机场
    this.trail = [];      // 白色航迹
    this.rng = game.rng.fork('plane/' + this.id);
    this.trailTimer = this.rng.next() * CFG.TRAIL_STEP;
    this.age = 0;
    this.dead = false;
    this.landing = false;
    this.selected = false;
    this.warnT = 0;
    this.holdT = 0;       // 盘旋等待剩余秒
    this.boostT = 0;      // 加速进近剩余秒
  }
  /* 设置航线：终点落在哪个机场（若有）即为其目的地 */
  Plane.prototype.setPath = function (pts) {
    this.path = [];
    var n = Math.min(pts.length, CFG.PATH_MAX_PTS);
    for (var i = 0; i < n; i++) this.path.push({ x: pts[i].x, y: pts[i].y });
    var last = this.path[this.path.length - 1];
    this.dest = last ? this.game.airportAt(last.x, last.y) : null;
  };
  Plane.prototype.inStorm = function () {
    var s = this.game.storm;
    return !!s && Math.hypot(s.x - this.x, s.y - this.y) < s.r;
  };
  Plane.prototype.update = function (dt) {
    var g = this.game, W = g.W, H = g.H, S = g.S;
    this.age += dt;
    this.warnT = Math.max(0, this.warnT - dt);
    if (this.holdT > 0) this.holdT = Math.max(0, this.holdT - dt);
    if (this.boostT > 0) this.boostT = Math.max(0, this.boostT - dt);

    var weatherMul = this.inStorm() ? CFG.STORM_SLOW : 1;
    var boostMul = this.boostT > 0 ? CFG.BOOST_MUL : 1;
    var step = this.speed * dt * weatherMul * boostMul;

    if (this.holdT > 0) {
      /* 盘旋等待：绕当前位置小幅转圈，避开冲突区 */
      this.heading += CFG.HOLD_RATE * dt;
      this.x += Math.cos(this.heading) * step;
      this.y += Math.sin(this.heading) * step;
    } else if (this.path.length) {
      var wp = this.path[0];
      var dx = wp.x - this.x, dy = wp.y - this.y;
      var d = Math.hypot(dx, dy);
      if (d > 0.001) this.heading = Math.atan2(dy, dx);
      var snap = this.spec.snap * S * (g.clearanceT > 0 ? 1.8 : 1);
      if (d <= Math.max(step, Math.max(5, snap))) {
        this.x = wp.x;
        this.y = wp.y;
        this.path.shift();
        if (!this.path.length) {
          if (this.dest && this.dest.unlocked && this.dest.color === this.color) {
            this.landing = true;
            return;
          }
          this.dest = null;
        }
      } else {
        this.x += dx / d * step;
        this.y += dy / d * step;
      }
    } else {
      var m = CFG.EDGE_MARGIN;
      var out = this.x < -m || this.x > W + m || this.y < -m || this.y > H + m;
      if (out) {
        var want = Math.atan2(H * 0.46 - this.y, W * 0.5 - this.x);
        this.heading = turnToward(this.heading, want, CFG.TURN_BACK_RATE * dt);
      }
      this.x += Math.cos(this.heading) * step;
      this.y += Math.sin(this.heading) * step;
      this.x = Math.max(-140, Math.min(W + 140, this.x));
      this.y = Math.max(-140, Math.min(H + 140, this.y));
    }

    /* 侧风：沿固定方向持续漂移（划线后仍会被吹偏，需提前量） */
    if (g.weather.wind) {
      this.x += g.weather.wind * S * dt;
      this.y += g.weather.wind * 0.28 * S * dt;
    }

    /* 途经自家机场上空即降落（允许提前切入） */
    if (this.dest && this.dest.unlocked && this.dest.color === this.color) {
      if (Math.hypot(this.dest.x - this.x, this.dest.y - this.y) < this.dest.r * 0.85) {
        this.landing = true;
        return;
      }
    }
    /* 航迹采样 */
    this.trailTimer += dt;
    if (this.trailTimer >= CFG.TRAIL_STEP) {
      this.trailTimer = 0;
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > CFG.TRAIL_MAX) this.trail.shift();
    }
  };
  window.Plane = Plane;
})();
