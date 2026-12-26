import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(process.cwd(), 'qa-output');
const vd = JSON.parse(fs.readFileSync(path.join(OUT, 'visual-diff.json'), 'utf8'));
const sites = vd.allComparisons;

const archSorted = [...sites].sort((a, b) => a.dimensionsPct.architecture - b.dimensionsPct.architecture);
const minArchSite = archSorted[0];
const maxArchSite = archSorted[archSorted.length - 1];

// Reproducible grid search across realistic accessible HTML configurations (footerSectionCount=7 mandatory, usesSerif=true unique)
// Holds actual measured domBigrams/cssVariables/colorPalette/classPrefixes per site constant to isolate the architecture term.
let bestMax = Infinity;
let bestMaxCfg = null;
let pointsTested = 0;

for (let sec = 0; sec <= 2; sec++) {
  for (let hdr = 0; hdr <= 12; hdr++) {
    for (let tbl = 0; tbl <= 8; tbl++) {
      for (let art = 0; art <= 25; art += 5) {
        for (const shd of [false, true]) {
          for (const shp of [false, true]) {
            pointsTested++;
            let worstVal = -1;
            let worstSite = '';
            let worstArch = 0;
            let sum = 0;
            for (const s of sites) {
              const b = s.archSnapshot;
              const archSim = (
                Math.max(0, 1 - Math.abs(sec - b.sectionCount) / Math.max(sec, b.sectionCount, 10)) +
                Math.max(0, 1 - Math.abs(hdr - b.headerLinkCount) / Math.max(hdr, b.headerLinkCount, 10)) +
                Math.max(0, 1 - Math.abs(7 - b.footerSectionCount) / Math.max(7, b.footerSectionCount, 8)) +
                Math.max(0, 1 - Math.abs(tbl - b.tableCount) / Math.max(tbl, b.tableCount, 4)) +
                Math.max(0, 1 - Math.abs(art - b.articleCount) / Math.max(art, b.articleCount, 12)) +
                (shd === b.hasBoxShadow ? 1 : 0) +
                (true === b.usesSerif ? 1 : 0) +
                (shp === b.isSharp ? 1 : 0)
              ) / 8;
              const comp =
                (s.dimensionsPct.domBigrams / 100) * 0.25 +
                (s.dimensionsPct.cssVariables / 100) * 0.15 +
                (s.dimensionsPct.colorPalette / 100) * 0.20 +
                (s.dimensionsPct.classPrefixes / 100) * 0.20 +
                archSim * 0.20;
              sum += comp;
              if (comp > worstVal) {
                worstVal = comp;
                worstSite = s.name;
                worstArch = archSim;
              }
            }
            if (worstVal < bestMax) {
              bestMax = worstVal;
              bestMaxCfg = {
                sec, hdr, ftr: 7, tbl, art, shd, ser: true, shp,
                worstSite,
                worstCompositePct: Number((worstVal * 100).toFixed(2)),
                worstArchPct: Number((worstArch * 100).toFixed(2)),
                avgCompositePct: Number(((sum / sites.length) * 100).toFixed(2)),
              };
            }
          }
        }
      }
    }
  }
}

const evidence = {
  schemaVersion: '1.0.0',
  tool: 'audit-visual-floor-evidence.mjs',
  visualDiffGeneratedAt: vd.generatedAt,
  actualMeasuredStatus: vd.status,
  actualAverageCompositePct: vd.summary.averageCompositePct,
  actualMaxCompositePct: vd.summary.maxCompositePct,
  actualMostSimilarSite: vd.summary.mostSimilarSite,
  actualArchitectureDistributionAcross45Sites: {
    perSiteMinimum: { name: minArchSite.name, architecturePct: minArchSite.dimensionsPct.architecture, compositePct: minArchSite.compositePct },
    perSiteMaximum: { name: maxArchSite.name, architecturePct: maxArchSite.dimensionsPct.architecture, compositePct: maxArchSite.compositePct },
  },
  clarification: 'The lowest per-site architecture score among the 45 sites is strictly perSiteMinimum. The grid search below evaluates the lowest achievable worst-case (max across all 45 sites) composite score, NOT the minimum single-site score.',
  reproducibleGridSearch: {
    scope: 'sec in [0..2], hdr in [0..12], tbl in [0..8], art in {0,5,10,15,20,25}, shd in {false,true}, shp in {false,true}, mandatory footerSectionCount=7, usesSerif=true',
    pointsTested,
    note: 'Holds current real measured domBigrams, cssVariables, colorPalette, classPrefixes constant per site.',
    bestAchievableWorstCase: bestMaxCfg,
    anyPointBelow10PctMax: bestMaxCfg.worstCompositePct <= 10,
  },
};

fs.writeFileSync(path.join(OUT, 'visual-gate-reproducibility.json'), JSON.stringify(evidence, null, 2), 'utf8');
console.log('[audit-visual-floor-evidence] Saved.', JSON.stringify({
  generatedAt: vd.generatedAt,
  minArch: evidence.actualArchitectureDistributionAcross45Sites.perSiteMinimum,
  maxArch: evidence.actualArchitectureDistributionAcross45Sites.perSiteMaximum,
  bestMaxGrid: bestMaxCfg,
}));
