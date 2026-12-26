# 机场选2027 — 视觉差异化设计简报（Site DNA · R4 最终定稿）

> **当前基线**：`TASK 01-VISUAL-R4` / `R4.1`（域名：`jichangxuan2027.click`）。
> 本文档已与实际生效的 `src/styles/tokens.css`、`src/styles/global.css`、`src/components/BrandRail.astro`、`public/images/logo-mark.svg`、`public/images/og-default.svg` 及 R4 四轨视觉门禁验收结果完全统一。

---

## 一、历史 45 站饱和特征诊断（只读分析结果）

- `36 / 45` 站点使用 `box-shadow` 投影卡片；
- `0 / 45` 站点使用衬线体（Serif）作为主正文排版（注：后续真实计算字体审计发现 `9 / 45` 站点仅 H1 标题使用衬线体，正文仍为 `0 / 45`）；
- `33 / 45` 站点采用 `<=3px` 硬朗直角几何；
- `3 / 45` 历史站使用桌面固定左侧边栏（其中 `2027jichangku.homes` 与 `jichangzz2027.mom` 为深色全高贴边左栏，`2027jichangdaquan.vip` 为纯白贴边左栏 + 深森林绿主色）；
- 其余 `41 / 45` 站采用顶部横向导航栏，`1 / 45` 为其他混合形态；
- 历史高频视觉语汇：冷白/浅绿白底色、绿/藏青/蓝/紫强调色、方形圆角单字母徽标、胶囊高亮激活态及投影卡片堆叠。

---

## 二、R4 原创视觉概念：「藏纸·胡桃铜 · 独立选型年鉴」（`Vellum & Roasted Umber`）

### 1. 品牌气质与任务定位
面向务实选型用户的「静态选型年鉴 + 账本工作台」。彻底脱离绿色系及后台控制台观感，模拟实体棉纸底、暖亚麻索引卡与白纸签页的纸质年鉴层叠质感，让用户在数秒内按预算、计费周期与流量需求筛选方案。

### 2. 排版系统
- **正文与标题主字体**：人文衬线体（Serif）
  `"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "PMingLiU", Georgia, serif`
- **价格 / 流量 / 名次 / 优惠码 / 导航编号**：等宽对齐数字（`font-variant-numeric: lining-nums tabular-nums`）
  `"JetBrains Mono", "Cascadia Mono", "SFMono-Regular", Consolas, "Liberation Mono", monospace`

### 3. 色彩令牌（以 `src/styles/tokens.css` 为唯一权威源）

| 语义角色 | CSS 变量 | 实际色值 | 视觉定位 |
| :--- | :--- | :---: | :--- |
| 画布底纸 | `--xuan-paper` | `#f1e9dc` | 暖宣纸米底（`body` / `html` / 壳层背景） |
| 抬升棉白纸面 | `--xuan-ivory` | `#fcf9f3` | 卡片、表格、快速选型台与导航激活白签页 |
| 暖亚麻索引卡底 | `--xuan-mist` | `#e7dcc9` | 桌面悬浮索引卡侧栏、移动双细线顶栏与表头 |
| 暖调辅助衬底 | `--xuan-tint-warm` | `#ebe0cf` | 辅助暖色区块底衬 |
| 正文主墨 | `--xuan-ink` | `#261e17` | 深焙浓缩咖啡墨色 |
| 辅助次墨 | `--xuan-ink-soft` | `#4c3d2f` | 加深棕灰说明字（保障 WCAG AA/AAA 对比度） |
| 弱化标注墨 | `--xuan-ink-muted` | `#554536` | 分组标题、索引编号与脚注（在亚麻底上对比度稳固） |
| 细线分隔 | `--xuan-rule` | `#d2c3ad` | 暖亚麻细线 |
| 强化边框 | `--xuan-rule-strong` | `#b39f82` | 悬浮索引卡描边、双线字标分隔与输入框边界 |
| **主强调色** | `--xuan-accent` | `#7c441c` | **胡桃铜（Roasted Copper / Antique Umber）** |
| 主色深态 | `--xuan-accent-deep` | `#5a2f11` | Hover、激活文字与主价突出色 |
| 主色柔底 | `--xuan-accent-soft` | `#efe2d2` | 眉标与轻量标签底色 |
| 辅强调色 | `--xuan-bronze` | `#6b4926` | 优惠码与元数据标签（淡底 `#efe5d5`） |
| 第 1 名 / 8 折印章色 | `--xuan-berry` | `#8b2f2a` | **篆刻朱砂**（淡底 `#f5e6e3`，仅用于 #1 与 8 折参考标识） |
| 语义辅助色 | `--xuan-ok` / `--xuan-warn` / `--xuan-alert` | `#36566e` / `#8f5c14` / `#99302c` | 零残留旧绿色 |
| 深色年鉴页脚 | `--xuan-footer-bg` | `#2a1f18` | 深胡桃装帧底色（字色 `#f3eadb`、次字 `#cbbba4`、分割线 `#4a382c`） |

*(注：Pagefind 搜索主题覆盖变量 `--pagefind-ui-*` 置于 `src/styles/global.css` 的 `.xuan27__searchwrap` 内，与上述色板保持一致，并在轨 A 代码复用检测中按第三方库规范单独归因。)*

### 4. 几何与层级（零投影、温和圆角）
- 全站 **零 `box-shadow`**（仅键盘 `:focus-visible` 使用无障碍 `outline`）；
- 圆角令牌：`--xuan-radius-sm: 10px`、`--xuan-radius-md: 14px`、`--xuan-radius-lg: 18px`、`--xuan-radius-pill: 999px`；
- 布局尺度：`--xuan-rail-w: 248px`、`--xuan-stage-max: 1180px`、`--xuan-mobbar-h: 60px`；
- 以 `1px` 细描边与宣纸—亚麻—棉白三层色阶建立清晰视觉层次。

### 5. 品牌标志、字标与激活态（彻底去绿方标）
- **独立标志**：移除原有实心圆角方块与白字母 `A` 造型，改为**八边形双线年鉴篆印「选」**（`public/images/logo-mark.svg` 与 `src/components/BrandRail.astro` 内联 SVG `currentColor` 自适应，无实心方块底）。
- **年鉴字标**：粗体衬线主标 `机场选2027` + 等宽刊号副标 **`2027 · VOL.01 年鉴`**，底部以 `2px double var(--xuan-rule-strong)` 双细线收口。
- **分享图（`public/images/og-default.svg`）**：同步采用暖宣纸底 + 暖亚麻悬浮侧卡 + 八边形「选」篆印 + 胡桃铜细线与 `2027 VOL.01` 字标。
- **导航激活态**：移除圆角描边胶囊框，改为**左侧 `3px` 胡桃铜书签竖线 + 棉白纸签底片（`border-radius: 0 8px 8px 0`）+ `01`–`07` 等宽目录编号**。

### 6. B2 暖亚麻悬浮索引卡结构与响应式布局
- **方案选型依据**：R4 阶段实际渲染对比了 **B1（深色胡桃书脊侧栏）** 与 **B2（暖亚麻悬浮索引卡）**。因 3 个历史左栏站中有 2 站（`jichangzz2027.mom`、`2027jichangku.homes`）已采用深色贴边全高左栏，最终选用同时与全部 3 站拉开明度及形态差异的 **B2 暖亚麻悬浮索引卡**。
- **桌面端（`>=1024px`）**：
  - 左侧 `<aside class="xuan27__rail">` 宽 `248px`，背景为 `--xuan-mist`（`#e7dcc9`），带 `1px solid var(--xuan-rule-strong)` 边框与 `18px` 圆角；
  - `position: sticky; top: 18px; height: calc(100vh - 36px); margin: 18px 0 18px 20px;`（悬浮内缩脱离视口边缘，不与主内容区共用硬竖线）；
  - 分组标题为「第一卷 · 核心目录」（`01–05`：选型首页、综合排行、套餐账单、文章目录、问答中心）与「附录 · 工具与说明」（`06–07`：选型工具、方法与披露）；
  - 底部提供胶囊检索入口「检索年鉴内容 `⌘`」与数据快照说明 `快照 2026-12 · 20 档案 / 78 档`；
  - 桌面端无横向顶部大导航栏。
- **移动端（`<1024px`）**：
  - 隐藏桌面悬浮索引卡，显示 `100%` 全宽顶部栏（`<header class="xuan27__mobbar">`）：高度 `60px`、暖亚麻底色、`3px double var(--xuan-accent)` 双细底线贯穿视口全宽，左侧为八边形「选」印章与 `机场选2027`，右侧为胶囊形「目录」按钮（间距充裕）；
  - 展开抽屉沿用相同的 `01–07` 编号与「08 全站搜索」书签式导航，独立保留「文章目录」与「问答中心」一级入口；
  - 首页表格在小屏自动转为单列流式卡片，全站 `320px–1920px` 零横向溢出。

### 7. 命名空间与商业克制原则
- **命名空间隔离**：CSS 变量统一 `--xuan-*`，组件类名统一 `.xuan27__*`，无通用 Tailwind 工具类前缀。
- **克制呈现与首页 5 表年鉴**：右侧首屏为互动式「三步快速选型台」（无单品牌广告横幅）；下方保留 5 张年鉴核心速查表（前 9 名选型账本、四类计费周期分布、公开优惠码口径、协议与线路形态、常备工具与内容入口），仅第 1 名环球梯赋予克制的朱砂高亮与 `8折参考` 标识，无重复黄色佣金提示框。
- **页脚**：`7` 个深胡桃棕装帧区域，统一展示 Telegram `@swbl1100`（`https://t.me/swbl1100`），前台零 RSS / Sitemap 入口。

---

## 三、R4 四轨视觉门禁验收结果（真实实测）

| 轨道 | 门禁职责与标准 | R4 实测结果 | 结论 |
| :--- | :--- | :--- | :---: |
| **轨 A：代码复用硬阻断** | 自定义 CSS 变量 `≤5%`；精确类名/前缀 `≤5%`；选择器指纹 `≤10%`；自定义 Hex 令牌 `≤10%`（第三方库变量单独归因） | 自定义变量 **`0.00%`**（第三方 `--pagefind-ui-*` 单独归因）、精确类名 **`0.00%`**、类名前缀 **`0.00%`**、自定义 Hex **`0.00%`**、选择器最大 **`3.23%`** | **`PASS`** |
| **轨 B：真实渲染感知告警** | 统一环境（桌面 `1440×900` / 移动 `390×844`，`DPR=1`）采集 `pHash` / `dHash` / `SSIM` / `CIELAB ΔE2000` / 导航拓扑（原始指标不换算百分比） | 触发复核队列 **`12 / 45`**（全部移交轨 C）；对原最近邻 `2027jichangdaquan.vip`：`pHash` `18→22`、`ΔE2000_dominant` `0.73→7.09`、`ΔE2000_chromeBg` `1.11→11.21` | **`REVIEW_QUEUE`** → 已完审 |
| **轨 C：双盲人工终审** | 加权 Cohen's Kappa `≥0.60`、`明显同构 = 0`、`部分相似 ≥6/10` 须专项复核、分歧仲裁 | `15` 站复审（全 `12` 告警站 + `3` R3 高分站）：一致率 `14/15`（`93.33%`）、加权 **`κ = 0.8571`**、**`明显同构 = 0`**；`wendingtizi2027.top` 专项复核下调为 `部分相似 5/10`（无换皮风险）；`tizizhijia2027.click` 仲裁为 `明显独立 3/10`；`2027jichangdaquan.vip` 降至 **`明显独立 2.5`**、`2027jichangku.homes` 降至 **`明显独立 2.0`** | **`PASS`** |
| **轨 D：历史 V1/V2 只读存档** | 永久保留原始 V1/V2 脚本及历史结果，不覆写不改写 | R3 原始 V1 保留：`avg=9.90%, max=14.10%, FAIL`（`qa-output/visual-archive-r3/` & `qa-output/visual-diff.*`）；R4 只读 V1 对照记录：`avg=9.95%, max=14.53%, FAIL`（`qa-output/r4-gates/track-d-legacy-v1-r4.json`） | **`ARCHIVED`（只读 `FAIL` 保留）** |
