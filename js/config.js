/* 云端塔台 SkyControl - 全局配置 */
(function () {
  'use strict';
  var CFG = {
    TITLE: '云端塔台 SkyControl',
    VERSION: '1.0.0',

    // 世界与缩放
    BASE_MIN: 640,      // 基准短边（缩放参照）
    SCALE_MIN: 0.8,
    SCALE_MAX: 1.25,

    // 机场
    LANDING_R: 34,      // 着陆判定半径（×S）
    AIRPORTS: [
      { key: 'A', fx: 0.24, fy: 0.66, color: '#2ec48c', unlockAt: 0 },
      { key: 'B', fx: 0.76, fy: 0.34, color: '#ff6b6b', unlockAt: 0 },
      { key: 'C', fx: 0.52, fy: 0.84, color: '#ffaa3d', unlockAt: 15 },
      { key: 'D', fx: 0.5,  fy: 0.16, color: '#8f6bff', unlockAt: 32 }
    ],

    // 飞机
    PLANE_R: 11,        // 普通机半径（×S）
    JET_R: 8.5,         // 喷气机半径（×S）
    PLANE_SPEED: 68,    // px/s（×S）
    JET_SPEED: 102,
    JET_UNLOCK: 12,     // 解锁喷气机的分数
    JET_CHANCE: 0.18,
    TURN_BACK_RATE: 1.9,// 出界回转角速度 rad/s
    EDGE_MARGIN: 30,    // 出界判定边距 px
    TRAIL_MAX: 26,      // 航迹点数
    TRAIL_STEP: 0.045,  // 航迹采样间隔 s

    // 航线绘制
    GRAB_R: 30,         // 抓取判定附加半径（×S）
    PATH_MIN_SEG: 14,   // 航点最小间距（×S）
    PATH_MAX_PTS: 72,   // 航点上限

    // 碰撞与险情
    NEAR_MISS_GAP: 22,  // 险情额外距离（×S）
    WARN_COOLDOWN: 0.9, // 警报音冷却 s

    // 节奏
    SPAWN_START: 4600,  // 初始生成间隔 ms
    SPAWN_MIN: 1600,
    SPAWN_STEP: 52,     // 每次降落缩减 ms
    SPAWN_JITTER: 0.25, // 间隔随机抖动比例
    START_PLANES: 2,    // 开局即有的机场数（配色）
    MAX_PLANES_BASE: 5,
    MAX_PLANES_CAP: 13,
    LIVES: 3,

    // 昼夜循环：每 N 次降落转完一圈
    CYCLE_LANDINGS: 40,
    COMBO_WINDOW: 4.5,  // 连降判定窗口 s

    BEST_KEY: 'skycontrol_best',

    // —— 深化层：天气 / 指令 / 冲突预测 ——
    WEATHER_EVERY: 9,       // 每 N 次降落换一次天气（与 SPECS.WEATHER_EVERY 一致）
    STORM_R: 86,            // 雷暴圈半径（×S）
    STORM_SLOW: 0.62,       // 雷暴圈内航速倍率
    HOLD_MS: 4000,          // 盘旋等待时长
    HOLD_RATE: 1.25,        // 盘旋角速度 rad/s
    BOOST_MS: 3000,         // 加速进近时长
    BOOST_MUL: 1.5,
    CONFLICT_LOOKAHEAD: 3,  // 冲突预测前瞻秒数
    CONFLICT_STEP: 0.25,    // 轨迹采样步长 s
    CONFLICT_GAP: 24,       // 判定为冲突的间距（×S）
    CONFLICT_DT: 0.55,      // 两机到达时间差阈值 s
    PREDICT_EVERY: 0.2      // 冲突预测重算间隔 s
  };
  window.CFG = CFG;
})();
