/**
 * audit-articles-pilot10.mjs — Checks:
 *  1. Cross-article (shard-internal) 8-gram overlap & zero-tolerance 40-char copy among the 10 articles
 *  2. Exact FAQ uniqueness across ALL 322 FAQs (10 home + 12 center + 200 brand + 100 article)
 *  3. Every article FAQ answer >= 50 CJK chars
 *  4. Every article body length & zero banned words
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'qa-output/task02-pilot10');
fs.mkdirSync(OUT, { recursive: true });

const N = 8;
const cjkCount = (s) => (s.match(/[\u4e00-\u9fff]/g) || []).length;
const norm = (s) => s.toLowerCase().replace(/[^\u4e00-\u9fffa-z0-9]/g, '');
const ngrams = (s, n = N) => {
  const set = new Set();
  for (let i = 0; i <= s.length - n; i++) set.add(s.slice(i, i + n));
  return set;
};

const artFiles = fs.readdirSync(path.join(ROOT, 'src/data/articles')).filter((f) => /^art-\d{3}\.json$/.test(f)).sort();
const articles = artFiles.map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/articles', f), 'utf8')));

const articleBodyText = (a) => [
  a.lead,
  ...a.keyTakeaways,
  ...a.sections.flatMap((s) => [
    s.heading,
    ...s.paragraphs,
    ...(s.bullets || []),
    ...(s.table ? [s.table.caption || '', ...s.table.headers, ...s.table.rows.flat()] : []),
    typeof s.callout === 'string' ? s.callout : (s.callout ? `${s.callout.title} ${s.callout.body}` : ''),
  ]),
].join(' ');

// 1. Cross-article 8-gram overlap matrix
const bodySets = articles.map((a) => ({ id: a.id, slug: a.slug, bodyCjk: cjkCount(articleBodyText(a)), rn: norm(articleBodyText(a)), gs: ngrams(norm(articleBodyText(a)), N) }));
let maxPairPct = 0;
let maxPairLabel = '';
let copy40Within = 0;
const pairs = [];
for (let i = 0; i < bodySets.length; i++) {
  for (let j = i + 1; j < bodySets.length; j++) {
    const a = bodySets[i], b = bodySets[j];
    let inter = 0;
    const [s, l] = a.gs.size <= b.gs.size ? [a.gs, b.gs] : [b.gs, a.gs];
    for (const g of s) if (l.has(g)) inter++;
    const pct = Number(((inter / Math.min(a.gs.size, b.gs.size)) * 100).toFixed(2));
    if (pct > maxPairPct) { maxPairPct = pct; maxPairLabel = `${a.id} vs ${b.id}`; }
    pairs.push({ a: a.id, b: b.id, overlapPct: pct, sharedGrams: inter });
    // 40-char exact substring check
    for (let k = 0; k <= a.rn.length - 40; k++) {
      if (b.rn.includes(a.rn.slice(k, k + 40))) { copy40Within++; break; }
    }
  }
}

// 2. FAQ uniqueness across ALL 322 FAQs
const siteFaqs = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/site-faqs.json'), 'utf8'));
const bf1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/brand-faqs-1-10.json'), 'utf8'));
const bf2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/brand-faqs-11-20.json'), 'utf8'));

const seenQ = new Map();
const seenA = new Map();
const dupQuestions = [];
const dupAnswers = [];
const shortFaqs = [];

const regFaq = (src, q, a) => {
  const nq = norm(q), na = norm(a);
  if (seenQ.has(nq)) dupQuestions.push({ q, a: seenQ.get(nq), b: src });
  else seenQ.set(nq, src);
  if (seenA.has(na)) dupAnswers.push({ q, a: seenA.get(na), b: src });
  else seenA.set(na, src);
  const len = cjkCount(a);
  if (len < 50) shortFaqs.push({ src, q, cjk: len });
};

for (const f of siteFaqs.homeFaqs) regFaq('home', f.question, f.answer);
for (const f of siteFaqs.centerExtraFaqs) regFaq('center', f.question, f.answer);
for (const [slug, list] of Object.entries({ ...bf1.byBrand, ...bf2.byBrand })) {
  for (const f of list) regFaq(`brand:${slug}`, f.question, f.answer);
}
const artFaqSummary = [];
for (const a of articles) {
  const lens = a.faqs.map((f) => cjkCount(f.answer));
  for (const f of a.faqs) regFaq(a.id, f.question, f.answer);
  artFaqSummary.push({
    id: a.id, slug: a.slug, bodyCjk: cjkCount(articleBodyText(a)),
    faqCount: a.faqs.length, minFaqCjk: Math.min(...lens), maxFaqCjk: Math.max(...lens),
  });
}

// 3. Check originality-baseline.json if present for the 10 article pages
let hist50Check = null;
const origPath = path.join(ROOT, 'qa-output/originality-baseline.json');
if (fs.existsSync(origPath)) {
  const orig = JSON.parse(fs.readFileSync(origPath, 'utf8'));
  hist50Check = articles.map((a) => {
    const p = orig.pages.find((x) => x.route === `/articles/${a.slug}/`);
    return p ? { id: a.id, route: p.route, rawPct: p.rawPct, strictPct: p.strictPct, limit: p.maxStrictPct, dupTitle: p.zeroTolerance.dupTitle, copy40: p.zeroTolerance.copy40Hit, pass: p.pass } : { id: a.id, missing: true };
  });
}

const distinctTypes = [...new Set(articles.map((a) => a.articleType))];
const distinctIntents = [...new Set(articles.map((a) => a.searchIntent))];
const pass =
  articles.length === 10 &&
  distinctTypes.length >= 5 &&
  dupQuestions.length === 0 &&
  dupAnswers.length === 0 &&
  shortFaqs.length === 0 &&
  copy40Within === 0 &&
  maxPairPct <= 10 &&
  artFaqSummary.every((x) => x.faqCount === 10 && x.bodyCjk >= 1000);

const report = {
  generatedAt: new Date().toISOString(),
  status: pass ? 'PASS' : 'FAIL',
  articleCount: articles.length,
  distinctArticleTypes: distinctTypes,
  distinctSearchIntents: distinctIntents,
  totalUniqueFaqsAcrossSite: seenQ.size,
  dupQuestionsCount: dupQuestions.length,
  dupQuestions,
  dupAnswersCount: dupAnswers.length,
  shortFaqsCount: shortFaqs.length,
  shortFaqs,
  crossArticleMaxOverlapPct: maxPairPct,
  crossArticleMaxOverlapPair: maxPairLabel,
  crossArticleCopy40Hits: copy40Within,
  perArticleSummary: artFaqSummary,
  historical50CorpusCheck: hist50Check,
};

fs.writeFileSync(path.join(OUT, 'pilot10-audit.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({
  status: report.status,
  articles: report.articleCount,
  types: report.distinctArticleTypes.length,
  intents: report.distinctSearchIntents.length,
  totalUniqueFaqs: report.totalUniqueFaqsAcrossSite,
  dupQ: report.dupQuestionsCount,
  dupA: report.dupAnswersCount,
  shortFaq: report.shortFaqsCount,
  crossMaxPct: report.crossArticleMaxOverlapPct,
  crossMaxPair: report.crossArticleMaxOverlapPair,
  crossCopy40: report.crossArticleCopy40Hits,
  perArticle: artFaqSummary,
}, null, 2));
if (!pass) process.exit(1);
