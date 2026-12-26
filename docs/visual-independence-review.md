# 机场选2027 — TASK 01 R3 视觉独立性综合审阅与证据一致性报告

- **项目**：机场选2027（`https://jichangxuan2027.click/`）
- **绑定检测时间（`generatedAt`）**：`2026-12-25T02:21:10.249Z`（与 `visual-diff.json`、`visual-diff.md`、`historical-45-mapping.json/md`、`visual-gate-reproducibility.json` 完全同一次运行生成）
- **对照范围**：全部 `50` 个只读历史同级博客（`45` 个含 built `dist/` 的 Astro 站 + `5` 个无 `dist/` 的 VitePress 源码仓，零排除）

## 一、撤回 R2 不严谨表述声明

R2 报告曾把“最差单站（`max_i`）`architecture` 的模拟最低值 `46.04%`”表述含糊，容易被误读为整个历史对照集合的 `architecture` 最小值。现明确撤回该不严谨表述，并以本次 R3 完整 45 站实测分布为准：
- **R3 45 站单站 `architecture` 最低实测值**：**`6.69%`**（`2027jichangsys.blog`，综合 `7.26%`；注：R2 时该站实测为 `7.94%`）
- **R3 45 站单站 `architecture` 最高实测值**：**`45.52%`**（`jichangzz2027.mom`，综合 `14.1%`）
- 不得把自动门禁 `FAIL` 改写为人工 `PASS`，也不得用“数学不可达”作为自行豁免硬门禁的理由。

## 二、R3 自动模板/视觉指纹结果（未修改算法/公式/权重/阈值/45 站范围）

- **状态**：**`FAIL`**（均值 **`9.9%`** ≤ `10%` ✓；最高值 **`14.1%`** > `10%` ✗，最相似站：`jichangzz2027.mom`）
- **演进轨迹**：
  - R1：`avg=10.91% / max=15.69%`
  - R2：`avg=9.92% / max=14.23%`
  - R3（新增第 5 张真实数据表「协议支持与线路形态速查」）：**`avg=9.9% / max=14.1%`**
- **当前站点架构特征**：`sectionCount=0, headerLinkCount=1, footerSectionCount=7, tableCount=5, articleCount=0, hasBoxShadow=false, usesSerif=true, avgRadius=14, isSharp=false`

### 5 维可复现技术冲突证据（见 `visual-gate-reproducibility.json`）
在保持 `check-template-diff.mjs` 原公式与 `footerSectionCount=7`、`usesSerif=true` 且固定当前实测 `domBigrams`/`cssVariables`/`colorPalette`/`classPrefixes` 的前提下，对 `sec∈[0..2]`、`hdr∈[0..12]`、`tbl∈[0..8]`、`art∈{0,5,10,15,20,25}`、`shd∈{F,T}`、`shp∈{F,T}` 共 **`1,872` 个**可访问网页配置执行网格检索：
- 最低可达最差综合值（`max_i`）为 **`13.16%`**（`kexuetizi2027.click`，`avg=10.05%`）；
- **0 个配置**满足 `max ≤ 10%`。是否调整硬门禁或拆分“均值 ≤10% + 视觉/算法双轨”留待用户与 ChatGPT 明确裁决。

## 三、TOP 1–10 最相似历史站点明细（严格对应 `historical-screenshots/` 20 张截图，零旧版残留）

| 排名 | 历史站点 | 综合相似度 | DOM | CSS 变量 | 色彩 | 类名 | 架构 | 对应截图 |
| ---: | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| 1 | `jichangzz2027.mom` | **14.1%** | 20% | 0% | 0% | 0% | 45.52% | `01-jichangzz2027.mom-{desktop,mobile}.png` |
| 2 | `tiziznz2027.mom` | **13.73%** | 26.35% | 0% | 0% | 0% | 35.69% | `02-tiziznz2027.mom-{desktop,mobile}.png` |
| 3 | `2027tiziceping.homes` | **12.76%** | 20.2% | 0% | 0% | 0% | 38.54% | `03-2027tiziceping.homes-{desktop,mobile}.png` |
| 4 | `jichangpaihang2027.blog` | **12.48%** | 20% | 0% | 0% | 0% | 37.42% | `04-jichangpaihang2027.blog-{desktop,mobile}.png` |
| 5 | `2027tizivpn.click` | **12.34%** | 21.14% | 0% | 0% | 0% | 35.28% | `05-2027tizivpn.click-{desktop,mobile}.png` |
| 6 | `2027daohang.homes` | **12.15%** | 17.82% | 0% | 0% | 0% | 38.46% | `06-2027daohang.homes-{desktop,mobile}.png` |
| 7 | `2027jichangseo.pro` | **12.14%** | 16.58% | 0% | 0% | 0% | 40% | `07-2027jichangseo.pro-{desktop,mobile}.png` |
| 8 | `haoyongjiedian.sbs` | **12.13%** | 21.16% | 0% | 0% | 0% | 34.21% | `08-haoyongjiedian.sbs-{desktop,mobile}.png` |
| 9 | `tizituijian2027.mom` | **12.11%** | 25.58% | 0% | 0% | 0% | 28.59% | `09-tizituijian2027.mom-{desktop,mobile}.png` |
| 10 | `wendingtizi2027.top` | **11.99%** | 24.28% | 8.86% | 0% | 0% | 22.97% | `10-wendingtizi2027.top-{desktop,mobile}.png` |

完整 45 站排序与截图映射见 `historical-45-mapping.json` 与 `historical-45-mapping.md`。

## 四、人工视觉审阅结论（独立于自动门禁状态汇报）

- **结论**：桌面端与移动端 `home-mobile-full.png`（含修复后的 4/5 表堆叠与表 1 横向 `<caption>`）均无裁切、无横向溢出；与 `#1 jichangzz2027.mom` 及 TOP 2–10 均具显著独立辨识度，无共同模板观感。
- **提醒**：人工视觉独立性通过**不等同于**自动门禁 `PASS`；自动门禁状态严格维持 **`FAIL`（`avg=9.9% <= 10%`, `max=14.1% > 10%`）**。
