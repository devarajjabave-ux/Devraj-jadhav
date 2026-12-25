import type { PrintJob } from '../types/print';

export function buildAgentConfigJson(params: {
  serverUrl: string;
  shopId: string;
  agentKey: string;
}): string {
  return JSON.stringify(
    {
      serverUrl: params.serverUrl.replace(/\/+$/, ''),
      shopId: params.shopId,
      agentKey: params.agentKey,
      pollIntervalMs: 2500,
    },
    null,
    2
  );
}

export function buildWindowsLauncherBat(): string {
  return [
    '@echo off',
    'title Scan^&Prints Local Printer Bridge',
    'echo Starting Scan^&Prints Printer Bridge...',
    'where node >nul 2>nul',
    'if %errorlevel% neq 0 (',
    '  echo Node.js is required. Install Node.js LTS from https://nodejs.org',
    '  pause',
    '  exit /b 1',
    ')',
    'node "%~dp0scanandprints-agent.mjs"',
    'pause',
    '',
  ].join('\r\n');
}

export function buildPrintAgentScript(): string {
  return `#!/usr/bin/env node
/**
 * Scan&Prints Local Printer Bridge Agent (v1.0.0)
 * Zero external dependencies — requires Node.js 18+.
 * Place alongside agent-config.json and run: node scanandprints-agent.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AGENT_VERSION = '1.0.0';
const TMP_ROOT = path.resolve(os.tmpdir(), 'scanandprints-agent');

function loadConfig() {
  let fileCfg = {};
  const cfgPath = path.join(__dirname, 'agent-config.json');
  if (fs.existsSync(cfgPath)) {
    fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  }
  const serverUrl = String(process.env.SERVER_URL || fileCfg.serverUrl || '').replace(/\\/+$/, '');
  const shopId = String(process.env.SHOP_ID || fileCfg.shopId || '').trim();
  const agentKey = String(process.env.AGENT_KEY || fileCfg.agentKey || '').trim();
  const pollIntervalMs = Math.max(1500, Number(fileCfg.pollIntervalMs || 2500));

  if (!serverUrl || !shopId || !agentKey) {
    console.error('Missing serverUrl, shopId, or agentKey. Download agent-config.json into this folder.');
    process.exit(1);
  }
  const parsed = new URL(serverUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    console.error('serverUrl must start with https:// or http://');
    process.exit(1);
  }
  return { serverUrl, shopId, agentKey, pollIntervalMs };
}

const config = loadConfig();
const HEADERS = {
  'X-Shop-Id': config.shopId,
  'X-Agent-Key': config.agentKey,
};

function safeTempPath(fileName, jobId) {
  fs.mkdirSync(TMP_ROOT, { recursive: true });
  const clean = path.basename(fileName || 'job.pdf').replace(/[^A-Za-z0-9._-]/g, '_');
  const full = path.resolve(TMP_ROOT, \`\${Date.now()}-\${String(jobId).replace(/[^A-Za-z0-9_-]/g, '')}-\${clean}\`);
  if (!full.startsWith(TMP_ROOT + path.sep)) {
    throw new Error('Blocked unsafe temp file path');
  }
  return full;
}

async function detectPrinters() {
  try {
    if (process.platform === 'win32') {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-Command', 'Get-Printer | Select-Object -ExpandProperty Name'],
        { timeout: 8000 }
      );
      return stdout.split(/\\r?\\n/).map((s) => s.trim()).filter(Boolean);
    }
    const { stdout } = await execFileAsync('lpstat', ['-a'], { timeout: 5000 });
    return stdout
      .split(/\\r?\\n/)
      .map((line) => line.trim().split(/\\s+/)[0])
      .filter(Boolean);
  } catch {
    return [];
  }
}

function resolvePrinterName(requested, available) {
  if (!available.length) return null;
  if (!requested) return available[0];
  const reqLower = requested.toLowerCase();
  const exact = available.find((p) => p.toLowerCase() === reqLower);
  if (exact) return exact;
  const partial = available.find(
    (p) => p.toLowerCase().includes(reqLower) || reqLower.includes(p.toLowerCase())
  );
  return partial || available[0];
}

async function printFileOnOs(filePath, job, availablePrinters) {
  const targetPrinter = resolvePrinterName(job.assignedPrinter, availablePrinters);
  const copies = Math.max(1, Math.min(99, Number(job.copies) || 1));

  if (process.platform === 'win32') {
    const sumatraPaths = [
      'SumatraPDF.exe',
      'C:\\\\Program Files\\\\SumatraPDF\\\\SumatraPDF.exe',
      'C:\\\\Program Files (x86)\\\\SumatraPDF\\\\SumatraPDF.exe',
    ];
    const sumatra = sumatraPaths.find((p) => p === 'SumatraPDF.exe' || fs.existsSync(p));
    if (sumatra && targetPrinter && filePath.toLowerCase().endsWith('.pdf')) {
      try {
        const settings = [
          copies > 1 ? \`\${copies}x\` : '',
          job.printSide === 'duplex' ? 'duplexlong' : 'simplex',
        ].filter(Boolean).join(',');
        const args = ['-print-to', targetPrinter, '-silent'];
        if (settings) args.push('-print-settings', settings);
        args.push(filePath);
        await execFileAsync(sumatra, args, { timeout: 30000 });
        return targetPrinter;
      } catch {
        // fall through to default Windows print handler
      }
    }
    for (let i = 0; i < copies; i++) {
      await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-Command', 'Start-Process -LiteralPath $env:SP_PRINT_FILE -Verb Print -WindowStyle Hidden'],
        { timeout: 25000, env: { ...process.env, SP_PRINT_FILE: filePath } }
      );
    }
    return targetPrinter || 'Windows Default Printer';
  }

  // macOS & Linux via CUPS lp
  const args = [];
  if (targetPrinter) args.push('-d', targetPrinter);
  args.push('-n', String(copies));
  if (job.printSide === 'duplex') {
    args.push('-o', job.bindingEdge === 'short' ? 'sides=two-sided-short-edge' : 'sides=two-sided-long-edge');
  } else {
    args.push('-o', 'sides=one-sided');
  }
  if (job.orientation === 'landscape') {
    args.push('-o', 'landscape');
  }
  args.push(filePath);
  await execFileAsync('lp', args, { timeout: 25000 });
  return targetPrinter || 'System Default Printer';
}

let cachedPrinters = [];
let busy = false;

async function sendHeartbeat() {
  cachedPrinters = await detectPrinters();
  const res = await fetch(\`\${config.serverUrl}/api/agent/heartbeat\`, {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pcName: os.hostname(),
      pcId: \`PC-\${os.hostname().replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10)}\`,
      platform: \`\${process.platform} (\${os.arch()})\`,
      version: AGENT_VERSION,
      printers: cachedPrinters,
      status: 'online',
    }),
  });
  if (!res.ok) {
    throw new Error(\`Heartbeat failed (HTTP \${res.status}): check Shop ID & Agent Secret Key\`);
  }
  const data = await res.json();
  console.log(\`[\${new Date().toLocaleTimeString()}] Connected to \${data.shopName} · Printers: \${cachedPrinters.length ? cachedPrinters.join(', ') : 'Default'}\`);
}

async function patchJob(jobId, payload) {
  await fetch(\`\${config.serverUrl}/api/agent/jobs/\${encodeURIComponent(jobId)}\`, {
    method: 'PATCH',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

async function pollJobs() {
  if (busy) return;
  busy = true;
  try {
    const res = await fetch(\`\${config.serverUrl}/api/agent/jobs\`, { headers: HEADERS });
    if (!res.ok) return;
    const data = await res.json();
    if (!data.autoPrintPaidJobs || data.printerStatus !== 'online') return;

    for (const job of data.pendingJobs || []) {
      if (!job.hasFile) {
        console.log(\`Skipping \${job.token} (\${job.fileName}): no printable PDF/image attached.\`);
        continue;
      }

      let tempFile = null;
      try {
        console.log(\`Printing \${job.token}: \${job.fileName} (\${job.copies}x, \${job.printSide})...\`);
        await patchJob(job.id, { status: 'printing', progressPages: 0 });

        const fileRes = await fetch(\`\${config.serverUrl}\${job.downloadUrl}\`, { headers: HEADERS });
        if (!fileRes.ok) throw new Error(\`Download failed (HTTP \${fileRes.status})\`);

        const buf = Buffer.from(await fileRes.arrayBuffer());
        tempFile = safeTempPath(job.fileName, job.id);
        fs.writeFileSync(tempFile, buf);

        const usedPrinter = await printFileOnOs(tempFile, job, cachedPrinters);
        await patchJob(job.id, { status: 'completed', progressPages: job.effectivePages * job.copies });
        console.log(\`  -> Sent \${job.token} to "\${usedPrinter}" and marked Completed.\`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(\`  -> Failed \${job.token}: \${msg}\`);
        await patchJob(job.id, { status: 'error', errorMessage: msg }).catch(() => {});
      } finally {
        if (tempFile && fs.existsSync(tempFile)) {
          try { fs.unlinkSync(tempFile); } catch {}
        }
      }
    }
  } catch (err) {
    console.warn('Poll error:', err instanceof Error ? err.message : String(err));
  } finally {
    busy = false;
  }
}

async function main() {
  console.log('===============================================');
  console.log('  Scan&Prints Local Printer Bridge v' + AGENT_VERSION);
  console.log('  Shop ID: ' + config.shopId);
  console.log('  Server:  ' + config.serverUrl);
  console.log('===============================================');
  await sendHeartbeat();
  setInterval(() => sendHeartbeat().catch((e) => console.warn(e.message)), 20000);
  setInterval(() => pollJobs(), config.pollIntervalMs);
  pollJobs();
}

main().catch((err) => {
  console.error('Startup failed:', err.message || err);
  process.exit(1);
});
`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerBrowserPrintJob(job: PrintJob): { ok: boolean; notice?: string } {
  const dataUrl = job.previewDataUrl;
  if (!dataUrl || (!dataUrl.startsWith('data:image/') && !dataUrl.startsWith('data:application/pdf'))) {
    return {
      ok: false,
      notice: `No inline preview available for ${job.token} (${job.fileName}).`,
    };
  }

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const cleanup = () => window.setTimeout(() => iframe.remove(), 3500);

  if (dataUrl.startsWith('data:application/pdf')) {
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // browser may block automated PDF dialog
      }
      cleanup();
    };
    iframe.src = dataUrl;
    return { ok: true };
  }

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return { ok: false, notice: 'Could not open hidden print frame in this browser.' };
  }

  doc.open();
  doc.close();
  doc.title = job.token;
  const img = doc.createElement('img');
  img.alt = job.fileName;
  img.style.maxWidth = '100%';
  img.style.maxHeight = '100vh';
  img.style.display = 'block';
  img.style.margin = '0 auto';
  img.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      // ignore
    }
    cleanup();
  };
  img.src = dataUrl;
  doc.body.style.margin = '0';
  doc.body.appendChild(img);
  return { ok: true };
}
