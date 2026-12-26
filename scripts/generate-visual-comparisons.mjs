import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import os from 'node:os';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'qa-output');
const SHOT_DIR = path.join(OUT, 'screenshots');
const HIST_DIR = path.join(OUT, 'historical-screenshots');

const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => fs.existsSync(p));

function b64Img(p) {
  return `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`;
}

function buildBoardHtml(title, currentDesktop, currentMobile, items) {
  const rows = items.map((it) => `
    <div style="display:grid;grid-template-columns:1fr 1fr 220px;gap:14px;padding:14px;margin-bottom:14px;background:#fefdfb;border:1px solid #cfd9d2;border-radius:12px;align-items:start;">
      <div>
        <div style="font:700 13px sans-serif;color:#1b6f5b;margin-bottom:6px;">当前站：机场选2027（1440×900）</div>
        <img src="${currentDesktop}" style="width:100%;border:1px solid #cfd9d2;border-radius:6px;" />
      </div>
      <div>
        <div style="font:700 13px sans-serif;color:#9a3f63;margin-bottom:6px;">#${it.rank} 历史站：${it.name}（指纹 ${it.compositePct}%）</div>
        <img src="${it.desktop}" style="width:100%;border:1px solid #cfd9d2;border-radius:6px;" />
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <div>
          <div style="font:700 11px sans-serif;color:#1b6f5b;margin-bottom:4px;">本站移动</div>
          <img src="${currentMobile}" style="width:100%;border:1px solid #cfd9d2;border-radius:4px;" />
        </div>
        <div>
          <div style="font:700 11px sans-serif;color:#9a3f63;margin-bottom:4px;">历史移动</div>
          <img src="${it.mobile}" style="width:100%;border:1px solid #cfd9d2;border-radius:4px;" />
        </div>
      </div>
    </div>
  `).join('\n');

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:24px;background:#f4f7f5;font-family:sans-serif;color:#1e2421;}
    h1{margin:0 0 16px;font-size:22px;}
  </style></head><body><h1>${title}</h1>${rows}</body></html>`;
}

async function waitPort(port) {
  const s = Date.now();
  while (Date.now() - s < 10000) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('CDP timeout');
}

async function renderBoard(cdp, html, outFile) {
  const srv = http.createServer((_, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(html);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await new Promise((r) => setTimeout(r, 600));
    const h = await cdp.eval('document.documentElement.scrollHeight');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1500, height: Math.min(h + 40, 8000), deviceScaleFactor: 1, mobile: false });
    await new Promise((r) => setTimeout(r, 250));
    const res = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    fs.writeFileSync(outFile, Buffer.from(res.data, 'base64'));
  } finally {
    srv.close();
  }
}

class MiniCdp {
  constructor(url) { this.ws = new WebSocket(url); this.id = 0; this.p = new Map(); }
  async connect() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res, { once: true }); this.ws.addEventListener('error', rej, { once: true }); });
    this.ws.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data));
      if (m.id && this.p.has(m.id)) { const x = this.p.get(m.id); this.p.delete(m.id); m.error ? x.rej(new Error(m.error.message)) : x.res(m.result); }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.p.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  async eval(expression) { return (await this.send('Runtime.evaluate', { expression, returnByValue: true })).result?.value; }
  close() { try { this.ws.close(); } catch {} }
}

async function main() {
  const vd = JSON.parse(fs.readFileSync(path.join(OUT, 'visual-diff.json'), 'utf8'));
  const curD = b64Img(path.join(SHOT_DIR, 'home-desktop.png'));
  const curM = b64Img(path.join(SHOT_DIR, 'home-mobile.png'));
  const items = [];
  for (let i = 0; i < (vd.top10MostSimilar || []).length; i++) {
    const s = vd.top10MostSimilar[i];
    const dp = path.join(HIST_DIR, `${String(i + 1).padStart(2, '0')}-${s.name}-desktop.png`);
    const mp = path.join(HIST_DIR, `${String(i + 1).padStart(2, '0')}-${s.name}-mobile.png`);
    if (fs.existsSync(dp) && fs.existsSync(mp)) {
      items.push({ rank: i + 1, name: s.name, compositePct: s.compositePct, desktop: b64Img(dp), mobile: b64Img(mp) });
    }
  }
  if (!items.length) {
    console.error('[generate-visual-comparisons] No historical screenshots found.');
    process.exit(1);
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xuan27-cmp-'));
  const port = 9450 + Math.floor(Math.random() * 200);
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`, 'about:blank'], { stdio: 'ignore' });
  try {
    await waitPort(port);
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const cdp = new MiniCdp((list.find((t) => t.type === 'page') || list[0]).webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    await renderBoard(cdp, buildBoardHtml('机场选2027 vs 最相似历史站 TOP 1–5 并排对照', curD, curM, items.slice(0, 5)), path.join(OUT, 'top1-5-side-by-side.png'));
    if (items.length > 5) {
      await renderBoard(cdp, buildBoardHtml('机场选2027 vs 最相似历史站 TOP 6–10 并排对照', curD, curM, items.slice(5, 10)), path.join(OUT, 'top6-10-side-by-side.png'));
    }
    cdp.close();
    console.log(`[generate-visual-comparisons] Generated boards for ${items.length} sites.`);
  } finally {
    try { chrome.kill(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
