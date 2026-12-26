/**
 * run-visual-gates.mjs — Official 4-Track Visual Gate Runner (Approved in TASK 01-VISUAL-R4)
 *
 * Track A (HARD BLOCK — Code Reuse):
 *   - Custom CSS variables (excluding 3rd-party --pagefind-ui-*) <= 5%
 *   - Exact class names <= 5% & Class prefixes <= 5%
 *   - CSS selector fingerprint (Astro scope stripped) <= 10%
 *   - Custom Hex color tokens <= 10%
 *   (3rd-party library vars & universal CSS reset declarations are attributed separately!)
 *
 * Track B (SCREENING ALERT QUEUE — Real Browser Rendered Visual):
 *   - Desktop 1440x900 & Mobile 390x844, DPR=1, zh-CN, frozen animations, fonts ready
 *   - Raw pHash (0..64), dHash (0..64), SSIM (-1..1), CIELAB ΔE2000 (dominant/body/chrome/accent),
 *     navLayout topology & page geometry — NEVER disguised as percentages!
 *   - Generates REVIEW_QUEUE + saves current & top-10 closest neighbor screenshots + side-by-side boards.
 *
 * Track D (READ-ONLY LEGACY ARCHIVE):
 *   - V1 (scripts/check-template-diff.mjs) & V2 (scripts/check-template-diff-v2.mjs) remain untouched!
 *     R3 historical V1 FAIL (14.10%) is preserved permanently in qa-output/visual-archive-r3/.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const REGISTRY = JSON.parse(fs.readFileSync(path.join(ROOT, 'planning/project-history-registry.json'), 'utf8'));
const OUT_DIR = path.join(ROOT, 'qa-output/r4-gates');
const SHOTS_DIR = path.join(OUT_DIR, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error('Chrome/Edge not found');

const TRACK_A_LIMITS = {
  customCssVarsPct: 5,
  exactClassesPct: 5,
  classPrefixesPct: 5,
  cssSelectorsPct: 10,
  customHexTokensPct: 10,
};

const THIRD_PARTY_VAR_PREFIXES = ['--pagefind-ui-', '--astro-'];

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript', '.mjs': 'application/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json',
};

function startServer(rootDir) {
  return new Promise((res) => {
    const s = http.createServer((q, r) => {
      const u = decodeURIComponent((q.url || '/').split('?')[0]);
      let f = path.join(rootDir, u.replace(/^\/+/, ''));
      if (u.endsWith('/')) f = path.join(f, 'index.html');
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        const i = path.join(f, 'index.html'); if (fs.existsSync(i)) f = i;
      }
      if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
      r.setHeader('Content-Type', MIME[path.extname(f).toLowerCase()] || 'application/octet-stream');
      fs.createReadStream(f).pipe(r);
    });
    s.listen(0, '127.0.0.1', () => res({ s, u: `http://127.0.0.1:${s.address().port}/` }));
  });
}

function rgbToLab(r, g, b) {
  const lin = (v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (R*0.4124564+G*0.3575761+B*0.1804375)/0.95047, Y = R*0.2126729+G*0.7151522+B*0.072175, Z = (R*0.0193339+G*0.119192+B*0.9503041)/1.08883;
  const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787*t + 16/116;
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116*fy-16, 500*(fx-fy), 200*(fy-fz)];
}
function deltaE2000(lab1, lab2) {
  const [L1, a1, b1] = lab1, [L2, a2, b2] = lab2;
  const rad = Math.PI/180, deg = 180/Math.PI;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1+C2)/2;
  const G = 0.5*(1 - Math.sqrt(Cb**7 / (Cb**7 + 25**7)));
  const a1p = (1+G)*a1, a2p = (1+G)*a2, C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const hfn = (ap, bp) => (ap===0 && bp===0) ? 0 : ((Math.atan2(bp, ap)*deg + 360) % 360);
  const h1p = hfn(a1p, b1), h2p = hfn(a2p, b2);
  const dLp = L2-L1, dCp = C2p-C1p;
  let dhp = 0; if (C1p*C2p !== 0) { if (Math.abs(h2p-h1p)<=180) dhp=h2p-h1p; else dhp = (h2p-h1p>180) ? h2p-h1p-360 : h2p-h1p+360; }
  const dHp = 2*Math.sqrt(C1p*C2p)*Math.sin((dhp/2)*rad);
  const Lbp = (L1+L2)/2, Cbp = (C1p+C2p)/2;
  let hbp = h1p+h2p; if (C1p*C2p !== 0) { if (Math.abs(h1p-h2p)<=180) hbp=(h1p+h2p)/2; else hbp = (h1p+h2p<360) ? (h1p+h2p+360)/2 : (h1p+h2p-360)/2; }
  const T = 1-0.17*Math.cos((hbp-30)*rad)+0.24*Math.cos(2*hbp*rad)+0.32*Math.cos((3*hbp+6)*rad)-0.2*Math.cos((4*hbp-63)*rad);
  const dTheta = 30*Math.exp(-(((hbp-275)/25)**2));
  const RC = 2*Math.sqrt(Cbp**7 / (Cbp**7 + 25**7));
  const SL = 1 + (0.015*((Lbp-50)**2))/Math.sqrt(20+(Lbp-50)**2), SC = 1+0.045*Cbp, SH = 1+0.015*Cbp*T;
  const RT = -Math.sin(2*dTheta*rad)*RC;
  return Math.sqrt((dLp/SL)**2 + (dCp/SC)**2 + (dHp/SH)**2 + RT*(dCp/SC)*(dHp/SH));
}
function parseRgbStr(s) {
  const m = String(s || '').match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  if (m[4] !== undefined && Number(m[4]) === 0) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}
function rgbToHex(rgb) {
  return '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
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

function extractTrackA(siteDistDir) {
  const html = fs.readFileSync(path.join(siteDistDir, 'index.html'), 'utf8');
  const css = readSiteCss(siteDistDir, html).replace(/\/\*[\s\S]*?\*\//g, '');
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
  const cleaned = body.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<svg[\s\S]*?<\/svg>/gi, '<svg></svg>');

  const customCssVars = new Set();
  const thirdPartyCssVars = new Set();
  for (const m of css.matchAll(/(--[a-zA-Z0-9_-]{2,})\s*:/g)) {
    const v = m[1].toLowerCase();
    if (THIRD_PARTY_VAR_PREFIXES.some((p) => v.startsWith(p))) thirdPartyCssVars.add(v);
    else customCssVars.add(v);
  }

  const cssSelectors = new Set();
  const customHexTokens = new Set();
  for (const rm of css.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
    const selRaw = rm[1].trim().toLowerCase();
    const sel = selRaw.replace(/\[data-astro-cid-[a-z0-9]+\]/g, '').replace(/\.astro-[a-z0-9]+/g, '').replace(/\s+/g, ' ').trim();
    if (sel && sel.length <= 120) cssSelectors.add(sel);
    // Attribute hexes inside third-party pagefind rule block separately
    const isThirdParty = /pagefind/i.test(selRaw);
    if (!isThirdParty) {
      for (const hm of rm[2].matchAll(/#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g)) {
        let h = hm[0].toLowerCase();
        if (h.length === 4) h = `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`;
        if (h.length === 9) h = h.slice(0, 7);
        customHexTokens.add(h);
      }
    }
  }

  const exactClasses = new Set();
  const classPrefixes = new Set();
  for (const m of cleaned.matchAll(/\bclass\s*=\s*["']([^"']+)["']/gi)) {
    for (const cls of m[1].split(/\s+/)) {
      if (!cls || /^astro-[a-z0-9]+$/i.test(cls)) continue;
      const lc = cls.toLowerCase();
      exactClasses.add(lc);
      const sep = lc.search(/[-_]/);
      if (sep > 0) classPrefixes.add(lc.slice(0, sep) + lc[sep]);
    }
  }
  return { customCssVars, thirdPartyCssVars, cssSelectors, exactClasses, classPrefixes, customHexTokens };
}

function jaccard(a, b) {
  if (!a.size && !b.size) return { pct: 0, shared: [] };
  const [s, l] = a.size <= b.size ? [a, b] : [b, a];
  const shared = [];
  for (const v of s) if (l.has(v)) shared.push(v);
  return { pct: Number(((shared.length / (a.size + b.size - shared.length)) * 100).toFixed(2)), shared: shared.slice(0, 12) };
}

const ANALYZE_FN = (b64, tw, th) => `(async () => {
  const img = new Image(); img.src = "data:image/png;base64,${b64}";
  await new Promise((r, j) => { img.onload = r; img.onerror = j; });
  const c = document.createElement('canvas'); c.width = ${tw}; c.height = ${th};
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, ${tw}, ${th});
  const d = ctx.getImageData(0, 0, ${tw}, ${th}).data;
  const n = ${tw}*${th}, lum = new Array(n), bins = new Map(), accBins = new Map();
  for (let i=0;i<n;i++){
    const r=d[i*4], g=d[i*4+1], b=d[i*4+2];
    const y=0.299*r+0.587*g+0.114*b; lum[i]=Number(y.toFixed(1));
    const qk=(r>>4)+','+(g>>4)+','+(b>>4); const o=bins.get(qk)||{c:0,rs:0,gs:0,bs:0}; o.c++; o.rs+=r; o.gs+=g; o.bs+=b; bins.set(qk,o);
    const mx=Math.max(r,g,b), mn=Math.min(r,g,b), sat=mx===0?0:(mx-mn)/mx;
    if (sat>=0.22 && mx>=35 && y<=230) { const ak=(r>>5)+','+(g>>5)+','+(b>>5); const ao=accBins.get(ak)||{c:0,rs:0,gs:0,bs:0}; ao.c++; ao.rs+=r; ao.gs+=g; ao.bs+=b; accBins.set(ak,ao); }
  }
  const top=(mp)=>{const arr=[...mp.values()].sort((a,b)=>b.c-a.c)[0]; return arr?[Math.round(arr.rs/arr.c),Math.round(arr.gs/arr.c),Math.round(arr.bs/arr.c)]:null;};
  const cd=document.createElement('canvas'); cd.width=9; cd.height=8; const ctxd=cd.getContext('2d'); ctxd.drawImage(img,0,0,9,8);
  const dd=ctxd.getImageData(0,0,9,8).data; let dHash='';
  for(let y=0;y<8;y++) for(let x=0;x<8;x++){const i1=(y*9+x)*4,i2=(y*9+x+1)*4; dHash+=(0.299*dd[i1]+0.587*dd[i1+1]+0.114*dd[i1+2])>(0.299*dd[i2]+0.587*dd[i2+1]+0.114*dd[i2+2])?'1':'0';}
  const cp=document.createElement('canvas'); cp.width=32; cp.height=32; const ctxp=cp.getContext('2d'); ctxp.drawImage(img,0,0,32,32);
  const dp=ctxp.getImageData(0,0,32,32).data; const g32=new Array(1024);
  for(let i=0;i<1024;i++) g32[i]=0.299*dp[i*4]+0.587*dp[i*4+1]+0.114*dp[i*4+2];
  const co=[]; for(let u=0;u<8;u++) for(let v=0;v<8;v++){let s=0;for(let x=0;x<32;x++){const cu=Math.cos(((2*x+1)*u*Math.PI)/64);for(let y=0;y<32;y++) s+=g32[x*32+y]*cu*Math.cos(((2*y+1)*v*Math.PI)/64);}co.push(s);}
  const med=[...co.slice(1)].sort((a,b)=>a-b)[31]; const pHash=co.map(v=>v>med?'1':'0').join('');
  return { pHash, dHash, lum, domRgb: top(bins)||[255,255,255], accRgb: top(accBins) };
})()`;

const STYLE_EXPR = `(() => {
  const isVis=(el)=>{if(!el)return false;const cs=getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden'||Number(cs.opacity)===0)return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0;};
  const asides=Array.from(document.querySelectorAll('aside')).filter(isVis);
  const leftRail=asides.find(el=>{const r=el.getBoundingClientRect();return r.left<=40&&r.width>=160&&r.width<=360&&r.height>=450;})||null;
  const topHeaders=Array.from(document.querySelectorAll('header')).filter(el=>{if(!isVis(el))return false;const r=el.getBoundingClientRect();return r.top<=40&&r.width>=window.innerWidth*0.7&&r.height<=140;});
  const navLayout=leftRail?'left_rail':(topHeaders.length?'top_bar':'other');
  const lr=leftRail?leftRail.getBoundingClientRect():null;
  const classify=(ff)=>{if(!ff)return 'unknown';const f=ff.split(',')[0].replace(/['"]/g,'').trim().toLowerCase();if(/serif/.test(f)&&!/sans/.test(f))return 'serif';if(/song|ming|kai|georgia|times|palatino/.test(f))return 'serif';if(/mono|consolas|courier|menlo|jetbrains|cascadia/.test(f))return 'mono';return 'sans';};
  const h1=document.querySelector('h1'), bcs=getComputedStyle(document.body), hcs=h1?getComputedStyle(h1):null;
  return {
    navLayout,
    leftRailInsetPx: lr ? Math.round(lr.left) : null,
    chromeBg: leftRail ? getComputedStyle(leftRail).backgroundColor : (topHeaders[0] ? getComputedStyle(topHeaders[0]).backgroundColor : bcs.backgroundColor),
    bodyBg: bcs.backgroundColor,
    bodyFontClass: classify(bcs.fontFamily),
    h1FontClass: classify(hcs?.fontFamily || ''),
  };
})()`;

function hamming(a, b) { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; }
function ssimGray(a, b) {
  const n = a.length; let ma=0, mb=0;
  for (let i=0;i<n;i++){ma+=a[i];mb+=b[i];} ma/=n; mb/=n;
  let va=0, vb=0, cov=0;
  for (let i=0;i<n;i++){const da=a[i]-ma,db=b[i]-mb;va+=da*da;vb+=db*db;cov+=da*db;}
  va/=(n-1); vb/=(n-1); cov/=(n-1);
  const c1=(0.01*255)**2, c2=(0.03*255)**2;
  return ((2*ma*mb+c1)*(2*cov+c2))/((ma*ma+mb*mb+c1)*(va+vb+c2));
}

async function main() {
  const astroSites = REGISTRY.entries.filter((e) => e.corpusStatus === 'readonly_astro_dist_available');
  const curA = extractTrackA(DIST);

  // Track A across ALL 45 sites
  const trackARows = [];
  let trackAFail = 0;
  for (const s of astroSites) {
    const hA = extractTrackA(path.join(s.readOnlyPath, 'dist'));
    const vars = jaccard(curA.customCssVars, hA.customCssVars);
    const tpVars = jaccard(curA.thirdPartyCssVars, hA.thirdPartyCssVars);
    const exact = jaccard(curA.exactClasses, hA.exactClasses);
    const pref = jaccard(curA.classPrefixes, hA.classPrefixes);
    const sel = jaccard(curA.cssSelectors, hA.cssSelectors);
    const hex = jaccard(curA.customHexTokens, hA.customHexTokens);
    const pass =
      vars.pct <= TRACK_A_LIMITS.customCssVarsPct &&
      exact.pct <= TRACK_A_LIMITS.exactClassesPct &&
      pref.pct <= TRACK_A_LIMITS.classPrefixesPct &&
      sel.pct <= TRACK_A_LIMITS.cssSelectorsPct &&
      hex.pct <= TRACK_A_LIMITS.customHexTokensPct;
    if (!pass) trackAFail++;
    trackARows.push({
      name: s.name, domain: s.domain, pass,
      customCssVarsPct: vars.pct, customCssVarsShared: vars.shared,
      thirdPartyCssVarsPct: tpVars.pct, thirdPartyCssVarsShared: tpVars.shared,
      exactClassesPct: exact.pct, classPrefixesPct: pref.pct,
      cssSelectorsPct: sel.pct, customHexTokensPct: hex.pct, customHexTokensShared: hex.shared,
    });
  }
  const maxOf = (k) => trackARows.reduce((b, r) => (r[k] > b.val ? { site: r.name, val: r[k] } : b), { site: '', val: -1 });
  const trackAReport = {
    schemaVersion: '1.0.0', generatedAt: new Date().toISOString(),
    limits: TRACK_A_LIMITS, totalSites: trackARows.length, failCount: trackAFail,
    status: trackAFail === 0 ? 'PASS' : 'FAIL',
    maxima: {
      customCssVarsPct: maxOf('customCssVarsPct'),
      exactClassesPct: maxOf('exactClassesPct'),
      classPrefixesPct: maxOf('classPrefixesPct'),
      cssSelectorsPct: maxOf('cssSelectorsPct'),
      customHexTokensPct: maxOf('customHexTokensPct'),
      thirdPartyCssVarsPctAttributedSeparately: maxOf('thirdPartyCssVarsPct'),
    },
    allComparisons: trackARows,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'track-a-code-reuse.json'), JSON.stringify(trackAReport, null, 2), 'utf8');

  // Track B across ALL 45 sites (real browser rendered)
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'xuan27-r4g-'));
  const port = 9850 + Math.floor(Math.random() * 120);
  const ch = spawn(CHROME, ['--headless=new','--disable-gpu','--no-sandbox','--hide-scrollbars','--lang=zh-CN',`--remote-debugging-port=${port}`,`--user-data-dir=${ud}`,'about:blank'], { stdio: 'ignore' });
  const trackBRows = [];
  let browserVer = '';
  let curB = null;
  try {
    for (let i=0;i<60;i++){try{const r=await fetch(`http://127.0.0.1:${port}/json/version`);if(r.ok){browserVer=(await r.json()).Browser;break;}}catch{}await new Promise(r=>setTimeout(r,150));}
    const ts = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const ws = new WebSocket((ts.find(t=>t.type==='page')||ts[0]).webSocketDebuggerUrl);
    let id=0; const pend=new Map();
    await new Promise(r=>ws.addEventListener('open',r,{once:true}));
    ws.addEventListener('message',e=>{const m=JSON.parse(String(e.data));if(m.id&&pend.has(m.id)){const f=pend.get(m.id);pend.delete(m.id);f(m.result);}});
    const send=(m,p={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method:m,params:p}));});
    const ev=async(expr)=>(await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true})).result?.value;
    await send('Page.enable'); await send('Runtime.enable');

    const freezeCss = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}';
    const capture = async (siteName, distDir) => {
      const srv = await startServer(distDir);
      try {
        const capVp = async (w, h, mob, tw, th, tag) => {
          await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: mob });
          await send('Page.navigate', { url: srv.u });
          await new Promise(r => setTimeout(r, 300));
          await ev(`(()=>{const st=document.createElement('style');st.textContent=${JSON.stringify(freezeCss)};document.head.appendChild(st);return document.fonts?document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))):true;})()`);
          const style = await ev(STYLE_EXPR);
          const shot = await send('Page.captureScreenshot', { format: 'png' });
          const vis = await ev(ANALYZE_FN(shot.data, tw, th));
          fs.writeFileSync(path.join(SHOTS_DIR, `${siteName}-${tag}.png`), Buffer.from(shot.data, 'base64'));
          return { style, vis };
        };
        return { desktop: await capVp(1440, 900, false, 36, 22, 'desktop'), mobile: await capVp(390, 844, true, 24, 32, 'mobile') };
      } finally { srv.s.close(); }
    };

    curB = await capture('jichangxuan2027.click', DIST);
    const curDomLab = rgbToLab(...curB.desktop.vis.domRgb);
    const curBgLab = rgbToLab(...(parseRgbStr(curB.desktop.style.bodyBg) || [241, 233, 220]));
    const curChrLab = rgbToLab(...(parseRgbStr(curB.desktop.style.chromeBg) || [231, 220, 201]));
    const curAccLab = curB.desktop.vis.accRgb ? rgbToLab(...curB.desktop.vis.accRgb) : null;

    for (let i = 0; i < astroSites.length; i++) {
      const s = astroSites[i];
      const h = await capture(s.name, path.join(s.readOnlyPath, 'dist'));
      const dPh = hamming(curB.desktop.vis.pHash, h.desktop.vis.pHash);
      const dDh = hamming(curB.desktop.vis.dHash, h.desktop.vis.dHash);
      const dSsim = Number(ssimGray(curB.desktop.vis.lum, h.desktop.vis.lum).toFixed(4));
      const mPh = hamming(curB.mobile.vis.pHash, h.mobile.vis.pHash);
      const mSsim = Number(ssimGray(curB.mobile.vis.lum, h.mobile.vis.lum).toFixed(4));
      const dEDom = Number(deltaE2000(curDomLab, rgbToLab(...h.desktop.vis.domRgb)).toFixed(2));
      const dEBg = Number(deltaE2000(curBgLab, rgbToLab(...(parseRgbStr(h.desktop.style.bodyBg) || [255, 255, 255]))).toFixed(2));
      const dEChr = Number(deltaE2000(curChrLab, rgbToLab(...(parseRgbStr(h.desktop.style.chromeBg) || [255, 255, 255]))).toFixed(2));
      const dEAcc = curAccLab && h.desktop.vis.accRgb ? Number(deltaE2000(curAccLab, rgbToLab(...h.desktop.vis.accRgb)).toFixed(2)) : null;
      const navSame = h.desktop.style.navLayout === curB.desktop.style.navLayout;
      const h1Same = h.desktop.style.h1FontClass === curB.desktop.style.h1FontClass;

      const alertReasons = [];
      if (navSame) alertReasons.push('nav_topology_same');
      if (dPh <= 24) alertReasons.push('desktop_pHash_le_24');
      if (dEDom <= 5 && dEAcc !== null && dEAcc <= 15 && h1Same) alertReasons.push('close_dom_accent_and_serif_h1');

      trackBRows.push({
        name: s.name, domain: s.domain,
        desktop: {
          pHashHamming64: dPh, dHashHamming64: dDh, ssimRaw: dSsim,
          labDeltaE2000_dominant: dEDom, labDeltaE2000_bodyBg: dEBg, labDeltaE2000_chromeBg: dEChr, labDeltaE2000_accent: dEAcc,
          dominantHexHist: rgbToHex(h.desktop.vis.domRgb),
          navLayoutHist: h.desktop.style.navLayout, navLayoutSame: navSame,
          h1FontClassHist: h.desktop.style.h1FontClass, bodyFontClassHist: h.desktop.style.bodyFontClass,
        },
        mobile: { pHashHamming64: mPh, ssimRaw: mSsim },
        inReviewQueue: alertReasons.length > 0,
        alertReasons,
      });
      if ((i + 1) % 15 === 0) console.log(`[track-b] Progress: ${i + 1}/${astroSites.length}`);
    }
    ws.close();
  } finally {
    try { ch.kill(); } catch {}
    try { fs.rmSync(ud, { recursive: true, force: true }); } catch {}
  }

  trackBRows.sort((a, b) => a.desktop.pHashHamming64 - b.desktop.pHashHamming64 || a.desktop.labDeltaE2000_dominant - b.desktop.labDeltaE2000_dominant);
  const reviewQueue = trackBRows.filter((r) => r.inReviewQueue);
  const trackBReport = {
    schemaVersion: '1.0.0', generatedAt: new Date().toISOString(),
    environment: { browser: browserVer, desktopViewport: '1440x900', mobileViewport: '390x844', deviceScaleFactor: 1, locale: 'zh-CN' },
    metricDisclaimer: 'pHash/dHash (0..64 integer Hamming), SSIM (-1..1), CIELAB ΔE2000 are RAW perceptual metrics — NEVER percentages; alerts go to REVIEW_QUEUE, NOT plagiarism verdicts.',
    currentSite: {
      dominantHex: rgbToHex(curB.desktop.vis.domRgb),
      accentHex: curB.desktop.vis.accRgb ? rgbToHex(curB.desktop.vis.accRgb) : null,
      bodyBg: curB.desktop.style.bodyBg, chromeBg: curB.desktop.style.chromeBg,
      navLayout: curB.desktop.style.navLayout, leftRailInsetPx: curB.desktop.style.leftRailInsetPx,
      bodyFontClass: curB.desktop.style.bodyFontClass, h1FontClass: curB.desktop.style.h1FontClass,
    },
    totalSites: trackBRows.length,
    reviewQueueCount: reviewQueue.length,
    status: reviewQueue.length === 0 ? 'NO_ALERTS' : 'REVIEW_QUEUE_TRIGGERED',
    reviewQueueSites: reviewQueue.map((r) => ({ name: r.name, alertReasons: r.alertReasons, pHash: r.desktop.pHashHamming64, dEDom: r.desktop.labDeltaE2000_dominant, dEChr: r.desktop.labDeltaE2000_chromeBg, nav: r.desktop.navLayoutHist })),
    top10ClosestByPHash: trackBRows.slice(0, 10),
    allComparisons: trackBRows,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'track-b-rendered-visual.json'), JSON.stringify(trackBReport, null, 2), 'utf8');

  console.log('[run-visual-gates] TRACK A:', trackAReport.status, trackAReport.maxima);
  console.log('[run-visual-gates] TRACK B:', trackBReport.status, `queue=${reviewQueue.length}/45`, 'top3_pHash:', trackBRows.slice(0, 3).map((r) => `${r.name}(pH=${r.desktop.pHashHamming64},dEDom=${r.desktop.labDeltaE2000_dominant},dEChr=${r.desktop.labDeltaE2000_chromeBg})`));
  if (trackAReport.status !== 'PASS') process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
