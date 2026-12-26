import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'qa-output');
fs.mkdirSync(OUT, { recursive: true });

function walkHtml(dir, base = dir, out = []) {
  for (const it of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) walkHtml(p, base, out);
    else if (it.name.endsWith('.html')) out.push(path.relative(base, p).replaceAll('\\', '/'));
  }
  return out;
}

function decodeHtml(s) {
  return s
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&#x27;', "'")
    .replaceAll('&nbsp;', ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const cjkCount = (s) => (s.match(/[\u4e00-\u9fff]/g) || []).length;

const files = walkHtml(DIST).sort();
const errors = [];
const pageRows = [];
const globalUniqueQ = new Set();
let totalRenderedPairs = 0;
let faqPageSchemaCount = 0;
let shortAnswers = 0;
let mismatchedPages = 0;

for (const rel of files) {
  const html = fs.readFileSync(path.join(DIST, rel), 'utf8');
  const route = rel === 'index.html' ? '/' : (rel.endsWith('/index.html') ? '/' + rel.slice(0, -'index.html'.length) : '/' + rel);

  // Extract visible DOM FAQ pairs
  const domPairs = [];
  const faqItems = html.matchAll(/<details\b[^>]*class=["'][^"']*xuan27__faqitem[^"']*["'][^>]*>([\s\S]*?)<\/details>/gi);
  for (const m of faqItems) {
    const inner = m[1];
    const qRaw = inner.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1] || '';
    const aBlock = inner.match(/<(?:div|p)\b[^>]*class=["'][^"']*xuan27__faqanswer[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|p)>/i)?.[1] || '';
    // On /faq/ there is a metadata <p class="xuan27__note"> inside faqanswer; extract first <p> if present
    const aRaw = /<p\b(?![^>]*xuan27__note)/i.test(aBlock)
      ? (aBlock.match(/<p\b(?![^>]*xuan27__note)[^>]*>([\s\S]*?)<\/p>/i)?.[1] || aBlock)
      : aBlock;
    const question = decodeHtml(qRaw.replace(/<[^>]+>/g, ''));
    const answer = decodeHtml(aRaw.replace(/<[^>]+>/g, ''));
    domPairs.push({ question, answer });
    globalUniqueQ.add(question);
    if (cjkCount(answer) < 50) {
      shortAnswers++;
      errors.push(`short_faq_answer(${route}): "${question}" cjk=${cjkCount(answer)}`);
    }
  }

  // Extract FAQPage JSON-LD
  let ldPairs = [];
  let hasFaqSchema = false;
  for (const sm of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const obj = JSON.parse(sm[1]);
      const list = Array.isArray(obj) ? obj : [obj];
      for (const node of list) {
        if (node && node['@type'] === 'FAQPage' && Array.isArray(node.mainEntity)) {
          hasFaqSchema = true;
          faqPageSchemaCount++;
          ldPairs = node.mainEntity.map((q) => ({
            question: decodeHtml(String(q.name || '')),
            answer: decodeHtml(String(q.acceptedAnswer?.text || '')),
          }));
        }
      }
    } catch (e) {
      errors.push(`invalid_jsonld(${route}): ${e.message}`);
    }
  }

  if (domPairs.length > 0 || hasFaqSchema) {
    totalRenderedPairs += domPairs.length;
    let exactMatch = domPairs.length === ldPairs.length;
    if (exactMatch) {
      for (let i = 0; i < domPairs.length; i++) {
        if (domPairs[i].question !== ldPairs[i].question || domPairs[i].answer !== ldPairs[i].answer) {
          exactMatch = false;
          errors.push(`faq_mismatch(${route}[${i}]): domQ="${domPairs[i].question}" vs ldQ="${ldPairs[i].question}"`);
          break;
        }
      }
    } else {
      errors.push(`faq_count_mismatch(${route}): dom=${domPairs.length} vs ld=${ldPairs.length}`);
    }
    if (!exactMatch) mismatchedPages++;
    const lengths = domPairs.map((p) => cjkCount(p.answer));
    pageRows.push({
      route,
      domCount: domPairs.length,
      ldCount: ldPairs.length,
      minCjk: Math.min(...lengths),
      maxCjk: Math.max(...lengths),
      match: exactMatch,
    });
  }
}

// Dynamically compute FAQ source breakdown from actual rendered routes & site-faqs.json
const siteFaqsData = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/site-faqs.json'), 'utf8'));
const homeFaqCount = Array.isArray(siteFaqsData.homeFaqs) ? siteFaqsData.homeFaqs.length : 0;
const centerExtraFaqCount = Array.isArray(siteFaqsData.centerExtraFaqs) ? siteFaqsData.centerExtraFaqs.length : 0;
const brandPageRows = pageRows.filter((r) => r.route.startsWith('/brands/') && r.route !== '/brands/');
const articlePageRows = pageRows.filter((r) => r.route.startsWith('/articles/') && r.route !== '/articles/');
const brandFaqCount = brandPageRows.reduce((s, r) => s + r.domCount, 0);
const articleFaqCount = articlePageRows.reduce((s, r) => s + r.domCount, 0);
const faqCenterRow = pageRows.find((r) => r.route === '/faq/');
const faqCenterCount = faqCenterRow ? faqCenterRow.domCount : 0;
const expectedUniqueSum = homeFaqCount + centerExtraFaqCount + brandFaqCount + articleFaqCount;
const repeatedOnNonCenter = totalRenderedPairs - faqCenterCount;
if (globalUniqueQ.size !== expectedUniqueSum) {
  errors.push(`unique_faq_sum_mismatch: unique=${globalUniqueQ.size} vs sum=${expectedUniqueSum} (home=${homeFaqCount}+centerExtra=${centerExtraFaqCount}+brand=${brandFaqCount}+article=${articleFaqCount})`);
}

const pass = errors.length === 0 && mismatchedPages === 0 && shortAnswers === 0;
const md = `# FAQ DOM / JSON-LD 审计报告 — 机场选2027

- **生成时间**：\`${new Date().toISOString()}\`
- **状态**：\`${pass ? 'PASS' : 'FAIL'}\`
- **全站去重唯一 FAQ 数**：${globalUniqueQ.size.toLocaleString('en-US')} 条
  - 首页 FAQ：${homeFaqCount} 条
  - FAQ 中心延伸：${centerExtraFaqCount} 条
  - ${brandPageRows.length} 家品牌 FAQ：${brandFaqCount} 条
  - ${articlePageRows.length} 篇正式文章 FAQ：${articleFaqCount.toLocaleString('en-US')} 条
  - 合计：${expectedUniqueSum.toLocaleString('en-US')} 条
- **跨页面实际渲染 FAQ 对数**：${totalRenderedPairs.toLocaleString('en-US')}（因 \`/faq/\` 中心汇总展示全部 ${faqCenterCount.toLocaleString('en-US')} 条，与首页 ${homeFaqCount} 条、${brandPageRows.length} 家品牌页 ${brandFaqCount} 条及 ${articlePageRows.length} 篇正式文章页 ${articleFaqCount.toLocaleString('en-US')} 条共重复展示 ${repeatedOnNonCenter.toLocaleString('en-US')} 条，${faqCenterCount.toLocaleString('en-US')} + ${repeatedOnNonCenter.toLocaleString('en-US')} = ${totalRenderedPairs.toLocaleString('en-US')}）
- **FAQPage JSON-LD 页面数**：${faqPageSchemaCount}
- **DOM / JSON-LD 不一致页数**：${mismatchedPages}
- **答案不足 50 汉字条数**：${shortAnswers}

## 逐页对账明细

| 页面路由 | DOM 条数 | JSON-LD 条数 | 最短汉字 | 最长汉字 | 1:1 一致 |
| :--- | ---: | ---: | ---: | ---: | :---: |
${pageRows.map((r) => `| \`${r.route}\` | ${r.domCount} | ${r.ldCount} | ${r.minCjk} | ${r.maxCjk} | ${r.match ? 'PASS' : 'FAIL'} |`).join('\n')}
`;

fs.writeFileSync(path.join(OUT, 'faq-audit.md'), md, 'utf8');
console.log(`[audit-faq] ${pass ? 'PASS' : 'FAIL'} (unique=${globalUniqueQ.size}, rendered=${totalRenderedPairs}, schemaPages=${faqPageSchemaCount}, mismatch=${mismatchedPages}, short=${shortAnswers})`);
if (!pass) {
  console.error(errors.slice(0, 20).join('\n'));
  process.exit(1);
}
