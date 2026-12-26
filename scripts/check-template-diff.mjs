import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const REGISTRY_PATH = path.join(ROOT, 'planning', 'project-history-registry.json');
const OUT = path.join(ROOT, 'qa-output');
fs.mkdirSync(OUT, { recursive: true });

const WEIGHTS = {
  domBigrams: 0.25,
  cssVariables: 0.15,
  colorPalette: 0.20,
  classPrefixes: 0.20,
  architecture: 0.20,
};
const MAX_SIMILARITY_PCT = 10;

function jaccard(a, b) {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const v of small) if (big.has(v)) inter++;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

function normHex(hex) {
  let h = hex.toLowerCase().trim();
  if (h.length === 4) h = `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`;
  if (h.length === 9) h = h.slice(0, 7);
  return h;
}

function readSiteCss(siteDistDir, html) {
  const chunks = [];
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) chunks.push(m[1]);
  for (const m of html.matchAll(/<link\b[^>]*href\s*=\s*["']([^"']+\.css[^"']*)["'][^>]*>/gi)) {
    const href = m[1].split('?')[0];
    if (/^https?:\/\//i.test(href)) continue;
    const cp = path.join(siteDistDir, href.replace(/^\/+/, ''));
    if (fs.existsSync(cp) && fs.statSync(cp).isFile()) chunks.push(fs.readFileSync(cp, 'utf8'));
  }
  return chunks.join('\n');
}

function extractFingerprint(siteDistDir, name) {
  const idx = path.join(siteDistDir, 'index.html');
  if (!fs.existsSync(idx)) return null;
  const html = fs.readFileSync(idx, 'utf8');
  const css = readSiteCss(siteDistDir, html);
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;

  const cleanedBody = body
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '<svg></svg>');

  const tags = [...cleanedBody.matchAll(/<\/?([a-z][a-z0-9-]*)\b/gi)]
    .map((m) => (m[0].startsWith('</') ? `/${m[1].toLowerCase()}` : m[1].toLowerCase()));
  const domBigrams = new Set();
  for (let i = 0; i < tags.length - 1; i++) {
    if (tags[i].startsWith('/') && tags[i + 1].startsWith('/')) continue;
    domBigrams.add(`${tags[i]}>${tags[i + 1]}`);
  }

  const cssVariables = new Set();
  for (const m of css.matchAll(/(--[a-zA-Z0-9_-]{2,})\s*:/g)) cssVariables.add(m[1].toLowerCase());

  const colorPalette = new Set();
  for (const m of css.matchAll(/#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g)) {
    colorPalette.add(normHex(m[0]));
  }
  for (const m of cleanedBody.matchAll(/style\s*=\s*["'][^"']*#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/gi)) {
    for (const hm of m[0].matchAll(/#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g)) colorPalette.add(normHex(hm[0]));
  }

  const classPrefixes = new Set();
  for (const m of cleanedBody.matchAll(/\bclass\s*=\s*["']([^"']+)["']/gi)) {
    for (const cls of m[1].split(/\s+/)) {
      if (!cls || /^astro-[a-z0-9]+$/i.test(cls)) continue;
      classPrefixes.add(cls.toLowerCase());
      const dash = cls.indexOf('-');
      if (dash > 0) classPrefixes.add(`prefix:${cls.slice(0, dash).toLowerCase()}-`);
    }
  }

  const sectionCount = (cleanedBody.match(/<section\b/gi) || []).length;
  const headerHtml = cleanedBody.match(/<header\b[^>]*>([\s\S]*?)<\/header>/i)?.[1] ?? '';
  const footerHtml = cleanedBody.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i)?.[1] ?? '';
  const headerLinkCount = (headerHtml.match(/<a\b/gi) || []).length;
  const footerSectionCount = Math.max(
    (footerHtml.match(/data-footer-section/gi) || []).length,
    (footerHtml.match(/<section\b/gi) || []).length
  );
  const tableCount = (cleanedBody.match(/<table\b/gi) || []).length;
  const articleCount = (cleanedBody.match(/<article\b/gi) || []).length;
  const hasBoxShadow = /box-shadow\s*:\s*(?!none\b)[^;}]+/i.test(css);
  const fontMatch = css.match(/font-family\s*:\s*([^;}]+)/i)?.[1] ?? '';
  const usesSerif = /serif/i.test(fontMatch) && !/sans-serif/i.test(fontMatch.split(',')[0] || '');
  const radiusVals = [...css.matchAll(/border-radius\s*:\s*([0-9.]+)px/gi)].map((m) => Number(m[1])).filter((n) => n < 999);
  const avgRadius = radiusVals.length ? radiusVals.reduce((a, b) => a + b, 0) / radiusVals.length : 0;
  const isSharp = avgRadius <= 3;

  return {
    name,
    domBigrams,
    cssVariables,
    colorPalette,
    classPrefixes,
    arch: {
      sectionCount,
      headerLinkCount,
      footerSectionCount,
      tableCount,
      articleCount,
      hasBoxShadow,
      usesSerif,
      avgRadius: Number(avgRadius.toFixed(1)),
      isSharp,
    },
  };
}

function compareArch(a, b) {
  let sim = 0;
  let total = 0;
  const num = (x, y, span) => {
    total += 1;
    sim += Math.max(0, 1 - Math.abs(x - y) / span);
  };
  num(a.sectionCount, b.sectionCount, Math.max(a.sectionCount, b.sectionCount, 10));
  num(a.headerLinkCount, b.headerLinkCount, Math.max(a.headerLinkCount, b.headerLinkCount, 10));
  num(a.footerSectionCount, b.footerSectionCount, Math.max(a.footerSectionCount, b.footerSectionCount, 8));
  num(a.tableCount, b.tableCount, Math.max(a.tableCount, b.tableCount, 4));
  num(a.articleCount, b.articleCount, Math.max(a.articleCount, b.articleCount, 12));
  total += 3;
  if (a.hasBoxShadow === b.hasBoxShadow) sim += 1;
  if (a.usesSerif === b.usesSerif) sim += 1;
  if (a.isSharp === b.isSharp) sim += 1;
  return total > 0 ? sim / total : 0;
}

const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
const astroSites = registry.entries.filter((e) => e.corpusStatus === 'readonly_astro_dist_available');
const vpSites = registry.entries.filter((e) => e.corpusStatus === 'readonly_vitepress_docs_only');

const current = extractFingerprint(DIST, 'jichangxuan2027.click');
const comparisons = [];
for (const s of astroSites) {
  const fp = extractFingerprint(path.join(s.readOnlyPath, 'dist'), s.name);
  if (!fp) continue;
  const domSim = jaccard(current.domBigrams, fp.domBigrams);
  const varSim = jaccard(current.cssVariables, fp.cssVariables);
  const colSim = jaccard(current.colorPalette, fp.colorPalette);
  const clsSim = jaccard(current.classPrefixes, fp.classPrefixes);
  const arcSim = compareArch(current.arch, fp.arch);
  const composite =
    domSim * WEIGHTS.domBigrams +
    varSim * WEIGHTS.cssVariables +
    colSim * WEIGHTS.colorPalette +
    clsSim * WEIGHTS.classPrefixes +
    arcSim * WEIGHTS.architecture;

  comparisons.push({
    name: s.name,
    domain: s.domain,
    compositePct: Number((composite * 100).toFixed(2)),
    dimensionsPct: {
      domBigrams: Number((domSim * 100).toFixed(2)),
      cssVariables: Number((varSim * 100).toFixed(2)),
      colorPalette: Number((colSim * 100).toFixed(2)),
      classPrefixes: Number((clsSim * 100).toFixed(2)),
      architecture: Number((arcSim * 100).toFixed(2)),
    },
    archSnapshot: fp.arch,
  });
}

comparisons.sort((a, b) => b.compositePct - a.compositePct);
const avgPct = Number((comparisons.reduce((s, c) => s + c.compositePct, 0) / comparisons.length).toFixed(2));
const maxPct = comparisons[0]?.compositePct ?? 0;
const top10 = comparisons.slice(0, 10);
const pass = maxPct <= MAX_SIMILARITY_PCT && avgPct <= MAX_SIMILARITY_PCT;

const report = {
  schemaVersion: '1.0.0',
  tool: 'check-template-diff.mjs',
  generatedAt: new Date().toISOString(),
  status: pass ? 'PASS' : 'FAIL',
  thresholdPct: MAX_SIMILARITY_PCT,
  formula: 'weighted Jaccard: domBigrams(0.25) + cssVariables(0.15) + colorPalette(0.20) + classPrefixes(0.20) + architecture(0.20)',
  currentSite: { name: 'jichangxuan2027.click', arch: current.arch },
  summary: {
    totalHistoricalBlogs: registry.entries.length,
    astroComparedCount: comparisons.length,
    vitepressSourceOnlyCount: vpSites.length,
    averageCompositePct: avgPct,
    maxCompositePct: maxPct,
    mostSimilarSite: comparisons[0]?.name ?? null,
  },
  top10MostSimilar: top10,
  allComparisons: comparisons,
  vitepressNoDist: vpSites.map((v) => ({
    name: v.name,
    domain: v.domain,
    status: 'no_dist_source_only',
    reason: 'VitePress docs-only repo without built dist/ HTML or CSS.',
  })),
};

fs.writeFileSync(path.join(OUT, 'visual-diff.json'), JSON.stringify(report, null, 2), 'utf8');

const md = `# 模板与视觉指纹差异检测报告 — 机场选2027

- **生成时间**：\`${report.generatedAt}\`
- **算法公式**：${report.formula}
- **验收上限**：综合最高值与均值均 \`≤ ${MAX_SIMILARITY_PCT}%\`
- **覆盖历史站**：${comparisons.length} 个 Astro（含 built \`dist/\`）+ ${vpSites.length} 个 VitePress（\`no_dist_source_only\`）
- **当前站点架构特征**：\`${JSON.stringify(current.arch)}\`
- **均值 / 最高值**：\`${avgPct}%\` / \`${maxPct}%\`（最相似：\`${comparisons[0]?.name}\`）
- **状态**：\`${report.status}\`

## 最相似前 10 个历史站点

| 排名 | 历史站点 | 综合相似度 | DOM | CSS 变量 | 色彩 | 类名 | 架构 |
| ---: | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
${top10.map((c, i) => `| ${i + 1} | \`${c.name}\` | **${c.compositePct}%** | ${c.dimensionsPct.domBigrams}% | ${c.dimensionsPct.cssVariables}% | ${c.dimensionsPct.colorPalette}% | ${c.dimensionsPct.classPrefixes}% | ${c.dimensionsPct.architecture}% |`).join('\n')}
`;
fs.writeFileSync(path.join(OUT, 'visual-diff.md'), md, 'utf8');

console.log(`[check-template-diff] ${report.status} (avg=${avgPct}%, max=${maxPct}%, mostSimilar=${comparisons[0]?.name})`);
if (!pass) process.exit(1);
