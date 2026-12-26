import { SITE_INFO } from '@/data/navigation';
import { BRANDS } from '@/data';

export function GET() {
  const items = BRANDS.map((b) => `    <item>
      <title>${escapeXml(`${b.name} — 机场选2027 档案`)}</title>
      <link>${SITE_INFO.siteUrl}brands/${b.slug}/</link>
      <guid>${SITE_INFO.siteUrl}brands/${b.slug}/</guid>
      <description>${escapeXml(`${b.name}（当前第 ${b.rank} 名）：${b.lineType}，协议 ${b.protocol}。`)}</description>
      <pubDate>Thu, 24 Dec 2026 10:00:00 GMT</pubDate>
    </item>`).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(SITE_INFO.name)}</title>
    <link>${SITE_INFO.siteUrl}</link>
    <description>${escapeXml(SITE_INFO.description)}</description>
    <language>zh-CN</language>
${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}

function escapeXml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
