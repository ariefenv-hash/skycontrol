/* 云端塔台 SkyControl - 机场（着陆点） */
(function () {
  'use strict';
  var RUNWAY_ANGLES = [0.5, -0.4, 1.15, -1.0];
  function Airport(def, index) {
    this.key = def.key;
    this.fx = def.fx;           // 横向位置比例
    this.fy = def.fy;           // 纵向位置比例
    this.color = def.color;
    this.unlockAt = def.unlockAt;
    this.index = index;
    this.runwayAngle = RUNWAY_ANGLES[index % RUNWAY_ANGLES.length];
    this.unlocked = def.unlockAt === 0;
    this.x = 0;
    this.y = 0;
    this.r = 34;
    this.popT = 1;              // 解锁弹出动画进度
    this.beacon = Math.random() * Math.PI * 2;
  }
  Airport.prototype.resize = function (W, H, S) {
    /* 边距与岛屿外接半径同源：整岛（含浅滩环）必须留在视口内 */
    var m = Math.max(78 * S, WorldUtil.islandRadius(S) + 10 * S);
    this.x = Math.min(Math.max(this.fx * W, m), W - m);
    this.y = Math.min(Math.max(this.fy * H, m), H - m);
    this.r = 34 * S;
  };
  Airport.prototype.contains = function (x, y, pad) {
    return Math.hypot(x - this.x, y - this.y) <= this.r + (pad || 0);
  };
  Airport.prototype.update = function (dt) {
    this.beacon += dt * 2.2;
  };
  window.Airport = Airport;
})();
