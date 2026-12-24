/*
 * FxckMcp — Shell Tokenizer, Scoped Approval Tokens & Per-Project Metadata History (lib/safety.js)
 *
 * - Zero-dependency shell tokenizer/normalizer that strips quotes/escapes, splits
 *   chained commands/pipelines, inspects subshells/eval/interpreter one-liners, and
 *   detects interactive shell launches before checking catastrophic patterns.
 * - Single-use owner approval tokens bound to (tool, canonical projectRoot, commandHash)
 *   with a fail-closed 50-item pending queue.
 * - Per-project JSONL audit logs (`~/.fxckmcp/history/<hash>.jsonl`, 0o600) recording
 *   only allowlisted non-sensitive metadata and scrubbing credentials from error strings.
 */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DANGEROUS_COMMAND_PATTERNS = [
  { id: 'rm-root', re: /\brm\b[^\n;|&]*(?:-[a-zA-Z]*(?:r[a-zA-Z]*f|f[a-zA-Z]*r)[a-zA-Z]*|(?:-[a-zA-Z]*r|--recursive)\b[^\n;|&]*(?:-[a-zA-Z]*f|--force)\b|(?:-[a-zA-Z]*f|--force)\b[^\n;|&]*(?:-[a-zA-Z]*r|--recursive)\b)[^\n;|&]*\s+(?:\/(?:\s|$|\*)|~(?:\s|$|\/)|\$HOME\b|[a-zA-Z]:\\(?:\s|$|\*))/i, reason: 'Recursive force-delete of root or home directory' },
  { id: 'win-del-root', re: /\b(?:(?:rd|rmdir|del)\s+\/[sqf\s]+|(?:remove-item|ri)\b[^\n;|&]*(?:-recurse|-r)\b[^\n;|&]*)(?:["']?[a-zA-Z]:\\(?:\*|\s|$|["']))/i, reason: 'Recursive delete of drive root' },
  { id: 'disk-format', re: /\b(?:mkfs(?:\.[a-z0-9]+)?|format\s+[a-zA-Z]:|diskpart)\b/i, reason: 'Disk formatting / partitioning command' },
  { id: 'raw-dd', re: /\bdd\s+[^\n]*\bof=\/dev\/(?:sd[a-z]|nvme|hd[a-z]|disk\d)/i, reason: 'Raw block-device overwrite via dd' },
  { id: 'power-control', re: /\b(?:shutdown|reboot|poweroff|halt)\b/i, reason: 'System shutdown or reboot command' },
  { id: 'pipe-to-shell', re: /\b(?:(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z|da|k|a)?sh\b|(?:iwr|irm|invoke-webrequest|invoke-restmethod)\b[^\n|]*\|\s*(?:iex|invoke-expression)\b)/i, reason: 'Piping remote download directly into a shell' },
  { id: 'fork-bomb', re: /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, reason: 'Shell fork bomb pattern' }
];

const POSIX_SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ash', 'ksh', 'csh', 'tcsh', 'fish']);
const WIN_SHELLS = new Set(['cmd', 'cmd.exe', 'powershell', 'powershell.exe', 'pwsh', 'pwsh.exe']);
const ALL_SHELLS = new Set([...POSIX_SHELLS, ...WIN_SHELLS]);

function baseCommandName(tok) {
  const s = String(tok || '').trim();
  if (!s) return '';
  const lastSlash = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
  return (lastSlash >= 0 ? s.slice(lastSlash + 1) : s).toLowerCase();
}

/**
 * Pure-JS shell tokenizer that strips POSIX/PowerShell quotes and escapes and
 * splits a command string into chained segments while preserving pipe info.
 */
function tokenizeShellCommand(input) {
  const src = String(input || '').replace(/\\\r?\n/g, '');
  const segments = [];
  let curTokens = [];
  let curWord = '';
  let inWord = false;
  let quote = '';
  let i = 0;

  const pushWord = () => {
    if (inWord) {
      curTokens.push(curWord);
      curWord = '';
      inWord = false;
    }
  };
  const pushSegment = (op = '') => {
    pushWord();
    if (curTokens.length) {
      segments.push({ tokens: curTokens, op });
      curTokens = [];
    }
  };

  while (i < src.length) {
    const ch = src[i];
    if (quote === "'") {
      if (ch === "'") {
        quote = '';
      } else {
        curWord += ch;
        inWord = true;
      }
      i++;
      continue;
    }
    if (quote === '"') {
      if (ch === '"') {
        quote = '';
        i++;
        continue;
      }
      if ((ch === '\\' || ch === '`') && i + 1 < src.length) {
        curWord += src[i + 1];
        inWord = true;
        i += 2;
        continue;
      }
      curWord += ch;
      inWord = true;
      i++;
      continue;
    }

    // Outside quotes
    if (ch === "'" || ch === '"') {
      quote = ch;
      inWord = true;
      i++;
      continue;
    }
    if (ch === '\\' && i + 1 < src.length) {
      // Preserve Windows drive backslash like C:\ or C:\*
      if (curWord.length >= 2 && /^[a-zA-Z]:$/.test(curWord)) {
        curWord += ch;
        inWord = true;
        i++;
        continue;
      }
      curWord += src[i + 1];
      inWord = true;
      i += 2;
      continue;
    }
    if (ch === '`' && i + 1 < src.length && !src.slice(i + 1).includes('`')) {
      // PowerShell backtick escape
      curWord += src[i + 1];
      inWord = true;
      i += 2;
      continue;
    }
    if (ch === ';' || ch === '\n' || ch === '\r') {
      pushSegment(ch);
      i++;
      continue;
    }
    if (ch === '&' || ch === '|') {
      const next = src[i + 1];
      if (next === ch) {
        pushSegment(ch + ch);
        i += 2;
      } else {
        pushSegment(ch);
        i++;
      }
      continue;
    }
    if (/\s/.test(ch)) {
      pushWord();
      i++;
      continue;
    }
    curWord += ch;
    inWord = true;
    i++;
  }
  pushSegment('');
  return segments;
}

/**
 * Extract command substitution payloads `$(...)` and backtick `` `...` `` for recursive inspection.
 */
function extractSubstitutions(cmd) {
  const out = [];
  const src = String(cmd || '');
  // $(...)
  for (let i = 0; i < src.length - 1; i++) {
    if (src[i] === '$' && src[i + 1] === '(') {
      let depth = 1;
      let j = i + 2;
      while (j < src.length && depth > 0) {
        if (src[j] === '(') depth++;
        else if (src[j] === ')') depth--;
        j++;
      }
      if (depth === 0) {
        out.push(src.slice(i + 2, j - 1));
        i = j - 1;
      }
    }
  }
  // `...`
  const btRe = /`([^`]+)`/g;
  let m;
  while ((m = btRe.exec(src)) !== null) {
    if (m[1].trim().length > 1) out.push(m[1]);
  }
  return out;
}

function checkInterpreterPayload(interp, code) {
  const s = String(code || '');
  // Detect destructive filesystem/process execution in one-liners
  const destructiveRe = [
    /\b(?:rmSync|rmdirSync|unlinkSync|rm|rmdir|unlink)\s*\(\s*['"`](?:\/|~|\$HOME|[a-zA-Z]:\\\\?)/i,
    /\bshutil\.rmtree\s*\(\s*['"`](?:\/|~|[a-zA-Z]:\\\\?)/i,
    /\bos\.(?:system|popen|exec\w*|remove|rmdir)\s*\([\s\S]*(?:rm\s+-[a-z]*r|shutdown|reboot|mkfs|format|\/['"`])/i,
    /\bsubprocess\.(?:run|Popen|call|check_output)\s*\([\s\S]*(?:rm\b|shutdown|reboot|mkfs|format)/i,
    /\bchild_process\b[\s\S]*(?:rm\s+-[a-z]*r|shutdown|reboot|mkfs|format)/i
  ];
  for (const re of destructiveRe) {
    if (re.test(s)) {
      return { blocked: true, ruleId: 'interpreter-destructive', reason: `Destructive operation inside ${interp} one-liner` };
    }
  }
  return null;
}

function stripLeadingWrappers(tokens) {
  let idx = 0;
  while (idx < tokens.length) {
    const t = tokens[idx];
    const base = baseCommandName(t);
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(t)) {
      idx++;
      continue;
    }
    if (base === 'sudo' || base === 'env' || base === 'command' || base === 'nohup' || base === 'time' || base === 'exec') {
      idx++;
      while (idx < tokens.length && tokens[idx].startsWith('-')) idx++;
      continue;
    }
    break;
  }
  return tokens.slice(idx);
}

function checkSegmentTokens(tokens, depth) {
  const core = stripLeadingWrappers(tokens);
  if (!core.length) return null;
  const cmdName = baseCommandName(core[0]);
  const joined = core.join(' ');

  // Run catastrophic regex rules on normalized segment
  for (const rule of DANGEROUS_COMMAND_PATTERNS) {
    if (rule.re.test(joined)) {
      return { blocked: true, ruleId: rule.id, reason: rule.reason };
    }
  }

  // Flag `eval` calls
  if (cmdName === 'eval') {
    const inner = core.slice(1).join(' ');
    if (depth < 4 && inner) {
      const innerCheck = checkCommandSafety(inner, depth + 1);
      if (innerCheck.blocked) return innerCheck;
    }
    return { blocked: true, ruleId: 'shell-eval', reason: 'Dynamic shell eval execution requires approval' };
  }

  // Nested shell invocations: sh -c "...", bash -c "...", cmd /c "...", powershell -Command/-EncodedCommand
  if (ALL_SHELLS.has(cmdName)) {
    for (let i = 1; i < core.length; i++) {
      const flag = core[i].toLowerCase();
      if (flag === '-enc' || flag === '-encodedcommand' || flag === '-e') {
        return { blocked: true, ruleId: 'encoded-shell', reason: 'Encoded shell command requires approval' };
      }
      if (flag === '-c' || flag === '/c' || flag === '-command' || flag === '-lc') {
        const inner = core[i + 1] || '';
        if (depth < 4 && inner) {
          const innerCheck = checkCommandSafety(inner, depth + 1);
          if (innerCheck.blocked) return innerCheck;
        }
        break;
      }
    }
  }

  // Obfuscated variable expansion targeting destructive commands (e.g. $X -rf / or rm -rf $TARGET)
  if (cmdName === 'rm') {
    const hasRecursive = core.some((a) => /^-[a-zA-Z]*r/i.test(a) || a === '--recursive');
    const hasForce = core.some((a) => /^-[a-zA-Z]*f/i.test(a) || a === '--force');
    if (hasRecursive && hasForce) {
      for (const arg of core.slice(1)) {
        if (arg.startsWith('-')) continue;
        if (arg === '/' || arg === '/*' || arg === '~' || arg.startsWith('~/') || /^\$\{?HOME\}?/.test(arg) || /^\$\{?[A-Za-z_][A-Za-z0-9_]*\}?\/?$/.test(arg)) {
          return { blocked: true, ruleId: 'rm-root', reason: 'Recursive force-delete of root, home, or variable-expanded target' };
        }
      }
    }
  }

  // Interpreter one-liners (node -e, python -c, perl -e, ruby -e, php -r)
  if (['node', 'node.exe', 'python', 'python3', 'python.exe', 'perl', 'ruby', 'php'].includes(cmdName)) {
    for (let i = 1; i < core.length; i++) {
      const flag = core[i];
      if (flag === '-e' || flag === '-c' || flag === '-r' || flag === '--eval') {
        const code = core[i + 1] || '';
        const hit = checkInterpreterPayload(cmdName, code);
        if (hit) return hit;
        break;
      }
    }
  }

  return null;
}

function checkCommandSafety(command, depth = 0) {
  const cmd = String(command || '');
  if (!cmd.trim()) return { blocked: false };

  // 1. Check raw string first (preserves fork-bomb and pipe-to-shell patterns)
  for (const rule of DANGEROUS_COMMAND_PATTERNS) {
    if (rule.re.test(cmd)) {
      return { blocked: true, ruleId: rule.id, reason: rule.reason };
    }
  }

  // 2. Tokenize and check each normalized segment + reconstructed pipeline
  const segments = tokenizeShellCommand(cmd);
  const normalizedJoined = segments.map((s) => s.tokens.join(' ') + (s.op ? ' ' + s.op : '')).join(' ').trim();
  for (const rule of DANGEROUS_COMMAND_PATTERNS) {
    if (rule.re.test(normalizedJoined)) {
      return { blocked: true, ruleId: rule.id, reason: rule.reason };
    }
  }

  for (const seg of segments) {
    const hit = checkSegmentTokens(seg.tokens, depth);
    if (hit) return hit;
  }

  // 3. Check command substitutions `$(...)` and backticks
  if (depth < 4) {
    for (const sub of extractSubstitutions(cmd)) {
      const hit = checkCommandSafety(sub, depth + 1);
      if (hit.blocked) return hit;
    }
  }

  return { blocked: false };
}

/**
 * Detect whether a command launches an interactive shell (e.g. `sh`, `bash`, `zsh`, `cmd`, `powershell`)
 * that would allow arbitrary subsequent stdin execution via `interact_with_process`.
 */
function isInteractiveShellCommand(command) {
  const segments = tokenizeShellCommand(command);
  for (const seg of segments) {
    const core = stripLeadingWrappers(seg.tokens);
    if (!core.length) continue;
    const cmdName = baseCommandName(core[0]);
    if (!ALL_SHELLS.has(cmdName)) continue;
    const rest = core.slice(1).map((x) => x.toLowerCase());
    if (rest.includes('-i') || rest.includes('--interactive')) return true;
    const hasNonInteractiveFlag = rest.some((f) => f === '-c' || f === '/c' || f === '-command' || f === '-file' || f === '-f');
    const hasScriptArg = rest.some((f) => !f.startsWith('-') && !f.startsWith('/'));
    if (!hasNonInteractiveFlag && !hasScriptArg) {
      return true;
    }
  }
  return false;
}

function sha256(s) {
  return crypto.createHash('sha256').update(String(s)).digest('hex');
}

function canonicalScopePath(p) {
  if (!p) return '';
  const abs = path.resolve(String(p));
  try { return fs.realpathSync(abs); } catch { return abs; }
}

function createApprovalManager() {
  const pending = new Map(); // id -> { id, command, hash, tool, projectRoot, reason, createdAt, exp, approvedToken }
  const tokens = new Map();  // tokenHash -> { commandHash, tool, projectRoot, exp, id }
  const TTL_MS = 5 * 60 * 1000;
  const MAX_PENDING = 50;

  function prune() {
    const now = Date.now();
    for (const [k, v] of pending) if (v.exp < now) pending.delete(k);
    for (const [k, v] of tokens) if (v.exp < now) tokens.delete(k);
  }

  function requestApproval(command, reason, { tool = 'execute_command', projectRoot = '' } = {}) {
    prune();
    if (pending.size >= MAX_PENDING) {
      throw new Error(`Approval queue is full (max ${MAX_PENDING} pending requests). Approve or deny existing requests in the FxckMcp dashboard first.`);
    }
    const id = 'apr_' + crypto.randomBytes(8).toString('hex');
    const normProject = canonicalScopePath(projectRoot);
    const rec = {
      id,
      command: String(command),
      hash: sha256(command),
      tool: String(tool || 'execute_command'),
      projectRoot: normProject,
      reason,
      createdAt: new Date().toISOString(),
      exp: Date.now() + TTL_MS,
      approvedToken: null
    };
    pending.set(id, rec);
    return rec;
  }

  function approve(id) {
    prune();
    const rec = pending.get(id);
    if (!rec) return null;
    const token = 'fxapr_' + crypto.randomBytes(18).toString('hex');
    rec.approvedToken = token;
    tokens.set(sha256(token), {
      commandHash: rec.hash,
      tool: rec.tool,
      projectRoot: rec.projectRoot,
      exp: Date.now() + TTL_MS,
      id
    });
    return { id, token, command: rec.command, tool: rec.tool, expiresInSec: Math.round(TTL_MS / 1000) };
  }

  function deny(id) {
    const rec = pending.get(id);
    if (rec && rec.approvedToken) {
      tokens.delete(sha256(rec.approvedToken));
    }
    return pending.delete(id);
  }

  function consumeToken(command, approvalToken, { tool = 'execute_command', projectRoot = '' } = {}) {
    prune();
    if (!approvalToken) return false;
    const th = sha256(approvalToken);
    const rec = tokens.get(th);
    if (!rec) return false;
    if (rec.commandHash !== sha256(command)) return false;
    if (rec.tool !== String(tool || 'execute_command')) return false;
    if (rec.projectRoot !== canonicalScopePath(projectRoot)) return false;
    tokens.delete(th);
    pending.delete(rec.id);
    return true;
  }

  function listPending() {
    prune();
    return [...pending.values()].map((r) => ({
      id: r.id,
      command: r.command,
      tool: r.tool,
      reason: r.reason,
      createdAt: r.createdAt,
      approved: Boolean(r.approvedToken)
    }));
  }

  return { checkCommandSafety, isInteractiveShellCommand, requestApproval, approve, deny, consumeToken, listPending };
}

// Allowlisted non-sensitive metadata keys for tool history logging
const ALLOWED_HISTORY_ARG_KEYS = new Set([
  'path', 'source', 'destination', 'start_line', 'end_line', 'offset', 'limit',
  'page_size', 'max_results', 'max_depth', 'max_entries', 'context_lines',
  'regex', 'case_insensitive', 'file_pattern', 'pattern', 'outline_only',
  'start_page', 'end_page', 'sheet', 'range', 'recursive', 'dry_run',
  'expected_replacements', 'stat_only', 'rev', 'all', 'id', 'pid', 'force',
  'filter', 'workspace', 'only_errors', 'tool', 'wait_ms', 'append_newline',
  'timeout_ms'
]);

const BYTE_COUNT_KEYS = ['command', 'content', 'input', 'old_text', 'new_text', 'markdown', 'text'];

function scrubErrorSecrets(msg) {
  let s = String(msg || '');
  s = s.replace(/fxapr_[0-9a-f]+/gi, 'fxapr_[REDACTED]');
  s = s.replace(/fxmcp_[ar]t_[0-9a-f]+/gi, 'fxmcp_[REDACTED]');
  s = s.replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]');
  s = s.replace(/([?&]token=)[^&\s]+/gi, '$1[REDACTED]');
  s = s.replace(/(https?:\/\/[^:\s/]+:)[^@\s/]+@/gi, '$1[REDACTED]@');
  s = s.replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/g, '[REDACTED]');
  return s.slice(0, 200);
}

function sanitizeHistoryArgs(args) {
  const out = {};
  if (!args || typeof args !== 'object') return out;
  for (const [k, v] of Object.entries(args)) {
    if (ALLOWED_HISTORY_ARG_KEYS.has(k)) {
      if (typeof v === 'string') {
        out[k] = v.length > 160 ? v.slice(0, 160) + '…' : v;
      } else if (typeof v === 'number' || typeof v === 'boolean') {
        out[k] = v;
      }
    } else if (k === 'paths' && Array.isArray(v)) {
      out.paths = v.slice(0, 10).map((p) => String(p).slice(0, 120));
      if (v.length > 10) out.paths_total = v.length;
    } else if (k === 'files' && Array.isArray(v)) {
      out.files_count = v.length;
    } else if (k === 'edits' && Array.isArray(v)) {
      out.edits_count = v.length;
    } else if (k === 'url' && typeof v === 'string') {
      try {
        const u = new URL(v);
        out.url_host = u.host;
      } catch {
        out.url_bytes = Buffer.byteLength(v, 'utf8');
      }
    } else if (BYTE_COUNT_KEYS.includes(k) && typeof v === 'string') {
      out[`${k}_bytes`] = Buffer.byteLength(v, 'utf8');
    }
  }
  return out;
}

function createToolHistory(fxckMcpHome) {
  const historyDir = path.join(fxckMcpHome, 'history');
  const MAX_BYTES = 2 * 1024 * 1024;

  function fileForProject(projectRoot) {
    const canonical = canonicalScopePath(projectRoot || process.cwd());
    const key = sha256(canonical).slice(0, 16);
    return path.join(historyDir, `${key}.jsonl`);
  }

  function append(entry) {
    try {
      fs.mkdirSync(historyDir, { recursive: true, mode: 0o700 });
      const historyFile = fileForProject(entry.project);
      try {
        if (fs.existsSync(historyFile) && fs.statSync(historyFile).size > MAX_BYTES) {
          const prev = historyFile + '.1';
          try { fs.unlinkSync(prev); } catch {}
          fs.renameSync(historyFile, prev);
        }
      } catch {}
      const cleanArgs = sanitizeHistoryArgs(entry.args);
      const line = JSON.stringify({
        ts: new Date().toISOString(),
        tool: entry.tool,
        ok: Boolean(entry.ok),
        ms: entry.ms,
        args: cleanArgs,
        error: entry.error ? scrubErrorSecrets(entry.error) : undefined
      });
      fs.appendFileSync(historyFile, line + '\n', { mode: 0o600 });
    } catch {}
  }

  function query({ project, limit = 25, tool, only_errors = false } = {}) {
    if (!project) return [];
    const cap = Math.max(1, Math.min(Number(limit) || 25, 200));
    const historyFile = fileForProject(project);
    let raw = '';
    try { raw = fs.readFileSync(historyFile, 'utf8'); } catch { return []; }
    const lines = raw.trim().split('\n').filter(Boolean);
    const out = [];
    for (let i = lines.length - 1; i >= 0 && out.length < cap; i--) {
      let rec;
      try { rec = JSON.parse(lines[i]); } catch { continue; }
      if (tool && rec.tool !== tool) continue;
      if (only_errors && rec.ok) continue;
      out.push(rec);
    }
    return out;
  }

  return { append, query, historyDir, fileForProject };
}

module.exports = {
  tokenizeShellCommand,
  checkCommandSafety,
  isInteractiveShellCommand,
  createApprovalManager,
  createToolHistory,
  scrubErrorSecrets
};
