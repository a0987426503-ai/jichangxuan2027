import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DATA = path.join(ROOT, 'src', 'data');
const OUT = path.join(ROOT, 'qa-output');
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const checks = [];
const assert = (name, ok, detail) => {
  checks.push({ name, pass: Boolean(ok), detail });
  if (!ok) errors.push(`${name}: ${detail}`);
};

const brandsDoc = JSON.parse(fs.readFileSync(path.join(DATA, 'brands.json'), 'utf8'));
const plansDoc = JSON.parse(fs.readFileSync(path.join(DATA, 'plans.json'), 'utf8'));
const lockDoc = JSON.parse(fs.readFileSync(path.join(DATA, 'rankings.lock.json'), 'utf8'));
const profilesDoc = JSON.parse(fs.readFileSync(path.join(DATA, 'brand-profiles.json'), 'utf8'));
const faqs1 = JSON.parse(fs.readFileSync(path.join(DATA, 'brand-faqs-1-10.json'), 'utf8'));
const faqs2 = JSON.parse(fs.readFileSync(path.join(DATA, 'brand-faqs-11-20.json'), 'utf8'));
const siteFaqs = JSON.parse(fs.readFileSync(path.join(DATA, 'site-faqs.json'), 'utf8'));
const plan200 = JSON.parse(fs.readFileSync(path.join(DATA, 'articles-plan-200.json'), 'utf8'));

const brands = brandsDoc.brands || [];
const plans = plansDoc.plans || [];

assert('brand_count_20', brands.length === 20, `got ${brands.length}`);
assert('plan_count_78', plans.length === 78, `got ${plans.length}`);

const hqtPlans = plans.filter((p) => p.brandSlug === 'huanqiuti');
assert('hqt_plan_count_10', hqtPlans.length === 10, `got ${hqtPlans.length}`);
assert('hqt_no_15_cny', !hqtPlans.some((p) => Number(p.originalPriceCny) === 15), 'found forbidden 15 CNY plan');

const byRank = new Map(brands.map((b) => [b.rank, b]));
assert('fixed_rank_1_huanqiuti', byRank.get(1)?.slug === 'huanqiuti', byRank.get(1)?.slug);
assert('fixed_rank_2_dalaoyun', byRank.get(2)?.slug === 'dalaoyun', byRank.get(2)?.slug);
assert('fixed_rank_3_yunjixiexian', byRank.get(3)?.slug === 'yunjixiexian', byRank.get(3)?.slug);
const g46 = [4, 5, 6].map((r) => byRank.get(r)?.slug).sort().join(',');
assert('group_4_to_6_exact', g46 === 'liulianyun,shandianshu,shenxingjiasu', g46);
assert('fixed_rank_7_shanyue', byRank.get(7)?.slug === 'shanyue', byRank.get(7)?.slug);
assert('fixed_rank_8_jilianyun', byRank.get(8)?.slug === 'jilianyun', byRank.get(8)?.slug);
assert('fixed_rank_9_guangsuyun', byRank.get(9)?.slug === 'guangsuyun', byRank.get(9)?.slug);

const lockOrder = JSON.stringify(lockDoc.order);
const brandOrder = JSON.stringify([...brands].sort((a, b) => a.rank - b.rank).map((b) => b.slug));
assert('ranking_lock_matches_brands', lockOrder === brandOrder, 'order mismatch');

// 2026-12-20 affiliate URL overrides
const jly = brands.find((b) => b.slug === 'jilianyun');
const gnt = brands.find((b) => b.slug === 'guangnianti');
const hqt = brands.find((b) => b.slug === 'huanqiuti');
assert('hqt_affiliate_exact', hqt?.affiliateUrl === 'https://123pps01.huanqiutiaff.com/#/?code=j5VBUvw0', hqt?.affiliateUrl);
assert('hqt_coupon_HQ66', hqt?.couponCode === 'HQ66', hqt?.couponCode);
assert('jly_affiliate_20261220', jly?.affiliateUrl === 'https://vipmjj01.jlyvipaff.com/#/?code=jwCMOvQO', jly?.affiliateUrl);
assert('gnt_affiliate_20261220', gnt?.affiliateUrl === 'https://gnt001.gntvipaff.cc/#/?code=bB9oEFva', gnt?.affiliateUrl);

// Discount policy isolation
const discBrands = brands.filter((b) => b.discountPolicy !== 'original_price_only');
assert('only_hqt_80pct_policy', discBrands.length === 1 && discBrands[0].slug === 'huanqiuti', JSON.stringify(discBrands.map((b) => b.slug)));

// Scan src/ for old URLs
function scanDirText(dir, out = []) {
  for (const it of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) scanDirText(p, out);
    else if (/\.(json|ts|astro|mjs|css|md)$/.test(it.name)) out.push({ p, txt: fs.readFileSync(p, 'utf8') });
  }
  return out;
}
const srcFiles = scanDirText(path.join(ROOT, 'src'));
const oldUrlHits = srcFiles.filter((f) => /haozevpn\.jlyvipaff\.com|code=PQhPFDhO|@ace668811/.test(f.txt)).map((f) => path.relative(ROOT, f.p));
assert('src_no_old_urls_or_tg', oldUrlHits.length === 0, oldUrlHits.join(', '));

// Profiles & FAQs
assert('brand_profiles_20', (profilesDoc.profiles || []).length === 20, `got ${(profilesDoc.profiles || []).length}`);
const allBrandFaqsMap = { ...(faqs1.byBrand || {}), ...(faqs2.byBrand || {}) };
let totalBrandFaqs = 0;
const cjkCount = (s) => (s.match(/[\u4e00-\u9fff]/g) || []).length;
let shortAnswerCount = 0;
const qSet = new Set();
let dupQCount = 0;
for (const b of brands) {
  const list = allBrandFaqsMap[b.slug] || [];
  if (list.length < 10) errors.push(`brand_faq_count_${b.slug}: got ${list.length}`);
  totalBrandFaqs += list.length;
  for (const item of list) {
    if (cjkCount(item.answer) < 50) shortAnswerCount++;
    const key = item.question.trim();
    if (qSet.has(key)) dupQCount++;
    qSet.add(key);
  }
}
for (const item of [...(siteFaqs.homeFaqs || []), ...(siteFaqs.centerExtraFaqs || [])]) {
  if (cjkCount(item.answer) < 50) shortAnswerCount++;
  const key = item.question.trim();
  if (qSet.has(key)) dupQCount++;
  qSet.add(key);
}
assert('brand_faqs_total_200', totalBrandFaqs === 200, `got ${totalBrandFaqs}`);
assert('all_faqs_min_50_cjk', shortAnswerCount === 0, `short=${shortAnswerCount}`);
assert('all_faqs_unique_questions', dupQCount === 0, `dups=${dupQCount}`);

// 200-article plan check
const arts = plan200.articles || [];
assert('plan_200_count', arts.length === 200, `got ${arts.length}`);
const batchCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
const shardKeys = {};
const pilotTypes = new Set();
let pilotCount = 0;
const slugs = new Set();
const titles = new Set();
const kws = new Set();
for (const a of arts) {
  batchCounts[a.batch] = (batchCounts[a.batch] || 0) + 1;
  const sk = `B${a.batch}-S${a.shard}`;
  shardKeys[sk] = (shardKeys[sk] || 0) + 1;
  if (a.pilot10) {
    pilotCount++;
    pilotTypes.add(a.articleType);
  }
  slugs.add(a.slug);
  titles.add(a.title);
  kws.add(a.primaryKeyword);
}
assert('plan_batches_50x4', [1, 2, 3, 4].every((b) => batchCounts[b] === 50), JSON.stringify(batchCounts));
assert('plan_shards_10_each', Object.keys(shardKeys).length === 20 && Object.values(shardKeys).every((v) => v === 10), JSON.stringify(shardKeys));
assert('plan_pilot10_gate', pilotCount === 10 && pilotTypes.size >= 5, `count=${pilotCount}, types=${pilotTypes.size}`);
assert('plan_unique_slugs_titles_kws', slugs.size === 200 && titles.size === 200 && kws.size === 200, `slug=${slugs.size},title=${titles.size},kw=${kws.size}`);

const report = {
  schemaVersion: '1.0.0',
  tool: 'verify-ssot.mjs',
  generatedAt: new Date().toISOString(),
  status: errors.length === 0 ? 'PASS' : 'FAIL',
  counts: {
    brands: brands.length,
    plans: plans.length,
    hqtPlans: hqtPlans.length,
    brandFaqs: totalBrandFaqs,
    homeFaqs: (siteFaqs.homeFaqs || []).length,
    centerExtraFaqs: (siteFaqs.centerExtraFaqs || []).length,
    uniqueTotalFaqs: qSet.size,
    plannedArticles: arts.length,
    pilot10Count: pilotCount,
    pilot10Types: pilotTypes.size,
  },
  checks,
  errors,
};
fs.writeFileSync(path.join(OUT, 'ssot-audit.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(`[verify-ssot] ${report.status} (${checks.length - errors.length}/${checks.length} passed)`);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
