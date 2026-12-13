# 云端塔台 SKYCONTROL · 深化版

明亮海岛上的航线指挥游戏。你是塔台管制员：彩色飞机不断从四面八方飞来，用手指（或鼠标）从飞机上向外划出一条航线，引导它们降落到**同色机场**——同时绝对不能让任何两架飞机在空中相撞。

纯原生 HTML / CSS / JavaScript，零依赖、无构建步骤、无外部资源（音效全部由 WebAudio 实时合成），`file://` 双击直开可玩。

> 基准：AOSP `android-17.0.0_r1` + AndroidX / MDC 原生源码；官方 Web 版仅作旁证。
> 实验田真源来自 `md3e-try`（dynamicColor.ts / monetStyleSpec.ts）、`sandtrix-vite`（imagePalette.ts）、
> `fw_final`（AOSP 组件 / MaterialShapes）、`graphite-workshop-v3`（EdgeEffect / md3Tokens）。

## 怎么运行

- **最简单**：解压后直接双击 `index.html`。
- **本地服务器**（可选）：`python3 -m http.server 8000` 后打开 `http://localhost:8000`。

## 操作

| 输入 | 功能 |
| --- | --- |
| 鼠标 / 手指拖拽 | 从飞机上划出航线（可随时重新划线改航） |
| H / E / X | 选中航班后：盘旋等待 / 加速进近 / 撤销航线 |
| ? 或“?”按钮 | 打开塔台手册（Esc 关闭） |
| C | 复制种子码 |
| P / Esc | 暂停 / 继续 |
| 空格 / 回车 | 开始 / 结算后重开 |
| 右上“◐ 塔台设置” | 主题面板：10 配色方案 / 明暗 / 图片取色 / 减少动效 / 音量 |
| 菜单 | 每日种子、沿用上次种子 |

## 玩法规则

- 飞机的颜色 = 它能降落的机场颜色（A 绿 / B 珊瑚 / C 琥珀 / D 紫）。
- 航线终点落在哪个机场，就是它的目的地；终点颜色不匹配会显示红色叉号，飞机抵达后会继续直飞，需要重新划线。
- 任何两架飞机靠得太近会亮起红色警示圈；撞上即损失 1 颗心，3 颗心用完游戏结束。
- 没有航线的飞机会直飞并自动折返，不会凭空消失——但放任不管迟早出事故。
- 4.5 秒内连续降落触发“连降”提示，连降次数越多，降落音效音调越高。
- **冲突预测**：琥珀菱形标出未来 3 秒内两机航迹的相遇点与“预计冲突”标签，与既有的红色“险情”分开，能在撞之前改航。

## 深化内容

### 一、实验田组件应用

- `theme/m3e-core.js`（26.8KB IIFE）逐值取自实验田 AOSP17 真源：HCT / 10 个 MCU 变体 / `buildSchemePreviewColors` 四色预览 / 本地图片取色。
- `theme/sky-theme.js` 把派生 M3 角色映射到 `--ae-*` tokens，主题面板与手册**共用一套调色板**；组件层对齐 `fw_final/src/aosp/components`：Md3Switch（52×32 轨道、手柄恒 24、按压 28、✓/✕ 图标）、AospSlider、AospTabs、AospCard、AospSnackbar、四象限三色拼盘（`c0==c1` 合上半圆）。
- 状态层 0.10 / 0.08，形状与单调缓动取自 `gw_v3/src/aosp/md3Tokens.ts`；**默认配置色只是一项偏好**，上传图片取色 / 选变体 / 切明暗换啥是啥，不回落默认。
- `js/shapes.js` 逐值取自 MDC `MaterialShapes.java` / AndroidX `LoadingIndicator.kt`：7 形状 × 72 点统一角度网格，`spring(200, 0.6)` 数值积分、650ms 换形、360°/4666ms 全局旋转、`calculateShapeScaleFactor × 38/48`。HUD “进近中”指示器与手册徽记都用它，不是自造几何。
- `js/edge.js` 逐值对应 AOSP17 `EdgeEffect` TYPE_STRETCH：0.016/0.016/0.33 压缩曲线、ω24.657 / ζ0.98 近临界回弹、上限 ≈+5.7%、无 translate、静止不写 transform。
- 机场解锁弹出由 `easeOutBack` 过冲改为**单调 decelerate**，不再弹一下。

### 二、丰富度与创意

- **种子化 PRNG**：mulberry32 + FNV-1a，按 spawn / ambient / weather / layout / plane 派生子流；同种子同输入逐帧可复现。
- **五张冻结表**（`js/specs.js`）：4 机型 / 4 天气 / 3 指令 / 8 里程碑 / 8 成就；数值只在此处改。
- **机型**：通勤客机、高速喷气机（+2 分）、重型货机（慢而大、+3 分）、紧急航班（16 秒限时、+3 分、倒计时弧与优先灯）。
- **天气**：晴朗 / 侧风（持续漂移，划线后仍会被吹偏）/ 雷暴（禁飞圈减速与闪电）/ 薄雾（远景罩雾、航班稍密），每 9 次降落按种子轮换。
- **塔台指令**：盘旋等待 4 秒、加速进近 3 秒、撤销航线；选中航班后按键即可下达。
- **冲突预测**：采样未来 3 秒航迹，时间对齐后找近距离点，近邻合并去重，画琥珀菱形与标签。
- **里程碑 / 成就 / 统计**：分数里程碑 toast、8 枚成就、累计降落/撞机/最佳连降/惊险规避统计；“惊险规避”在两机从警戒距离安全分开时计数。
- **每日种子 / 种子码**：14 字节 + FNV 校验 → base64url；localStorage 失败降级内存。

### 三、矢量图质量

- `assets/emblem.svg`：雷达同心环 + 四色机场 + 四条虚线航线 + 中央飞机 + 冲突菱形，**纯色分层无渐变**。
- `assets/favicon.svg`：同一套视觉的 64 版，本地资源无外链。
- `js/renderer.js`：飞机改 `Path2D` 缓存（原造型逐值保留），四座机场各配一枚 MDC 真源形状徽记；天气层、风向标、雷暴圈、倒计时弧、侧风箭头全部矢量绘制。
- 减少动效开关同步到螺旋桨、脉动圈、EdgeEffect 拉伸与 CSS 过渡。

## 文件结构

```
skycontrol/
├── index.html                 页面骨架与经典脚本加载顺序（无 type=module）
├── css/style.css              明亮海岛主题 + M3E 组件层 + 手册
├── assets/emblem.svg          主视觉矢量徽章
├── assets/favicon.svg         本地图标矢量
├── js/
│   ├── config.js              基础调参（含深化层常量）
│   ├── rng.js                 种子化 PRNG + 子流 + 每日种子
│   ├── specs.js               五张冻结表 + 手册文案
│   ├── save.js                种子码 / 统计 / 成就
│   ├── shapes.js              MDC 真源 7 形状 / Morph / spring 指示器
│   ├── edge.js                AOSP17 EdgeEffect TYPE_STRETCH
│   ├── audio.js               WebAudio 合成音效
│   ├── particles.js           粒子 / 光环 / 飘字 / 烟雾
│   ├── airport.js             机场实体
│   ├── plane.js               机型 / 风 / 雷暴 / 盘旋 / 加速
│   ├── renderer.js            海面 / 岛屿 / 机场 / 天气 / 冲突 / 飞机 / 昼夜
│   ├── game.js                状态机 / 生成 / 碰撞 / 计分 / 解锁 / 里程碑
│   ├── main.js                输入 / HUD / 弹层 / 主循环
│   └── archive.js             塔台手册 Dialog / Tabs / Card
├── theme/
│   ├── m3e-core.js            实验田 AOSP17 动态色真源内核
│   └── sky-theme.js           主题面板与 M3E 组件层
└── .github/workflows/deploy-pages.yml
```

## 验证

无头 Chromium 两档视口（390×844 / 1280×800）+ `file://` 直开：**59/59 断言 ALL PASS**。
覆盖：模块齐备、五表规模、7 形状 × 72 点与 tokens 逐值、spring 90 帧演化与 reduced 静态帧、
种子可复现、每日种子、存档码往返、机型按分解锁、天气与雷暴圈、冲突预测、三条指令、
真实划线→着陆闭环、手册 Dialog/Tabs/4 卡与 4 个不同真源徽记、天气与指令页、记录页成就与统计、
主题重绘、EdgeEffect 上限 ≈+5.7% 且无 translate、静止收敛、减少动效关闭拉伸、
主题面板 10 变体与明暗三档、音量、暂停/昼夜/里程碑/统计回归；
零 pageerror / 零 4xx / 零外链请求 / 零横向溢出。

## 调参

- 手感：`js/config.js`（生成间隔 / 速度 / 天气 / 指令 / 冲突预测参数）
- 内容：全部 `js/specs.js`（机型 / 天气 / 指令 / 里程碑 / 成就）
- 外观：右上主题面板，或 `theme/sky-theme.js` 的默认偏好
