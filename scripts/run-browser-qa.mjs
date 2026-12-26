import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import os from 'node:os';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'qa-output');
const SHOT_DIR = path.join(OUT, 'screenshots');
const HIST_SHOT_DIR = path.join(OUT, 'historical-screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });
fs.mkdirSync(HIST_SHOT_DIR, { recursive: true });

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];
const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME) {
  console.error('[run-browser-qa] No Chrome/Edge executable found.');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.pf_fragment': 'application/octet-stream',
  '.pf_index': 'application/octet-stream',
  '.pf_meta': 'application/octet-stream',
};

const CSP_HEADER = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";

function startStaticServer(rootDir, applyCsp = false) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(rootDir, urlPath.replace(/^\/+/, ''));
      if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        const tryIdx = path.join(filePath, 'index.html');
        if (fs.existsSync(tryIdx)) filePath = tryIdx;
      }
      if (!fs.existsSync(filePath)) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      if (applyCsp) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
        res.setHeader('Content-Security-Policy', CSP_HEADER);
      }
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function waitForDebugPort(port, timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for Chrome DevTools endpoint');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Eval error: ${res.exceptionDetails.text}`);
    }
    return res.result?.value;
  }
  async close() {
    try { this.ws.close(); } catch {}
  }
}

async function main() {
  const skipHist = process.argv.includes('--no-hist');
  const onlyPrecheck = process.argv.includes('--precheck');
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xuan27-cdp-'));
  const dbgPort = 9222 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--hide-scrollbars',
    `--remote-debugging-port=${dbgPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: 'ignore' });

  const srv = await startStaticServer(DIST, true);
  let cdp;
  const consoleErrors = [];
  const pageErrors = [];
  const cspViolations = [];
  const failedRequests = [];
  const overflowFailures = [];
  const h1Failures = [];
  const interactions = {};

  try {
    await waitForDebugPort(dbgPort);
    const targets = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        const txt = (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        if (/Content Security Policy|CSP/i.test(txt)) cspViolations.push(txt);
        consoleErrors.push(txt);
      }
    });
    cdp.on('Runtime.exceptionThrown', (p) => {
      pageErrors.push(p.exceptionDetails?.text || 'exception');
    });
    cdp.on('Network.responseReceived', (p) => {
      if (p.response.status >= 400 && !p.response.url.includes('/favicon.ico')) {
        failedRequests.push(`${p.response.status} ${p.response.url}`);
      }
    });

    const navAndWait = async (url, waitMs = 350) => {
      await cdp.send('Page.navigate', { url });
      await new Promise((r) => setTimeout(r, waitMs));
    };

    const setVp = async (w, h, mobile = false) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: w, height: h, deviceScaleFactor: 1, mobile,
      });
      await new Promise((r) => setTimeout(r, 120));
    };

    const shot = async (outPath, fullPage = false) => {
      const res = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: fullPage,
      });
      fs.writeFileSync(outPath, Buffer.from(res.data, 'base64'));
    };

    const viewports = [
      { w: 320, h: 640, mobile: true },
      { w: 375, h: 812, mobile: true },
      { w: 390, h: 844, mobile: true },
      { w: 430, h: 932, mobile: true },
      { w: 768, h: 1024, mobile: true },
      { w: 1024, h: 768, mobile: false },
      { w: 1440, h: 900, mobile: false },
      { w: 1920, h: 1080, mobile: false },
    ];

    const keyRoutes = onlyPrecheck
      ? ['/', '/rankings/', '/plans/', '/brands/huanqiuti/']
      : ['/', '/rankings/', '/plans/', '/brands/', '/brands/huanqiuti/', '/brands/dalaoyun/', '/compare/', '/tools/', '/articles/', '/faq/', '/methodology/', '/disclosure/', '/search/'];

    let overflowPairs = 0;
    for (const route of keyRoutes) {
      await navAndWait(srv.baseUrl + route, 280);
      for (const vp of viewports) {
        await setVp(vp.w, vp.h, vp.mobile);
        overflowPairs++;
        const info = await cdp.eval(`(() => {
          const sw = document.documentElement.scrollWidth;
          const cw = document.documentElement.clientWidth;
          const h1s = Array.from(document.querySelectorAll('h1'));
          const h1 = h1s[0];
          const rect = h1 ? h1.getBoundingClientRect() : null;
          const style = h1 ? getComputedStyle(h1) : null;
          return {
            overflow: Math.max(0, sw - cw),
            h1Count: h1s.length,
            h1Visible: Boolean(h1 && h1.textContent.trim().length > 0 && rect && rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'),
          };
        })()`);
        if (info.overflow > 0) overflowFailures.push(`${route} @ ${vp.w}x${vp.h}: overflow=${info.overflow}px`);
        if (info.h1Count !== 1 || !info.h1Visible) h1Failures.push(`${route} @ ${vp.w}x${vp.h}: h1Count=${info.h1Count}, visible=${info.h1Visible}`);
      }
    }

    // Key screenshots (desktop 1440x900 + mobile 390x844)
    const shotTargets = [
      { key: 'home', route: '/' },
      { key: 'rankings', route: '/rankings/' },
      { key: 'plans', route: '/plans/' },
      { key: 'huanqiuti', route: '/brands/huanqiuti/' },
      { key: 'brands-index', route: '/brands/' },
      { key: 'compare', route: '/compare/' },
      { key: 'articles', route: '/articles/' },
      { key: 'faq', route: '/faq/' },
      { key: 'search', route: '/search/' },
    ].filter((t) => !onlyPrecheck || ['home', 'rankings', 'plans', 'huanqiuti'].includes(t.key));

    for (const t of shotTargets) {
      await setVp(1440, 900, false);
      await navAndWait(srv.baseUrl + t.route, 300);
      await shot(path.join(SHOT_DIR, `${t.key}-desktop.png`), false);
      if (t.key === 'home') {
        await shot(path.join(SHOT_DIR, `home-desktop-full.png`), true);
        // Footer shot
        await cdp.eval(`window.scrollTo(0, document.body.scrollHeight)`);
        await new Promise((r) => setTimeout(r, 150));
        await shot(path.join(SHOT_DIR, `footer-desktop.png`), false);
      }
      await setVp(390, 844, true);
      await navAndWait(srv.baseUrl + t.route, 250);
      await shot(path.join(SHOT_DIR, `${t.key}-mobile.png`), false);
      if (t.key === 'home') {
        await shot(path.join(SHOT_DIR, `home-mobile-full.png`), true);
      }
    }

    // Interactive checks
    // 1. Mobile drawer
    await setVp(390, 844, true);
    await navAndWait(srv.baseUrl + '/', 250);
    const drawerOk = await cdp.eval(`(() => {
      document.getElementById('xuanDrawerOpen').click();
      const d = document.getElementById('xuanMobileDrawer');
      const isOpen = d.getAttribute('data-open') === 'true';
      const hasArt = Boolean(d.querySelector('a[href="/articles/"]'));
      const hasFaq = Boolean(d.querySelector('a[href="/faq/"]'));
      return { isOpen, hasArt, hasFaq };
    })()`);
    await shot(path.join(SHOT_DIR, 'mobile-drawer-open.png'), false);
    await cdp.eval(`document.getElementById('xuanDrawerClose').click()`);
    interactions.mobileDrawer = Boolean(drawerOk.isOpen && drawerOk.hasArt && drawerOk.hasFaq);

    // 2. Plan filter
    await setVp(1440, 900, false);
    await navAndWait(srv.baseUrl + '/plans/', 250);
    const planFilterOk = await cdp.eval(`(() => {
      const sel = document.getElementById('pfCycle');
      sel.value = 'onetime';
      sel.dispatchEvent(new Event('change'));
      const shown = document.querySelectorAll('#planTable tbody tr:not([style*="display: none"])').length;
      return shown > 0 && shown < 78;
    })()`);
    interactions.planFilter = Boolean(planFilterOk);

    // 3. Compare selector
    await navAndWait(srv.baseUrl + '/compare/', 250);
    const cmpOk = await cdp.eval(`(() => {
      const rows = document.querySelectorAll('#cmpBody tr').length;
      return rows >= 10;
    })()`);
    interactions.compareTool = Boolean(cmpOk);

    // 4. Cost calculator
    await navAndWait(srv.baseUrl + '/tools/', 250);
    const calcOk = await cdp.eval(`(() => {
      document.getElementById('calcCycle').value = 'annual_pool';
      document.getElementById('calcCycle').dispatchEvent(new Event('change'));
      return document.getElementById('calcOut').textContent.includes('不按月折算');
    })()`);
    interactions.costCalculator = Boolean(calcOk);

    // 5. Pagefind WASM under simulated CSP
    if (!onlyPrecheck) {
      await navAndWait(srv.baseUrl + '/search/', 600);
      const pfOk = await cdp.eval(`(async () => {
        const inp = document.querySelector('.pagefind-ui__search-input');
        if (!inp) return { ok: false, reason: 'missing input' };
        inp.value = '环球梯';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        for (let i = 0; i < 20; i++) {
          await new Promise(r => setTimeout(r, 200));
          const count = document.querySelectorAll('.pagefind-ui__result').length;
          if (count > 0) return { ok: true, results: count };
        }
        return { ok: false, reason: 'no results returned' };
      })()`);
      interactions.pagefindSearchUnderCsp = Boolean(pfOk.ok);
    }

    // 6. Top 10 historical sites screenshots (desktop + mobile)
    // ALWAYS clean historical-screenshots/ first so zero stale files from previous runs remain!
    const histShotsCaptured = [];
    if (!skipHist && !onlyPrecheck && fs.existsSync(path.join(OUT, 'visual-diff.json'))) {
      fs.rmSync(HIST_SHOT_DIR, { recursive: true, force: true });
      fs.mkdirSync(HIST_SHOT_DIR, { recursive: true });
      const vd = JSON.parse(fs.readFileSync(path.join(OUT, 'visual-diff.json'), 'utf8'));
      const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'planning', 'project-history-registry.json'), 'utf8'));
      const regMap = new Map(registry.entries.map((e) => [e.name, e]));
      const top10 = vd.top10MostSimilar || [];
      for (let i = 0; i < top10.length; i++) {
        const site = regMap.get(top10[i].name);
        if (!site || !site.hasDist) continue;
        const hSrv = await startStaticServer(path.join(site.readOnlyPath, 'dist'), false);
        try {
          const dName = `${String(i + 1).padStart(2, '0')}-${site.name}-desktop.png`;
          const mName = `${String(i + 1).padStart(2, '0')}-${site.name}-mobile.png`;
          await setVp(1440, 900, false);
          await navAndWait(hSrv.baseUrl + '/', 350);
          await shot(path.join(HIST_SHOT_DIR, dName), false);
          await setVp(390, 844, true);
          await navAndWait(hSrv.baseUrl + '/', 250);
          await shot(path.join(HIST_SHOT_DIR, mName), false);
          histShotsCaptured.push({
            rank: i + 1,
            name: site.name,
            compositePct: top10[i].compositePct,
            desktopFile: `historical-screenshots/${dName}`,
            mobileFile: `historical-screenshots/${mName}`,
          });
        } finally {
          hSrv.server.close();
        }
      }

      // Emit complete 45-site sorted ranking + screenshot mapping list linked to exact visual-diff generatedAt
      const topMap = new Map(histShotsCaptured.map((h) => [h.name, h]));
      const fullMapping = (vd.allComparisons || []).map((c, idx) => {
        const cap = topMap.get(c.name);
        return {
          rank: idx + 1,
          name: c.name,
          domain: c.domain,
          compositePct: c.compositePct,
          dimensionsPct: c.dimensionsPct,
          archSnapshot: c.archSnapshot,
          inTop10: Boolean(cap),
          desktopScreenshot: cap?.desktopFile ?? null,
          mobileScreenshot: cap?.mobileFile ?? null,
        };
      });
      fs.writeFileSync(path.join(OUT, 'historical-45-mapping.json'), JSON.stringify({
        schemaVersion: '1.0.0',
        visualDiffGeneratedAt: vd.generatedAt,
        totalAstroSites: fullMapping.length,
        top10ScreenshotsCount: histShotsCaptured.length * 2,
        entries: fullMapping,
      }, null, 2), 'utf8');
      const mapMd = `# 全部 45 个 Astro 历史站排序与截图映射清单

- **绑定 \`visual-diff.json\` 检测时间（\`generatedAt\`）**：\`${vd.generatedAt}\`
- **历史站总数**：${fullMapping.length}（另 5 个 VitePress 源码仓无 built \`dist/\`，列为 \`no_dist_source_only\`）
- **历史截图文件数**：${histShotsCaptured.length * 2} 个（严格对应 TOP 10，已清空旧版残留）

| 排名 | 历史站点 | 综合 | DOM | CSS 变量 | 色彩 | 类名 | 架构 | 桌面截图 | 移动截图 |
| ---: | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- | :--- |
${fullMapping.map((e) => `| ${e.rank} | \`${e.name}\` | ${e.compositePct}% | ${e.dimensionsPct.domBigrams}% | ${e.dimensionsPct.cssVariables}% | ${e.dimensionsPct.colorPalette}% | ${e.dimensionsPct.classPrefixes}% | ${e.dimensionsPct.architecture}% | ${e.desktopScreenshot ? `\`${e.desktopScreenshot}\`` : '未采集（TOP10外）'} | ${e.mobileScreenshot ? `\`${e.mobileScreenshot}\`` : '未采集（TOP10外）'} |`).join('\n')}
`;
      fs.writeFileSync(path.join(OUT, 'historical-45-mapping.md'), mapMd, 'utf8');
    }

    const interactionsOk = Object.values(interactions).every(Boolean);
    const pass =
      overflowFailures.length === 0 &&
      h1Failures.length === 0 &&
      consoleErrors.length === 0 &&
      pageErrors.length === 0 &&
      cspViolations.length === 0 &&
      failedRequests.length === 0 &&
      interactionsOk;

    const report = {
      schemaVersion: '1.0.0',
      tool: 'run-browser-qa.mjs',
      mode: onlyPrecheck ? 'precheck' : 'full',
      cspSimulated: true,
      generatedAt: new Date().toISOString(),
      status: pass ? 'PASS' : 'FAIL',
      routesTested: keyRoutes.length,
      viewportsTested: viewports.length,
      overflowPairsChecked: overflowPairs,
      overflowFailures,
      h1Failures,
      consoleErrors,
      pageErrors,
      cspViolations,
      failedRequests,
      interactions,
      historicalScreenshotsCaptured: histShotsCaptured,
    };
    fs.writeFileSync(path.join(OUT, 'browser-qa.json'), JSON.stringify(report, null, 2), 'utf8');
    console.log(`[run-browser-qa] ${report.status} (pairs=${overflowPairs}, overflowFail=${overflowFailures.length}, consoleErr=${consoleErrors.length}, cspErr=${cspViolations.length}, pageErr=${pageErrors.length}, failReq=${failedRequests.length}, interactions=${JSON.stringify(interactions)}, histShots=${histShotsCaptured.length})`);
    if (!pass) process.exit(1);
  } finally {
    if (cdp) await cdp.close();
    srv.server.close();
    try { chrome.kill(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('[run-browser-qa] fatal:', err);
  process.exit(1);
});
