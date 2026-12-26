import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'qa-output');
fs.mkdirSync(OUT, { recursive: true });

const ORIGIN = 'https://jichangxuan2027.click';

function walkHtml(dir, base = dir, out = []) {
  for (const it of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) walkHtml(p, base, out);
    else if (it.name.endsWith('.html')) out.push(path.relative(base, p).replaceAll('\\', '/'));
  }
  return out;
}

function stripTagsAndScripts(html) {
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
  return body
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const files = walkHtml(DIST).sort();
const errors = [];
const titles = new Map();
const validPaths = new Set();

for (const rel of files) {
  if (rel === 'index.html') validPaths.add('/');
  else if (rel.endsWith('/index.html')) validPaths.add('/' + rel.slice(0, -'index.html'.length));
  else validPaths.add('/' + rel);
}

const bannedFrontendWords = [
  '试生产', '首轮10篇', '首批试生产', '第几批', '批次编号', '分片', 'Shard',
  '内部QA', '待验收', '验收中', '生产中', '草稿待发布', 'PASS', 'FAIL', 'BLOCKED',
  '待核实', '尚未核实', '资料缺失', '证据不足', '未知', '不确定', '尚未确认', '信息不完整', '无法确认', '待验证', '内部审核中',
  '披露提示', '结算提示', '佣金回报', '八折参考额', '原价保留', '折扣计算',
  '@ace668811', '永久固定榜首', '绝对第一', '全网第一', '测速第一',
  '15元', '0.115元', 'haozevpn.jlyvipaff.com', 'code=PQhPFDhO',
];

const frontendFeedWords = ['RSS', 'Sitemap', '网站地图', '站点地图'];
const sensitivePatterns = [
  /D:\\公司赞助/i,
  /C:\\Users\\Administrator/i,
  /localhost:\d+/i,
  /127\.0\.0\.1:\d+/i,
  /BEGIN [A-Z ]*PRIVATE KEY/,
  /jichangcc2027\.click/i,
  /tizijiasu2027\.top/i,
  /jichangjiasu2027\.homes/i,
  /2027tiziceping\.homes/i,
  /jichangpingce2027\.click/i,
];

const internalLinksInbound = new Map([...validPaths].map((p) => [p, 0]));
let deadLinks = 0;
let rssSitemapHits = 0;
let internalTermHits = 0;
let tgOkPages = 0;
let footer7OkPages = 0;
let navOkPages = 0;
let badAffRel = 0;
let sensitiveHits = 0;

for (const rel of files) {
  const full = path.join(DIST, rel);
  const html = fs.readFileSync(full, 'utf8');
  const route = rel === 'index.html' ? '/' : (rel.endsWith('/index.html') ? '/' + rel.slice(0, -'index.html'.length) : '/' + rel);
  const isIndexable = rel !== '404.html' && !rel.startsWith('search/');
  const visibleText = stripTagsAndScripts(html);

  // Title & Description & H1 & Canonical
  const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : '';
  if (!title) errors.push(`missing_title: ${route}`);
  if (isIndexable) {
    if (titles.has(title)) errors.push(`duplicate_title: "${title}" on ${route} & ${titles.get(title)}`);
    titles.set(title, route);
  }
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
  if (!descMatch || !descMatch[1].trim()) errors.push(`missing_description: ${route}`);
  const canonMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
  if (!canonMatch || canonMatch[1] !== `${ORIGIN}${route}`) {
    errors.push(`bad_canonical: ${route} -> ${canonMatch?.[1]}`);
  }
  const h1Count = (html.match(/<h1\b[^>]*>/gi) || []).length;
  if (h1Count !== 1) errors.push(`h1_count_${h1Count}: ${route}`);

  // Footer >= 7 sections + TG @swbl1100
  const footerSecCount = (html.match(/data-footer-section=/gi) || []).length;
  if (footerSecCount >= 7) footer7OkPages++;
  else errors.push(`footer_sections_${footerSecCount}: ${route}`);
  if (html.includes('@swbl1100') && html.includes('https://t.me/swbl1100')) tgOkPages++;
  else errors.push(`missing_tg_swbl1100: ${route}`);

  // Independent /articles/ & /faq/ links in both desktop rail and mobile drawer
  const railHtml = html.match(/<aside class="xuan27__rail"[\s\S]*?<\/aside>/)?.[0] || '';
  const drawerHtml = html.match(/<div class="xuan27__drawer"[\s\S]*?<\/div>\s*<\/div>/)?.[0] || '';
  if (railHtml.includes('href="/articles/"') && railHtml.includes('href="/faq/"') && drawerHtml.includes('href="/articles/"') && drawerHtml.includes('href="/faq/"')) {
    navOkPages++;
  } else {
    errors.push(`nav_missing_articles_or_faq: ${route}`);
  }

  // Zero RSS / Sitemap visible in body
  for (const w of frontendFeedWords) {
    if (new RegExp(w, 'i').test(visibleText)) {
      rssSitemapHits++;
      errors.push(`frontend_feed_word(${w}): ${route}`);
    }
  }
  const bodyRaw = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || '';
  if (/href=["'][^"']*(?:rss\.xml|sitemap)[^"']*["']/i.test(bodyRaw)) {
    rssSitemapHits++;
    errors.push(`frontend_feed_link: ${route}`);
  }

  // Zero internal/banned words in visible text
  for (const w of bannedFrontendWords) {
    const rx = /^[A-Z]+$/.test(w) ? new RegExp(`\\b${w}\\b`) : new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (rx.test(visibleText)) {
      internalTermHits++;
      errors.push(`banned_frontend_word(${w}): ${route}`);
    }
  }

  // Forbidden single-brand topic nav check
  if (/环球梯(?:专题|专栏|专区|推荐中心)/.test(visibleText)) {
    internalTermHits++;
    errors.push(`forbidden_hqt_topic_nav: ${route}`);
  }

  // Sensitive info / legacy domain leak
  for (const rx of sensitivePatterns) {
    if (rx.test(html)) {
      sensitiveHits++;
      errors.push(`sensitive_leak(${rx}): ${route}`);
    }
  }

  // Internal link check & outbound affiliate rel check
  for (const m of bodyRaw.matchAll(/<a\b([^>]+)>/gi)) {
    const attrs = m[1];
    const hrefM = attrs.match(/href=["']([^"']+)["']/i);
    if (!hrefM) continue;
    const href = hrefM[1];
    if (/^https?:\/\//i.test(href)) {
      if (/code=/.test(href) && !(/target=["']_blank["']/i.test(attrs) && /sponsored/i.test(attrs) && /nofollow/i.test(attrs) && /noopener/i.test(attrs) && /noreferrer/i.test(attrs))) {
        badAffRel++;
        errors.push(`bad_affiliate_rel(${href}): ${route}`);
      }
      continue;
    }
    if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
    const target = href.split('#')[0].split('?')[0];
    if (!validPaths.has(target)) {
      deadLinks++;
      errors.push(`dead_link(${href}): ${route}`);
    } else if (target !== route) {
      internalLinksInbound.set(target, (internalLinksInbound.get(target) || 0) + 1);
    }
  }
}

const orphans = [];
for (const p of validPaths) {
  if (p === '/' || p === '/404.html' || p === '/search/') continue;
  if ((internalLinksInbound.get(p) || 0) === 0) orphans.push(p);
}
if (orphans.length) errors.push(`orphan_pages: ${orphans.join(', ')}`);

const report = {
  schemaVersion: '1.0.0',
  tool: 'qa-verify.mjs',
  generatedAt: new Date().toISOString(),
  status: errors.length === 0 ? 'PASS' : 'FAIL',
  pagesScanned: files.length,
  uniqueTitles: titles.size,
  footer7OkPages,
  tgOkPages,
  navOkPages,
  rssSitemapHits,
  internalTermHits,
  deadLinks,
  orphanCount: orphans.length,
  orphans,
  badAffRel,
  sensitiveHits,
  errors,
};
fs.writeFileSync(path.join(OUT, 'qa-verify.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(`[qa-verify] ${report.status} (pages=${files.length}, dead=${deadLinks}, orphans=${orphans.length}, feedHits=${rssSitemapHits}, bannedHits=${internalTermHits}, errors=${errors.length})`);
if (errors.length) {
  console.error(errors.slice(0, 40).join('\n'));
  process.exit(1);
}
