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
| ? 或「?」按钮 | 打开塔台手册（Esc 关闭） |
| C | 复制种子码 |
| P / Esc | 暂停 / 继续 |
| 空格 / 回车 | 开始 / 结算后重开 |
| 右上「◐ 塔台设置」 | 主题面板：10 配色方案 / 明暗 / 图片取色 / 减少动效 / 音量 |
| 菜单 | 每日种子、沿用上次种子 |

## 玩法规则

- 飞机的颜色 = 它能降落的机场颜色（A 绿 / B 珊瑚 / C 琥珀 / D 紫）；每座机场另有**字母、专属徽记、纹理**三重冗余编码。
- 航线终点落在哪个机场，就是它的目的地；终点颜色不匹配会显示红色叉号，飞机抵达后会继续直飞，需要重新划线。
- 任何两架飞机靠得太近会亮起红色警示圈；撞上即损失 1 颗心，3 颗心用完游戏结束。
- 没有航线的飞机会直飞并自动折返，不会凭空消失——但放任不管迟早出事故。
- 4.5 秒内连续降落触发“连降”提示，连降次数越多，降落音效音调越高。
- **冲突预测**：琥珀菱形标出未来 3 秒内两机航迹的相遇点与“预计冲突”标签，与既有的红色“险情”分开，能在撞之前改航。
- **塔台广播**：每 6 次降落抽一条空域事件（高峰 / 静默窗口 / 优先通道 / 编队 / 阵风 / 夜班 / 放行 / 巡检），底部一条广播带提示，构成波峰波谷交替的强度曲线。
- **执勤报告**：结算时一次性给出最高连降、惊险规避、经历天气、空域事件、里程碑、成就与本局种子。

## 深化内容

### 一、实验田组件应用（AOSP17 真值）

- `theme/m3e-core.js`（26.8KB IIFE）逐值取自实验田 AOSP17 真源：HCT / 10 个 MCU 变体 / `buildSchemePreviewColors` 四色预览 / 本地图片取色。
- `theme/sky-theme.js` 把派生 M3 角色映射到 `--ae-*` tokens，主题面板与手册**共用一套调色板**；组件层对齐 `fw_final/src/aosp/components`：Md3Switch（52×32 轨道、手柄恒 24、按压 28、官方矢量勾叉）、AospSlider（44dp 竖手柄、active 填充块、6dp 断隙、尾端 stop indicator）、AospTabs、AospCard、AospSnackbar、三色/四色拼盘查看态。
- 状态层 0.10 / 0.08，形状与单调缓动取自 `gw_v3/src/aosp/md3Tokens.ts`；**默认配置色只是一项偏好**，上传图片取色 / 选变体 / 切明暗换啥是啥，不回落默认。
- `js/shapes.js` 逐值取自 MDC `MaterialShapes.java` / AndroidX `LoadingIndicator.kt`：7 形状 × 72 点统一角度网格，`spring(200, 0.6)` 数值积分、650ms 换形、360°/4666ms 全局旋转、`calculateShapeScaleFactor × 38/48`。形状真源只作为加载指示器数据保留；手册与机场徽记另走 `js/badges.js` 的专属语义矢量，不是自造几何。
- `js/edge.js` 逐值对应 AOSP17 `EdgeEffect` TYPE_STRETCH：0.016/0.016/0.33 压缩曲线、ω24.657 / ζ0.98 近临界回弹、上限 ≈+5.7%、无 translate、静止不写 transform。
- 机场解锁弹出由 `easeOutBack` 过冲改为**单调 decelerate**，不再弹一下。

### 二、色彩与地图分布

- **M3 动态色贯穿 canvas**：海面按 `surfaceContainer / primary / tertiary` 派生浅滩→海面→深海的明度阶梯；换配色方案或明暗，海面、草地、沙边、云影、太阳光晕一并联动，昼夜相位只调明度与色温。
- **分层设色**：每座岛有浅滩两环 → 沙边 → 草地 → 纹理 → 树礁，纯色分层、无新增渐变；背景靠明度对比，饱和度留给停机坪环、冲突菱形与广播条。
- **种子化群岛布局**：每局按种子抽 `星散群岛 / 环礁 / 双海峡 / 主陆离岛` 四种风格之一，装饰岛按布局分布，整岛（含浅滩环）强制留在视口内，并避开 HUD 禁区。
- **航道走廊与地标**：解锁机场之间生成种子化二次曲线虚线航路；两座菱形灯浮标做远距离方位参照。
- **地貌冗余编码**：四座机场各配地貌名、真源形状、图案（点 / 横 / 十字 / 环）、字母与专属符号；地表用低饱和色相偏移 + 明度差，灰度画面下仍能读出四座机场。
- **未启用机场**：岛以暗色“待启用 · N 分”状态呈现，不再提前画成完整绿岛误导动线。

### 三、丰富度与整体体验

- 种子化 PRNG 子流 + 每日种子 + 14 字节种子码；4 机型（重型货机、16 秒限时的紧急航班带倒计时弧）、4 天气、3 条塔台指令、8 里程碑 + 8 成就 + 统计与「惊险规避」。
- **强度曲线**：8 条空域事件，波峰之后优先抽波谷（静默窗口 / 放行窗口），避免「一直加压」的疲劳曲线；高峰偏暖、静默偏冷亮，事件直接改变海面色调与生成间隔。
- **首航引导**：前三架航班给一条呼吸式虚线到同色机场，隐形引导、不弹窗，完成一次降落即递减淡出。
- **塔台广播带**：事件与里程碑用一条底部广播条呈现，不堆叠 toast；结算时自动收起。
- **执勤报告**：一局的努力只在结算一次性给个看得见的总账，含种子与全部经历。
- **塔台手册**四页：机型 / 天气与指令 / 记录 / 执勤守则（强度曲线、事件表、四色冗余编码、群岛布局），滚动接 EdgeEffect 拉伸。

### 四、矢量图质量

- `assets/emblem.svg`：雷达同心环 + 四色机场 + 四条虚线航线 + 中央飞机 + 冲突菱形，**纯色分层无渐变**。
- `assets/favicon.svg`：同一套视觉的 64 版，本地资源无外链。
- `js/renderer.js`：飞机改 `Path2D` 缓存（原造型逐值保留），四座机场各配一枚专属语义徽记（`js/badges.js`）；天气层、风向标、雷暴圈、倒计时弧、浅滩环、航道、地标全部矢量绘制。
- 减少动效开关同步到螺旋桨、脉动圈、EdgeEffect 拉伸与 CSS 过渡。

## 文件结构

```
skycontrol/
├── index.html                 页面骨架与经典脚本加载顺序（无 type=module）
├── css/style.css              明亮海岛主题 + M3E 组件层 + 广播/报告/手册
├── assets/emblem.svg          主视觉矢量徽章
├── assets/favicon.svg         本地图标矢量
├── js/
│   ├── config.js              基础调参（含深化层常量）
│   ├── rng.js                 种子化 PRNG + 子流 + 每日种子
│   ├── specs.js               机型/天气/指令/里程碑/成就/事件六表 + 手册文案
│   ├── save.js                种子码 / 统计 / 成就
│   ├── shapes.js              MDC 真源 7 形状 / Morph / spring 指示器
│   ├── edge.js                AOSP17 EdgeEffect TYPE_STRETCH
│   ├── world.js               种子化群岛布局 / 浅滩 / 航道 / 地标 / 形状路径工具
│   ├── audio.js               WebAudio 合成音效
│   ├── particles.js           粒子 / 光环 / 飘字 / 烟雾
│   ├── airport.js             机场实体（边距与岛半径同源）
│   ├── plane.js               机型 / 风 / 雷暴 / 盘旋 / 加速 / 放行窗口
│   ├── renderer.js            海面 / 群岛 / 天气 / 冲突 / 飞机 / 昼夜
│   ├── game.js                状态机 / 生成 / 碰撞 / 计分 / 事件 / 报告
│   ├── main.js                输入 / HUD / 广播 / 报告 / 弹层 / 主循环
│   └── archive.js             塔台手册 Dialog / Tabs / Card
├── theme/
│   ├── m3e-core.js            实验田 AOSP17 动态色真源内核
│   └── sky-theme.js           主题面板与 M3E 组件层
└── .github/workflows/deploy-pages.yml
```

## 验证

无头 Chromium 两档视口（390×844 / 1280×800）+ `file://` 直开：**87/87 断言 ALL PASS**；
响应式 7 档视口 + 4 次动态旋屏：**146/146 ALL PASS**。
覆盖：模块齐备、六表规模、7 形状 × 72 点与 tokens 逐值、spring 90 帧演化与 reduced 静态帧、
种子可复现、每日种子、种子码往返、机型按分解锁、天气与雷暴圈、冲突预测、三条指令、
真实划线→着陆闭环、手册 4 页与 4 个不同真源徽记、主题重绘、EdgeEffect 上限 ≈+5.7% 且无 translate、
静止收敛、减少动效关闭拉伸、主题面板 10 变体与明暗三档、音量、暂停/昼夜/里程碑/统计回归；
迭代层另覆盖：4 种群岛布局与整岛在界内、装饰岛不压 HUD、航道与地标、7 形状包围盒不裁角、
四重冗余编码互异、M3 动态色贯穿 canvas、8 条事件与波峰后优先波谷、事件广播、首航引导递减、
执勤报告字段与 DOM、执勤守则页、灰度画面可玩；零 pageerror / 零 4xx / 零外链请求 / 零溢出。

## 调参

- 手感：`js/config.js`（生成间隔 / 速度 / 天气 / 指令 / 冲突预测参数）
- 内容：全部 `js/specs.js`（机型 / 天气 / 指令 / 里程碑 / 成就 / 事件）
- 地图：`js/world.js`（布局风格 / 地貌色 / 浅滩环 / 航道 / 地标 / 形状路径公式）
- 外观：右上主题面板，或 `theme/sky-theme.js` 的默认偏好

### 三、统一修复与形变归位（2026-12-19）

- 开关关闭态贴左 2dp、开启 22dp，勾叉改官方 Material Symbols 矢量；状态层 40×40 随小球同心。
- 滑块补回 AOSP `active track` 填充块：与 inactive 轨道按 6dp 断隙分裂，外角 8 / 内角 2，
  尾端 4dp stop indicator 在满值或碰撞时隐去；纯色分层、无渐变。
- 主题面板默认三色拼盘（真源 `c0==c1`），可切换完整四色查看，四色值仍取自真源浅/深两套 accent1。
- 移除左上角概览盘的常驻 LoadingIndicator：加载形变只用于真正加载，本项目无等待态，故不挂任何常驻指示器。

### 四、专属语义徽记（2026-12-19 阶段 3）

- `js/badges.js` 提供 15 枚 100×100 域 evenodd 矢量：四座机场（浅滩环 / 珊瑚枝 / 琥珀菱 / 锯齿峰）、
  四种机型俯视剪影、三条指令、四种群岛布局。每枚对应它描述的对象本身，
  不再复用 `MaterialShapes` 的 LoadingIndicator 7 形状序列。
- 同一份 path 同时供 `<svg>` 与 canvas `Path2D`，颜色一律由 theme palette 传入，无写死色、无渐变。
- 四色冗余编码改用语义徽记名；手册 foot 收敛为单项说明。

### 五、全局 MD3E 语言重构 · 方案 A（2026-12-19 阶段 4）

口径按「六维系统语言」落地：色彩角色 / 字型刻度 / 形状 / 动效 / 状态层 / 组件语义，
文案口吻属内容层，不纳入语言口径、本轮未动。

- **① 色彩角色**：`shellVars()` 显性注入 `inverseSurface` / `inverseOnSurface` /
  `primaryContainer` / `secondaryContainer` / `onSecondaryContainer` / `tertiary` 等角色，
  补 scrim 两档、state 派生色与 `ElevationTokens` 三级；主 UI 的 28 处直接写死 hex 与 3 处渐变归零，
  改走 `var(--ae-*)`（静态兜底作降级，不算写死主色）。顺带修掉 `--ae-error` 取到 `undefined`
  的既有缺陷：改取 MDC AAR `m3_ref_palette_error*` 官方静态真值。
- **② 字型刻度**：`:root` 定义 11 级 M3 TYPE 三元组（size / line-height / weight），
  主 UI 全部 `font-size` / `line-height` / `font-weight` 走 `--m3-type-*`，删掉自造字距。
- **③ 形状**：10 阶 `SHAPE` token，主 UI `border-radius` 全部走 `--m3-shape-*`；
  档案区既有 Expressive 非对称圆角保留未回退。
- **④ 动效**：`--m3-motion-emphasized` / `standard` / 时长 token，主 UI 过渡全走强调缓动，
  无 `transform 0.12s` 这类无规范短过渡。
- **⑤ 状态层**：主按钮 / 次按钮 / 图标按钮加 `::before` 状态层，hover 0.08 / active 0.10
  用 `STATE_LAYER` 倍率；投影改走 `--ae-elev-*`。scrim 取 M3 `ScrimTokens` black@0.32，
  不用 onSurface 派生（暗色下会反成亮遮罩）。
- **⑥ 组件语义**：主 UI 元素补 19 处 `data-m3` 角色标注（dialog / filled-button /
  tonal-button / icon-button / assist-chip / snackbar），类名与选择器一字未改，逻辑不回退。

验收：`stage4_A/check_m3e_A.py` 75 项 ALL PASS（含主题切换 / 明暗切换后主 UI 联动、
状态层交互实测），既有 792 项回归不回退。
