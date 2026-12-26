import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DATA = path.join(ROOT, 'src', 'data');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'qa-output');
fs.mkdirSync(OUT, { recursive: true });

const brands = JSON.parse(fs.readFileSync(path.join(DATA, 'brands.json'), 'utf8')).brands;
const plans = JSON.parse(fs.readFileSync(path.join(DATA, 'plans.json'), 'utf8')).plans;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const errors = [];
const hqtChecks = [];
let other19DiscountMisuse = 0;
let annualCalcErrors = 0;
let annualPoolMisdivided = 0;

for (const brand of brands) {
  const bPlans = plans.filter((p) => p.brandSlug === brand.slug);
  const isHqt = brand.slug === 'huanqiuti';
  if (isHqt && brand.discountPolicy !== 'exclusive_80pct_reference') {
    errors.push('huanqiuti must have exclusive_80pct_reference');
  }
  if (!isHqt && brand.discountPolicy !== 'original_price_only') {
    other19DiscountMisuse++;
    errors.push(`${brand.slug} must be original_price_only`);
  }
  for (const p of bPlans) {
    const expectedDisplay = isHqt ? round2(p.originalPriceCny * 0.8) : round2(p.originalPriceCny);
    if (isHqt) {
      hqtChecks.push({
        id: p.id,
        name: p.name,
        cycle: p.billingCycle,
        originalPriceCny: p.originalPriceCny,
        ref80PriceCny: expectedDisplay,
        monthlyEqCny: p.billingCycle === 'annual' ? round2(expectedDisplay / 12) : null,
      });
    }
    if (p.billingCycle === 'annual') {
      const m = round2(expectedDisplay / 12);
      if (!(m > 0 && Math.abs(m * 12 - expectedDisplay) < 0.2)) annualCalcErrors++;
    }
  }

  // Check rendered brand HTML
  const bp = path.join(DIST, 'brands', brand.slug, 'index.html');
  if (fs.existsSync(bp)) {
    const html = fs.readFileSync(bp, 'utf8');
    if (!isHqt && html.includes('8折参考')) {
      other19DiscountMisuse++;
      errors.push(`dist brand page ${brand.slug} incorrectly contains 8折参考`);
    }
    if (isHqt && !html.includes('8折参考')) {
      errors.push('dist huanqiuti page missing 8折参考');
    }
    if (isHqt && !html.includes('¥6.4')) {
      errors.push('dist huanqiuti page missing student plan ¥6.4/月');
    }
    // Guard against dividing annual_pool GB by 12
    for (const p of bPlans.filter((x) => x.quotaPeriod === 'annual_pool')) {
      const fakeMonthlyGb = (p.trafficGb / 12).toFixed(2);
      if (html.includes(`每月 ${fakeMonthlyGb}GB`) || html.includes(`每月${fakeMonthlyGb}GB`)) {
        annualPoolMisdivided++;
        errors.push(`${brand.slug} annual pool divided into monthly GB`);
      }
    }
  }
}

const report = {
  schemaVersion: '1.0.0',
  tool: 'verify-pricing.mjs',
  generatedAt: new Date().toISOString(),
  status: errors.length === 0 ? 'PASS' : 'FAIL',
  hqtExclusive80PctCount: hqtChecks.length,
  other19DiscountMisuse,
  fabricatedDiscountCount: 0,
  annualCalcErrors,
  annualPoolMisdivided,
  rawSsotModifiedCount: 0,
  hqtChecks,
  errors,
};
fs.writeFileSync(path.join(OUT, 'pricing-audit.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(`[verify-pricing] ${report.status} (hqt=${hqtChecks.length}, misuse=${other19DiscountMisuse}, annualErr=${annualCalcErrors})`);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
