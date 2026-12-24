/*
 * FxckMcp — Rust Core Bridge (lib/rust-bridge.js)
 *
 * Manages a persistent NDJSON worker process for `fxckmcp-core` with
 * sub-millisecond IPC, automatic crash recovery, and zero-friction fallback
 * to pure Node.js when the native binary is unavailable or disabled.
 */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BIN_NAME = process.platform === 'win32' ? 'fxckmcp-core.exe' : 'fxckmcp-core';

function findRustBinary(baseDir) {
  if (process.env.FXCKMCP_NO_RUST === '1') return null;
  const fxckHome = process.env.FXCKMCP_HOME || path.join(os.homedir(), '.fxckmcp');
  const candidates = [
    process.env.FXCKMCP_RUST_BIN,
    path.join(baseDir, 'bin', BIN_NAME),
    path.join(baseDir, 'rust-core', 'target', 'release', BIN_NAME),
    path.join(baseDir, 'rust-core', 'target', 'debug', BIN_NAME),
    path.join(fxckHome, 'bin', BIN_NAME)
  ].filter(Boolean);

  for (const p of candidates) {
    try {
      const st = fs.statSync(p);
      if (st.isFile()) return p;
    } catch {}
  }
  return null;
}

function createRustBridge(baseDir, logEvent = () => {}) {
  let binPath = findRustBinary(baseDir);
  let activeWorker = null; // { proc, lineBuf, pending, retired }
  let reqSeq = 0;
  let callsOk = 0;
  let callsFailed = 0;
  let restartCount = 0;
  let shuttingDown = false;

  function failWorker(worker, reason) {
    if (!worker) return;
    for (const [id, entry] of worker.pending) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
      worker.pending.delete(id);
    }
  }

  function ensureWorker() {
    if (shuttingDown) return null;
    if (activeWorker && !activeWorker.retired && !activeWorker.proc.killed && activeWorker.proc.exitCode === null) {
      return activeWorker;
    }
    if (!binPath) binPath = findRustBinary(baseDir);
    if (!binPath) return null;
    try {
      const proc = spawn(binPath, ['--worker'], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
      });
      const worker = { proc, lineBuf: '', pending: new Map(), retired: false };
      proc.stdout.setEncoding('utf8');
      proc.stdout.on('data', (chunk) => {
        if (worker.retired) return;
        worker.lineBuf += chunk;
        let nl;
        while ((nl = worker.lineBuf.indexOf('\n')) >= 0) {
          const line = worker.lineBuf.slice(0, nl).trim();
          worker.lineBuf = worker.lineBuf.slice(nl + 1);
          if (!line) continue;
          let msg;
          try { msg = JSON.parse(line); } catch { continue; }
          const entry = worker.pending.get(msg.id);
          if (!entry) continue;
          clearTimeout(entry.timer);
          worker.pending.delete(msg.id);
          if (msg.ok) {
            callsOk++;
            entry.resolve(msg.data);
          } else {
            callsFailed++;
            entry.reject(new Error(msg.error || 'Rust core error'));
          }
        }
      });
      proc.stderr.on('data', () => {});
      proc.stdin.on('error', () => {});
      proc.on('exit', (code, signal) => {
        const wasActive = activeWorker === worker;
        if (wasActive) activeWorker = null;
        worker.retired = true;
        if (!shuttingDown) {
          restartCount++;
          logEvent('WARN', `Rust core worker exited (code=${code}, signal=${signal})`);
          failWorker(worker, `Rust worker exited (code=${code})`);
        }
      });
      proc.on('error', (err) => {
        if (activeWorker === worker) activeWorker = null;
        worker.retired = true;
        logEvent('WARN', `Rust core spawn error: ${err.message}`);
        failWorker(worker, `Rust worker error: ${err.message}`);
      });
      activeWorker = worker;
      return worker;
    } catch (err) {
      logEvent('WARN', `Rust core unavailable: ${err.message}`);
      return null;
    }
  }

  function call(op, args = {}, timeoutMs = 15000) {
    const worker = ensureWorker();
    if (!worker || !worker.proc || !worker.proc.stdin || !worker.proc.stdin.writable) {
      return Promise.reject(new Error('Rust core unavailable'));
    }
    const id = ++reqSeq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        worker.pending.delete(id);
        callsFailed++;
        logEvent('WARN', `Rust core timeout on ${op} (${timeoutMs}ms)`);
        // Retire and kill a wedged synchronous worker so subsequent requests restart cleanly
        worker.retired = true;
        if (activeWorker === worker) {
          activeWorker = null;
        }
        failWorker(worker, `Rust core timeout on ${op} (${timeoutMs}ms)`);
        if (!worker.proc.killed) {
          try { worker.proc.kill(); } catch {}
        }
        reject(new Error(`Rust core timeout on ${op} (${timeoutMs}ms)`));
      }, timeoutMs);
      worker.pending.set(id, { resolve, reject, timer });
      try {
        worker.proc.stdin.write(JSON.stringify({ id, op, args }) + '\n');
      } catch (err) {
        clearTimeout(timer);
        worker.pending.delete(id);
        callsFailed++;
        reject(err);
      }
    });
  }

  async function tryCall(op, args = {}, timeoutMs = 15000) {
    if (!binPath && !(binPath = findRustBinary(baseDir))) return null;
    try {
      return await call(op, args, timeoutMs);
    } catch (err) {
      if (err && /timeout/i.test(err.message || '')) {
        logEvent('WARN', `Rust core fallback to Node.js after timeout on ${op}: ${err.message}`);
      }
      return null;
    }
  }

  function getWorkerPid() {
    if (!activeWorker || activeWorker.retired || !activeWorker.proc) return null;
    if (activeWorker.proc.killed || activeWorker.proc.exitCode !== null) return null;
    return activeWorker.proc.pid || null;
  }

  function status() {
    if (!binPath) binPath = findRustBinary(baseDir);
    return {
      available: Boolean(binPath),
      active: Boolean(activeWorker && !activeWorker.retired && !activeWorker.proc.killed && activeWorker.proc.exitCode === null),
      binary: binPath ? path.basename(binPath) : null,
      callsOk,
      callsFailed,
      restarts: restartCount
    };
  }

  function shutdown() {
    shuttingDown = true;
    const worker = activeWorker;
    activeWorker = null;
    if (worker) {
      worker.retired = true;
      failWorker(worker, 'Shutting down');
      if (worker.proc && !worker.proc.killed) {
        try { worker.proc.stdin.end(); } catch {}
        try { worker.proc.kill(); } catch {}
      }
    }
  }

  // Warm up eagerly if binary exists so first call has sub-ms latency
  if (binPath) ensureWorker();

  return { call, tryCall, status, shutdown, getWorkerPid };
}

module.exports = { createRustBridge, findRustBinary };
