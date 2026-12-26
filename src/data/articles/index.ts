import { z } from 'zod';

const ArticleTableSchema = z.object({
  caption: z.string().min(1).optional(),
  headers: z.array(z.string().min(1)).min(2),
  rows: z.array(z.array(z.string())).min(1),
});

const ArticleCalloutSchema = z.union([
  z.string().min(10),
  z.object({
    tone: z.string().optional(),
    title: z.string().min(2),
    body: z.string().min(10),
  }),
]);

const ArticleSectionSchema = z.object({
  heading: z.string().min(2),
  paragraphs: z.array(z.string().min(20)).min(1),
  bullets: z.array(z.string().min(5)).optional(),
  table: ArticleTableSchema.optional(),
  callout: ArticleCalloutSchema.optional(),
});

const ArticleFaqSchema = z.object({
  id: z.string().min(3),
  question: z.string().min(6),
  answer: z.string().min(50),
});

export const ArticleSchema = z.object({
  id: z.string().regex(/^ART-\d{3}$/),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(8),
  description: z.string().min(30).max(180),
  topic: z.enum(['clients', 'network', 'brands', 'scenarios', 'troubleshoot']),
  articleType: z.string().min(3),
  primaryKeyword: z.string().min(2),
  searchIntent: z.enum(['informational', 'commercial_investigation', 'troubleshooting', 'navigational', 'transactional']),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  readingMinutes: z.number().int().min(3).max(30),
  lead: z.string().min(40),
  relatedBrands: z.array(z.string()),
  relatedSlugs: z.array(z.string()),
  keyTakeaways: z.array(z.string().min(10)).min(3),
  sections: z.array(ArticleSectionSchema).min(4),
  liveTableMode: z.enum(['huanqiuti_plans', 'annual_96_six_brands']).nullable(),
  faqs: z.array(ArticleFaqSchema).length(10),
});

export type PublishedArticle = z.infer<typeof ArticleSchema>;

// Dynamically load all art-XXX.json files sorted by ID (scales cleanly 10 -> 60 -> 200!)
const modules = import.meta.glob('./art-*.json', { eager: true }) as Record<string, { default?: unknown }>;

export const PUBLISHED_ARTICLES: PublishedArticle[] = Object.entries(modules)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([filePath, mod]) => {
    const raw = (mod && 'default' in mod ? mod.default : mod) as unknown;
    try {
      return ArticleSchema.parse(raw);
    } catch (err) {
      throw new Error(`Article schema error in ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

export function getArticleBySlug(slug: string): PublishedArticle | undefined {
  return PUBLISHED_ARTICLES.find((a) => a.slug === slug);
}

export function getAllArticleFaqs() {
  return PUBLISHED_ARTICLES.flatMap((a) =>
    a.faqs.map((f) => ({
      ...f,
      category: TOPIC_LABELS[a.topic] ?? '选购指南',
      articleSlug: a.slug,
      articleTitle: a.title,
    }))
  );
}

export const TOPIC_LABELS: Record<string, string> = {
  clients: '客户端与系统选型',
  network: '线路协议与计费机制',
  brands: '品牌分析与横向比对',
  scenarios: '流媒体与 AI 场景',
  troubleshoot: '风险排查与故障处理',
};
