/*
 * FxckMcp — Declarative Security Policy & Dry-Run Diffs (lib/policy.js)
 *
 * Zero external dependencies; reuses ReDoS-safe `compileGlob` from `lib/safe-matcher.js`.
 * Loads `~/.fxckmcp/policy.json` (reloading automatically when mtime changes) and enforces:
 *   - Built-in default secret-file denylist (`.env`, `.env.*`, `*.pem`, `*.key`, `id_rsa*`, etc.)
 *   - Optional `allowPaths` overrides and custom `denyPaths`
 *   - Per-tool `denyTools` list
 *   - Path-scoped `writeRules` (`allow` / `deny` globs)
 *   - Safe shell command prefix allowlist (`safeCommands`) usable when full shell is OFF
 *   - Unified diff preview generator for `dry_run: true`
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { compileGlob } = require('./safe-matcher');

const DEFAULT_SECRET_DENY_PATTERNS = [
  '.env',
  '.env.*',
  '**/.env',
  '**/.env.*',
  '*.pem',
  '*.key',
  'id_rsa',
  'id_rsa*',
  'id_ed25519',
  'id_ed25519*',
  '*.p12',
  '*.pfx',
  '.npmrc',
  '.pypirc',
  '.netrc'
];

// Shell metacharacters that must NEVER appear in an allowlisted safe command
const SHELL_META_RE = /[;|&`$()<>\\\r\n\0]/;

function normalizeRel(relPath) {
  let s = String(relPath || '').replace(/\\/g, '/').replace(/^\.\/+/, '');
  while (s.startsWith('/')) s = s.slice(1);
  return s;
}

function compilePatterns(list) {
  if (!Array.isArray(list)) return [];
  const matchers = [];
  for (const pat of list) {
    if (typeof pat !== 'string' || !pat.trim()) continue;
    try {
      matchers.push({ pattern: pat.trim(), match: compileGlob(pat.trim()) });
    } catch {}
  }
  return matchers;
}

function createPolicyEngine(fxckMcpHome) {
  const policyFile = path.join(fxckMcpHome, 'policy.json');
  const workspacesFile = path.join(fxckMcpHome, 'workspaces.json');

  let cachedMtimeMs = -1;
  let cachedState = null;

  function buildState(raw) {
    const cfg = raw && typeof raw === 'object' ? raw : {};
    const useDefaults = cfg.disableDefaultSecretDenylist !== true;
    const defaultDeny = useDefaults ? compilePatterns(DEFAULT_SECRET_DENY_PATTERNS) : [];
    const customDeny = compilePatterns(cfg.denyPaths);
    const allowPaths = compilePatterns(cfg.allowPaths);
    const denyTools = new Set(Array.isArray(cfg.denyTools) ? cfg.denyTools.filter((x) => typeof x === 'string') : []);
    const writeAllow = compilePatterns(cfg.writeRules && cfg.writeRules.allow);
    const writeDeny = compilePatterns(cfg.writeRules && cfg.writeRules.deny);
    const safeCommands = Array.isArray(cfg.safeCommands)
      ? cfg.safeCommands
          .filter((x) => typeof x === 'string' && x.trim().length > 0)
          .map((x) => x.trim().replace(/\s+/g, ' '))
      : [];

    return {
      loadedFromFile: Boolean(raw),
      policyFile,
      defaultDeny,
      customDeny,
      allowPaths,
      denyTools,
      writeAllow,
      writeDeny,
      safeCommands
    };
  }

  function getState() {
    let mtimeMs = 0;
    let exists = false;
    try {
      const st = fs.statSync(policyFile);
      if (st.isFile()) {
        exists = true;
        mtimeMs = st.mtimeMs;
      }
    } catch {}
    if (cachedState && cachedMtimeMs === (exists ? mtimeMs : -2)) {
      return cachedState;
    }
    let parsed = null;
    if (exists) {
      try {
        parsed = JSON.parse(fs.readFileSync(policyFile, 'utf8'));
      } catch {
        parsed = null;
      }
    }
    cachedMtimeMs = exists ? mtimeMs : -2;
    cachedState = buildState(parsed);
    return cachedState;
  }

  function isProtectedControlFile(absPath) {
    if (!absPath) return false;
    const normAbs = path.resolve(String(absPath));
    const caseInsensitive = process.platform === 'win32' || process.platform === 'darwin';
    const cmp = (a, b) => (caseInsensitive ? a.toLowerCase() === b.toLowerCase() : a === b);
    const targets = [path.resolve(policyFile), path.resolve(workspacesFile)];
    for (const t of targets) {
      if (cmp(normAbs, t)) return true;
      try {
        if (fs.existsSync(t) && cmp(fs.realpathSync(normAbs), fs.realpathSync(t))) return true;
      } catch {}
    }
    return false;
  }

  function isPathDenied(relPath, absPath) {
    if (absPath && isProtectedControlFile(absPath)) {
      return { denied: true, reason: 'Access to FxckMcp control files (policy.json / workspaces.json) is blocked' };
    }
    const st = getState();
    const rel = normalizeRel(relPath);
    if (!rel || rel === '.') return { denied: false };
    const base = path.posix.basename(rel);

    // Explicit custom denyPaths always win over allowPaths
    for (const m of st.customDeny) {
      if (m.match(rel) || m.match(base)) {
        return { denied: true, reason: `Path "${rel}" is denied by policy.json (pattern: ${m.pattern})` };
      }
    }

    // Explicit allowPaths override default secret denylist
    for (const m of st.allowPaths) {
      if (m.match(rel) || m.match(base)) {
        return { denied: false };
      }
    }

    for (const m of st.defaultDeny) {
      if (m.match(rel) || m.match(base)) {
        return { denied: true, reason: `Path "${rel}" matches default secret denylist (${m.pattern}); add to ~/.fxckmcp/policy.json allowPaths to permit` };
      }
    }
    return { denied: false };
  }

  function checkWritePath(relPath, absPath) {
    const baseCheck = isPathDenied(relPath, absPath);
    if (baseCheck.denied) return baseCheck;
    const st = getState();
    const rel = normalizeRel(relPath);
    const base = path.posix.basename(rel);
    for (const m of st.writeDeny) {
      if (m.match(rel) || m.match(base)) {
        return { denied: true, reason: `Writing "${rel}" is denied by policy.json writeRules.deny (${m.pattern})` };
      }
    }
    if (st.writeAllow.length > 0) {
      const allowed = st.writeAllow.some((m) => m.match(rel) || m.match(base));
      if (!allowed) {
        return { denied: true, reason: `Writing "${rel}" is not permitted by policy.json writeRules.allow` };
      }
    }
    return { denied: false };
  }

  function isToolDenied(toolName) {
    const st = getState();
    return st.denyTools.has(toolName);
  }

  function isSafeCommandAllowed(command) {
    const raw = String(command || '').trim();
    if (!raw) return false;
    if (SHELL_META_RE.test(raw)) return false;
    // Also reject quotes that could hide arguments or command substitution edge cases
    const normalized = raw.replace(/\s+/g, ' ');
    const st = getState();
    for (const prefix of st.safeCommands) {
      if (normalized === prefix || normalized.startsWith(prefix + ' ')) {
        return true;
      }
    }
    return false;
  }

  function summary() {
    const st = getState();
    return {
      loadedFromFile: st.loadedFromFile,
      policyFile: st.policyFile,
      defaultDenyCount: st.defaultDeny.length,
      customDenyCount: st.customDeny.length,
      allowPathCount: st.allowPaths.length,
      denyTools: [...st.denyTools],
      safeCommandsCount: st.safeCommands.length
    };
  }

  return {
    policyFile,
    isProtectedControlFile,
    isPathDenied,
    checkWritePath,
    isToolDenied,
    isSafeCommandAllowed,
    summary
  };
}

/**
 * Generate a compact, readable unified diff preview for `dry_run: true`.
 */
function createUnifiedDiff(relPath, oldContent, newContent) {
  const oldLines = String(oldContent ?? '').replace(/\r\n/g, '\n').split('\n');
  const newLines = String(newContent ?? '').replace(/\r\n/g, '\n').split('\n');
  if (oldContent === newContent) {
    return `[dry_run] No changes for ${relPath}`;
  }

  // Trim common prefix and suffix to keep diff focused and O(n)
  let prefix = 0;
  const minLen = Math.min(oldLines.length, newLines.length);
  while (prefix < minLen && oldLines[prefix] === newLines[prefix]) prefix++;

  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix++;
  }

  const ctx = 3;
  const oldStart = Math.max(0, prefix - ctx);
  const oldEnd = Math.min(oldLines.length, oldLines.length - suffix + ctx);
  const newStart = Math.max(0, prefix - ctx);
  const newEnd = Math.min(newLines.length, newLines.length - suffix + ctx);

  const oldMidEnd = oldLines.length - suffix;
  const newMidEnd = newLines.length - suffix;

  const out = [
    `[dry_run] Preview diff (no files modified):`,
    `--- a/${relPath}`,
    `+++ b/${relPath}`,
    `@@ -${oldStart + 1},${Math.max(0, oldEnd - oldStart)} +${newStart + 1},${Math.max(0, newEnd - newStart)} @@`
  ];

  for (let i = oldStart; i < prefix; i++) out.push(` ${oldLines[i]}`);
  for (let i = prefix; i < oldMidEnd; i++) out.push(`-${oldLines[i]}`);
  for (let i = prefix; i < newMidEnd; i++) out.push(`+${newLines[i]}`);
  for (let i = oldMidEnd; i < oldEnd; i++) out.push(` ${oldLines[i]}`);

  return out.join('\n');
}

module.exports = {
  DEFAULT_SECRET_DENY_PATTERNS,
  createPolicyEngine,
  createUnifiedDiff
};
