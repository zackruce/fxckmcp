/*
 * FxckMcp — Owner-Managed Named Workspace Registry (lib/workspaces.js)
 *
 * Persists named workspace mounts in `~/.fxckmcp/workspaces.json` (0o600)
 * with realpath-resolved roots and optional per-workspace `readOnly` and
 * `shellEnabled` overrides so concurrent MCP/SSE sessions stay strictly
 * isolated in their own folder jail.
 *
 * Only the local owner (via CLI `fxckmcp workspace ...` or loopback dashboard)
 * can add or remove workspace mounts; AI clients can only select from
 * pre-registered mounts via `?workspace=<name>`, `X-FxckMcp-Workspace`, or
 * `select_workspace`.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const WORKSPACE_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

function realpathOrResolved(p) {
  const abs = path.resolve(String(p));
  try { return fs.realpathSync(abs); } catch { return abs; }
}

function validateWorkspaceName(name) {
  const clean = String(name || '').trim();
  if (!WORKSPACE_NAME_RE.test(clean)) {
    throw new Error('Workspace name must be 1-64 characters using letters, numbers, ".", "_", or "-"');
  }
  return clean;
}

function createWorkspaceRegistry(fxckMcpHome, defaultRootProvider) {
  const workspacesFile = path.join(fxckMcpHome, 'workspaces.json');
  const getDefaultRoot = typeof defaultRootProvider === 'function'
    ? defaultRootProvider
    : () => realpathOrResolved(defaultRootProvider || process.cwd());

  function loadRaw() {
    try {
      const parsed = JSON.parse(fs.readFileSync(workspacesFile, 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.workspaces && typeof parsed.workspaces === 'object') {
        return parsed.workspaces;
      }
    } catch {}
    return {};
  }

  function saveRaw(mapObj) {
    fs.mkdirSync(fxckMcpHome, { recursive: true, mode: 0o700 });
    const tmp = workspacesFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ workspaces: mapObj }, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, workspacesFile);
  }

  function list() {
    const raw = loadRaw();
    const out = [];
    const defaultRoot = realpathOrResolved(getDefaultRoot());
    out.push({
      name: 'default',
      root: defaultRoot,
      readOnly: null,
      shellEnabled: null,
      builtin: true
    });
    for (const [name, entry] of Object.entries(raw)) {
      if (name === 'default' || !entry || typeof entry.root !== 'string') continue;
      out.push({
        name,
        root: realpathOrResolved(entry.root),
        readOnly: typeof entry.readOnly === 'boolean' ? entry.readOnly : null,
        shellEnabled: typeof entry.shellEnabled === 'boolean' ? entry.shellEnabled : null,
        builtin: false
      });
    }
    return out;
  }

  function get(name) {
    const clean = String(name || '').trim();
    if (!clean || clean === 'default') {
      return {
        name: 'default',
        root: realpathOrResolved(getDefaultRoot()),
        readOnly: null,
        shellEnabled: null,
        builtin: true
      };
    }
    const raw = loadRaw();
    const entry = raw[clean];
    if (!entry || typeof entry.root !== 'string') return null;
    return {
      name: clean,
      root: realpathOrResolved(entry.root),
      readOnly: typeof entry.readOnly === 'boolean' ? entry.readOnly : null,
      shellEnabled: typeof entry.shellEnabled === 'boolean' ? entry.shellEnabled : null,
      builtin: false
    };
  }

  function add(name, rootPath, { readOnly = null, shellEnabled = null } = {}) {
    const clean = validateWorkspaceName(name);
    if (clean === 'default') throw new Error('Cannot overwrite the built-in "default" workspace');
    const abs = path.resolve(String(rootPath || ''));
    if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) {
      throw new Error(`Workspace folder does not exist: ${rootPath}`);
    }
    const canonical = realpathOrResolved(abs);
    const raw = loadRaw();
    const rec = { root: canonical };
    if (typeof readOnly === 'boolean') rec.readOnly = readOnly;
    if (typeof shellEnabled === 'boolean') rec.shellEnabled = shellEnabled;
    raw[clean] = rec;
    saveRaw(raw);
    return {
      name: clean,
      root: canonical,
      readOnly: typeof readOnly === 'boolean' ? readOnly : null,
      shellEnabled: typeof shellEnabled === 'boolean' ? shellEnabled : null,
      builtin: false
    };
  }

  function remove(name) {
    const clean = String(name || '').trim();
    if (!clean || clean === 'default') throw new Error('Cannot remove the built-in "default" workspace');
    const raw = loadRaw();
    if (!Object.prototype.hasOwnProperty.call(raw, clean)) {
      return false;
    }
    delete raw[clean];
    saveRaw(raw);
    return true;
  }

  return {
    workspacesFile,
    list,
    get,
    add,
    remove
  };
}

module.exports = {
  validateWorkspaceName,
  createWorkspaceRegistry
};
