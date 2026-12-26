import fs from 'node:fs';
import path from 'node:path';

const DIST = path.join(process.cwd(), 'dist');
const ORIGIN = 'https://jichangxuan2027.click';
const LASTMOD = '2026-12-24';

function walkHtml(dir, base = dir, out = []) {
  for (const it of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) walkHtml(p, base, out);
    else if (it.name.endsWith('.html')) out.push(path.relative(base, p).replaceAll('\\', '/'));
  }
  return out;
}

function relToUrl(rel) {
  if (rel === 'index.html') return `${ORIGIN}/`;
  if (rel.endsWith('/index.html')) return `${ORIGIN}/${rel.slice(0, -'index.html'.length)}`;
  return `${ORIGIN}/${rel}`;
}

const files = walkHtml(DIST).sort();
const indexableUrls = [];
for (const rel of files) {
  if (rel === '404.html' || rel.startsWith('search/')) continue;
  const html = fs.readFileSync(path.join(DIST, rel), 'utf8');
  if (/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html)) continue;
  indexableUrls.push(relToUrl(rel));
}

const subXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexableUrls.map((u) => `  <url>
    <loc>${u}</loc>
    <lastmod>${LASTMOD}</lastmod>
  </url>`).join('\n')}
</urlset>
`;

const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${ORIGIN}/sitemap-0.xml</loc>
    <lastmod>${LASTMOD}</lastmod>
  </sitemap>
</sitemapindex>
`;

fs.writeFileSync(path.join(DIST, 'sitemap-0.xml'), subXml, 'utf8');
fs.writeFileSync(path.join(DIST, 'sitemap-index.xml'), indexXml, 'utf8');
console.log(`[generate-sitemap] Wrote sitemap-index.xml + sitemap-0.xml (${indexableUrls.length} URLs).`);
