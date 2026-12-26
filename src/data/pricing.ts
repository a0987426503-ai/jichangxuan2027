import type { Brand, Plan } from './schema';

export const HQT_SLUG = 'huanqiuti';
export const HQT_REFERENCE_MULTIPLIER = 0.8;

export interface ComputedPrice {
  brandSlug: string;
  planId: string;
  isExclusive80Pct: boolean;
  originalPriceCny: number;
  displayPriceCny: number;
  annualMonthlyEqCny: number | null;
  originalAnnualMonthlyEqCny: number | null;
  displayUnitGbCny: number;
  cycleLabel: string;
  quotaLabel: string;
  priceHeadline: string;
  priceSubnote: string;
  totalNote: string;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function fmtCny(n: number): string {
  const r = round2(n);
  return Number.isInteger(r) ? `¥${r}` : `¥${r.toFixed(2)}`;
}

/**
 * Pure discount function strictly scoped to Huanqiuti (brandSlug === 'huanqiuti').
 * Throws immediately if called for any other brand so the 19 original-price brands
 * can NEVER accidentally inherit the 8折 multiplier.
 */
export function computeHuanqiutiRef80(brandSlug: string, originalPriceCny: number): number {
  if (brandSlug !== HQT_SLUG) {
    throw new Error(`Discount policy violation: exclusive_80pct_reference is forbidden for ${brandSlug}`);
  }
  return round2(originalPriceCny * HQT_REFERENCE_MULTIPLIER);
}

export function isAnnualLike(plan: Plan): boolean {
  return plan.billingCycle === 'annual' || (plan.billingCycle === 'custom' && plan.quotaPeriod === 'annual_pool');
}

export function cycleLabel(plan: Plan): string {
  if (plan.billingCycle === 'monthly') return '月付';
  if (plan.billingCycle === 'annual') return '年付';
  if (plan.billingCycle === 'onetime') return '买断包';
  return '弹性年包';
}

export function quotaLabel(plan: Plan): string {
  if (plan.quotaPeriod === 'onetime_no_expiry') return `不限期 ${plan.trafficGb}GB`;
  if (plan.quotaPeriod === 'annual_pool') return `全年池 ${plan.trafficGb}GB`;
  if (plan.billingCycle === 'annual') return `月刷 ${plan.trafficGb}GB（总计 ${plan.trafficGb * 12}GB）`;
  return `当期 ${plan.trafficGb}GB`;
}

export function computePlanPrice(brand: Brand, plan: Plan): ComputedPrice {
  const isExclusive = brand.slug === HQT_SLUG && brand.discountPolicy === 'exclusive_80pct_reference';
  const original = round2(plan.originalPriceCny);
  const display = isExclusive ? computeHuanqiutiRef80(brand.slug, original) : original;

  const annual = isAnnualLike(plan);
  const monthlyEq = annual ? round2(display / 12) : null;
  const origMonthlyEq = annual ? round2(original / 12) : null;

  const effectiveTotalGb = plan.quotaPeriod === 'monthly_reset' && plan.billingCycle === 'annual'
    ? plan.trafficGb * 12
    : plan.trafficGb;
  const displayUnitGbCny = round2(display / effectiveTotalGb);

  if (annual && monthlyEq !== null) {
    return {
      brandSlug: brand.slug,
      planId: plan.id,
      isExclusive80Pct: isExclusive,
      originalPriceCny: original,
      displayPriceCny: display,
      annualMonthlyEqCny: monthlyEq,
      originalAnnualMonthlyEqCny: origMonthlyEq,
      displayUnitGbCny,
      cycleLabel: cycleLabel(plan),
      quotaLabel: quotaLabel(plan),
      priceHeadline: `约 ${fmtCny(monthlyEq)}/月`,
      priceSubnote: isExclusive
        ? `8折参考年付 ${fmtCny(display)}（一次支付）`
        : `年付 ${fmtCny(display)}（一次支付）`,
      totalNote: isExclusive
        ? `原年费 ${fmtCny(original)}，结算金额以服务商页面为准`
        : `实际按年一次支付 ${fmtCny(display)}`,
    };
  }

  if (plan.billingCycle === 'onetime') {
    return {
      brandSlug: brand.slug,
      planId: plan.id,
      isExclusive80Pct: isExclusive,
      originalPriceCny: original,
      displayPriceCny: display,
      annualMonthlyEqCny: null,
      originalAnnualMonthlyEqCny: null,
      displayUnitGbCny,
      cycleLabel: cycleLabel(plan),
      quotaLabel: quotaLabel(plan),
      priceHeadline: `${fmtCny(display)}/次`,
      priceSubnote: isExclusive ? '8折参考 · 一次性买断' : '一次性买断 · 不清零',
      totalNote: isExclusive
        ? `原价 ${fmtCny(original)}，结算金额以服务商页面为准`
        : `一次性计费 ${fmtCny(display)}`,
    };
  }

  return {
    brandSlug: brand.slug,
    planId: plan.id,
    isExclusive80Pct: isExclusive,
    originalPriceCny: original,
    displayPriceCny: display,
    annualMonthlyEqCny: null,
    originalAnnualMonthlyEqCny: null,
    displayUnitGbCny,
    cycleLabel: cycleLabel(plan),
    quotaLabel: quotaLabel(plan),
    priceHeadline: `${fmtCny(display)}/月`,
    priceSubnote: isExclusive ? '8折参考 · 按月计费' : '按月计费',
    totalNote: isExclusive
      ? `原月费 ${fmtCny(original)}，结算金额以服务商页面为准`
      : `参考月费 ${fmtCny(display)}`,
  };
}

/**
 * Returns the representative lowest monthly-equivalent entry price for a brand,
 * keeping annual monthly equivalent primary and preserving original price note.
 */
export function getBrandEntryPrice(brand: Brand, brandPlans: Plan[]): ComputedPrice {
  const computed = brandPlans.map((p) => computePlanPrice(brand, p));
  // Compare monthly-capable plans (monthly or annual-like) first by monthly cost; fall back to onetime
  const recurring = computed.filter((c) => c.annualMonthlyEqCny !== null || brandPlans.find((p) => p.id === c.planId)?.billingCycle === 'monthly');
  const pool = recurring.length > 0 ? recurring : computed;
  return [...pool].sort((a, b) => {
    const aCost = a.annualMonthlyEqCny ?? a.displayPriceCny;
    const bCost = b.annualMonthlyEqCny ?? b.displayPriceCny;
    return aCost - bCost;
  })[0];
}

export function getBrandLowestMonthlyPlan(brand: Brand, brandPlans: Plan[]): ComputedPrice | null {
  const monthly = brandPlans.filter((p) => p.billingCycle === 'monthly');
  if (!monthly.length) return null;
  return monthly
    .map((p) => computePlanPrice(brand, p))
    .sort((a, b) => a.displayPriceCny - b.displayPriceCny)[0];
}

export function getBrandLowestAnnualPlan(brand: Brand, brandPlans: Plan[]): ComputedPrice | null {
  const annuals = brandPlans.filter((p) => isAnnualLike(p));
  if (!annuals.length) return null;
  return annuals
    .map((p) => computePlanPrice(brand, p))
    .sort((a, b) => (a.annualMonthlyEqCny ?? a.displayPriceCny) - (b.annualMonthlyEqCny ?? b.displayPriceCny))[0];
}
