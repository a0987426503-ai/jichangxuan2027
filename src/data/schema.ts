import { z } from 'zod';

export const RankingRuleSchema = z.enum([
  'fixed_rank_1',
  'fixed_rank_2',
  'fixed_rank_3',
  'persisted_random_4_to_6',
  'fixed_rank_7',
  'fixed_rank_8',
  'fixed_rank_9',
  'persisted_random_10_to_20',
]);

export const DiscountPolicySchema = z.enum([
  'exclusive_80pct_reference',
  'original_price_only',
]);

export const BrandSchema = z.object({
  rank: z.number().int().min(1).max(20),
  rankingRule: RankingRuleSchema,
  slug: z.string().min(2),
  name: z.string().min(1),
  officialUrl: z.string().url().nullable(),
  affiliateUrl: z.string().url(),
  inviteCode: z.string().min(1),
  couponCode: z.string().min(1).nullable(),
  lineType: z.string().min(1),
  protocol: z.string().min(1),
  discountPolicy: DiscountPolicySchema,
  affiliateSource: z.string().min(1),
  verifiedSnapshot: z.string().min(4),
  isolationGroup: z.literal('core_20_active'),
});

export const BillingCycleSchema = z.enum(['monthly', 'annual', 'onetime', 'custom']);
export const QuotaPeriodSchema = z.enum(['monthly_reset', 'annual_pool', 'onetime_no_expiry']);

export const PlanSchema = z.object({
  id: z.string().min(3),
  brandSlug: z.string().min(2),
  name: z.string().min(1),
  billingCycle: BillingCycleSchema,
  originalPriceCny: z.number().positive(),
  trafficGb: z.number().positive(),
  quotaPeriod: QuotaPeriodSchema,
  note: z.string().min(1),
  status: z.literal('active_reference'),
  sourceSnapshot: z.string().min(1),
});

export const FaqItemSchema = z.object({
  id: z.string().min(3),
  question: z.string().min(6),
  answer: z.string().min(50),
  category: z.string().min(2),
});

export const BrandProfileSchema = z.object({
  slug: z.string().min(2),
  tagline: z.string().min(6),
  overview: z.string().min(40),
  bestFor: z.array(z.string().min(2)).min(2),
  tradeoffs: z.array(z.string().min(4)).min(2),
  selectionTip: z.string().min(20),
  clientNote: z.string().min(10),
});

export type Brand = z.infer<typeof BrandSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type FaqItem = z.infer<typeof FaqItemSchema>;
export type BrandProfile = z.infer<typeof BrandProfileSchema>;
