import type { Brand, BrandProfile, FaqItem, Plan } from './schema';
import brandsRaw from './brands.json';
import plansRaw from './plans.json';
import rankingsLockRaw from './rankings.lock.json';
import siteFaqsRaw from './site-faqs.json';
import brandProfilesRaw from './brand-profiles.json';
import brandFaqs1to10Raw from './brand-faqs-1-10.json';
import brandFaqs11to20Raw from './brand-faqs-11-20.json';

export const BRANDS: Brand[] = [...(brandsRaw.brands as Brand[])].sort((a, b) => a.rank - b.rank);
export const PLANS: Plan[] = plansRaw.plans as Plan[];
export const RANKINGS_LOCK = rankingsLockRaw;

export const HOME_FAQS: FaqItem[] = siteFaqsRaw.homeFaqs as FaqItem[];
export const CENTER_EXTRA_FAQS: FaqItem[] = siteFaqsRaw.centerExtraFaqs as FaqItem[];

const profilesList: BrandProfile[] = brandProfilesRaw.profiles as BrandProfile[];
export const BRAND_PROFILES_MAP: Record<string, BrandProfile> = Object.fromEntries(
  profilesList.map((p) => [p.slug, p])
);

const allBrandFaqsMap: Record<string, FaqItem[]> = {
  ...(brandFaqs1to10Raw.byBrand as Record<string, FaqItem[]>),
  ...(brandFaqs11to20Raw.byBrand as Record<string, FaqItem[]>),
};

export function getBrandBySlug(slug: string): Brand | undefined {
  return BRANDS.find((b) => b.slug === slug);
}

export function getPlansByBrand(slug: string): Plan[] {
  return PLANS.filter((p) => p.brandSlug === slug);
}

export function getBrandProfile(slug: string): BrandProfile {
  return BRAND_PROFILES_MAP[slug];
}

export function getBrandFaqs(slug: string): FaqItem[] {
  return allBrandFaqsMap[slug] ?? [];
}

export function getAllBrandFaqs(): Array<FaqItem & { brandSlug: string; brandName: string }> {
  const out: Array<FaqItem & { brandSlug: string; brandName: string }> = [];
  for (const b of BRANDS) {
    const items = getBrandFaqs(b.slug);
    for (const item of items) {
      out.push({ ...item, brandSlug: b.slug, brandName: b.name });
    }
  }
  return out;
}

export const STATS_SUMMARY = {
  brandCount: BRANDS.length,
  planCount: PLANS.length,
  huanqiutiPlanCount: getPlansByBrand('huanqiuti').length,
  homeFaqCount: HOME_FAQS.length,
  centerExtraFaqCount: CENTER_EXTRA_FAQS.length,
  brandFaqCount: getAllBrandFaqs().length,
  uniqueTotalFaqCount: HOME_FAQS.length + CENTER_EXTRA_FAQS.length + getAllBrandFaqs().length,
  plannedArticlesTotal: 200,
  publishedArticlesCount: 0,
};
