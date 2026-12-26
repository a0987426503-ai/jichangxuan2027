/**
 * check-template-diff-v2.mjs — Independent Prototype V2 (DOES NOT modify or replace V1!)
 *
 * Fixes all four defects documented in TASK 01-VISUAL-AUDIT:
 * - DEFECT-01: Uses real visible desktop & mobile chrome navigation links from computed layout
 *              instead of regex-matching only the FIRST <header> tag.
 * - DEFECT-02: Uses real computed font-family classification (getComputedStyle) instead of first CSS literal.
 * - DEFECT-03: Uses real computed border-radius in px (resolving CSS variables, rem, em, %).
 * - DEFECT-04: Replaces coarse binary boolean flags (each causing a 2.5% step) with continuous,
 *              interpretable feature similarities (shadowRatio, avgComputedRadiusPx, h1ToBodyRatio,
 *              mainLeftNorm, navLayout alignment, visible chrome link count, typography class).
 *
 * Research goal: strict 10% comparison target reported SIDE-BY-SIDE with V1 (never replacing V1 without approval).
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const REGISTRY_PATH = path.join(ROOT, 'planning', 'project-history-registry.json');
const V1_PATH = path.join(ROOT, 'qa-output', 'visual-diff.json');
const RENDERED_PATH = path.join(ROOT, 'qa-output', 'visual-audit-02', 'rendered-visual-metrics.json');
const OUT_DIR = path.join(ROOT, 'qa-output', 'visual-audit-02');
fs.mkdirSync(OUT_DIR, { recursive: true });

if (!fs.existsSync(RENDERED_PATH)) {
  console.error('[v2] Missing rendered-visual-metrics.json. Run scripts/run-rendered-visual-prototype.mjs first.');
  process.exit(1);
}

const WEIGHTS_V2 = {
  domBigrams: 0.25,
  cssVariables: 0.15,
  colorPalette: 0.20,
  classPrefixes: 0.20,
  continuousGeometryAndStyle: 0.20,
};
const RESEARCH_TARGET_PCT = 10;

function jaccard(a, b) {
  if (!a.size && !b.size) return 0;
  let inter = 0;
  const [s, l] = a.size <= b.size ? [a, b] : [b, a];
  for (const v of s) if (l.has(v)) inter++;
  return inter / (a.size + b.size - inter);
}
function normHex(h) {
  h = h.toLowerCase().trim();
  if (h.length === 4) h = `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`;
  if (h.length === 9) h = h.slice(0, 7);
  return h;
}
function readSiteCss(siteDistDir, html) {
  const chunks = [];
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) chunks.push(m[1]);
  for (const m of html.matchAll(/<link\b[^>]*href\s*=\s*["']([^"']+\.css[^"']*)["'][^>]*>/gi)) {
    const href = m[1].split('?')[0];
    if (/^https?:\/\//i.test(href)) continue;
    const cp = path.join(siteDistDir, href.replace(/^\/+/, ''));
    if (fs.existsSync(cp) && fs.statSync(cp).isFile()) chunks.push(fs.readFileSync(cp, 'utf8'));
  }
  return chunks.join('\n');
}
function extractTokens(siteDistDir) {
  const html = fs.readFileSync(path.join(siteDistDir, 'index.html'), 'utf8');
  const css = readSiteCss(siteDistDir, html);
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
  const cleaned = body.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<svg[\s\S]*?<\/svg>/gi, '<svg></svg>');
  const tags = [...cleaned.matchAll(/<\/?([a-z][a-z0-9-]*)\b/gi)].map((m) => (m[0].startsWith('</') ? `/${m[1].toLowerCase()}` : m[1].toLowerCase()));
  const domBigrams = new Set();
  for (let i = 0; i < tags.length - 1; i++) {
    if (tags[i].startsWith('/') && tags[i + 1].startsWith('/')) continue;
    domBigrams.add(`${tags[i]}>${tags[i + 1]}`);
  }
  const cssVariables = new Set();
  for (const m of css.matchAll(/(--[a-zA-Z0-9_-]{2,})\s*:/g)) cssVariables.add(m[1].toLowerCase());
  const colorPalette = new Set();
  for (const m of css.matchAll(/#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g)) colorPalette.add(normHex(m[0]));
  for (const m of cleaned.matchAll(/style\s*=\s*["'][^"']*#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/gi)) {
    for (const hm of m[0].matchAll(/#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g)) colorPalette.add(normHex(hm[0]));
  }
  const classPrefixes = new Set();
  for (const m of cleaned.matchAll(/\bclass\s*=\s*["']([^"']+)["']/gi)) {
    for (const cls of m[1].split(/\s+/)) {
      if (!cls || /^astro-[a-z0-9]+$/i.test(cls)) continue;
      classPrefixes.add(cls.toLowerCase());
      const dash = cls.indexOf('-');
      if (dash > 0) classPrefixes.add(`prefix:${cls.slice(0, dash).toLowerCase()}-`);
    }
  }
  return { domBigrams, cssVariables, colorPalette, classPrefixes };
}

function continuousSimilarity(cur, hist) {
  const dA = cur.desktop, dB = hist.desktop;
  const mA = cur.mobile, mB = hist.mobile;
  const clamp = (x) => Math.max(0, Math.min(1, x));

  // Continuous, interpretable sub-features (no coarse 2.5% binary jump flags!)
  const fNavLinksD = clamp(1 - Math.abs(dA.visibleChromeLinkCount - dB.visibleChromeLinkCount) / Math.max(dA.visibleChromeLinkCount, dB.visibleChromeLinkCount, 12));
  const fNavLinksM = clamp(1 - Math.abs(mA.visibleChromeLinkCount - mB.visibleChromeLinkCount) / Math.max(mA.visibleChromeLinkCount, mB.visibleChromeLinkCount, 6));
  const fRadius = clamp(1 - Math.abs(dA.avgComputedRadiusPx - dB.avgComputedRadiusPx) / Math.max(dA.avgComputedRadiusPx, dB.avgComputedRadiusPx, 16));
  const fShadow = clamp(1 - Math.abs(dA.shadowRatio - dB.shadowRatio));
  const fTypeRatio = clamp(1 - Math.abs(dA.h1ToBodyRatio - dB.h1ToBodyRatio) / 2.0);
  const fMainGeom = clamp(1 - (Math.abs(dA.mainLeftNorm - dB.mainLeftNorm) + Math.abs(dA.mainWidthNorm - dB.mainWidthNorm)));
  const fFontClass = (dA.bodyFontClass === dB.bodyFontClass ? 0.5 : 0) + (dA.h1FontClass === dB.h1FontClass ? 0.5 : 0);
  const fNavLayout = dA.navLayout === dB.navLayout ? 1 : 0;

  const avg = (fNavLinksD + fNavLinksM + fRadius + fShadow + fTypeRatio + fMainGeom + fFontClass + fNavLayout) / 8;
  return {
    total: avg,
    terms: {
      visibleNavLinksDesktop: Number(fNavLinksD.toFixed(4)),
      visibleNavLinksMobile: Number(fNavLinksM.toFixed(4)),
      computedRadiusPx: Number(fRadius.toFixed(4)),
      shadowRatio: Number(fShadow.toFixed(4)),
      h1ToBodyRatio: Number(fTypeRatio.toFixed(4)),
      mainColumnGeometry: Number(fMainGeom.toFixed(4)),
      computedFontClass: Number(fFontClass.toFixed(4)),
      navLayoutMatch: Number(fNavLayout.toFixed(4)),
    },
  };
}

const reg = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
const v1 = JSON.parse(fs.readFileSync(V1_PATH, 'utf8'));
const rendered = JSON.parse(fs.readFileSync(RENDERED_PATH, 'utf8'));
const stylesMap = rendered.computedStylesBySite;

const curTok = extractTokens(DIST);
const curStyle = stylesMap['jichangxuan2027.click'];
const astroSites = reg.entries.filter((e) => e.corpusStatus === 'readonly_astro_dist_available');
const v1Map = new Map(v1.allComparisons.map((c) => [c.name, c]));

const rows = [];
for (const s of astroSites) {
  const hTok = extractTokens(path.join(s.readOnlyPath, 'dist'));
  const hStyle = stylesMap[s.name];
  if (!hStyle) continue;
  const dom = jaccard(curTok.domBigrams, hTok.domBigrams);
  const cssv = jaccard(curTok.cssVariables, hTok.cssVariables);
  const col = jaccard(curTok.colorPalette, hTok.colorPalette);
  const cls = jaccard(curTok.classPrefixes, hTok.classPrefixes);
  const cont = continuousSimilarity(curStyle, hStyle);
  const v2Comp =
    dom * WEIGHTS_V2.domBigrams +
    cssv * WEIGHTS_V2.cssVariables +
    col * WEIGHTS_V2.colorPalette +
    cls * WEIGHTS_V2.classPrefixes +
    cont.total * WEIGHTS_V2.continuousGeometryAndStyle;

  const v1Entry = v1Map.get(s.name);
  const v2Pct = Number((v2Comp * 100).toFixed(2));
  const v1Pct = v1Entry?.compositePct ?? null;

  rows.push({
    name: s.name,
    domain: s.domain,
    v1CompositePct: v1Pct,
    v1Status: v1Pct !== null && v1Pct <= 10 ? 'PASS_SITE' : 'OVER_10',
    v2CompositePct: v2Pct,
    deltaV2MinusV1Pct: v1Pct !== null ? Number((v2Pct - v1Pct).toFixed(2)) : null,
    v2DimensionsPct: {
      domBigrams: Number((dom * 100).toFixed(2)),
      cssVariables: Number((cssv * 100).toFixed(2)),
      colorPalette: Number((col * 100).toFixed(2)),
      classPrefixes: Number((cls * 100).toFixed(2)),
      continuousGeometryAndStyle: Number((cont.total * 100).toFixed(2)),
    },
    v2ContinuousTerms: cont.terms,
    v1ArchPct: v1Entry?.dimensionsPct?.architecture ?? null,
    styleSummary: {
      navLayout: hStyle.desktop.navLayout,
      visibleLinksDesktop: hStyle.desktop.visibleChromeLinkCount,
      bodyFontClass: hStyle.desktop.bodyFontClass,
      avgComputedRadiusPx: hStyle.desktop.avgComputedRadiusPx,
      shadowRatio: hStyle.desktop.shadowRatio,
    },
  });
}

rows.sort((a, b) => b.v2CompositePct - a.v2CompositePct);
const v2Avg = Number((rows.reduce((s, r) => s + r.v2CompositePct, 0) / rows.length).toFixed(2));
const v2Max = rows[0]?.v2CompositePct ?? 0;

const out = {
  schemaVersion: '2.0.0-prototype',
  tool: 'check-template-diff-v2.mjs',
  generatedAt: new Date().toISOString(),
  prototypeNotice: 'PROTOTYPE ONLY — DOES NOT REPLACE V1 check-template-diff.mjs. Original V1 R3 remains FAIL (avg=9.9%, max=14.1%).',
  boundV1GeneratedAt: v1.generatedAt,
  boundRenderedGeneratedAt: rendered.generatedAt,
  researchTargetPct: RESEARCH_TARGET_PCT,
  weights: WEIGHTS_V2,
  currentSiteComputedStyle: curStyle,
  v1Summary: {
    status: v1.status,
    avgCompositePct: v1.summary.averageCompositePct,
    maxCompositePct: v1.summary.maxCompositePct,
    mostSimilarSite: v1.summary.mostSimilarSite,
  },
  v2Summary: {
    statusAgainst10PctResearchTarget: v2Max <= RESEARCH_TARGET_PCT && v2Avg <= RESEARCH_TARGET_PCT ? 'MEETS_10_PCT_TARGET' : 'EXCEEDS_10_PCT_TARGET',
    avgCompositePct: v2Avg,
    maxCompositePct: v2Max,
    mostSimilarSite: rows[0]?.name ?? null,
    over10PctCount: rows.filter((r) => r.v2CompositePct > RESEARCH_TARGET_PCT).length,
    astroComparedCount: rows.length,
  },
  top10ByV2: rows.slice(0, 10),
  allComparisons: rows,
};

fs.writeFileSync(path.join(OUT_DIR, 'visual-v2-comparison.json'), JSON.stringify(out, null, 2), 'utf8');
console.log(`[check-template-diff-v2] Prototype done: V1(avg=${v1.summary.averageCompositePct}%, max=${v1.summary.maxCompositePct}%, ${v1.summary.mostSimilarSite}) vs V2(avg=${v2Avg}%, max=${v2Max}%, ${rows[0]?.name}, over10=${out.v2Summary.over10PctCount})`);
