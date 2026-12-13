/* 云端塔台 SkyControl - 粒子 / 光环 / 飘字特效 */
(function () {
  'use strict';
  function FX() {
    this.parts = [];   // 碎屑
    this.rings = [];   // 扩散光环
    this.texts = [];   // 飘字
    this.smokes = [];  // 烟雾
  }
  FX.prototype.burst = function (x, y, colors, n, opt) {
    opt = opt || {};
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = (opt.speed || 150) * (0.35 + Math.random() * 0.9);
      this.parts.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: (opt.life || 0.7) * (0.6 + Math.random() * 0.7),
        age: 0,
        size: (opt.size || 4) * (0.6 + Math.random() * 0.9),
        color: colors[(Math.random() * colors.length) | 0],
        grav: opt.grav || 0
      });
    }
  };
  FX.prototype.ring = function (x, y, color, opt) {
    opt = opt || {};
    this.rings.push({
      x: x, y: y, color: color,
      r0: opt.r0 || 6, r1: opt.r1 || 46,
      life: opt.life || 0.5, age: 0,
      width: opt.width || 3
    });
  };
  FX.prototype.text = function (x, y, str, color, opt) {
    opt = opt || {};
    this.texts.push({
      x: x, y: y, str: str, color: color,
      life: opt.life || 0.9, age: 0,
      size: opt.size || 16,
      vy: opt.vy != null ? opt.vy : -28
    });
  };
  FX.prototype.smoke = function (x, y, n) {
    for (var i = 0; i < n; i++) {
      this.smokes.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        r: 5 + Math.random() * 8,
        life: 0.8 + Math.random() * 0.6,
        age: 0,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 0.5) * 30 - 12
      });
    }
  };
  FX.prototype.update = function (dt) {
    var i, p;
    for (i = this.parts.length - 1; i >= 0; i--) {
      p = this.parts[i];
      p.age += dt;
      if (p.age >= p.life) { this.parts.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
      p.vx *= 0.985;
      p.vy *= 0.985;
    }
    for (i = this.rings.length - 1; i >= 0; i--) {
      p = this.rings[i];
      p.age += dt;
      if (p.age >= p.life) this.rings.splice(i, 1);
    }
    for (i = this.texts.length - 1; i >= 0; i--) {
      p = this.texts[i];
      p.age += dt;
      if (p.age >= p.life) { this.texts.splice(i, 1); continue; }
      p.y += p.vy * dt;
      p.vy *= 0.94;
    }
    for (i = this.smokes.length - 1; i >= 0; i--) {
      p = this.smokes[i];
      p.age += dt;
      if (p.age >= p.life) { this.smokes.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += 9 * dt;
    }
  };
  FX.prototype.draw = function (ctx) {
    var i, p, t;
    // 烟雾
    for (i = 0; i < this.smokes.length; i++) {
      p = this.smokes[i];
      t = p.age / p.life;
      ctx.globalAlpha = 0.32 * (1 - t);
      ctx.fillStyle = '#5a6b7a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // 光环
    for (i = 0; i < this.rings.length; i++) {
      p = this.rings[i];
      t = p.age / p.life;
      var e = 1 - Math.pow(1 - t, 2.2);
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(0.6, p.width * (1 - t * 0.6));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * e, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 碎屑
    for (i = 0; i < this.parts.length; i++) {
      p = this.parts[i];
      t = p.age / p.life;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    // 飘字
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (i = 0; i < this.texts.length; i++) {
      p = this.texts[i];
      t = p.age / p.life;
      ctx.globalAlpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      ctx.font = '900 ' + Math.round(p.size) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.lineWidth = Math.max(2, p.size * 0.22);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.strokeText(p.str, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.str, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  };
  window.FX = FX;
  window.fx = new FX();
})();
