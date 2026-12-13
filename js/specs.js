/* ============================================================
 * 塔台规格表 - 机型 / 天气 / 指令 / 里程碑 / 成就 / 手册文案
 * 全部冻结表，运行期只读；同种子同输入可复现（RNG.fork 子流）。
 * 基准：AOSP android-17.0.0_r1 / 实验田组件语义；玩法层为原创扩展。
 * ============================================================ */
(function () {
  'use strict';

  /* 机型：速度倍率 / 分值 / 半径 / 航线吸附 / 限时；解锁按分数 */
  var AIRCRAFT = Object.freeze([
    Object.freeze({
      id: 'liner', name: '通勤客机', glyph: '✈', key: '客',
      speedMul: 1, score: 1, rMul: 1, snap: 5, limit: 0,
      unlockAt: 0, chance: 1,
      hint: '最常见的航班，速度平稳、划一条线就能回家',
      lore: '海岛之间的老式通勤机。螺旋桨转得不紧不慢，机长们习惯在塔台划完线之后才慢悠悠地拐弯。'
    }),
    Object.freeze({
      id: 'jet', name: '高速喷气机', glyph: '➤', key: '喷',
      speedMul: 1.5, score: 2, rMul: 0.78, snap: 5, limit: 0,
      unlockAt: 12, chance: 0.18,
      hint: '航速 ×1.5、+2 分，留给你的划线时间更短',
      lore: '三角翼、尖机鼻，从海平线上冒出来时只剩一个亮点。它不等人，所以塔台得先想好再去划。'
    }),
    Object.freeze({
      id: 'cargo', name: '重型货机', glyph: '▰', key: '货',
      speedMul: 0.72, score: 3, rMul: 1.35, snap: 9, limit: 0,
      unlockAt: 20, chance: 0.12,
      hint: '慢而大、+3 分，转弯宽，别让它挤进窄空域',
      lore: '满载补给的大家伙，翼展几乎盖住半座小岛。它转向要提前很久，但落地一次顶得上三趟通勤。'
    }),
    Object.freeze({
      id: 'priority', name: '紧急航班', glyph: '✦', key: '急',
      speedMul: 1.2, score: 3, rMul: 1, snap: 5, limit: 16,
      unlockAt: 28, chance: 0.10,
      hint: '16 秒内必须降落，否则被迫返航并损失 1 颗心',
      lore: '机身上闪着优先灯。塔台手册第 7 条写着：先给它一条最短的线，再管别人。'
    })
  ]);

  /* 天气：每 WEATHER_EVERY 次降落按种子抽一条，影响全局手感 */
  var WEATHER = Object.freeze([
    Object.freeze({
      id: 'clear', name: '晴朗', glyph: '☀',
      wind: 0, fog: 0, storm: 0, spawnMul: 1,
      hint: '标准能见度，无额外干扰',
      lore: '海面像一块被擦干净的玻璃。这种天气里出事故，塔台没法怪风。'
    }),
    Object.freeze({
      id: 'crosswind', name: '侧风', glyph: '⇢',
      wind: 26, fog: 0, storm: 0, spawnMul: 1,
      hint: '所有飞机持续横向漂移，划线后仍会被吹偏',
      lore: '风从东边来，把所有航迹轻轻推成斜的。老管制员会在上风侧多留半个机身。'
    }),
    Object.freeze({
      id: 'storm', name: '雷暴', glyph: '⚡',
      wind: 0, fog: 0, storm: 1, spawnMul: 0.9,
      hint: '海面出现雷暴圈，进入的航班减速并亮警示',
      lore: '云底压得很低，圈里连信标灯都发闷。绕开它比穿过去便宜得多。'
    }),
    Object.freeze({
      id: 'haze', name: '薄雾', glyph: '≋',
      wind: 0, fog: 0.3, storm: 0, spawnMul: 1.05,
      hint: '远景罩雾、航班稍密，注意早点划线',
      lore: '不是看不见，是看见得晚了一点。雾天的塔台靠的是提前量，不是反应速度。'
    })
  ]);

  /* 塔台指令：选中飞机后按键 */
  var COMMANDS = Object.freeze([
    Object.freeze({ id: 'hold', key: 'H', name: '盘旋等待', glyph: '◌',
      hint: '让选中航班绕当前点盘旋 4 秒，给别的飞机让出空域',
      lore: '一句“先等着”，换来四秒安静。手册说这是最便宜的冲突解法。' }),
    Object.freeze({ id: 'expedite', key: 'E', name: '加速进近', glyph: '»',
      hint: '选中航班 3 秒内航速 ×1.5，尽快脱离冲突区',
      lore: '有时候让一架快一点，比让三架慢一点更简单。' }),
    Object.freeze({ id: 'cancel', key: 'X', name: '撤销航线', glyph: '×',
      hint: '清空选中航班的航线，让它恢复直飞',
      lore: '划错了不用等它飞完，塔台有权把线擦掉重来。' })
  ]);

  /* 里程碑：按分数触发一次 */
  var MILESTONES = Object.freeze([
    Object.freeze({ at: 5, title: '首次交接', text: '五架平安落地，第 1 座塔台的灯亮了' }),
    Object.freeze({ at: 12, title: '喷气时代', text: '高速喷气机加入航班序列' }),
    Object.freeze({ at: 15, title: '第三跑道', text: '机场 C 启用，琥珀色航班到来' }),
    Object.freeze({ at: 20, title: '重载补给', text: '重型货机开始进港' }),
    Object.freeze({ at: 28, title: '优先通道', text: '紧急航班获批，注意 16 秒时限' }),
    Object.freeze({ at: 32, title: '四色全开', text: '机场 D 启用，四色空域全部运转' }),
    Object.freeze({ at: 45, title: '夜班塔台', text: '昼夜流转一周，夜航信标已熟记' }),
    Object.freeze({ at: 60, title: '云端调度', text: '航班密度封顶，剩下的只看手上这条线' })
  ]);

  /* 成就：统计触发，存 localStorage */
  var ACHIEVEMENTS = Object.freeze([
    Object.freeze({ id: 'firstNight', name: '夜航首降', glyph: '☾', hint: '在夜间完成一次降落' }),
    Object.freeze({ id: 'combo5', name: '五连降', glyph: '✧', hint: '一次连降达到 ×5' }),
    Object.freeze({ id: 'dodge10', name: '惊险十次', glyph: '◇', hint: '累计 10 次险情安全分开' }),
    Object.freeze({ id: 'clean25', name: '零事故 25', glyph: '▣', hint: '单局 25 次降落无撞机' }),
    Object.freeze({ id: 'allColors', name: '四色空域', glyph: '◈', hint: '四座机场全部启用' }),
    Object.freeze({ id: 'priority', name: '优先落地', glyph: '✦', hint: '让一架紧急航班按时落地' }),
    Object.freeze({ id: 'storm', name: '绕雷暴', glyph: '⚡', hint: '雷暴天气下完成一次降落' }),
    Object.freeze({ id: 'century', name: '百架进港', glyph: '∞', hint: '累计降落 100 架' })
  ]);

  /* 空域事件：强度曲线的波峰波谷。每 EVENT_EVERY 次降落抽一条，
   * peak 收紧间隔、calm 给呼吸点，避免「一直加压」的疲劳曲线。
   * 创意参考：降落高峰时段 / 随机航空事件 / 关卡强度曲线与呼吸点。 */
  var EVENTS = Object.freeze([
    Object.freeze({ id: 'rush', name: '进港高峰', glyph: '⇈', tone: 'peak', duration: 12,
      spawnMul: 0.70, broadcast: '进港高峰 · 航班密度上升，注意提前分流',
      hint: '12 秒内生成间隔缩短 30%', lore: '三架航班同时报出进近，塔台的手速第一次跟不上耳朵。' }),
    Object.freeze({ id: 'lull', name: '静默窗口', glyph: '◌', tone: 'calm', duration: 9,
      spawnMul: 1.55, broadcast: '静默窗口 · 空域暂时放空，整理一下航线',
      hint: '9 秒内生成间隔拉长，给一段呼吸', lore: '雷达上忽然只剩两个光点。老管制员会趁这九秒把椅子往后靠一靠。' }),
    Object.freeze({ id: 'priority', name: '优先通道', glyph: '✦', tone: 'peak', duration: 0,
      spawnMul: 1, broadcast: '优先通道 · 紧急航班申请进近，16 秒内必须落地',
      hint: '立刻投放一架紧急航班', lore: '机身闪着优先灯。手册第 7 条：先给它一条最短的线。' }),
    Object.freeze({ id: 'convoy', name: '编队进港', glyph: '⋈', tone: 'peak', duration: 0,
      spawnMul: 1, broadcast: '编队进港 · 两架同色航班同时进入空域',
      hint: '一次生成两架，留意琥珀菱形的冲突预测', lore: '两机相距不到一格，却都以为自己被单独放行。' }),
    Object.freeze({ id: 'squall', name: '阵风过境', glyph: '⇢', tone: 'peak', duration: 10,
      spawnMul: 1, broadcast: '阵风过境 · 侧风偏航，划线记得留上风侧余量',
      hint: '10 秒侧风漂移', lore: '风从东边来，把所有航迹轻轻推成斜的。' }),
    Object.freeze({ id: 'nightShift', name: '夜班换班', glyph: '☾', tone: 'neutral', duration: 0,
      spawnMul: 1, broadcast: '夜班换班 · 信标亮起，夜航记录开始',
      hint: '昼夜流转推进一段', lore: '塔台的灯灭了一盏，跑道边的信标反而更亮。' }),
    Object.freeze({ id: 'clearance', name: '放行窗口', glyph: '✓', tone: 'calm', duration: 10,
      spawnMul: 1, broadcast: '放行窗口 · 进近容差放宽，航线更易吸附',
      hint: '10 秒内航点吸附半径扩大', lore: '有时候海自己会让路，不需要你多划一笔。' }),
    Object.freeze({ id: 'beacon', name: '信标巡检', glyph: '◈', tone: 'neutral', duration: 8,
      spawnMul: 1, broadcast: '信标巡检 · 四色灯同步，核对机场与航班颜色',
      hint: '8 秒信标高亮，冗余编码复习', lore: '颜色会骗人，形状不会。巡检表上四栏并排：字母、徽记、纹理、色。' })
  ]);

  var HANDBOOK = Object.freeze({
    intro: '在无光的另一面，海面被昼与夜分成了四种颜色。以下是塔台留存的调度记录。',
    commandsIntro: '划线之外，塔台还有三句短语。选中飞机后按键即可下达。',
    weatherIntro: '天气不决定能不能飞，只决定你要提前多久划线。',
    aircraftIntro: '每一型飞机的脾气，都写在它进近的速度里。',
    rulesIntro: '一局执勤不是一条越拉越紧的直线。高峰之后必有静默窗口，这是留给管制员的呼吸。',
    eventsIntro: '以下八条广播按种子轮换，构成一局的强度曲线：波峰、波谷，再波峰。',
    codeIntro: '每座机场有四重身份：颜色、字母、形状徽记、纹理。灰度画面下也读得出来，这是刻意的冗余编码。'
  });

  window.SPECS = {
    AIRCRAFT: AIRCRAFT, WEATHER: WEATHER, COMMANDS: COMMANDS,
    MILESTONES: MILESTONES, ACHIEVEMENTS: ACHIEVEMENTS, EVENTS: EVENTS, HANDBOOK: HANDBOOK,
    WEATHER_EVERY: 9, EVENT_EVERY: 6,
    aircraft: function (id) { for (var i = 0; i < AIRCRAFT.length; i++) if (AIRCRAFT[i].id === id) return AIRCRAFT[i]; return AIRCRAFT[0]; },
    weather: function (id) { for (var i = 0; i < WEATHER.length; i++) if (WEATHER[i].id === id) return WEATHER[i]; return WEATHER[0]; },
    command: function (id) { for (var i = 0; i < COMMANDS.length; i++) if (COMMANDS[i].id === id) return COMMANDS[i]; return COMMANDS[0]; }
  };
})();
