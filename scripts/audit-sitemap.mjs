import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'qa-output');
const ORIGIN = 'https://jichangxuan2027.click';
fs.mkdirSync(OUT, { recursive: true });

function walkHtml(dir, base = dir, out = []) {
  for (const it of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) walkHtml(p, base, out);
    else if (it.name.endsWith('.html')) out.push(path.relative(base, p).replaceAll('\\', '/'));
  }
  return out;
}

const files = walkHtml(DIST).sort();
const indexableSet = new Set();
const rows = [];

for (const rel of files) {
  const html = fs.readFileSync(path.join(DIST, rel), 'utf8');
  const route = rel === 'index.html' ? '/' : (rel.endsWith('/index.html') ? '/' + rel.slice(0, -'index.html'.length) : '/' + rel);
  const fullUrl = `${ORIGIN}${route}`;
  const title = (html.match(/<title>([^<]*)<\/title>/i)?.[1] || '').trim();
  const h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '').replace(/<[^>]+>/g, '').trim();
  const desc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] || '').trim();
  const canon = (html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1] || '').trim();
  const robots = (html.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']*)["']/i)?.[1] || 'index,follow').trim();
  const h1Count = (html.match(/<h1\b[^>]*>/gi) || []).length;
  const isIndexable = rel !== '404.html' && !rel.startsWith('search/') && !/noindex/i.test(robots);
  if (isIndexable) indexableSet.add(fullUrl);
  rows.push({ route, fullUrl, canon, robots, isIndexable, title, h1, h1Count, desc });
}

const idxXml = fs.readFileSync(path.join(DIST, 'sitemap-index.xml'), 'utf8');
const subLocs = [...idxXml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map((m) => m[1].trim());
const sitemapUrls = [];
const sitemapSet = new Set();
let duplicates = 0;
let invalidDomain = 0;

for (const loc of subLocs) {
  if (!loc.startsWith(ORIGIN + '/')) invalidDomain++;
  const subName = loc.replace(ORIGIN + '/', '');
  const subPath = path.join(DIST, subName);
  if (!fs.existsSync(subPath)) throw new Error(`Missing sub sitemap: ${subName}`);
  const subXml = fs.readFileSync(subPath, 'utf8');
  for (const m of subXml.matchAll(/<loc>([^<]+)<\/loc>/gi)) {
    const u = m[1].trim();
    sitemapUrls.push(u);
    if (!u.startsWith(ORIGIN + '/')) invalidDomain++;
    if (sitemapSet.has(u)) duplicates++;
    sitemapSet.add(u);
  }
}

const missing = [...indexableSet].filter((u) => !sitemapSet.has(u));
const extra = [...sitemapSet].filter((u) => !indexableSet.has(u));
const pass = missing.length === 0 && extra.length === 0 && duplicates === 0 && invalidDomain === 0;

// Write CSV mapping
const csvEsc = (s) => `"${String(s).replaceAll('"', '""')}"`;
const csvLines = ['route,url,canonical,robots,indexable,in_sitemap,h1_count,title,h1,description'];
for (const r of rows) {
  csvLines.push([
    csvEsc(r.route), csvEsc(r.fullUrl), csvEsc(r.canon), csvEsc(r.robots),
    r.isIndexable ? 'YES' : 'NO', sitemapSet.has(r.fullUrl) ? 'YES' : 'NO',
    r.h1Count, csvEsc(r.title), csvEsc(r.h1), csvEsc(r.desc),
  ].join(','));
}
fs.writeFileSync(path.join(OUT, 'url-h1-mapping.csv'), csvLines.join('\n') + '\n', 'utf8');

const md = `# Sitemap 双向核对报告 — 机场选2027

- **正式域名**：\`${ORIGIN}/\`
- **检查时间**：\`${new Date().toISOString()}\`
- **状态**：\`${pass ? 'PASS' : 'FAIL'}\`（仅限本地构建验证；公网与 Bing 提交待用户部署后实检）

## 双向集合统计

| 指标 | 数量 |
| :--- | ---: |
| 全部构建 HTML 页 | ${files.length} |
| 正式可索引规范 URL | ${indexableSet.size} |
| 子 Sitemap 数量 | ${subLocs.length}（\`${subLocs.join(', ')}\`） |
| Sitemap 解析 URL 总数 | ${sitemapUrls.length} |
| Sitemap 去重 URL 数 | ${sitemapSet.size} |
| \`missing\`（应有未收录） | ${missing.length} |
| \`extra\`（多余未应收录） | ${extra.length} |
| \`duplicates\`（重复） | ${duplicates} |
| \`invalidDomain\`（错误域名） | ${invalidDomain} |
| 本地覆盖率 | ${indexableSet.size ? (((indexableSet.size - missing.length) / indexableSet.size) * 100).toFixed(2) : 0}% |

## 排除页面说明

- \`/404.html\`（\`noindex,nofollow\`）
- \`/search/\`（\`noindex,nofollow\`）

## 差异明细

- missing: ${missing.length ? missing.join(', ') : '无'}
- extra: ${extra.length ? extra.join(', ') : '无'}

> 注：公网 Sitemap 实检与 Bing Webmaster Tools 提交/发现/抓取/收录状态均为 **待上线后验证**。
`;
fs.writeFileSync(path.join(OUT, 'sitemap-audit.md'), md, 'utf8');
console.log(`[audit-sitemap] ${pass ? 'PASS' : 'FAIL'} (indexable=${indexableSet.size}, sitemap=${sitemapSet.size}, missing=${missing.length}, extra=${extra.length}, dup=${duplicates}, invalid=${invalidDomain})`);
if (!pass) process.exit(1);
