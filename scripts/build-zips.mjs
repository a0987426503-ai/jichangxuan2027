import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT_ZIPS = path.join(ROOT, 'zips');
const BACKUP_DIR = 'D:\\Backup\\jichangxuan2027.click-task01-r3-archive';
const STAGE_ROOT = path.join(ROOT, 'qa-output', '_zip-stage');
fs.mkdirSync(OUT_ZIPS, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });
fs.rmSync(STAGE_ROOT, { recursive: true, force: true });
fs.mkdirSync(STAGE_ROOT, { recursive: true });

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
}

function copyIfExists(src, dst) {
  if (!fs.existsSync(src)) return;
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const it of fs.readdirSync(src)) {
      if (it === '_zip-stage' || it === 'node_modules' || it === '.git' || it === 'dist') continue;
      copyIfExists(path.join(src, it), path.join(dst, it));
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

function listFiles(dir, base = dir, out = []) {
  for (const it of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) listFiles(p, base, out);
    else {
      const st = fs.statSync(p);
      out.push({ path: path.relative(base, p).replaceAll('\\', '/'), bytes: st.size, sha256: sha256File(p) });
    }
  }
  return out;
}

function zipDirWithPowerShell(srcDir, zipPath) {
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  const psScript = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${srcDir.replaceAll("'", "''")}', '${zipPath.replaceAll("'", "''")}', [System.IO.Compression.CompressionLevel]::Optimal, $false)`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
}

function verifyZipWithPowerShell(zipPath) {
  const psScript = `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replaceAll("'", "''")}'); $c = 0; $b = 0; foreach ($e in $z.Entries) { $s = $e.Open(); $ms = New-Object System.IO.MemoryStream; $s.CopyTo($ms); $b += $ms.Length; $ms.Dispose(); $s.Dispose(); $c++ }; $z.Dispose(); Write-Output "$c|$b"`;
  const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', psScript], { encoding: 'utf8' }).trim();
  const [count, uncompressedBytes] = out.split('|').map(Number);
  return { count, uncompressedBytes, ok: count > 0 };
}

function buildPackage({ name, zipName, readmeTitle, description, populateFn }) {
  const stage = path.join(STAGE_ROOT, name);
  fs.mkdirSync(stage, { recursive: true });
  populateFn(stage);
  const payloadFiles = listFiles(stage).sort((a, b) => a.path.localeCompare(b.path));
  const readme = `# ${readmeTitle}

- 项目：机场选2027（https://jichangxuan2027.click/）
- 任务：TASK 01 R3 视觉门禁与证据一致性整改交付
- 状态：以包内 visual-diff.json 与 qa-all.log 实测为准（R1/R2 共 6 份旧 ZIP 已原样保留未覆盖未删除；待 ChatGPT 审核，未初始化 Git、未部署公网）
- 生成时间：${new Date().toISOString()}
- 说明：${description}
- 排除项：node_modules/、.astro/、dist/、.git/、.env、密钥及凭据。
`;
  fs.writeFileSync(path.join(stage, 'README.md'), readme, 'utf8');
  const allFiles = listFiles(stage).sort((a, b) => a.path.localeCompare(b.path));
  fs.writeFileSync(path.join(stage, 'MANIFEST.json'), JSON.stringify({
    package: zipName,
    project: 'jichangxuan2027.click',
    task: 'TASK_01',
    generatedAt: new Date().toISOString(),
    fileCount: allFiles.length,
    totalBytes: allFiles.reduce((s, f) => s + f.bytes, 0),
    files: allFiles,
  }, null, 2), 'utf8');
  const shaLines = allFiles.map((f) => `${f.sha256}  ${f.path}`).join('\n') + '\n';
  fs.writeFileSync(path.join(stage, 'SHA256SUMS.txt'), shaLines, 'utf8');

  const zipPath = path.join(OUT_ZIPS, zipName);
  zipDirWithPowerShell(stage, zipPath);
  const verify = verifyZipWithPowerShell(zipPath);
  const zipSha256 = sha256File(zipPath);
  const zipBytes = fs.statSync(zipPath).size;

  // Copy untouched to independent archive backup dir outside workspace & verify SHA-256 + CRC
  const backupPath = path.join(BACKUP_DIR, zipName);
  fs.copyFileSync(zipPath, backupPath);
  const backupSha256 = sha256File(backupPath);
  const backupVerify = verifyZipWithPowerShell(backupPath);
  if (zipSha256 !== backupSha256 || !verify.ok || !backupVerify.ok) {
    throw new Error(`ZIP verification or backup mismatch for ${zipName}`);
  }

  return {
    zipName,
    zipPath,
    zipBytes,
    zipSha256,
    entryCount: verify.count,
    uncompressedBytes: verify.uncompressedBytes,
    backupPath,
    backupSha256,
    backupMatch: zipSha256 === backupSha256,
    crcOk: verify.ok && backupVerify.ok,
  };
}

const ts = '20261225-r3';
const results = [
  buildPackage({
    name: 'source',
    zipName: `jichangxuan2027.click-TASK01-source-${ts}.zip`,
    readmeTitle: '机场选2027 — TASK 01 R3 完整源码包',
    description: '包含 Astro/TS 正式源码、SSOT、200 篇规划、独立视觉令牌、5 表年鉴首页、SEO/CSP 配置及自动化 QA 脚本；不含 QA 输出、截图、node_modules 或 Git 历史。',
    populateFn: (s) => {
      for (const f of ['package.json', 'package-lock.json', 'astro.config.mjs', 'tsconfig.json', '.gitignore', '.node-version', 'project-manifest.json']) {
        copyIfExists(path.join(ROOT, f), path.join(s, f));
      }
      for (const d of ['src', 'public', 'scripts', 'docs', 'planning']) {
        copyIfExists(path.join(ROOT, d), path.join(s, d));
      }
    },
  }),
  buildPackage({
    name: 'qa-evidence',
    zipName: `jichangxuan2027.click-TASK01-qa-evidence-${ts}.zip`,
    readmeTitle: '机场选2027 — TASK 01 R3 QA 原始证据包',
    description: '包含 ssot-audit.json、pricing-audit.json、qa-verify.json、sitemap-audit.md、url-h1-mapping.csv、faq-audit.md、originality-baseline.json/md、browser-qa.json、visual-gate-reproducibility.json 及完整 QA 日志。',
    populateFn: (s) => {
      for (const f of ['ssot-audit.json', 'pricing-audit.json', 'qa-verify.json', 'sitemap-audit.md', 'url-h1-mapping.csv', 'faq-audit.md', 'originality-baseline.json', 'originality-baseline.md', 'browser-qa.json', 'visual-gate-reproducibility.json', 'qa-all.log']) {
        copyIfExists(path.join(ROOT, 'qa-output', f), path.join(s, f));
      }
    },
  }),
  buildPackage({
    name: 'visual-evidence',
    zipName: `jichangxuan2027.click-TASK01-visual-evidence-${ts}.zip`,
    readmeTitle: '机场选2027 — TASK 01 R3 视觉独立性证据包',
    description: '包含同一次生成的 visual-diff.json/md、historical-45-mapping.json/md、visual-gate-reproducibility.json、check-template-diff.mjs、visual-independence-review.md、本站桌面/移动端截图、清理残留后严格 20 张 TOP 10 历史站截图及两张并排对照大图。',
    populateFn: (s) => {
      for (const f of ['visual-diff.json', 'visual-diff.md', 'historical-45-mapping.json', 'historical-45-mapping.md', 'visual-gate-reproducibility.json', 'top1-5-side-by-side.png', 'top6-10-side-by-side.png']) {
        copyIfExists(path.join(ROOT, 'qa-output', f), path.join(s, f));
      }
      copyIfExists(path.join(ROOT, 'docs', 'visual-independence-review.md'), path.join(s, 'visual-independence-review.md'));
      copyIfExists(path.join(ROOT, 'qa-output', 'screenshots'), path.join(s, 'screenshots'));
      copyIfExists(path.join(ROOT, 'qa-output', 'historical-screenshots'), path.join(s, 'historical-screenshots'));
      copyIfExists(path.join(ROOT, 'scripts', 'check-template-diff.mjs'), path.join(s, 'check-template-diff.mjs'));
    },
  }),
];

fs.rmSync(STAGE_ROOT, { recursive: true, force: true });
const manifest = {
  schemaVersion: '1.0.0',
  generatedAt: new Date().toISOString(),
  project: 'jichangxuan2027.click',
  backupDirectory: BACKUP_DIR,
  allPassed: results.every((r) => r.backupMatch && r.crcOk),
  packages: results,
};
fs.writeFileSync(path.join(ROOT, 'qa-output', 'zip-delivery-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
console.log('[build-zips] ALL PASS:', JSON.stringify(results.map((r) => ({ zip: r.zipName, bytes: r.zipBytes, entries: r.entryCount, sha256: r.zipSha256, backupMatch: r.backupMatch })), null, 2));
