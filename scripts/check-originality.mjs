import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const REGISTRY_PATH = path.join(ROOT, 'planning', 'project-history-registry.json');
const CLASS_PATH = path.join(ROOT, 'planning', 'page-classification.json');
const OUT = path.join(ROOT, 'qa-output');
fs.mkdirSync(OUT, { recursive: true });

const N = 8;
const COPY_ZERO_TOL = 40;

const MINIMAL_FACTS = [
  '环球梯', '大佬云', '云界线', '神行加速', '榴莲云', '闪电鼠', '闪跃', '极连云', '光速云',
  '光年梯', '梯子云', '可信云', '浪网', '暮光加速', '快狸', '边缘节点', '飞V', '速界', '隐形人', '灵动云',
  'IEPL', 'IPLC', 'BGP', 'VLESS', 'Trojan', 'Shadowsocks', 'Hysteria', 'Clash', 'Shadowrocket',
  'v2rayN', 'v2rayNG', 'sing-box', 'Stash', 'Mihomo', 'FlClash', 'Hiddify', 'Karing', 'OpenClash',
  'Windows', 'macOS', 'Android', 'iOS', 'GB', 'TB', 'CNY', 'Telegram', 'swbl1100',
  'HQ66', 'dly88', 'yjx888', 'll88', 'sds88', 'sx0077', 'shanyue', 'JLY888', 'AMM', 'GNT80', 'kxy80', 'kl888', 'xk808', 'sujie888',
];

function extractMainText(html) {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html;
  return main
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normText(s) {
  return s.toLowerCase().replace(/[^\u4e00-\u9fffa-z0-9]/g, '');
}

function stripMinimalFacts(s) {
  let out = s;
  out = out.replace(/https?:\/\/\S+/gi, ' ');
  for (const tok of MINIMAL_FACTS) {
    out = out.replace(new RegExp(tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' ');
  }
  out = out.replace(/¥\s*\d+(?:\.\d+)?/g, ' ');
  out = out.replace(/\d+(?:\.\d+)?\s*(?:元|GB|TB|月|年|档|条|家|名)/g, ' ');
  return out;
}

function ngrams(str, n = N) {
  const set = new Set();
  if (str.length < n) return set;
  for (let i = 0; i <= str.length - n; i++) set.add(str.slice(i, i + n));
  return set;
}

function walkHtml(dir, base = dir, out = []) {
  for (const it of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) walkHtml(p, base, out);
    else if (it.name.endsWith('.html')) out.push(path.relative(base, p).replaceAll('\\', '/'));
  }
  return out;
}

function walkMd(dir, out = []) {
  for (const it of fs.readdirSync(dir, { withFileTypes: true })) {
    if (it.name === 'node_modules' || it.name === '.git' || it.name === 'dist') continue;
    const p = path.join(dir, it.name);
    if (it.isDirectory()) walkMd(p, out);
    else if (it.name.endsWith('.md')) out.push(p);
  }
  return out;
}

const classCfg = JSON.parse(fs.readFileSync(CLASS_PATH, 'utf8'));
const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));

function classifyRoute(route) {
  if (classCfg.categories.ranking_and_pricing_index.routes.includes(route)) {
    return { type: 'ranking_and_pricing_index', maxStrictPct: 15 };
  }
  if (/^\/brands\/[^/]+\/$/.test(route)) {
    return { type: 'core_20_brand_profile', maxStrictPct: 20 };
  }
  return { type: 'standard_independent', maxStrictPct: 10 };
}

// Step 1: Index ONLY current site's indexable pages (exact inverted approach — tiny memory, 100% exact coverage!)
const currentFiles = walkHtml(DIST).sort().filter((rel) => rel !== '404.html' && !rel.startsWith('search/'));
const pages = currentFiles.map((rel) => {
  const route = rel === 'index.html' ? '/' : (rel.endsWith('/index.html') ? '/' + rel.slice(0, -'index.html'.length) : '/' + rel);
  const cls = classifyRoute(route);
  const html = fs.readFileSync(path.join(DIST, rel), 'utf8');
  const title = (html.match(/<title>([^<]*)<\/title>/i)?.[1] || '').trim().toLowerCase();
  const mainTxt = extractMainText(html);
  const rn = normText(mainTxt);
  const sn = normText(stripMinimalFacts(mainTxt));
  return {
    route,
    pageType: cls.type,
    maxStrictPct: cls.maxStrictPct,
    title,
    rn,
    rawGrams: ngrams(rn, N),
    strictGrams: ngrams(sn, N),
    rawHits: new Set(),
    strictHits: new Set(),
    siteRawCounts: new Map(),
    dupTitle: false,
    dupTitleSource: null,
    copy40Hit: false,
    copy40Source: null,
    copy40Snippet: null,
  };
});

// Build inverted maps: 8-gram -> array of page indices
const rawInv = new Map();
const strictInv = new Map();
const titleInv = new Map();
const copy40Inv = new Map();

for (let idx = 0; idx < pages.length; idx++) {
  const p = pages[idx];
  if (p.title) {
    if (!titleInv.has(p.title)) titleInv.set(p.title, []);
    titleInv.get(p.title).push(idx);
  }
  for (const g of p.rawGrams) {
    let arr = rawInv.get(g);
    if (!arr) { arr = []; rawInv.set(g, arr); }
    arr.push(idx);
  }
  for (const g of p.strictGrams) {
    let arr = strictInv.get(g);
    if (!arr) { arr = []; strictInv.set(g, arr); }
    arr.push(idx);
  }
  if (p.rn.length >= COPY_ZERO_TOL) {
    for (let i = 0; i <= p.rn.length - COPY_ZERO_TOL; i++) {
      const c = p.rn.slice(i, i + COPY_ZERO_TOL);
      let arr = copy40Inv.get(c);
      if (!arr) { arr = []; copy40Inv.set(c, arr); }
      arr.push(idx);
    }
  }
}

console.log(`[check-originality] Inverted index built for ${pages.length} pages (rawGrams=${rawInv.size}, strictGrams=${strictInv.size}, copy40=${copy40Inv.size}). Scanning ALL 50 historical sites...`);

// Step 2: Stream ALL 50 historical read-only blogs (zero sampling, exact match!)
let astroHtmlScanned = 0;
let vpMdScanned = 0;

function scanTextAgainstCurrent(siteName, rawText, titleText) {
  if (titleText) {
    const tHits = titleInv.get(titleText);
    if (tHits) {
      for (const idx of tHits) {
        pages[idx].dupTitle = true;
        pages[idx].dupTitleSource = siteName;
      }
    }
  }
  const rn = normText(rawText);
  const sn = normText(stripMinimalFacts(rawText));

  // Track which pages got hit in this document for per-site raw count
  const seenDocRaw = new Set();
  for (let i = 0; i <= rn.length - N; i++) {
    const g = rn.slice(i, i + N);
    const idxs = rawInv.get(g);
    if (!idxs) continue;
    for (const idx of idxs) {
      pages[idx].rawHits.add(g);
      seenDocRaw.add(idx);
    }
  }
  for (const idx of seenDocRaw) {
    const prev = pages[idx].siteRawCounts.get(siteName) || 0;
    pages[idx].siteRawCounts.set(siteName, prev + 1);
  }
  for (let i = 0; i <= sn.length - N; i++) {
    const g = sn.slice(i, i + N);
    const idxs = strictInv.get(g);
    if (!idxs) continue;
    for (const idx of idxs) pages[idx].strictHits.add(g);
  }
  if (rn.length >= COPY_ZERO_TOL) {
    for (let i = 0; i <= rn.length - COPY_ZERO_TOL; i++) {
      const c = rn.slice(i, i + COPY_ZERO_TOL);
      const idxs = copy40Inv.get(c);
      if (!idxs) continue;
      for (const idx of idxs) {
        if (!pages[idx].copy40Hit) {
          pages[idx].copy40Hit = true;
          pages[idx].copy40Source = siteName;
          pages[idx].copy40Snippet = c;
        }
      }
    }
  }
}

for (const entry of registry.entries) {
  if (entry.corpusStatus === 'readonly_astro_dist_available') {
    const dDir = path.join(entry.readOnlyPath, 'dist');
    const htmls = walkHtml(dDir);
    for (const rel of htmls) {
      if (rel === '404.html' || rel.startsWith('search/')) continue;
      const html = fs.readFileSync(path.join(dDir, rel), 'utf8');
      astroHtmlScanned++;
      const t = (html.match(/<title>([^<]*)<\/title>/i)?.[1] || '').trim().toLowerCase();
      scanTextAgainstCurrent(entry.name, extractMainText(html), t);
    }
  } else {
    const mds = walkMd(entry.readOnlyPath);
    for (const mp of mds) {
      const md = fs.readFileSync(mp, 'utf8');
      vpMdScanned++;
      scanTextAgainstCurrent(entry.name, md, '');
    }
  }
}

console.log(`[check-originality] Exact scan done: ${astroHtmlScanned} Astro HTML + ${vpMdScanned} VitePress MD.`);

let zeroTolHits = 0;
const pageResults = pages.map((p) => {
  const rawPct = p.rawGrams.size ? Number(((p.rawHits.size / p.rawGrams.size) * 100).toFixed(2)) : 0;
  const strictPct = p.strictGrams.size ? Number(((p.strictHits.size / p.strictGrams.size) * 100).toFixed(2)) : 0;
  let topSite = null;
  let topCnt = 0;
  for (const [s, c] of p.siteRawCounts) {
    if (c > topCnt) { topSite = s; topCnt = c; }
  }
  if (p.dupTitle || p.copy40Hit) zeroTolHits++;
  const pass = strictPct <= p.maxStrictPct && !p.dupTitle && !p.copy40Hit;
  return {
    route: p.route,
    pageType: p.pageType,
    maxStrictPct: p.maxStrictPct,
    rawDenom: p.rawGrams.size,
    strictDenom: p.strictGrams.size,
    rawHitCount: p.rawHits.size,
    strictHitCount: p.strictHits.size,
    rawPct,
    strictPct,
    topSourceSite: topSite,
    sampleStrictHits: [...p.strictHits].slice(0, 6),
    zeroTolerance: {
      dupTitle: p.dupTitle,
      dupTitleSource: p.dupTitleSource,
      copy40Hit: p.copy40Hit,
      copy40Source: p.copy40Source,
      copy40Snippet: p.copy40Snippet,
    },
    pass,
  };
});

const byCategory = {};
for (const type of ['standard_independent', 'ranking_and_pricing_index', 'core_20_brand_profile']) {
  const grp = pageResults.filter((p) => p.pageType === type);
  const failed = grp.filter((p) => !p.pass).length;
  byCategory[type] = {
    count: grp.length,
    passed: grp.length - failed,
    failed,
    maxStrictPctAllowed: grp[0]?.maxStrictPct ?? 0,
    maxObservedRaw: grp.length ? Math.max(...grp.map((p) => p.rawPct)) : 0,
    maxObservedStrict: grp.length ? Math.max(...grp.map((p) => p.strictPct)) : 0,
    avgRaw: grp.length ? Number((grp.reduce((s, p) => s + p.rawPct, 0) / grp.length).toFixed(2)) : 0,
    avgStrict: grp.length ? Number((grp.reduce((s, p) => s + p.strictPct, 0) / grp.length).toFixed(2)) : 0,
  };
}

const allPassed = pageResults.every((p) => p.pass) && zeroTolHits === 0;
const report = {
  schemaVersion: '1.0.0',
  tool: 'check-originality.mjs',
  algorithm: '8-gram character shingle exact inverted scan (Raw vs Minimal-Fact-Excluded Strict)',
  generatedAt: new Date().toISOString(),
  status: allPassed ? 'PASS' : 'FAIL',
  corpusCoverage: {
    totalHistoricalBlogs: registry.entries.length,
    astroSites: registry.astroWithDistCount,
    astroHtmlScanned,
    vitepressSites: registry.vitepressSourceOnlyCount,
    vitepressMdScanned: vpMdScanned,
  },
  exclusionPolicy: 'Minimal factual tokens only: 20 brand names, protocols/clients, exact URLs, coupon codes, currency/GB numbers.',
  summary: {
    pagesEvaluated: pageResults.length,
    pagesPassed: pageResults.filter((p) => p.pass).length,
    pagesFailed: pageResults.filter((p) => !p.pass).length,
    zeroToleranceHitsTotal: zeroTolHits,
    overallAvgRaw: Number((pageResults.reduce((s, p) => s + p.rawPct, 0) / pageResults.length).toFixed(2)),
    overallAvgStrict: Number((pageResults.reduce((s, p) => s + p.strictPct, 0) / pageResults.length).toFixed(2)),
  },
  categorySummary: byCategory,
  pages: pageResults,
};

fs.writeFileSync(path.join(OUT, 'originality-baseline.json'), JSON.stringify(report, null, 2), 'utf8');

const md = `# 跨站分层原创性基线报告 — 机场选2027

- **生成时间**：\`${report.generatedAt}\`
- **算法口径**：8-gram 字符滑窗全量精确倒排检索（同步披露 Raw 与最小客观事实排除后 Strict）
- **历史对照语料**：${registry.entries.length} 个只读历史博客（${registry.astroWithDistCount} 个 Astro 站 / ${astroHtmlScanned} 份 HTML + ${registry.vitepressSourceOnlyCount} 个 VitePress 站 / ${vpMdScanned} 份 MD）
- **零容忍命中**：${zeroTolHits}（重复标题 / 连续 40 字复制）
- **总体状态**：\`${report.status}\`

## 分层汇总（检测前已登记）

| 页面类别 | 页面数 | 允许 Strict 上限 | 通过 / 未通过 | 最高 Raw | 最高 Strict | 平均 Raw | 平均 Strict |
| :--- | ---: | ---: | :---: | ---: | ---: | ---: | ---: |
${Object.entries(byCategory).map(([k, v]) => `| \`${k}\` | ${v.count} | ≤${v.maxStrictPctAllowed}% | ${v.passed} / ${v.failed} | ${v.maxObservedRaw}% | ${v.maxObservedStrict}% | ${v.avgRaw}% | ${v.avgStrict}% |`).join('\n')}

## 逐页结果

| 路由 | 类别 | 上限 | Raw | Strict | 零容忍 | 判定 |
| :--- | :--- | ---: | ---: | ---: | :---: | :---: |
${pageResults.sort((a, b) => b.strictPct - a.strictPct).map((p) => `| \`${p.route}\` | \`${p.pageType}\` | ≤${p.maxStrictPct}% | ${p.rawPct}% | ${p.strictPct}% | ${p.zeroTolerance.dupTitle || p.zeroTolerance.copy40Hit ? 'HIT' : '0'} | ${p.pass ? 'PASS' : 'FAIL'} |`).join('\n')}
`;
fs.writeFileSync(path.join(OUT, 'originality-baseline.md'), md, 'utf8');

console.log(`[check-originality] ${report.status} (pages=${pageResults.length}, failed=${report.summary.pagesFailed}, zeroTol=${zeroTolHits})`);
console.log('[check-originality] categories:', JSON.stringify(byCategory));
if (!allPassed) {
  const fails = pageResults.filter((p) => !p.pass);
  for (const f of fails) {
    console.log('  FAIL:', f.route, f.pageType, `raw=${f.rawPct}%`, `strict=${f.strictPct}% (limit ${f.maxStrictPct}%)`, `zt=${JSON.stringify(f.zeroTolerance)}`, `hits=${f.sampleStrictHits.join(',')}`);
  }
  process.exit(1);
}
