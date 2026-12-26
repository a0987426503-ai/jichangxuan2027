import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import os from 'node:os';

const ROOT = process.cwd();
const REGISTRY_PATH = path.join(ROOT, 'planning', 'project-history-registry.json');
const V1_PATH = path.join(ROOT, 'qa-output', 'visual-diff.json');
const OUT_DIR = path.join(ROOT, 'qa-output', 'visual-audit-02');
const SHOT_DIR = path.join(OUT_DIR, 'shots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error('Chrome/Edge not found.');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

function startServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(rootDir, urlPath.replace(/^\/+/, ''));
      if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        const idx = path.join(filePath, 'index.html');
        if (fs.existsSync(idx)) filePath = idx;
      }
      if (!fs.existsSync(filePath)) { res.statusCode = 404; res.end('nf'); return; }
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

async function waitPort(port) {
  const s = Date.now();
  while (Date.now() - s < 12000) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) return await r.json(); } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('CDP timeout');
}

class Cdp {
  constructor(wsUrl) { this.ws = new WebSocket(wsUrl); this.id = 0; this.pending = new Map(); }
  async connect() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res, { once: true }); this.ws.addEventListener('error', rej, { once: true }); });
    this.ws.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data));
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result?.value;
  }
  close() { try { this.ws.close(); } catch {} }
}

// Compute DCT-based 64-bit pHash, 64-bit dHash, 32x20 luminance grid (for SSIM),
// RGB quantized 64-bin color histogram, whitespace ratio & visual centroid inside Chrome canvas!
const ANALYZE_PNG_FN = (b64, tw, th) => `(async () => {
  const img = new Image();
  img.src = "data:image/png;base64,${b64}";
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });

  // 1. SSIM & color histogram grid (tw x th)
  const c = document.createElement('canvas');
  c.width = ${tw}; c.height = ${th};
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, ${tw}, ${th});
  const d = ctx.getImageData(0, 0, ${tw}, ${th}).data;
  const n = ${tw} * ${th};
  const lum = new Array(n);
  const hist = new Array(64).fill(0); // 4x4x4 RGB bins
  let whiteCount = 0;
  let wx = 0, wy = 0, wSum = 0;
  for (let i = 0; i < n; i++) {
    const r = d[i*4], g = d[i*4+1], b = d[i*4+2];
    const y = 0.299*r + 0.587*g + 0.114*b;
    lum[i] = Number(y.toFixed(1));
    const bin = ((r >> 6) << 4) | ((g >> 6) << 2) | (b >> 6);
    hist[bin]++;
    if (r > 235 && g > 235 && b > 235) whiteCount++;
    const x = i % ${tw}, py = Math.floor(i / ${tw});
    // Edge/ink salience weight = distance from pure canvas luminance (~245)
    const w = Math.abs(245 - y);
    wx += x * w; wy += py * w; wSum += w;
  }
  const normHist = hist.map(v => Number((v / n).toFixed(5)));

  // 2. dHash (9x8 grayscale -> 64 bits)
  const cd = document.createElement('canvas'); cd.width = 9; cd.height = 8;
  const ctxd = cd.getContext('2d'); ctxd.drawImage(img, 0, 0, 9, 8);
  const dd = ctxd.getImageData(0, 0, 9, 8).data;
  let dHash = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i1 = (y*9 + x)*4, i2 = (y*9 + x + 1)*4;
      const g1 = 0.299*dd[i1] + 0.587*dd[i1+1] + 0.114*dd[i1+2];
      const g2 = 0.299*dd[i2] + 0.587*dd[i2+1] + 0.114*dd[i2+2];
      dHash += g1 > g2 ? '1' : '0';
    }
  }

  // 3. pHash (32x32 grayscale -> 2D DCT -> top-left 8x8 excl DC -> 64 bits)
  const cp = document.createElement('canvas'); cp.width = 32; cp.height = 32;
  const ctxp = cp.getContext('2d'); ctxp.drawImage(img, 0, 0, 32, 32);
  const dp = ctxp.getImageData(0, 0, 32, 32).data;
  const g32 = new Array(32 * 32);
  for (let i = 0; i < 1024; i++) g32[i] = 0.299*dp[i*4] + 0.587*dp[i*4+1] + 0.114*dp[i*4+2];
  const coeffs = [];
  for (let u = 0; u < 8; u++) {
    for (let v = 0; v < 8; v++) {
      let sum = 0;
      for (let x = 0; x < 32; x++) {
        const cu = Math.cos(((2*x + 1) * u * Math.PI) / 64);
        for (let y = 0; y < 32; y++) {
          sum += g32[x*32 + y] * cu * Math.cos(((2*y + 1) * v * Math.PI) / 64);
        }
      }
      coeffs.push(sum);
    }
  }
  const ac = coeffs.slice(1);
  const sorted = [...ac].sort((a,b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const pHash = coeffs.map(v => v > median ? '1' : '0').join('');

  return {
    dHash,
    pHash,
    lum,
    hist: normHist,
    whiteRatio: Number((whiteCount / n).toFixed(4)),
    centroidX: Number((wSum ? (wx / wSum) / ${tw} : 0.5).toFixed(4)),
    centroidY: Number((wSum ? (wy / wSum) / ${th} : 0.5).toFixed(4)),
  };
})()`;

const EXTRACT_DOM_STYLE_EXPR = `(() => {
  const isVis = (el) => {
    if (!el) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const bodyCs = getComputedStyle(document.body);
  const h1 = document.querySelector('h1');
  const h1Cs = h1 ? getComputedStyle(h1) : null;
  const h1Rect = h1 ? h1.getBoundingClientRect() : null;

  // Detect REAL visible nav links (desktop or mobile depending on viewport)
  const navEls = Array.from(document.querySelectorAll('nav, aside, header')).filter(isVis);
  const visibleNavLinks = new Set();
  for (const el of navEls) {
    // Only count primary chrome containers (top <= 120 or left rail <= 60)
    const r = el.getBoundingClientRect();
    if (r.top < 120 || r.left < 60) {
      for (const a of el.querySelectorAll('a[href]')) {
        if (isVis(a)) visibleNavLinks.add(a.getAttribute('href') || a.textContent.trim());
      }
    }
  }

  // Classify nav geometry: left_rail vs top_bar vs hybrid
  const asides = Array.from(document.querySelectorAll('aside')).filter(isVis);
  const hasLeftRail = asides.some((el) => {
    const r = el.getBoundingClientRect();
    return r.left <= 20 && r.width >= 160 && r.width <= 360 && r.height >= 450;
  });
  const topHeaders = Array.from(document.querySelectorAll('header')).filter((el) => {
    if (!isVis(el)) return false;
    const r = el.getBoundingClientRect();
    return r.top <= 40 && r.width >= window.innerWidth * 0.7 && r.height <= 140;
  });
  const navLayout = hasLeftRail ? 'left_rail' : (topHeaders.length > 0 ? 'top_bar' : 'other');

  // Collect real computed border-radius px (sample visible cards/buttons/inputs/sections)
  const sampleEls = Array.from(document.querySelectorAll('a, button, input, select, section, article, table, details, form, blockquote, aside, header > *, main > *')).filter(isVis).slice(0, 120);
  let radiusSum = 0, radiusCnt = 0, shadowCnt = 0;
  for (const el of sampleEls) {
    const cs = getComputedStyle(el);
    const tl = parseFloat(cs.borderTopLeftRadius) || 0;
    if (tl > 0 && tl < 500) { radiusSum += tl; radiusCnt++; }
    if (cs.boxShadow && cs.boxShadow !== 'none') shadowCnt++;
  }
  const avgComputedRadiusPx = radiusCnt ? Number((radiusSum / radiusCnt).toFixed(2)) : 0;
  const shadowRatio = sampleEls.length ? Number((shadowCnt / sampleEls.length).toFixed(4)) : 0;

  // Real font classification from computed bodyFont / h1Font
  const classifyFont = (ff) => {
    if (!ff) return 'unknown';
    const first = ff.split(',')[0].replace(/['"]/g, '').trim().toLowerCase();
    if (/serif/.test(first) && !/sans/.test(first)) return 'serif';
    if (/song|ming|kai|fangsong|georgia|times|palatino/.test(first)) return 'serif';
    if (/mono|consolas|courier|menlo|jetbrains|cascadia/.test(first)) return 'mono';
    return 'sans';
  };

  // Layout geometry
  const main = document.querySelector('main');
  const mainRect = main ? main.getBoundingClientRect() : { left: 0, width: window.innerWidth };
  const bodySize = parseFloat(bodyCs.fontSize) || 16;
  const h1Size = h1Cs ? (parseFloat(h1Cs.fontSize) || bodySize) : bodySize;

  return {
    bodyFontFamily: bodyCs.fontFamily,
    bodyFontClass: classifyFont(bodyCs.fontFamily),
    bodyFontSizePx: Number(bodySize.toFixed(1)),
    h1FontFamily: h1Cs?.fontFamily || '',
    h1FontClass: classifyFont(h1Cs?.fontFamily || ''),
    h1FontSizePx: Number(h1Size.toFixed(1)),
    h1ToBodyRatio: Number((h1Size / bodySize).toFixed(3)),
    h1XNorm: h1Rect ? Number((h1Rect.left / window.innerWidth).toFixed(3)) : 0,
    h1YNorm: h1Rect ? Number((Math.max(0, h1Rect.top) / window.innerHeight).toFixed(3)) : 0,
    mainLeftNorm: Number((Math.max(0, mainRect.left) / window.innerWidth).toFixed(3)),
    mainWidthNorm: Number((mainRect.width / window.innerWidth).toFixed(3)),
    navLayout,
    visibleChromeLinkCount: visibleNavLinks.size,
    avgComputedRadiusPx,
    shadowRatio,
    docHeightPx: document.documentElement.scrollHeight,
    bodyBg: bodyCs.backgroundColor,
    bodyColor: bodyCs.color,
    visibleTables: Array.from(document.querySelectorAll('table')).filter(isVis).length,
    visibleArticles: Array.from(document.querySelectorAll('article')).filter(isVis).length,
    visibleSections: Array.from(document.querySelectorAll('section')).filter(isVis).length,
    footerRegions: document.querySelectorAll('footer [data-footer-section], footer section').length,
  };
})()`;

function hamming(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}

function ssimGray(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let va = 0, vb = 0, cov = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - ma, db = b[i] - mb;
    va += da * da; vb += db * db; cov += da * db;
  }
  va /= (n - 1); vb /= (n - 1); cov /= (n - 1);
  const c1 = (0.01 * 255) ** 2, c2 = (0.03 * 255) ** 2;
  return ((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma * ma + mb * mb + c1) * (va + vb + c2));
}

function histIntersection(h1, h2) {
  let s = 0;
  for (let i = 0; i < h1.length; i++) s += Math.min(h1[i], h2[i]);
  return s;
}

async function captureSite(cdp, siteName, distDir, saveFullShot) {
  const srv = await startServer(distDir);
  try {
    // Freeze animations/transitions + hide dynamic timestamps to eliminate nondeterminism
    const freezeCss = `*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}`;
    const runVp = async (w, h, mobile, tw, th, shotTag) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
      await cdp.send('Page.navigate', { url: srv.url });
      await new Promise((r) => setTimeout(r, 320));
      await cdp.eval(`(() => {
        const st = document.createElement('style'); st.textContent = ${JSON.stringify(freezeCss)};
        document.head.appendChild(st);
        return document.fonts ? document.fonts.ready.then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))) : true;
      })()`);
      const domStyle = await cdp.eval(EXTRACT_DOM_STYLE_EXPR);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      const visual = await cdp.eval(ANALYZE_PNG_FN(shot.data, tw, th));
      if (saveFullShot) {
        fs.writeFileSync(path.join(SHOT_DIR, `${siteName}-${shotTag}.png`), Buffer.from(shot.data, 'base64'));
      }
      return { domStyle, visual };
    };

    const desktop = await runVp(1440, 900, false, 36, 22, 'desktop');
    const mobile = await runVp(390, 844, true, 24, 32, 'mobile');
    return { name: siteName, desktop, mobile };
  } finally {
    srv.server.close();
  }
}

async function main() {
  const reg = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
  const v1 = JSON.parse(fs.readFileSync(V1_PATH, 'utf8'));
  const v1Top10 = new Set((v1.top10MostSimilar || []).map((x) => x.name));
  // Pick 5 visually distant control sites from bottom of V1 ranking
  const v1Bottom5 = new Set((v1.allComparisons || []).slice(-5).map((x) => x.name));
  const saveShotSet = new Set(['jichangxuan2027.click', ...v1Top10, ...v1Bottom5]);

  const astroSites = reg.entries.filter((e) => e.corpusStatus === 'readonly_astro_dist_available');
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xuan27-vp-'));
  const dbgPort = 9350 + Math.floor(Math.random() * 200);
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--disable-background-networking', '--hide-scrollbars', '--lang=zh-CN',
    `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${userDataDir}`, 'about:blank',
  ], { stdio: 'ignore' });

  try {
    const ver = await waitPort(dbgPort);
    const targets = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json();
    const cdp = new Cdp((targets.find((t) => t.type === 'page') || targets[0]).webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    console.log(`[rendered-visual] Capturing current site + ${astroSites.length} historical Astro sites (fixed Chrome ${ver.Browser}, DPR=1)...`);
    const current = await captureSite(cdp, 'jichangxuan2027.click', path.join(ROOT, 'dist'), true);
    const comparisons = [];
    const featuresBySite = { 'jichangxuan2027.click': { desktop: current.desktop.domStyle, mobile: current.mobile.domStyle } };

    for (let i = 0; i < astroSites.length; i++) {
      const s = astroSites[i];
      const saveShot = saveShotSet.has(s.name);
      const res = await captureSite(cdp, s.name, path.join(s.readOnlyPath, 'dist'), saveShot);
      featuresBySite[s.name] = { desktop: res.desktop.domStyle, mobile: res.mobile.domStyle };

      const dSsim = ssimGray(current.desktop.visual.lum, res.desktop.visual.lum);
      const mSsim = ssimGray(current.mobile.visual.lum, res.mobile.visual.lum);
      const dPh = hamming(current.desktop.visual.pHash, res.desktop.visual.pHash);
      const mPh = hamming(current.mobile.visual.pHash, res.mobile.visual.pHash);
      const dDh = hamming(current.desktop.visual.dHash, res.desktop.visual.dHash);
      const mDh = hamming(current.mobile.visual.dHash, res.mobile.visual.dHash);
      const dHist = histIntersection(current.desktop.visual.hist, res.desktop.visual.hist);
      const mHist = histIntersection(current.mobile.visual.hist, res.mobile.visual.hist);

      const dCentroidDist = Math.hypot(
        current.desktop.visual.centroidX - res.desktop.visual.centroidX,
        current.desktop.visual.centroidY - res.desktop.visual.centroidY
      );
      const mCentroidDist = Math.hypot(
        current.mobile.visual.centroidX - res.mobile.visual.centroidX,
        current.mobile.visual.centroidY - res.mobile.visual.centroidY
      );
      const dWhiteDiff = Math.abs(current.desktop.visual.whiteRatio - res.desktop.visual.whiteRatio);
      const mWhiteDiff = Math.abs(current.mobile.visual.whiteRatio - res.mobile.visual.whiteRatio);

      const v1Match = v1.allComparisons.find((x) => x.name === s.name);
      comparisons.push({
        name: s.name,
        domain: s.domain,
        inV1Top10: v1Top10.has(s.name),
        inV1Bottom5Control: v1Bottom5.has(s.name),
        v1CompositePct: v1Match?.compositePct ?? null,
        desktop: {
          pHashHamming64: dPh,
          dHashHamming64: dDh,
          ssimRaw: Number(dSsim.toFixed(4)),
          colorHistIntersection: Number(dHist.toFixed(4)),
          centroidDistanceNorm: Number(dCentroidDist.toFixed(4)),
          whiteRatioAbsDiff: Number(dWhiteDiff.toFixed(4)),
          navLayoutHist: res.desktop.domStyle.navLayout,
          navLayoutSame: res.desktop.domStyle.navLayout === current.desktop.domStyle.navLayout,
          h1FontClassHist: res.desktop.domStyle.h1FontClass,
          bodyFontClassHist: res.desktop.domStyle.bodyFontClass,
          h1ToBodyRatioDiff: Number(Math.abs(current.desktop.domStyle.h1ToBodyRatio - res.desktop.domStyle.h1ToBodyRatio).toFixed(3)),
          mainLeftDiff: Number(Math.abs(current.desktop.domStyle.mainLeftNorm - res.desktop.domStyle.mainLeftNorm).toFixed(3)),
          avgComputedRadiusPxHist: res.desktop.domStyle.avgComputedRadiusPx,
          shadowRatioHist: res.desktop.domStyle.shadowRatio,
        },
        mobile: {
          pHashHamming64: mPh,
          dHashHamming64: mDh,
          ssimRaw: Number(mSsim.toFixed(4)),
          colorHistIntersection: Number(mHist.toFixed(4)),
          centroidDistanceNorm: Number(mCentroidDist.toFixed(4)),
          whiteRatioAbsDiff: Number(mWhiteDiff.toFixed(4)),
        },
        rawMetricsSummary: {
          navLayoutCur: current.desktop.domStyle.navLayout,
          navLayoutHist: res.desktop.domStyle.navLayout,
          bodyFontCur: current.desktop.domStyle.bodyFontClass,
          bodyFontHist: res.desktop.domStyle.bodyFontClass,
          visibleChromeLinkCountCur: current.desktop.domStyle.visibleChromeLinkCount,
          visibleChromeLinkCountHist: res.desktop.domStyle.visibleChromeLinkCount,
        },
      });
      if ((i + 1) % 15 === 0) console.log(`[rendered-visual] Progress: ${i + 1}/${astroSites.length}`);
    }

    const report = {
      schemaVersion: '1.0.0',
      tool: 'run-rendered-visual-prototype.mjs',
      generatedAt: new Date().toISOString(),
      environment: {
        browser: ver.Browser,
        userAgent: ver['User-Agent'],
        desktopViewport: '1440x900',
        mobileViewport: '390x844',
        deviceScaleFactor: 1,
        locale: 'zh-CN',
        animationsDisabled: true,
        fontsReadyAwaited: true,
      },
      metricDisclaimer: 'pHash/dHash Hamming distances (0..64 integer), SSIM (-1..1), color histogram intersection (0..1), and centroid distances are RAW perceptual/geometric metrics — NOT percentages.',
      currentSite: {
        name: 'jichangxuan2027.click',
        desktop: { domStyle: current.desktop.domStyle, whiteRatio: current.desktop.visual.whiteRatio, centroidX: current.desktop.visual.centroidX, centroidY: current.desktop.visual.centroidY },
        mobile: { domStyle: current.mobile.domStyle, whiteRatio: current.mobile.visual.whiteRatio, centroidX: current.mobile.visual.centroidX, centroidY: current.mobile.visual.centroidY },
      },
      totalSitesCompared: comparisons.length,
      screenshotsSavedCount: saveShotSet.size * 2,
      comparisons,
      computedStylesBySite: featuresBySite,
    };
    fs.writeFileSync(path.join(OUT_DIR, 'rendered-visual-metrics.json'), JSON.stringify(report, null, 2), 'utf8');
    console.log(`[rendered-visual] DONE (${comparisons.length} sites, ${saveShotSet.size * 2} screenshots saved).`);
    cdp.close();
  } finally {
    try { chrome.kill(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
