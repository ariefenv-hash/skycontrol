/* 云端塔台 SkyControl - 游戏核心状态机
 * 原版：生成 / 调度 / 碰撞 / 计分 / 解锁 / 昼夜
 * 深化：种子化 RNG 子流 / 机型表 / 天气 / 塔台指令 / 冲突预测 / 里程碑与成就 / 存档码
 * 基准：AOSP android-17.0.0_r1 组件与动效语义；玩法扩展为原创，全部随机走子流可复现。
 */
(function () {
  'use strict';
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 忽略 */ } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Game() {
    this.state = 'menu';      // menu | playing | paused | over
    this.W = 960;
    this.H = 640;
    this.S = 1;
    this.airports = CFG.AIRPORTS.map(function (d, i) { return new Airport(d, i); });
    this.planes = [];
    this.nearPairs = [];      // 本帧险情组合（供渲染警示）
    this.conflicts = [];      // 冲突预测点（供渲染菱形）
    this.prevNear = {};       // 上一帧险情对，用于“惊险规避”判定
    this.score = 0;
    this.best = parseInt(lsGet(CFG.BEST_KEY) || '0', 10) || 0;
    this.lives = CFG.LIVES;
    this.landings = 0;
    this.cycleT = 0;          // 昼夜进度 0..1
    this.combo = 0;
    this.comboTimer = 0;
    this.spawnTimer = 0;
    this.time = 0;
    this.shake = 0;
    this.warnCd = 0;
    this.drawPlane = null;    // 正在被画线的飞机
    this.drawPts = [];
    this.selected = null;     // 当前选中航班（塔台指令作用对象）
    this.onToast = null;      // 由 main.js 注入
    this.newRecord = false;
    this.startBest = 0;

    /* —— 深化层状态 —— */
    this.seed = (Date.now() >>> 0);
    this.rng = RNG.make(this.seed);
    this.rSpawn = this.rng.fork('spawn');
    this.rAmbient = this.rng.fork('ambient');
    this.rWeather = this.rng.fork('weather');
    this.rLayout = this.rng.fork('layout');
    this.weather = SPECS.WEATHER[0];
    this.storm = null;
    this.milestones = {};
    this.predictT = 0;
    this.runFlags = 0;
    this.session = { landings: 0, crashes: 0, dodges: 0, bestCombo: 0, priority: 0,
      events: [], weatherSeen: [], milestones: [] };
    /* —— 体验层：空域事件 / 强度曲线 / 首航引导 / 执勤报告 —— */
    this.rEvent = this.rng.fork('event');
    this.activeEvent = null;
    this.eventTimer = 0;
    this.eventLandings = 0;
    this.lastTone = 'calm';
    this.clearanceT = 0;
    this.beaconT = 0;
    this.guide = 0;
    this.onBroadcast = null;   // 由 main.js 注入
    this.report = null;
  }

  Game.prototype.resize = function (W, H) {
    this.W = W;
    this.H = H;
    this.S = clamp(Math.min(W, H) / CFG.BASE_MIN, CFG.SCALE_MIN, CFG.SCALE_MAX);
    var self = this;
    this.airports.forEach(function (a) { a.resize(W, H, self.S); });
    this.planes.forEach(function (p) {
      p.x = clamp(p.x, -40, W + 40);
      p.y = clamp(p.y, -40, H + 40);
    });
    if (this.storm) this.storm.r = CFG.STORM_R * this.S;
  };

  Game.prototype.startGame = function (opts) {
    opts = opts || {};
    this.seed = (opts.seed == null ? (Date.now() >>> 0) : opts.seed) >>> 0;
    this.rng = RNG.make(this.seed);
    this.rSpawn = this.rng.fork('spawn');
    this.rAmbient = this.rng.fork('ambient');
    this.rWeather = this.rng.fork('weather');
    this.rLayout = this.rng.fork('layout');
    this.score = 0;
    this.lives = CFG.LIVES;
    this.landings = 0;
    this.cycleT = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.planes = [];
    this.nearPairs = [];
    this.conflicts = [];
    this.prevNear = {};
    this.spawnTimer = 1.4;
    this.shake = 0;
    this.newRecord = false;
    this.startBest = this.best;
    this.drawPlane = null;
    this.drawPts = [];
    this.selected = null;
    this.weather = SPECS.WEATHER[0];
    this.storm = null;
    this.milestones = {};
    this.predictT = 0;
    this.runFlags = 0;
    this.session = { landings: 0, crashes: 0, dodges: 0, bestCombo: 0, priority: 0,
      events: [], weatherSeen: [], milestones: [] };
    this.rEvent = this.rng.fork('event');
    this.activeEvent = null; this.eventTimer = 0; this.eventLandings = 0;
    this.lastTone = 'calm'; this.clearanceT = 0; this.beaconT = 0;
    this.guide = 3; this.report = null;
    this.airports.forEach(function (a) {
      a.unlocked = a.unlockAt === 0;
      a.popT = 1;
    });
    this.state = 'playing';
    this.saveRun();
  };

  Game.prototype.spawnInterval = function () {
    var mul = this.weather.spawnMul * (this.nightFactor() > 0.5 ? 0.96 : 1) *
      (this.activeEvent ? this.activeEvent.spawnMul : 1);
    return Math.max(CFG.SPAWN_MIN, CFG.SPAWN_START - this.score * CFG.SPAWN_STEP) / 1000 * mul;
  };
  Game.prototype.maxPlanes = function () {
    return Math.min(CFG.MAX_PLANES_BASE + Math.floor(this.score / 6), CFG.MAX_PLANES_CAP);
  };
  /* 与 Renderer.skyColors 同一套真源相位公式 */
  Game.prototype.nightFactor = function () {
    var t = this.cycleT, seg = Math.floor(t * 4) % 4, f = t * 4 - Math.floor(t * 4);
    if (seg === 1) return f;
    if (seg === 2) return 1 - f;
    return 0;
  };

  Game.prototype.update = function (dt) {
    this.time += dt;
    fx.update(dt);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.warnCd -= dt;
    if (this.clearanceT > 0) this.clearanceT = Math.max(0, this.clearanceT - dt);
    if (this.beaconT > 0) this.beaconT = Math.max(0, this.beaconT - dt);
    if (this.activeEvent && this.activeEvent.duration > 0) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) this.endEvent();
    }
    var self = this;
    this.airports.forEach(function (a) {
      a.update(dt);
      /* 单调 decelerate：替代原 easeOutBack 过冲，解锁弹出不再弹一下 */
      if (a.popT < 1) a.popT = Math.min(1, a.popT + dt * 2.6);
    });

    if (this.state === 'playing') {
      if (this.combo > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) { this.combo = 0; this.comboTimer = 0; }
      }
      if (this.drawPlane && this.drawPlane.dead) this.endDraw();
      if (this.selected && this.selected.dead) this.selected = null;
      // 生成航班
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnPlane(false);
        this.spawnTimer = this.spawnInterval() *
          (1 - CFG.SPAWN_JITTER / 2 + this.rSpawn.next() * CFG.SPAWN_JITTER);
      }
      // 飞机运动
      var i, p;
      for (i = 0; i < this.planes.length; i++) {
        p = this.planes[i];
        if (!p.dead) p.update(dt);
      }
      // 紧急航班超时
      for (i = 0; i < this.planes.length; i++) {
        p = this.planes[i];
        if (!p.dead && p.spec.limit > 0 && p.age > p.spec.limit) this.missPriority(p);
      }
      // 降落结算
      var landing = this.planes.filter(function (q) { return q.landing && !q.dead; });
      for (i = 0; i < landing.length; i++) this.land(landing[i]);
      // 碰撞检测（每帧最多处理一次撞机，与原版一致）
      this.nearPairs.length = 0;
      var crashed = false;
      var nearNow = {};
      for (i = 0; i < this.planes.length && !crashed; i++) {
        var a = this.planes[i];
        if (a.dead) continue;
        for (var j = i + 1; j < this.planes.length; j++) {
          var b = this.planes[j];
          if (b.dead) continue;
          var d = Math.hypot(a.x - b.x, a.y - b.y);
          var sumR = a.r + b.r;
          if (d < sumR) { this.crash(a, b); crashed = true; break; }
          if (d < sumR + CFG.NEAR_MISS_GAP * this.S) {
            this.nearPairs.push([a, b]);
            nearNow[a.id + ':' + b.id] = 1;
          }
        }
      }
      // 惊险规避：上一帧危险、这一帧安全分开且两机都还在
      Object.keys(this.prevNear).forEach(function (key) {
        if (nearNow[key]) return;
        var ids = key.split(':'), pa = self.findPlane(ids[0]), pb = self.findPlane(ids[1]);
        if (!pa || !pb || pa.dead || pb.dead) return;
        if (Math.hypot(pa.x - pb.x, pa.y - pb.y) > (pa.r + pb.r + CFG.NEAR_MISS_GAP * self.S) * 1.35) {
          self.session.dodges++;
          Save.bump('dodges');
          fx.text((pa.x + pb.x) / 2, (pa.y + pb.y) / 2 - 16 * self.S, '惊险规避', '#ffffff',
            { size: 13 * self.S, life: 0.9 });
          self.checkAchievements();
        }
      });
      this.prevNear = nearNow;
      // 险情警报
      if (this.nearPairs.length && this.warnCd <= 0) {
        SFX.warn();
        this.warnCd = CFG.WARN_COOLDOWN;
        this.nearPairs.forEach(function (pr) {
          pr[0].warnT = 0.5;
          pr[1].warnT = 0.5;
        });
      }
      // 冲突预测（前瞻轨迹采样，节流）
      this.predictT -= dt;
      if (this.predictT <= 0) { this.predictT = CFG.PREDICT_EVERY; this.predictConflicts(); }
    } else if (this.state === 'menu') {
      if (this.planes.length < 3 && this.rAmbient.next() < dt * 0.6) this.spawnPlane(true);
      for (var k = 0; k < this.planes.length; k++) {
        if (!this.planes[k].dead) this.planes[k].update(dt);
      }
    }
    this.planes = this.planes.filter(function (q) { return !q.dead; });
  };

  Game.prototype.findPlane = function (id) {
    for (var i = 0; i < this.planes.length; i++) if (String(this.planes[i].id) === String(id)) return this.planes[i];
    return null;
  };

  /* ===== 冲突预测：按当前航线/航向采样未来轨迹，时间对齐后找近距离点 ===== */
  Game.prototype.futureTrack = function (p) {
    var out = [], S = this.S;
    var x = p.x, y = p.y, h = p.heading;
    var speed = p.speed * (p.boostT > 0 ? CFG.BOOST_MUL : 1);
    var pathIdx = 0;
    for (var t = 0; t <= CFG.CONFLICT_LOOKAHEAD; t += CFG.CONFLICT_STEP) {
      out.push({ x: x, y: y, t: t });
      var step = speed * CFG.CONFLICT_STEP;
      if (p.holdT > 0) {
        h += CFG.HOLD_RATE * CFG.CONFLICT_STEP;
      } else if (p.path.length) {
        var wp = p.path[Math.min(pathIdx, p.path.length - 1)];
        var dx = wp.x - x, dy = wp.y - y, d = Math.hypot(dx, dy);
        if (d <= Math.max(step, 5)) { pathIdx++; if (pathIdx >= p.path.length) h = p.heading; }
        else h = Math.atan2(dy, dx);
      }
      x += Math.cos(h) * step + this.weather.wind * CFG.CONFLICT_STEP * S;
      y += Math.sin(h) * step;
    }
    return out;
  };
  Game.prototype.predictConflicts = function () {
    this.conflicts = [];
    var ps = this.planes.filter(function (p) { return !p.dead; });
    if (ps.length < 2) return;
    var tracks = ps.map(this.futureTrack, this);
    var gap = CFG.CONFLICT_GAP * this.S;
    for (var i = 0; i < ps.length; i++) {
      for (var j = i + 1; j < ps.length; j++) {
        var A = tracks[i], B = tracks[j], found = null;
        for (var m = 0; m < A.length && !found; m++) {
          for (var n = 0; n < B.length; n++) {
            if (Math.abs(A[m].t - B[n].t) > CFG.CONFLICT_DT) continue;
            if (Math.hypot(A[m].x - B[n].x, A[m].y - B[n].y) < gap) {
              found = { x: (A[m].x + B[n].x) / 2, y: (A[m].y + B[n].y) / 2,
                t: (A[m].t + B[n].t) / 2, a: ps[i], b: ps[j] };
              break;
            }
          }
        }
        if (found) this.conflicts.push(found);
      }
    }
  };

  /* ===== 机型 / 天气 ===== */
  Game.prototype.availableAircraft = function () {
    return SPECS.AIRCRAFT.filter(function (a) { return a.unlockAt === 0; });
  };
  Game.prototype.pickAircraft = function () {
    var pool = SPECS.AIRCRAFT.filter(function (a) { return a.unlockAt === 0 || this.score >= a.unlockAt; }, this);
    var weights = [], total = 0;
    for (var i = 0; i < pool.length; i++) {
      var w = pool[i].id === 'liner' ? 1 - pool.slice(1).reduce(function (s, a) { return s + a.chance; }, 0) : pool[i].chance;
      weights.push(Math.max(0.02, w)); total += weights[i];
    }
    var r = this.rSpawn.next() * total;
    for (i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) return pool[i]; }
    return pool[0];
  };
  Game.prototype.rollWeather = function () {
    var w = this.rWeather.pick(SPECS.WEATHER);
    this.weather = w;
    if (this.session.weatherSeen.indexOf(w.name) === -1) this.session.weatherSeen.push(w.name);
    this.storm = null;
    if (w.storm) {
      this.storm = {
        x: this.rLayout.rand(0.2, 0.8) * this.W,
        y: this.rLayout.rand(0.2, 0.8) * this.H,
        r: CFG.STORM_R * this.S, phase: 0
      };
    }
    if (this.onToast) this.onToast('天气转' + w.name + ' · ' + w.hint);
    SFX.unlock();
  };

  /* ===== 空域事件：波峰之后优先给波谷，避免持续加压的疲劳曲线 ===== */
  Game.prototype.pickEvent = function () {
    var pool = SPECS.EVENTS;
    var e = this.rEvent.pick(pool);
    if (this.lastTone === 'peak' && e.tone === 'peak' && this.rEvent.chance(0.72)) {
      var calm = pool.filter(function (x) { return x.tone === 'calm'; });
      e = this.rEvent.pick(calm);
    }
    return e;
  };
  Game.prototype.rollEvent = function () {
    if (this.activeEvent && this.activeEvent.duration > 0) this.endEvent();
    var e = this.pickEvent();
    this.activeEvent = e;
    this.eventTimer = e.duration;
    this.lastTone = e.tone;
    this.session.events.push(e.name);
    if (this.onBroadcast) this.onBroadcast({ glyph: e.glyph, tone: e.tone, text: e.broadcast });
    SFX.unlock();
    /* 即时型事件 */
    if (e.id === 'priority') this.spawnPlane(false, SPECS.aircraft('priority'));
    else if (e.id === 'convoy') { this.spawnPlane(false); this.spawnPlane(false); }
    else if (e.id === 'squall') {
      this.weather = SPECS.weather('crosswind');
      this.storm = null;
    } else if (e.id === 'nightShift') {
      this.cycleT = (this.cycleT + 0.22) % 1;
    } else if (e.id === 'clearance') this.clearanceT = e.duration;
    else if (e.id === 'beacon') this.beaconT = e.duration;
  };
  Game.prototype.endEvent = function () {
    var e = this.activeEvent;
    this.activeEvent = null;
    this.eventTimer = 0;
    if (e && e.id === 'squall') {
      /* 阵风结束回到种子决定的天气，不硬留侧风 */
      this.rollWeather();
    }
  };

  Game.prototype.spawnPlane = function (ambient, forceSpec) {
    if (this.planes.length >= this.maxPlanes()) return;
    var active = this.airports.filter(function (a) { return a.unlocked; });
    if (!active.length) return;
    var R = ambient ? this.rAmbient : this.rSpawn;
    var ap = active[(R.next() * active.length) | 0];
    var W = this.W, H = this.H, S = this.S;
    var x = 0, y = 0, ok = false;
    for (var t = 0; t < 14 && !ok; t++) {
      var e = (R.next() * 4) | 0;
      var m = 30 * S;
      if (e === 0) { x = W * (0.1 + R.next() * 0.8); y = -m; }
      else if (e === 1) { x = W + m; y = H * (0.1 + R.next() * 0.8); }
      else if (e === 2) { x = W * (0.1 + R.next() * 0.8); y = H + m; }
      else { x = -m; y = H * (0.1 + R.next() * 0.8); }
      ok = true;
      for (var i = 0; i < this.planes.length; i++) {
        var q = this.planes[i];
        if (Math.hypot(q.x - x, q.y - y) < 130 * S) { ok = false; break; }
      }
    }
    if (!ok) return;
    var tx = W * (0.3 + R.next() * 0.4);
    var ty = H * (0.3 + R.next() * 0.4);
    var heading = Math.atan2(ty - y, tx - x) + (R.next() - 0.5) * 0.7;
    var spec = forceSpec || (ambient ? SPECS.AIRCRAFT[0] : this.pickAircraft());
    this.planes.push(new Plane(this, x, y, heading, ap.color, spec));
  };

  Game.prototype.airportAt = function (x, y) {
    var pad = 8 * this.S;
    for (var i = 0; i < this.airports.length; i++) {
      var a = this.airports[i];
      if (a.unlocked && a.contains(x, y, pad)) return a;
    }
    return null;
  };

  /* ===== 划线交互 ===== */
  Game.prototype.grabPlaneAt = function (x, y) {
    var best = null, bestD = Infinity;
    var extra = CFG.GRAB_R * this.S;
    for (var i = 0; i < this.planes.length; i++) {
      var p = this.planes[i];
      if (p.dead) continue;
      var d = Math.hypot(p.x - x, p.y - y);
      if (d < p.r + extra && d < bestD) { best = p; bestD = d; }
    }
    return best;
  };
  Game.prototype.select = function (plane) {
    if (this.selected && this.selected !== plane) this.selected.selected = false;
    this.selected = plane || null;
    if (this.selected) this.selected.selected = true;
  };
  Game.prototype.beginDraw = function (plane) {
    this.drawPlane = plane;
    this.drawPts = [];
    this.select(plane);
  };
  Game.prototype.extendDraw = function (x, y) {
    if (!this.drawPlane) return;
    var last = this.drawPts[this.drawPts.length - 1];
    var ref = last || this.drawPlane;
    if (Math.hypot(ref.x - x, ref.y - y) >= CFG.PATH_MIN_SEG * this.S &&
        this.drawPts.length < CFG.PATH_MAX_PTS) {
      this.drawPts.push({ x: x, y: y });
    }
  };
  Game.prototype.endDraw = function () {
    var p = this.drawPlane;
    var pts = this.drawPts;
    this.drawPlane = null;
    this.drawPts = [];
    if (!p) return;
    if (pts.length >= 2) {
      p.setPath(pts);
      SFX.drop();
    } else {
      p.path = [];
      p.dest = null;
    }
    /* 选中态保留：点过一架飞机后即可对它下指令 */
  };

  /* ===== 塔台指令 ===== */
  Game.prototype.command = function (id) {
    if (this.state !== 'playing') return false;
    var p = this.selected || this.drawPlane;
    if (!p || p.dead) return false;
    var cmd = SPECS.command(id);
    if (id === 'hold') {
      p.holdT = CFG.HOLD_MS / 1000;
      fx.text(p.x, p.y - p.r - 18 * this.S, '◌ 盘旋等待', '#ffffff', { size: 12 * this.S, life: 1 });
    } else if (id === 'expedite') {
      p.boostT = CFG.BOOST_MS / 1000;
      fx.text(p.x, p.y - p.r - 18 * this.S, '» 加速进近', '#ffffff', { size: 12 * this.S, life: 1 });
    } else if (id === 'cancel') {
      p.path = []; p.dest = null;
      fx.text(p.x, p.y - p.r - 18 * this.S, '× 撤销航线', '#ffffff', { size: 12 * this.S, life: 1 });
    }
    SFX.ui();
    if (this.onToast) this.onToast(cmd.name + ' · ' + p.spec.name);
    return true;
  };

  /* ===== 降落 / 撞机 / 结束 ===== */
  Game.prototype.land = function (p) {
    p.dead = true;
    p.landing = false;
    var pts = p.spec.score;
    this.score += pts;
    this.landings += 1;
    this.session.landings += 1;
    if (this.guide > 0) this.guide -= 1;
    this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
    this.comboTimer = CFG.COMBO_WINDOW;
    this.session.bestCombo = Math.max(this.session.bestCombo, this.combo);
    this.cycleT = (this.cycleT + 1 / CFG.CYCLE_LANDINGS) % 1;
    var S = this.S;
    var ap = p.dest;
    if (!ap) {
      for (var i = 0; i < this.airports.length; i++) {
        if (this.airports[i].color === p.color && this.airports[i].unlocked) { ap = this.airports[i]; break; }
      }
    }
    if (ap) {
      fx.ring(ap.x, ap.y, ap.color, { r0: ap.r * 0.4, r1: ap.r * 1.7, life: 0.55, width: 3.5 * S });
      fx.burst(ap.x, ap.y, [ap.color, '#ffffff', '#ffe18a'], 12, { speed: 110 * S, life: 0.6, size: 3.5 * S });
      fx.text(ap.x, ap.y - ap.r - 12 * S, '+' + pts, ap.color, { size: 17 * S, life: 1 });
      if (this.combo >= 2) fx.text(ap.x, ap.y + ap.r + 16 * S, '连降 ×' + this.combo, '#ffffff', { size: 13 * S, life: 1.1 });
    }
    SFX.land(this.combo, p.spec.id === 'jet');
    // 统计与情景成就
    Save.bump('totalLandings');
    var st = Save.stats();
    if (this.combo > st.bestCombo) { st.bestCombo = this.combo; Save.saveStats(st); }
    if (this.nightFactor() > 0.45 && Save.grant('firstNight')) this.achievement('夜航首降');
    if (this.weather.id === 'storm' && Save.grant('storm')) this.achievement('绕雷暴');
    if (p.spec.id === 'priority') { this.session.priority++; if (Save.grant('priority')) this.achievement('优先落地'); }
    this.checkAchievements();
    // 解锁新机场
    var self = this;
    this.airports.forEach(function (a) {
      if (!a.unlocked && self.score >= a.unlockAt) {
        a.unlocked = true;
        a.popT = 0;
        fx.ring(a.x, a.y, a.color, { r0: 6, r1: a.r * 2.4, life: 0.8, width: 4 * self.S });
        fx.text(a.x, a.y - a.r - 14 * self.S, '机场 ' + a.key + ' 启用', '#ffffff', { size: 15 * self.S, life: 1.4 });
        SFX.unlock();
        if (self.onToast) self.onToast('机场 ' + a.key + ' 已启用！新颜色航班即将到来');
      }
    });
    // 里程碑
    SPECS.MILESTONES.forEach(function (m) {
      if (self.score >= m.at && !self.milestones[m.at]) {
        self.milestones[m.at] = 1;
        self.session.milestones.push(m.title);
        if (self.onBroadcast) self.onBroadcast({ glyph: '✧', tone: 'calm', text: m.title + ' · ' + m.text });
        SFX.unlock();
      }
    });
    // 天气轮换 / 空域事件（每 6 次降落一次，波峰波谷交替）
    if (this.landings % CFG.WEATHER_EVERY === 0) this.rollWeather();
    this.eventLandings += 1;
    if (this.eventLandings % SPECS.EVENT_EVERY === 0) this.rollEvent();
    if (this.score > this.best) {
      this.best = this.score;
      lsSet(CFG.BEST_KEY, String(this.best));
    }
    this.saveRun();
  };

  Game.prototype.checkAchievements = function () {
    var st = Save.stats(), s = this.session;
    if (this.combo >= 5 && Save.grant('combo5')) this.achievement('五连降');
    if (st.dodges >= 10 && Save.grant('dodge10')) this.achievement('惊险十次');
    if (s.landings >= 25 && s.crashes === 0 && Save.grant('clean25')) this.achievement('零事故 25');
    if (this.airports.every(function (a) { return a.unlocked; }) && Save.grant('allColors')) this.achievement('四色空域');
    if (st.totalLandings >= 100 && Save.grant('century')) this.achievement('百架进港');
  };
  Game.prototype.achievement = function (name) {
    if (this.onToast) this.onToast('成就解锁 · ' + name);
    SFX.unlock();
  };

  Game.prototype.missPriority = function (p) {
    p.dead = true;
    this.lives -= 1;
    this.shake = 0.7;
    var S = this.S;
    fx.text(p.x, p.y - 20 * S, '紧急航班返航', '#ff8a6a', { size: 14 * S, life: 1.3 });
    fx.ring(p.x, p.y, '#ff7a5a', { r0: 8, r1: 70 * S, life: 0.6, width: 3 * S });
    SFX.crash();
    if (this.onToast) this.onToast('紧急航班已返航 · 损失 1 颗心');
    if (this.lives <= 0) this.gameOver();
  };

  Game.prototype.crash = function (a, b) {
    a.dead = true;
    b.dead = true;
    this.lives -= 1;
    this.shake = 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.session.crashes += 1;
    Save.bump('totalCrashes');
    var S = this.S;
    [a, b].forEach(function (p) {
      fx.burst(p.x, p.y, ['#ff8a50', '#ffd23e', '#e8564e', '#64798c'], 16,
        { speed: 210 * S, life: 0.8, size: 4.5 * S, grav: 140 * S });
      fx.smoke(p.x, p.y, 5);
      fx.ring(p.x, p.y, '#ff5a4e', { r0: 8, r1: 85 * S, life: 0.55, width: 4 * S });
    });
    SFX.crash();
    if (this.drawPlane && (this.drawPlane === a || this.drawPlane === b)) this.endDraw();
    if (this.lives <= 0) this.gameOver();
  };

  Game.prototype.gameOver = function () {
    this.state = 'over';
    this.newRecord = this.score > this.startBest && this.score > 0;
    SFX.over();
    lsSet(CFG.BEST_KEY, String(this.best));
    Save.clearRun();
    /* 执勤报告：一局的努力只在结算一次性给个看得见的总账 */
    var st = Save.stats();
    this.report = {
      score: this.score, best: this.best, newRecord: this.newRecord,
      landings: this.session.landings, crashes: this.session.crashes,
      bestCombo: this.session.bestCombo, dodges: this.session.dodges,
      events: this.session.events.slice(), weather: this.session.weatherSeen.slice(),
      milestones: this.session.milestones.slice(), achievements: st.achievements.slice(),
      seed: this.seed
    };
  };

  Game.prototype.saveRun = function () {
    if (this.state !== 'playing') return;
    Save.saveRun({ seed: this.seed, score: this.score, best: this.best,
      landings: this.landings, flags: this.runFlags });
  };

  window.Game = Game;
})();
