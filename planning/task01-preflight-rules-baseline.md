# 机场选2027 — TASK 01 项目专属规则基线

- **项目名称**：机场选2027
- **正式域名**：`jichangxuan2027.click`
- **网站地址**：`https://jichangxuan2027.click/`
- **项目目录**：`D:\公司赞助\jichangxuan2027.click`（完全独立，未初始化 Git，未包含任何源码）
- **规则母版**：`最高指令_20261223_最终交付后ZIP备份与冗余清理永久规则更新完整版.txt`
  - 磁盘路径：`C:\Users\Administrator\Desktop\最高指令_20261223_最终交付后ZIP备份与冗余清理永久规则更新完整版.txt`
  - 大小 / 行数 / 字符数：`498,298` bytes / `4,312` lines / `204,065` chars
  - SHA-256：`CB58058055A719561B228841FF5C124F90EC59B6AA581110FB815348CD7B6C33`
- **当前阶段**：`TASK 01 启动前前置核验`（严禁未经审核进入正式源码开发、文章/FAQ 生产或部署）

## 一、已裁决的核心冲突与唯一有效条款

1. **跨站内容原创性门禁（2026-12-21 分层修订）**：普通独立内容页 Strict ≤10%；综合榜单与资费索引页 Strict ≤15%；仅限 SSOT 锁定的 20 家核心品牌档案页 Strict ≤20%（检测前预登记，禁止事后改类）。废止全页面统一 10% 旧标准。模板/视觉指纹仍独立执行 **≤10%**；零容忍项不变。
2. **正式文章批次节奏（2026-12-21 补充）**：总目标 200 篇，统一按 **每批 50 篇（50+50+50+50）** 执行；批内按每 10 篇技术分片、条件允许时 4–6 路并行，不增加用户交接。废止旧版 `20+20+100+60`、单批 100 篇、每批 20 篇等节奏。
3. **排名锁与主推规则**：环球梯固定第 1 名；大佬云 #2；云界线 #3；第 4–6 名由神行加速/榴莲云/闪电鼠随机排列一次并持久化；闪跃 #7；极连云 #8；光速云 #9；第 10–20 名剩余 11 家随机排列一次并持久化。废止历史文本中“闪电鼠第 1 / 环球梯第 6”等旧记录。
4. **极连云 & 光年梯推广链接（2026-12-20 补充）**：极连云唯一有效 `https://vipmjj01.jlyvipaff.com/#/?code=jwCMOvQO`；光年梯唯一有效 `https://gnt001.gntvipaff.cc/#/?code=bB9oEFva`。废止第十二部分 2026-12-16 表中的旧链接。
5. **环球梯 15 元套餐禁售与专属 8 折（2026-12-21 补充）**：15 元套餐永久清零；环球梯 10 档 SSOT 唯一执行统一 8 折参考价（附划线原价及结算口径说明）；其他 19 家品牌一律按真实正常原价展示。年付统一**月均价优先**，且全年共用总流量不得折算为月流量。
6. **品牌克制与零强推导航（2026-12-17 / 2026-12-20）**：启用“首页品牌展示克制与排行榜视觉统一规则”。禁止“环球梯专题/专栏/专区”导航、单品牌超大广告级主视觉及重复强推入口；禁止重复醒目的佣金/后台折扣规则提示框（必要披露保持真实克制并放在独立披露页/页脚及简洁语境处）。
7. **Telegram 联系方式（2026-12-17）**：全站统一使用 `@swbl1100`（`https://t.me/swbl1100`），默认置于页脚；禁止旧账号 `@ace668811`。覆盖第八部分第 4 节旧“永久删除 TG”条款。
8. **导航完整性 & 页头减噪（2026-12-20）**：页头简洁，取消无意义顶部统计碎片条；导航名称独立原创，但**正式文章总目录**与**全站 FAQ/问答中心**必须作为两个独立、醒目的一级入口，桌面端与移动端同步可见。
9. **内部生产信息前台零展示（2026-12-20）**：前台零命中`试生产`/`首轮10篇`/`第几批`/`分片`/`Shard`/`PASS/FAIL/BLOCKED`等内部标签与空白占位行；10 篇试生产门禁仅保留于内部流程。
10. **FAQ 标准**：每篇文章 10 条独立 FAQ，每家品牌 ≥10 条（200 篇 + 20 家合计 ≥2,200 条 + 首页/FAQ 中心独立 QA）；每条答案 **≥50 汉字**，可见 DOM 与 `FAQPage` JSON-LD 1:1 一致。覆盖旧“30 汉字”门槛。
11. **模型选择权（2026-12-20）**：用户手动选择模型与思考等级；反重力不得自行切换。覆盖旧版硬编码默认模型名。
12. **Git 推送交接（2026-12-21）**：仅当全站最终验收 PASS、ChatGPT 通知“可以上线”且用户提供/确认 GitHub 仓库地址后，反重力方可安全初始化/提交/推送正式源码（排除 QA/ZIP/截图/日志）。禁止强推、Cloudflare 部署、DNS、SSL/TLS、站长平台操作。
13. **最终交付后 ZIP 备份与冗余清理（2026-12-23）**：仅在最终交付全部 PASS 且冻结后，先原样备份至项目外独立归档目录 → 逐项 SHA-256 与 ZIP 完整性校验通过 → 再按清单删除冗余 ZIP → 干净目录构建复验。

## 二、TASK 01 四工作流规划与文件归属边界

| 工作流 | 职责范围 | 拟定独占写入目录/文件 | 主要输出与局部 QA |
|:---|:---|:---|:---|
| **A：Site DNA 与视觉系统** | 独立视觉概念、色彩/字体/间距令牌、Logo/Favicon/OG、反共同模板页面骨架、响应式规范 | `src/styles/**`、`public/images/**`、`public/favicon*`、`docs/visual-differentiation-brief.md` | 设计简报、令牌表、关键断点规范（重点防范与 45 个历史 Astro 站同构） |
| **B：SSOT 与数据模型** | 20 家品牌档案、78 档套餐、环球梯 10 档与专属 8 折纯函数、2026-12-20 新链接、独立随机排名锁、Zod 校验、15 元零残留 | `src/data/brands.json`、`src/data/plans.json`、`src/data/rankings.lock.json`、`src/data/pricing.ts`、`src/data/schema.ts`、`src/data/site-faqs.json`、`src/data/brand-faqs-*.json` | `verify-ssot.mjs`、`verify-pricing.mjs`、SSOT/价格审计 JSON |
| **C：信息架构与页面功能** | 关键词与 URL 映射、原创简洁导航（含独立文章总目录与 FAQ 中心）、页脚 ≥7 区、首页/排行/品牌/评测/工具/搜索模板、交互与内链 | `src/data/navigation.ts`、`src/data/keywords-matrix.json`、`src/data/articles-plan-200.json`、`src/pages/**`、`src/components/**`（除 SEO Head） | 路由清单、导航与内链核对、Pagefind 搜索、交互可用性、前台零内部标签检查 |
| **D：SEO/GEO/AEO 与质量工程** | Meta/Canonical/H1/OG、JSON-LD、Sitemap/Robots/RSS/llms、`_headers`/`_redirects`/CSP（`'wasm-unsafe-eval'`）、原创性分层检测、视觉指纹脚本、浏览器与自动化 QA | `src/components/SeoHead.astro`、`src/utils/seo.ts`、`public/_headers`、`public/_redirects`、`public/robots.txt`、`scripts/**`、`qa-output/**` | `qa:all`、Sitemap 双向核验、FAQ 审计、原创性/视觉差报告、三类交付 ZIP 脚本 |

**集成收口（主控唯一负责）**：`package.json`、`astro.config.mjs`、`tsconfig.json`、`.gitignore`、`src/layouts/BaseLayout.astro`、`src/data/index.ts`、`project-manifest.json` 以及最终全量 QA 与三类交付包。
