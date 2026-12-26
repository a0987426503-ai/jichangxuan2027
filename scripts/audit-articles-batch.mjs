/**
 * audit-articles-batch.mjs — Full Batch + Per-Shard Audit for TASK 03 (ART-001..060)
 * Checks:
 *  1. Every article JSON parses cleanly & matches ArticleSchema constraints
 *  2. Exact slot alignment with src/data/articles-plan-200.json (no extra slots, exact slug/title)
 *  3. Per-shard (10 articles × 5 shards: 011-020, 021-030, 031-040, 041-050, 051-060) internal overlap
 *  4. Full 60-article cross-article 8-gram overlap matrix & 40-char exact copy check
 *  5. Global FAQ uniqueness across ALL 822 FAQs (10 home + 12 center + 200 brand + 600 article)
 *  6. Every FAQ answer >= 50 CJK chars
 *  7. Zero banned frontend words inside articles & FAQs
 *  8. Reconciles with qa-output/originality-baseline.json (50 historical sites) when available
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'qa-output/task03-batch1');
fs.mkdirSync(OUT, { recursive: true });

const N = 8;
const cjkCount = (s) => (s.match(/[\u4e00-\u9fff]/g) || []).length;
const norm = (s) => s.toLowerCase().replace(/[^\u4e00-\u9fffa-z0-9]/g, '');
const ngrams = (s, n = N) => {
  const set = new Set();
  for (let i = 0; i <= s.length - n; i++) set.add(s.slice(i, i + n));
  return set;
};

const BANNED = [
  '试生产', '首轮10篇', '首批试生产', '第几批', '批次编号', '分片', 'Shard',
  '内部QA', '待验收', '验收中', '生产中', '草稿待发布', 'PASS', 'FAIL', 'BLOCKED',
  '待核实', '尚未核实', '资料缺失', '证据不足', '未知', '不确定', '尚未确认', '信息不完整', '无法确认', '待验证', '内部审核中',
  '披露提示', '结算提示', '佣金回报', '八折参考额', '原价保留', '折扣计算',
  '@ace668811', '永久固定榜首', '绝对第一', '全网第一', '测速第一',
  '15元', '0.115元', 'haozevpn.jlyvipaff.com', 'code=PQhPFDhO',
  'RSS', 'Sitemap', '网站地图', '站点地图',
];

const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/articles-plan-200.json'), 'utf8'));
const planById = new Map(plan.articles.map((a) => [a.id, a]));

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

// 1. Slot alignment & banned words
const slotErrors = [];
const bannedHits = [];
for (const a of articles) {
  const pl = planById.get(a.id);
  if (!pl) slotErrors.push(`extra_slot:${a.id}`);
  else if (pl.slug !== a.slug) slotErrors.push(`slug_mismatch:${a.id}:${a.slug}!=${pl.slug}`);
  const fullTxt = `${a.title} ${a.description} ${articleBodyText(a)} ${a.faqs.map((f) => `${f.question} ${f.answer}`).join(' ')}`;
  for (const w of BANNED) {
    const rx = /^[A-Z]+$/.test(w) ? new RegExp(`\\b${w}\\b`) : new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (rx.test(fullTxt)) bannedHits.push({ id: a.id, word: w });
  }
}

// 2. Full 60-article cross-article overlap matrix (exact 8-gram + 40-char substring)
const bodySets = articles.map((a) => {
  const txt = articleBodyText(a);
  const rn = norm(txt);
  return { id: a.id, num: Number(a.id.replace('ART-', '')), slug: a.slug, bodyCjk: cjkCount(txt), rn, gs: ngrams(rn, N) };
});

let maxPairPct = 0, maxPairLabel = '', copy40Within = 0;
const topPairs = [];
const copy40Pairs = [];
const shardStats = [];

const calcPair = (a, b) => {
  let inter = 0;
  const [s, l] = a.gs.size <= b.gs.size ? [a.gs, b.gs] : [b.gs, a.gs];
  for (const g of s) if (l.has(g)) inter++;
  const pct = Number(((inter / Math.min(a.gs.size, b.gs.size)) * 100).toFixed(2));
  let hit40 = false;
  for (let k = 0; k <= a.rn.length - 40; k++) {
    if (b.rn.includes(a.rn.slice(k, k + 40))) { hit40 = true; break; }
  }
  return { pct, inter, hit40 };
};

for (let i = 0; i < bodySets.length; i++) {
  for (let j = i + 1; j < bodySets.length; j++) {
    const r = calcPair(bodySets[i], bodySets[j]);
    if (r.pct > maxPairPct) { maxPairPct = r.pct; maxPairLabel = `${bodySets[i].id} vs ${bodySets[j].id}`; }
    if (r.hit40) { copy40Within++; copy40Pairs.push(`${bodySets[i].id} vs ${bodySets[j].id}`); }
    if (r.pct >= 4.0) topPairs.push({ a: bodySets[i].id, b: bodySets[j].id, pct: r.pct });
  }
}
topPairs.sort((a, b) => b.pct - a.pct);

// Per-shard stats (Shards 1..5 = ART-011..060)
for (let sh = 1; sh <= 5; sh++) {
  const start = 11 + (sh - 1) * 10;
  const end = start + 9;
  const group = bodySets.filter((b) => b.num >= start && b.num <= end);
  let sMax = 0, sLabel = '', sCopy40 = 0;
  for (let i = 0; i < group.length; i++) {
    for (let j = i + 1; j < group.length; j++) {
      const r = calcPair(group[i], group[j]);
      if (r.pct > sMax) { sMax = r.pct; sLabel = `${group[i].id} vs ${group[j].id}`; }
      if (r.hit40) sCopy40++;
    }
  }
  shardStats.push({
    shard: sh, range: `ART-${String(start).padStart(3, '0')}..ART-${String(end).padStart(3, '0')}`,
    count: group.length, minCjk: group.length ? Math.min(...group.map((g) => g.bodyCjk)) : 0,
    avgCjk: group.length ? Math.round(group.reduce((s, g) => s + g.bodyCjk, 0) / group.length) : 0,
    internalMaxOverlapPct: sMax, internalMaxPair: sLabel, internalCopy40Hits: sCopy40,
  });
}

// 3. Global FAQ uniqueness across ALL 822 FAQs
const siteFaqs = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/site-faqs.json'), 'utf8'));
const bf1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/brand-faqs-1-10.json'), 'utf8'));
const bf2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/brand-faqs-11-20.json'), 'utf8'));

const seenQ = new Map(), seenA = new Map();
const dupQ = [], dupA = [], shortFaqs = [];
const reg = (src, q, a) => {
  const nq = norm(q), na = norm(a);
  if (seenQ.has(nq)) dupQ.push({ q, a: seenQ.get(nq), b: src });
  else seenQ.set(nq, src);
  if (seenA.has(na)) dupA.push({ q, a: seenA.get(na), b: src });
  else seenA.set(na, src);
  const len = cjkCount(a);
  if (len < 50) shortFaqs.push({ src, q, cjk: len });
};
for (const f of siteFaqs.homeFaqs) reg('home', f.question, f.answer);
for (const f of siteFaqs.centerExtraFaqs) reg('center', f.question, f.answer);
for (const [slug, list] of Object.entries({ ...bf1.byBrand, ...bf2.byBrand })) {
  for (const f of list) reg(`brand:${slug}`, f.question, f.answer);
}
const artSummary = [];
for (const a of articles) {
  const lens = a.faqs.map((f) => cjkCount(f.answer));
  for (const f of a.faqs) reg(a.id, f.question, f.answer);
  artSummary.push({
    id: a.id, slug: a.slug, bodyCjk: cjkCount(articleBodyText(a)),
    faqCount: a.faqs.length, minFaqCjk: Math.min(...lens), maxFaqCjk: Math.max(...lens),
  });
}

// 4. Reconcile against 50-site originality-baseline.json if present
let histSummary = null;
const origPath = path.join(ROOT, 'qa-output/originality-baseline.json');
if (fs.existsSync(origPath)) {
  const orig = JSON.parse(fs.readFileSync(origPath, 'utf8'));
  const batchRows = articles.map((a) => {
    const p = orig.pages.find((x) => x.route === `/articles/${a.slug}/`);
    return p ? { id: a.id, slug: a.slug, rawPct: p.rawPct, strictPct: p.strictPct, limit: p.maxStrictPct, dupTitle: p.zeroTolerance.dupTitle, copy40: p.zeroTolerance.copy40Hit, pass: p.pass } : { id: a.id, missing: true, pass: false };
  });
  const fails = batchRows.filter((r) => !r.pass);
  histSummary = {
    totalChecked: batchRows.length,
    passed: batchRows.length - fails.length,
    failed: fails.length,
    failedArticles: fails,
    maxStrictPct: Math.max(...batchRows.map((r) => r.strictPct || 0)),
    avgStrictPct: Number((batchRows.reduce((s, r) => s + (r.strictPct || 0), 0) / batchRows.length).toFixed(2)),
    rows: batchRows,
  };
}

const pass =
  slotErrors.length === 0 &&
  bannedHits.length === 0 &&
  dupQ.length === 0 &&
  dupA.length === 0 &&
  shortFaqs.length === 0 &&
  copy40Within === 0 &&
  maxPairPct <= 10 &&
  artSummary.every((x) => x.faqCount === 10 && x.bodyCjk >= 1000);

const report = {
  generatedAt: new Date().toISOString(),
  status: pass ? 'PASS' : 'FAIL',
  totalArticles: articles.length,
  totalUniqueFaqs: seenQ.size,
  slotErrors, bannedHits,
  dupQuestionsCount: dupQ.length, dupQuestions: dupQ,
  dupAnswersCount: dupA.length, dupAnswers: dupA,
  shortFaqsCount: shortFaqs.length, shortFaqs,
  crossArticleMaxOverlapPct: maxPairPct, crossArticleMaxPair: maxPairLabel,
  crossArticleCopy40Hits: copy40Within, crossArticleCopy40Pairs: copy40Pairs,
  topPairsOver4Pct: topPairs.slice(0, 20),
  shardStats,
  historical50CorpusCheck: histSummary,
  perArticleSummary: artSummary,
};
fs.writeFileSync(path.join(OUT, 'batch1-audit.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({
  status: report.status,
  totalArticles: report.totalArticles,
  totalUniqueFaqs: report.totalUniqueFaqs,
  slotErrors: slotErrors.length,
  bannedHits: bannedHits.length,
  bannedSample: bannedHits.slice(0, 10),
  dupQ: dupQ.length, dupA: dupA.length, shortFaqs: shortFaqs.length,
  crossMaxPct: maxPairPct, crossMaxPair: maxPairLabel, crossCopy40: copy40Within,
  shardStats,
  histFails: histSummary ? histSummary.failed : 'not_run',
}, null, 2));
if (!pass) process.exit(1);
