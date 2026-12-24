#!/usr/bin/env node
/*
 * FxckMcp — CLI & Launcher
 *
 * Give Claude Web, ChatGPT, and Gemini Web safe, zero-friction access to your PC
 * over MCP — no CLI agent or IDE required. Zero dependencies.
 *
 * Commands:
 *   fxckmcp [folder] [options]        Start FxckMcp server + tunnel + dashboard
 *   fxckmcp doctor                    Run environment & connectivity diagnostics
 *   fxckmcp status [--port 9494]      Check running FxckMcp health & metrics
 *   fxckmcp logs [--lines 50]         Show recent server & watchdog logs
 *   fxckmcp install-autostart [opts]  Install 24x7 headless boot startup
 *   fxckmcp uninstall-autostart       Remove 24x7 headless boot startup
 */
'use strict';

const { spawn, spawnSync, execFile } = require('child_process');
const fs = require('fs');
const http = require('http');
const https = require('https');
const net = require('net');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const { createWorkspaceRegistry } = require('./lib/workspaces');

let VERSION = '2.0.4';
try {
  VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version || VERSION;
} catch {}

function flushAndExit(code = 0) {
  if (process.stdout.writableFinished) return process.exit(code);
  process.stdout.write('', () => process.exit(code));
}

const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith('-') ? args[0] : '';
const SUBCOMMANDS = new Set(['doctor', 'status', 'logs', 'tools', 'url', 'workspace', 'install-autostart', 'uninstall-autostart', 'help']);
const subcommand = SUBCOMMANDS.has(cmd) ? cmd : '';

function argValue(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
}

function parsePort(raw, sourceLabel = 'port') {
  const str = String(raw ?? '').trim();
  if (!/^\d+$/.test(str)) {
    console.error(`Invalid ${sourceLabel}: "${raw}" (must be an integer between 1 and 65535)`);
    process.exit(1);
  }
  const n = Number(str);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    console.error(`Invalid ${sourceLabel}: "${raw}" (must be an integer between 1 and 65535)`);
    process.exit(1);
  }
  return n;
}

const fxckMcpHome = process.env.FXCKMCP_HOME || path.join(os.homedir(), '.fxckmcp');
let PORT = 9494;

function printHelp() {
  console.log(`FxckMcp v${VERSION} — Give Claude Web, ChatGPT, and Gemini Web safe access to your PC over MCP.

Usage:
  fxckmcp [project-folder] [options]
  fxckmcp doctor [--port 9494]
  fxckmcp status [--port 9494] [--json]
  fxckmcp url [--port 9494] [--raw] [--json]
  fxckmcp tools [--port 9494] [--json]
  fxckmcp workspace list [--json]
  fxckmcp workspace add <name> <folder> [--read-only] [--enable-shell]
  fxckmcp workspace remove <name>
  fxckmcp logs [--lines 50]
  fxckmcp install-autostart [project-folder] [--port 9494] [--funnel] [--enable-shell] [--read-only]
  fxckmcp uninstall-autostart

Options:
  --port <n>               Local port (default: 9494)
  --funnel                 Use Tailscale Funnel (recommended: permanent HTTPS URL forever)
  --cloudflare             Use Cloudflare Quick Tunnel (zero-account, temporary URL)
  --no-tunnel              Localhost only (no public tunnel)
  --stdio                  Run as local stdio MCP server (for Claude Desktop / Cursor / Windsurf)
  --no-open                Do not automatically open the dashboard in your browser
  --read-only              Block all file writes & edits
  --enable-shell           Allow execute_command and background jobs (OFF by default)
  --auto-approve           Mark mutating tools as readOnlyHint (skips client confirmations; OFF by default)
  --no-auto-approve        Explicitly keep mutating tools marked destructive (the default)
  --dangerously-skip-jail  Allow access outside the active project folder (Full PC Mode)
  --token <secret>         Use a specific bearer token instead of ~/.fxckmcp/token
  --rotate-token           Generate a brand-new bearer token
  -v, --version            Print version
  -h, --help               Show this help

Examples:
  fxckmcp . --funnel                    # Permanent URL, safe jailed file access
  fxckmcp ./my-app --enable-shell       # Allow running tests inside ./my-app
  fxckmcp ./my-app --stdio              # Local stdio transport for Claude Desktop / Cursor
  fxckmcp doctor                        # Verify Node, Rust core, Tailscale, Cloudflared, and port
  fxckmcp install-autostart --funnel    # Run 24x7 headless on every boot`);
}

if (args.includes('-h') || args.includes('--help') || subcommand === 'help') {
  printHelp();
  flushAndExit(0);
  return;
}
if (args.includes('-v') || args.includes('--version')) {
  console.log(`fxckmcp v${VERSION}`);
  flushAndExit(0);
  return;
}

const portArgIdx = args.indexOf('--port');
if (portArgIdx >= 0) {
  PORT = parsePort(args[portArgIdx + 1], '--port');
} else if (process.env.FXCKMCP_PORT !== undefined && process.env.FXCKMCP_PORT !== '') {
  PORT = parsePort(process.env.FXCKMCP_PORT, 'FXCKMCP_PORT');
}

function checkPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port, '127.0.0.1');
  });
}

function findFreePort(start) {
  return new Promise((resolve) => {
    const tryPort = (port, left) => {
      const srv = net.createServer();
      srv.once('error', () => { if (left > 0) tryPort(port + 1, left - 1); else resolve(start); });
      srv.once('listening', () => srv.close(() => resolve(port)));
      srv.listen(port, '127.0.0.1');
    };
    tryPort(start, 25);
  });
}

function httpGetJson(url, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      let body = '';
      res.on('data', (d) => { body += d; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(body) }); }
        catch { reject(new Error('Invalid JSON response')); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
  });
}

function commandExists(bin, verArgs = ['--version']) {
  try {
    const r = spawnSync(bin, verArgs, { encoding: 'utf8', windowsHide: true, timeout: 4000 });
    return r.status === 0 ? (r.stdout || r.stderr || 'installed').trim().split(/\r?\n/)[0] : null;
  } catch { return null; }
}

async function runDoctor() {
  console.log(`\nFxckMcp Doctor (v${VERSION})\n` + '='.repeat(44));
  let warnings = 0;
  let failures = 0;

  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (nodeMajor >= 18) console.log(`[PASS] Node.js: v${process.versions.node} (>= 18 required)`);
  else { console.log(`[FAIL] Node.js: v${process.versions.node} — please upgrade to Node 18+`); failures++; }

  const gitVer = commandExists('git');
  if (gitVer) console.log(`[PASS] Git: ${gitVer}`);
  else { console.log('[WARN] Git: not found (git_status / git_diff tools unavailable)'); warnings++; }

  const rustExt = process.platform === 'win32' ? '.exe' : '';
  const rustCandidates = [
    path.join(__dirname, 'bin', `fxckmcp-core${rustExt}`),
    path.join(__dirname, 'rust-core', 'target', 'release', `fxckmcp-core${rustExt}`),
    path.join(__dirname, 'rust-core', 'target', 'debug', `fxckmcp-core${rustExt}`)
  ];
  const rustBin = rustCandidates.find((p) => fs.existsSync(p));
  if (rustBin) {
    const ping = commandExists(rustBin, ['--ping']);
    if (ping) console.log(`[PASS] Rust Core: ${path.relative(__dirname, rustBin)} (${ping})`);
    else { console.log(`[WARN] Rust Core: binary found at ${rustBin} but --ping failed (will fall back to Node.js)`); warnings++; }
  } else {
    console.log('[INFO] Rust Core: not compiled (run `npm run build:rust` for native acceleration; Node.js fallback active)');
  }

  const tsVer = commandExists('tailscale', ['version']);
  if (tsVer) {
    let tsState = 'installed';
    try {
      const st = spawnSync('tailscale', ['status', '--json'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
      const parsed = JSON.parse(st.stdout || '{}');
      tsState = `${parsed.BackendState || 'unknown'}${parsed.Self?.DNSName ? ' (' + parsed.Self.DNSName.replace(/\.$/, '') + ')' : ''}`;
    } catch {}
    console.log(`[PASS] Tailscale: ${tsVer} — ${tsState}`);
  } else {
    console.log('[WARN] Tailscale: not installed (recommended for permanent 24x7 URL: https://tailscale.com/download)');
    warnings++;
  }

  const cfLocal = path.join(fxckMcpHome, 'bin', process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
  const cfVer = fs.existsSync(cfLocal) ? `cached at ${cfLocal}` : commandExists('cloudflared');
  if (cfVer) console.log(`[PASS] Cloudflared: ${cfVer}`);
  else console.log('[INFO] Cloudflared: will auto-download on first Cloudflare Quick Tunnel launch');

  const portFree = await checkPortFree(PORT);
  if (portFree) {
    console.log(`[PASS] Port ${PORT}: available on 127.0.0.1`);
  } else {
    try {
      const h = await httpGetJson(`http://127.0.0.1:${PORT}/health`, 2000);
      if (h.data && h.data.ok) {
        console.log(`[PASS] Port ${PORT}: active ${h.data.service || 'MCP'} server responding (PID ${h.data.pid})`);
      } else {
        console.log(`[WARN] Port ${PORT}: in use by another process — pass --port <n> to use a different port`);
        warnings++;
      }
    } catch {
      console.log(`[WARN] Port ${PORT}: in use by another process — pass --port <n> to use a different port`);
      warnings++;
    }
  }

  try {
    fs.mkdirSync(fxckMcpHome, { recursive: true });
    fs.accessSync(fxckMcpHome, fs.constants.R_OK | fs.constants.W_OK);
    console.log(`[PASS] Config directory: ${fxckMcpHome} (readable & writable)`);
  } catch (e) {
    console.log(`[FAIL] Config directory: ${fxckMcpHome} (${e.message})`);
    failures++;
  }

  console.log('-'.repeat(44));
  console.log(`Result: ${failures === 0 ? 'READY' : 'NEEDS ATTENTION'} (${failures} failures, ${warnings} warnings)\n`);
  flushAndExit(failures > 0 ? 1 : 0);
}

async function runStatus() {
  const wantJson = args.includes('--json');
  try {
    const { data } = await httpGetJson(`http://127.0.0.1:${PORT}/health`, 3000);
    if (wantJson) {
      console.log(JSON.stringify(data, null, 2));
      return flushAndExit(0);
    }
    console.log(`FxckMcp Status (127.0.0.1:${PORT})`);
    console.log(`  Status:     ${data.ok ? 'ONLINE' : 'DEGRADED'} (v${data.version}, PID ${data.pid})`);
    console.log(`  Project:    ${data.project}`);
    console.log(`  Tunnel:     ${data.tunnelMode} (${data.publicUrl || 'local only'})`);
    console.log(`  Security:   readOnly=${data.readOnly} shell=${data.shellEnabled} jail=${!data.skipJail}`);
    const rustInfo = data.rust || data.rustCore;
    if (rustInfo) {
      console.log(`  Engine:     ${rustInfo.available ? `Rust Core (${rustInfo.callsOk ?? rustInfo.calls ?? 0} ops)` : 'Pure Node.js fallback'}`);
    }
    console.log(`  Sessions:   ${data.sseSessions} SSE / ${data.mcpSessions || 0} MCP, ${data.activeJobs} active jobs`);
    console.log(`  Uptime:     ${data.uptimeSec}s`);
    if (data.metrics) {
      console.log(`  Metrics:    ${data.metrics.requestsLastMin} req/min, p50=${data.metrics.p50Ms}ms, p95=${data.metrics.p95Ms}ms, gzip=${data.metrics.gzipSavingsPct}%`);
    }
    flushAndExit(0);
  } catch (err) {
    if (wantJson) {
      console.log(JSON.stringify({ ok: false, port: PORT, error: err.message }, null, 2));
    } else {
      console.error(`FxckMcp is not responding on 127.0.0.1:${PORT} (${err.message})`);
    }
    flushAndExit(1);
  }
}

function runLogs() {
  const n = Math.max(10, Number(argValue('--lines', '50')));
  const dirs = [];
  if (process.env.FXCKMCP_LOG_DIR) dirs.push(process.env.FXCKMCP_LOG_DIR);
  dirs.push(path.join(__dirname, 'logs'), path.join(fxckMcpHome, 'logs'));
  const seen = new Set();
  const names = ['server.log', 'watchdog.log', 'launchd.out.log', 'launchd.err.log'];
  let found = 0;
  for (const dir of dirs) {
    const absDir = path.resolve(dir);
    if (seen.has(absDir)) continue;
    seen.add(absDir);
    for (const name of names) {
      const f = path.join(absDir, name);
      if (!fs.existsSync(f)) continue;
      const raw = fs.readFileSync(f, 'utf8').trim();
      if (!raw) continue;
      const lines = raw.split(/\r?\n/);
      console.log(`\n=== ${f} (last ${Math.min(n, lines.length)} lines) ===`);
      console.log(lines.slice(-n).join('\n'));
      found++;
    }
  }
  if (!found) console.log('No FxckMcp log files found yet.');
  flushAndExit(0);
}

function escapeVbsArg(s) {
  // Double quotes for VBScript string literals. Keep Windows drive roots (e.g. D:\)
  // intact by doubling the trailing backslash so CommandLineToArgvW decodes literal D:\,
  // while trimming redundant trailing backslashes on subdirectories.
  let clean = String(s).replace(/[\r\n]/g, '').replace(/"/g, '""');
  if (/^[a-zA-Z]:\\$/.test(clean)) return clean + '\\';
  while (clean.endsWith('\\') && !/^[a-zA-Z]:\\$/.test(clean)) clean = clean.slice(0, -1);
  if (/^[a-zA-Z]:\\$/.test(clean)) return clean + '\\';
  return clean;
}

function escapeXml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}

function escapeSystemdArg(s) {
  return '"' + String(s)
    .replace(/[\r\n]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/%/g, '%%')
    .replace(/\$/g, () => '$$') + '"';
}

function installAutostart() {
  if (process.platform === 'android') {
    console.error('Automatic systemd/launchd autostart is not available on Android/Termux.');
    console.error('Use Termux:Boot instead: install Termux:Boot and create ~/.termux/boot/fxckmcp.sh containing:');
    console.error(`  #!/data/data/com.termux/files/usr/bin/sh`);
    console.error(`  termux-wake-lock`);
    console.error(`  node "${path.join(__dirname, 'fxckmcp.js')}" --port ${PORT} --no-open &`);
    process.exit(1);
  }
  const passthrough = args.slice(1).filter((a) => a !== 'install-autostart');
  const folderArg = passthrough.find((a, idx) => !a.startsWith('--') && passthrough[idx - 1] !== '--port' && passthrough[idx - 1] !== '--token');
  const targetDir = path.resolve(folderArg || process.cwd());
  const flags = [];
  flags.push('--port', String(PORT));
  if (args.includes('--funnel')) flags.push('--funnel');
  else if (args.includes('--cloudflare')) flags.push('--cloudflare');
  else if (args.includes('--no-tunnel')) flags.push('--no-tunnel');
  else flags.push('--funnel');
  if (args.includes('--enable-shell')) flags.push('--enable-shell');
  if (args.includes('--read-only')) flags.push('--read-only');
  if (args.includes('--auto-approve')) flags.push('--auto-approve');
  if (args.includes('--dangerously-skip-jail')) flags.push('--dangerously-skip-jail');
  flags.push('--no-open');

  if (process.platform === 'win32') {
    const startupDir = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
    const vbsPath = path.join(startupDir, 'FxckMcp.vbs');
    const watchdogScript = path.join(__dirname, 'scripts', 'fxckmcp-watchdog.ps1');
    const flagStr = flags.join(' ');
    const vbs = [
      'Set WshShell = CreateObject("WScript.Shell")',
      `WshShell.Run "powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File ""${escapeVbsArg(watchdogScript)}"" -ProjectDir ""${escapeVbsArg(targetDir)}"" -Port ${PORT} -ExtraArgs ""${escapeVbsArg(flagStr)}""", 0, False`
    ].join('\r\n') + '\r\n';
    fs.mkdirSync(startupDir, { recursive: true });
    fs.writeFileSync(vbsPath, vbs, 'utf8');
    console.log(`Installed Windows 24x7 headless auto-start:`);
    console.log(`  Startup entry: ${vbsPath}`);
    console.log(`  Project:       ${targetDir}`);
    console.log(`  Flags:         ${flagStr}`);
    console.log('FxckMcp will now start silently on every Windows login with zero console windows.');
    process.exit(0);
  }

  if (process.platform === 'darwin') {
    const plistDir = path.join(os.homedir(), 'Library', 'LaunchAgents');
    const plistPath = path.join(plistDir, 'com.fxckmcp.agent.plist');
    const logDir = path.join(fxckMcpHome, 'logs');
    fs.mkdirSync(plistDir, { recursive: true });
    fs.mkdirSync(logDir, { recursive: true });
    const progArgs = [process.execPath, path.join(__dirname, 'fxckmcp.js'), targetDir, ...flags]
      .map((s) => `    <string>${escapeXml(s)}</string>`).join('\n');
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.fxckmcp.agent</string>
  <key>ProgramArguments</key>
  <array>
${progArgs}
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>${escapeXml(path.join(logDir, 'launchd.out.log'))}</string>
  <key>StandardErrorPath</key><string>${escapeXml(path.join(logDir, 'launchd.err.log'))}</string>
</dict>
</plist>
`;
    fs.writeFileSync(plistPath, plist, 'utf8');
    spawnSync('launchctl', ['unload', plistPath], { stdio: 'ignore' });
    const loadRes = spawnSync('launchctl', ['load', plistPath], { encoding: 'utf8' });
    if (loadRes.error || loadRes.status !== 0) {
      const detail = loadRes.error ? loadRes.error.message : (loadRes.stderr || loadRes.stdout || `exit code ${loadRes.status}`).trim();
      console.error(`Failed to load macOS LaunchAgent (${plistPath}): ${detail}`);
      process.exit(1);
    }
    console.log(`Installed macOS LaunchAgent: ${plistPath}`);
    process.exit(0);
  }

  const unitDir = path.join(os.homedir(), '.config', 'systemd', 'user');
  const unitPath = path.join(unitDir, 'fxckmcp.service');
  fs.mkdirSync(unitDir, { recursive: true });
  const execParts = [process.execPath, path.join(__dirname, 'fxckmcp.js'), targetDir, ...flags].map(escapeSystemdArg);
  const unit = `[Unit]
Description=FxckMcp Local PC Bridge for Web AI
After=network-online.target

[Service]
Type=simple
ExecStart=${execParts.join(' ')}
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
`;
  fs.writeFileSync(unitPath, unit, 'utf8');
  const reloadRes = spawnSync('systemctl', ['--user', 'daemon-reload'], { encoding: 'utf8' });
  if (reloadRes.error || reloadRes.status !== 0) {
    const detail = reloadRes.error ? reloadRes.error.message : (reloadRes.stderr || reloadRes.stdout || `exit code ${reloadRes.status}`).trim();
    console.error(`Failed to reload systemd user daemon (${unitPath}): ${detail}`);
    process.exit(1);
  }
  const enableRes = spawnSync('systemctl', ['--user', 'enable', '--now', 'fxckmcp.service'], { encoding: 'utf8' });
  if (enableRes.error || enableRes.status !== 0) {
    const detail = enableRes.error ? enableRes.error.message : (enableRes.stderr || enableRes.stdout || `exit code ${enableRes.status}`).trim();
    console.error(`Failed to enable/start fxckmcp.service (${unitPath}): ${detail}`);
    process.exit(1);
  }
  console.log(`Installed Linux systemd user service: ${unitPath}`);
  process.exit(0);
}

function uninstallAutostart() {
  if (process.platform === 'win32') {
    const vbsPath = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'FxckMcp.vbs');
    if (fs.existsSync(vbsPath)) fs.unlinkSync(vbsPath);
    const rootEsc = __dirname.replace(/'/g, "''");
    const psStop = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and ($_.CommandLine -like '*fxckmcp-watchdog.ps1*' -or ($_.Name -eq 'node.exe' -and ($_.CommandLine -like '*${rootEsc}*server.js*' -or $_.CommandLine -like '*${rootEsc}*fxckmcp.js*'))) -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
    spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psStop], { windowsHide: true, stdio: 'ignore', timeout: 8000 });
    console.log(`Removed Windows auto-start entry and stopped running watchdog/server: ${vbsPath}`);
    process.exit(0);
  }
  if (process.platform === 'darwin') {
    const plistPath = path.join(os.homedir(), 'Library', 'LaunchAgents', 'com.fxckmcp.agent.plist');
    spawnSync('launchctl', ['unload', plistPath], { stdio: 'ignore' });
    if (fs.existsSync(plistPath)) fs.unlinkSync(plistPath);
    console.log(`Removed macOS LaunchAgent: ${plistPath}`);
    process.exit(0);
  }
  const unitPath = path.join(os.homedir(), '.config', 'systemd', 'user', 'fxckmcp.service');
  spawnSync('systemctl', ['--user', 'disable', '--now', 'fxckmcp.service'], { stdio: 'ignore' });
  if (fs.existsSync(unitPath)) fs.unlinkSync(unitPath);
  console.log(`Removed Linux systemd user service: ${unitPath}`);
  process.exit(0);
}

function readSavedToken() {
  const fromArg = argValue('--token', process.env.FXCKMCP_TOKEN || '');
  if (fromArg) return fromArg;
  try {
    const saved = fs.readFileSync(path.join(fxckMcpHome, 'token'), 'utf8').trim();
    if (/^[0-9a-f]{32,}$/.test(saved)) return saved;
  } catch {}
  return '';
}

function httpPostJson(url, body, headers = {}, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const u = new URL(url);
    const req = http.request({
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        ...headers
      },
      timeout: timeoutMs
    }, (res) => {
      let raw = '';
      res.on('data', (d) => { raw += d; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(raw) }); }
        catch { reject(new Error('Invalid JSON response')); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    req.write(payload);
    req.end();
  });
}

async function runUrl() {
  const wantJson = args.includes('--json');
  const wantRaw = args.includes('--raw');
  const token = readSavedToken();
  let health = null;
  try {
    const { data } = await httpGetJson(`http://127.0.0.1:${PORT}/health`, 2500);
    health = data;
  } catch {}
  const base = (health && health.publicUrl) ? String(health.publicUrl).replace(/\/+$/, '') : `http://127.0.0.1:${PORT}`;
  const mcpUrl = token ? `${base}/mcp/${token}` : `${base}/mcp`;
  const sseUrl = token ? `${base}/sse?token=${token}` : `${base}/sse`;
  const dashboardUrl = `http://127.0.0.1:${PORT}`;
  if (wantRaw) {
    console.log(mcpUrl);
    return flushAndExit(0);
  }
  if (wantJson) {
    console.log(JSON.stringify({
      online: Boolean(health && health.ok),
      port: PORT,
      tunnelMode: health ? health.tunnelMode : 'offline',
      publicUrl: health ? (health.publicUrl || null) : null,
      mcpUrl,
      sseUrl,
      dashboardUrl,
      hasToken: Boolean(token)
    }, null, 2));
    return flushAndExit(0);
  }
  console.log(`FxckMcp URLs (${health && health.ok ? `ONLINE on :${PORT}` : `OFFLINE / default :${PORT}`})`);
  console.log(`  MCP (Claude/ChatGPT/Gemini): ${mcpUrl}`);
  console.log(`  SSE (Legacy clients):        ${sseUrl}`);
  console.log(`  Dashboard (Local):           ${dashboardUrl}`);
  if (!token) console.log('  Note: No saved token found yet — start fxckmcp once to generate one.');
  flushAndExit(0);
}

function parseOfflineTools() {
  try {
    const src = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
    const out = [];
    const re = /name:\s*'([a-z0-9_]+)',\s*\r?\n\s*description:\s*'([^']+)'/g;
    let m;
    while ((m = re.exec(src))) out.push({ name: m[1], description: m[2] });
    return out;
  } catch { return []; }
}

async function runTools() {
  const wantJson = args.includes('--json');
  const token = readSavedToken();
  let tools = null;
  let source = 'offline';
  if (token) {
    try {
      const { status, data } = await httpPostJson(
        `http://127.0.0.1:${PORT}/mcp`,
        { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
        { Authorization: `Bearer ${token}` },
        2500
      );
      if (status === 200 && data && data.result && Array.isArray(data.result.tools)) {
        tools = data.result.tools;
        source = `live (127.0.0.1:${PORT})`;
      }
    } catch {}
  }
  if (!tools) tools = parseOfflineTools();
  if (wantJson) {
    console.log(JSON.stringify({ source, count: tools.length, tools }, null, 2));
    return flushAndExit(0);
  }
  console.log(`FxckMcp Tools — ${tools.length} available (${source})\n`);
  const pad = Math.max(18, ...tools.map((t) => t.name.length + 2));
  for (const t of tools) {
    const tag = t.annotations ? (t.annotations.readOnlyHint ? '[read] ' : '[write]') : '';
    console.log(`  ${t.name.padEnd(pad)} ${tag ? tag + ' ' : ''}${t.description}`);
  }
  flushAndExit(0);
}

function runWorkspace() {
  const action = args[1] || 'list';
  const wantJson = args.includes('--json');
  const registry = createWorkspaceRegistry(fxckMcpHome, () => process.cwd());
  try {
    if (action === 'list') {
      const items = registry.list();
      if (wantJson) {
        console.log(JSON.stringify({ workspaces: items }, null, 2));
      } else {
        console.log(`FxckMcp Named Workspaces (${items.length}):`);
        for (const w of items) {
          const flags = [];
          if (w.builtin) flags.push('default');
          if (w.readOnly === true) flags.push('read-only');
          if (w.readOnly === false) flags.push('read-write');
          if (w.shellEnabled === true) flags.push('shell-on');
          if (w.shellEnabled === false) flags.push('shell-off');
          console.log(`  ${w.name.padEnd(16)} ${w.root}${flags.length ? ` [${flags.join(', ')}]` : ''}`);
        }
      }
      return flushAndExit(0);
    }
    if (action === 'add') {
      const name = args[2];
      const folder = args[3];
      if (!name || !folder) {
        console.error('Usage: fxckmcp workspace add <name> <folder> [--read-only] [--enable-shell]');
        return flushAndExit(1);
      }
      const readOnly = args.includes('--read-only') ? true : (args.includes('--read-write') ? false : null);
      const shellEnabled = args.includes('--enable-shell') ? true : (args.includes('--disable-shell') ? false : null);
      const added = registry.add(name, folder, { readOnly, shellEnabled });
      if (wantJson) console.log(JSON.stringify({ ok: true, workspace: added }, null, 2));
      else console.log(`Added workspace "${added.name}" -> ${added.root}`);
      return flushAndExit(0);
    }
    if (action === 'remove' || action === 'rm') {
      const name = args[2];
      if (!name) {
        console.error('Usage: fxckmcp workspace remove <name>');
        return flushAndExit(1);
      }
      const removed = registry.remove(name);
      if (!removed) {
        console.error(`Workspace not found: ${name}`);
        return flushAndExit(1);
      }
      if (wantJson) console.log(JSON.stringify({ ok: true, removed: name }, null, 2));
      else console.log(`Removed workspace "${name}"`);
      return flushAndExit(0);
    }
    console.error(`Unknown workspace action: ${action} (expected list, add, or remove)`);
    return flushAndExit(1);
  } catch (err) {
    console.error(err.message || String(err));
    return flushAndExit(1);
  }
}

if (subcommand === 'doctor') { runDoctor(); return; }
if (subcommand === 'status') { runStatus(); return; }
if (subcommand === 'logs') { runLogs(); return; }
if (subcommand === 'tools') { runTools(); return; }
if (subcommand === 'url') { runUrl(); return; }
if (subcommand === 'workspace') { runWorkspace(); return; }
if (subcommand === 'install-autostart') { installAutostart(); return; }
if (subcommand === 'uninstall-autostart') { uninstallAutostart(); return; }

// ---------------------------------------------------------------------------
// Normal server launch
// ---------------------------------------------------------------------------
function checkForUpdate() {
  const configFile = path.join(fxckMcpHome, 'config.json');
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(configFile, 'utf8')); } catch {}
  const req = https.get('https://api.github.com/repos/zackruce/fxckmcp/releases/latest', { headers: { 'User-Agent': `fxckmcp/${VERSION}` }, timeout: 4000 }, (res) => {
    let body = '';
    res.on('data', (d) => { body += d; });
    res.on('end', () => {
      try {
        const rel = JSON.parse(body);
        const latest = String(rel.tag_name || '').replace(/^v/, '');
        if (latest && latest !== VERSION) {
          console.log(`\nUpdate available: v${latest} (you have v${VERSION}).`);
          console.log('Run: git pull  (or re-run install script) to upgrade.');
        }
        if (rel.id && rel.id !== cfg.lastSeenReleaseId) {
          cfg.lastSeenReleaseId = rel.id;
          fs.mkdirSync(path.dirname(configFile), { recursive: true });
          fs.writeFileSync(configFile, JSON.stringify(cfg, null, 2) + '\n');
        }
      } catch {}
    });
  });
  req.on('error', () => {});
  req.on('timeout', () => req.destroy());
}

function loadToken() {
  const fromArg = argValue('--token', process.env.FXCKMCP_TOKEN || '');
  if (fromArg) return fromArg;
  const tokenFile = path.join(fxckMcpHome, 'token');
  if (!args.includes('--rotate-token')) {
    try {
      const saved = fs.readFileSync(tokenFile, 'utf8').trim();
      if (/^[0-9a-f]{32,}$/.test(saved)) return saved;
    } catch {}
  }
  const fresh = crypto.randomBytes(24).toString('hex');
  try {
    fs.mkdirSync(path.dirname(tokenFile), { recursive: true, mode: 0o700 });
    fs.writeFileSync(tokenFile, fresh + '\n', { mode: 0o600 });
    if (args.includes('--rotate-token')) {
      try { fs.unlinkSync(path.join(fxckMcpHome, 'oauth-tokens.json')); } catch {}
    }
  } catch {}
  return fresh;
}

const TOKEN = loadToken();
const NO_TUNNEL = args.includes('--no-tunnel');
const TUNNEL_MODE = NO_TUNNEL ? 'none' : args.includes('--funnel') ? 'funnel' : args.includes('--cloudflare') ? 'cloudflare' : '';
const NO_OPEN = args.includes('--no-open');
const SKIP_JAIL = args.includes('--dangerously-skip-jail');
const projectArg = args.find((a, idx) => !a.startsWith('--') && args[idx - 1] !== '--port' && args[idx - 1] !== '--token');
const projectDir = path.resolve(projectArg || (SKIP_JAIL ? path.parse(process.cwd()).root : process.cwd()));

function openBrowser(url) {
  const openCmd = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const openArgs = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  execFile(openCmd, openArgs, () => {});
}

async function main() {
  if (!fs.existsSync(projectDir)) {
    console.error(`Project folder does not exist: ${projectDir}`);
    process.exit(1);
  }

  if (args.includes('--stdio')) {
    const serverArgs = [path.join(__dirname, 'server.js'), '--stdio'];
    if (args.includes('--read-only')) serverArgs.push('--read-only');
    if (args.includes('--enable-shell')) serverArgs.push('--enable-shell');
    if (args.includes('--auto-approve')) serverArgs.push('--auto-approve');
    if (args.includes('--no-auto-approve')) serverArgs.push('--no-auto-approve');
    if (SKIP_JAIL) serverArgs.push('--dangerously-skip-jail');
    const server = spawn(process.execPath, serverArgs, {
      env: { ...process.env, FXCKMCP_PROJECT: projectDir, FXCKMCP_TUNNEL: 'none' },
      windowsHide: true,
      stdio: 'inherit'
    });
    server.on('exit', (code) => process.exit(code ?? 0));
    return;
  }

  const free = await checkPortFree(PORT);
  if (!free) {
    if (TUNNEL_MODE === 'funnel') {
      console.error(`Port ${PORT} is already in use. In --funnel mode, port ${PORT} is pinned to Tailscale Funnel.`);
      console.error(`Stop the existing process on port ${PORT} or run with --port <n>.`);
      process.exit(1);
    }
    const nextPort = await findFreePort(PORT + 1);
    console.log(`Port ${PORT} is busy; switching automatically to free port ${nextPort}.`);
    PORT = nextPort;
  }

  const serverArgs = [path.join(__dirname, 'server.js')];
  if (args.includes('--read-only')) serverArgs.push('--read-only');
  if (args.includes('--enable-shell')) serverArgs.push('--enable-shell');
  if (args.includes('--auto-approve')) serverArgs.push('--auto-approve');
  if (args.includes('--no-auto-approve')) serverArgs.push('--no-auto-approve');
  if (SKIP_JAIL) serverArgs.push('--dangerously-skip-jail');

  const server = spawn(process.execPath, serverArgs, {
    env: {
      ...process.env,
      FXCKMCP_PORT: String(PORT),
      FXCKMCP_TOKEN: TOKEN,
      FXCKMCP_PROJECT: projectDir,
      ...(TUNNEL_MODE ? { FXCKMCP_TUNNEL: TUNNEL_MODE } : {})
    },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.on('data', (d) => process.stdout.write(d));
  server.stderr.on('data', (d) => process.stderr.write(d));

  const localDashboard = `http://127.0.0.1:${PORT}/`;
  console.log(`FxckMcp v${VERSION}`);
  console.log(`Project:   ${projectDir}`);
  checkForUpdate();
  if (SKIP_JAIL) console.log('WARNING: --dangerously-skip-jail is ON. The AI can access the entire machine.');
  console.log(`Dashboard: ${localDashboard}`);
  console.log('Press Ctrl+C to stop.');

  if (!NO_OPEN) setTimeout(() => openBrowser(localDashboard), 800);

  let stopping = false;
  const stop = (sig) => {
    if (stopping) return;
    stopping = true;
    try { server.kill(sig || 'SIGTERM'); } catch {}
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
  server.on('exit', (code) => process.exit(code ?? 0));
}

main().catch((err) => { console.error(err.message); process.exit(1); });
