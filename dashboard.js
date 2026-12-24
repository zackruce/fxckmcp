'use strict';
/*
 * FxckMcp — Embedded Dark-Mode Web Dashboard
 * Zero dependencies. Served only on loopback (127.0.0.1 / localhost).
 * Strict nonce-based CSP, zero inline event handlers, always-visible Owner Server Token with copy,
 * clean tabbed workspace for beginners, ARIA accessible.
 */

const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>FxckMcp — Local PC Bridge for AI</title>
<style nonce="__FXCKMCP_NONCE__">
  :root {
    --bg: #090d16;
    --surface: #111726;
    --surface-2: #171f33;
    --surface-3: #1e2842;
    --border: rgba(148, 163, 184, 0.16);
    --border-hi: rgba(148, 163, 184, 0.30);
    --text: #f1f5ff;
    --text-2: #cbd5e1;
    --muted: #8b98b8;
    --accent: #7c5cff;
    --accent-2: #22d3ee;
    --green: #10b981;
    --amber: #f59e0b;
    --red: #ef4444;
    --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
    --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0; padding: 0;
    background:
      radial-gradient(1000px 540px at 10% -12%, rgba(124,92,255,0.14), transparent 60%),
      radial-gradient(860px 480px at 92% -14%, rgba(34,211,238,0.10), transparent 55%),
      var(--bg);
    color: var(--text);
    font-family: var(--sans);
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }
  .wrap { max-width: 1080px; margin: 0 auto; padding: 22px 20px 64px; }
  .sr-copy-tmp { position: fixed; left: -9999px; top: 0; opacity: 0; }

  /* Header */
  header {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 14px; margin-bottom: 16px; padding-bottom: 16px;
    border-bottom: 1px solid var(--border);
  }
  .brand { display: flex; align-items: center; gap: 12px; }
  .logo {
    width: 40px; height: 40px; border-radius: 11px; flex-shrink: 0;
    background: linear-gradient(135deg, var(--accent), var(--accent-2));
    display: grid; place-items: center; font-weight: 900; font-size: 17px; color: #060912;
    box-shadow: 0 0 24px rgba(124,92,255,0.34);
  }
  .brand h1 { margin: 0; font-size: 19px; letter-spacing: -0.02em; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .brand .ver {
    font-size: 11px; font-weight: 700; font-family: var(--mono);
    padding: 2px 7px; border-radius: 999px;
    background: rgba(16,185,129,0.14); color: #6ee7b7; border: 1px solid rgba(16,185,129,0.32);
  }
  .brand .sub { font-size: 12.5px; color: var(--muted); margin-top: 2px; }
  .status-pills { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .pill {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 600;
    background: var(--surface); border: 1px solid var(--border); color: var(--text-2);
    white-space: nowrap;
  }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--green); box-shadow: 0 0 8px var(--green); flex-shrink: 0; }
  .dot.warn { background: var(--amber); box-shadow: 0 0 8px var(--amber); }
  .dot.danger { background: var(--red); box-shadow: 0 0 8px var(--red); }

  /* Compact 3-Step Setup Bar */
  .stepper {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px;
  }
  .step-card {
    display: flex; align-items: center; gap: 10px;
    padding: 10px 13px; border-radius: 11px;
    background: var(--surface); border: 1px solid var(--border);
  }
  .step-card.done { border-color: rgba(16,185,129,0.38); background: linear-gradient(180deg, rgba(16,185,129,0.07), var(--surface)); }
  .step-card.pending { border-color: rgba(245,158,11,0.38); background: linear-gradient(180deg, rgba(245,158,11,0.06), var(--surface)); }
  .step-num {
    width: 24px; height: 24px; border-radius: 50%; flex-shrink: 0;
    display: grid; place-items: center; font-size: 11.5px; font-weight: 800; font-family: var(--mono);
    background: var(--surface-2); border: 1px solid var(--border-hi); color: var(--text);
  }
  .step-card.done .step-num { background: rgba(16,185,129,0.18); border-color: var(--green); color: #6ee7b7; }
  .step-card.pending .step-num { background: rgba(245,158,11,0.18); border-color: var(--amber); color: #fde68a; }
  .step-title { font-size: 12.5px; font-weight: 700; color: var(--text); line-height: 1.25; }
  .step-desc { font-size: 11.5px; color: var(--muted); margin-top: 2px; line-height: 1.3; }

  /* Workspace View Switcher */
  .view-bar {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 10px; margin-bottom: 18px;
  }
  .view-tabs {
    display: inline-flex; flex-wrap: wrap; gap: 4px; padding: 4px;
    border-radius: 11px; background: var(--surface); border: 1px solid var(--border);
  }
  .view-tab {
    padding: 7px 14px; border-radius: 8px; font-size: 13px; font-weight: 600;
    background: transparent; border: 1px solid transparent; color: var(--muted);
    display: inline-flex; align-items: center; gap: 7px;
  }
  .view-tab:hover { color: var(--text); background: var(--surface-2); border-color: transparent; }
  .view-tab.active {
    background: linear-gradient(135deg, rgba(124,92,255,0.22), rgba(34,211,238,0.12));
    color: var(--text); border-color: rgba(124,92,255,0.45);
  }
  .tab-count {
    font-size: 10.5px; font-family: var(--mono); font-weight: 700;
    padding: 1px 6px; border-radius: 999px;
    background: rgba(148,163,184,0.14); color: var(--text-2);
  }
  .view-tab.active .tab-count { background: rgba(124,92,255,0.28); color: #ddd6fe; }
  .view-meta { font-size: 11.5px; color: var(--muted); font-family: var(--mono); }
  .view-panel[hidden] { display: none; }

  /* Global Pending Approval Alert */
  .approval-alert {
    margin-bottom: 16px; padding: 12px 16px; border-radius: 12px;
    background: rgba(245,158,11,0.10); border: 1px solid rgba(245,158,11,0.45);
    display: flex; flex-direction: column; gap: 8px;
  }
  .approval-alert[hidden] { display: none; }
  .approval-alert-head {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    font-size: 13px; font-weight: 700; color: #fde68a;
  }

  /* Layout Grids */
  .grid-2 { display: grid; grid-template-columns: 1.25fr 1fr; gap: 18px; }
  .grid-2.equal { grid-template-columns: 1fr 1fr; }
  .grid-2 > *, .grid-4 > *, .stepper > * { min-width: 0; }
  .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }

  /* Cards */
  .card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
    padding: 20px 22px; box-shadow: 0 10px 28px rgba(0,0,0,0.28); min-width: 0;
  }
  .card-head {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
    margin-bottom: 12px;
  }
  .card-head.compact { margin-bottom: 8px; }
  .card-head h2 { margin: 0; font-size: 15.5px; font-weight: 700; letter-spacing: -0.01em; }
  .card-sub { font-size: 12.5px; color: var(--muted); margin: -6px 0 16px; }
  .section-block { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--border); }

  .badge {
    font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 999px;
    background: rgba(124,92,255,0.16); color: #c4b5fd; border: 1px solid rgba(124,92,255,0.34);
    white-space: nowrap;
  }
  .badge.green { background: rgba(16,185,129,0.14); color: #6ee7b7; border-color: rgba(16,185,129,0.34); }
  .badge.amber { background: rgba(245,158,11,0.14); color: #fcd34d; border-color: rgba(245,158,11,0.34); }
  .badge.red { background: rgba(239,68,68,0.14); color: #fca5a5; border-color: rgba(239,68,68,0.34); }
  .badge.cyan { background: rgba(34,211,238,0.14); color: #67e8f9; border-color: rgba(34,211,238,0.34); }

  /* URL & Always-Visible Token Boxes */
  .field-head {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
    margin-bottom: 6px; font-size: 12px; color: var(--text-2); font-weight: 600;
  }
  .field-hint { font-size: 11.5px; color: var(--muted); margin: 6px 0 0; line-height: 1.4; }
  .url-box {
    display: flex; gap: 8px; align-items: center;
    background: var(--bg); border: 1px solid var(--border-hi); border-radius: 10px;
    padding: 9px 11px;
  }
  .url-box code {
    flex: 1; min-width: 0; font-family: var(--mono); font-size: 12.5px; color: var(--accent-2);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .token-card {
    margin-top: 14px; padding: 12px 13px; border-radius: 11px;
    background: linear-gradient(180deg, rgba(124,92,255,0.09), rgba(9,13,22,0.85));
    border: 1px solid rgba(124,92,255,0.36);
  }
  .token-box {
    display: flex; gap: 8px; align-items: center;
    background: var(--bg); border: 1px solid rgba(124,92,255,0.32); border-radius: 9px;
    padding: 8px 10px;
  }
  .token-box code {
    flex: 1; min-width: 0; font-family: var(--mono); font-size: 12.5px; font-weight: 600;
    color: #c4b5fd; word-break: break-all; user-select: all;
  }
  .token-pill {
    font-size: 10.5px; font-weight: 600; color: #a5b4fc;
    background: rgba(124,92,255,0.14); border: 1px solid rgba(124,92,255,0.3);
    padding: 2px 7px; border-radius: 999px;
  }

  .alt-urls {
    display: grid; grid-template-columns: 1fr; gap: 7px;
    margin-top: 10px; padding: 10px 12px; border-radius: 10px;
    background: rgba(9,13,22,0.75); border: 1px solid var(--border);
  }
  .alt-urls[hidden] { display: none; }
  .alt-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .alt-tag {
    font-size: 10.5px; font-weight: 700; font-family: var(--mono); text-transform: uppercase;
    min-width: 96px; color: var(--muted);
  }
  .alt-row code {
    flex: 1; min-width: 140px; font-family: var(--mono); font-size: 11.5px; color: var(--text-2);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }

  /* Buttons */
  button {
    cursor: pointer; font-family: var(--sans); font-size: 12.5px; font-weight: 600;
    padding: 7px 12px; border-radius: 8px; border: 1px solid var(--border-hi);
    background: var(--surface-2); color: var(--text); transition: all 0.14s ease;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    white-space: nowrap;
  }
  button:hover { border-color: var(--accent); background: var(--surface-3); }
  button:focus-visible, input:focus-visible, summary:focus-visible, a:focus-visible { outline: 2px solid var(--accent-2); outline-offset: 2px; }
  button.primary {
    background: linear-gradient(135deg, var(--accent), #5b3df5);
    border-color: transparent; color: #fff;
  }
  button.primary:hover { filter: brightness(1.08); }
  button.sm { padding: 4px 9px; font-size: 11.5px; border-radius: 6px; }
  button.ghost { background: transparent; border-color: var(--border); color: var(--muted); }
  button.ghost:hover { color: var(--text); border-color: var(--border-hi); background: var(--surface-2); }
  button.danger { border-color: rgba(239,68,68,0.45); color: #fca5a5; background: rgba(239,68,68,0.10); }
  button.danger:hover { background: rgba(239,68,68,0.20); }
  button:disabled { opacity: 0.52; cursor: not-allowed; }

  /* AI Client Guide Tabs */
  .tabs {
    display: flex; flex-wrap: wrap; gap: 5px;
    margin-bottom: 12px; border-bottom: 1px solid var(--border); padding-bottom: 10px;
  }
  .tab {
    padding: 6px 11px; border-radius: 8px; font-size: 12px; font-weight: 600;
    background: transparent; border: 1px solid transparent; color: var(--muted);
  }
  .tab:hover { color: var(--text); background: var(--surface-2); border-color: transparent; }
  .tab.active {
    background: rgba(124,92,255,0.18); color: var(--text); border-color: rgba(124,92,255,0.45);
  }
  .tab-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  .tab-dot.claude { background: #fb923c; }
  .tab-dot.chatgpt { background: #10b981; }
  .tab-dot.gemini { background: #38bdf8; }
  .tab-dot.funnel { background: #a78bfa; }
  .tab-panel[hidden] { display: none; }
  .guide-note {
    font-size: 12px; color: var(--muted); margin: 0 0 10px;
    padding: 8px 11px; border-radius: 8px; background: var(--bg); border: 1px solid var(--border);
  }
  .steps { margin: 0; padding-left: 19px; font-size: 12.8px; color: var(--text-2); }
  .steps li { margin-bottom: 6px; }
  .steps code {
    font-family: var(--mono); font-size: 11.5px; background: var(--bg);
    padding: 1px 6px; border-radius: 5px; border: 1px solid var(--border); color: var(--accent-2);
  }
  .steps-mt { margin-top: 8px; }
  .snippet-box {
    margin-top: 10px; background: var(--bg); border: 1px solid var(--border);
    border-radius: 9px; padding: 10px 12px;
  }
  .snippet-head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    margin-bottom: 6px; font-size: 11.5px; color: var(--muted); font-weight: 600;
  }
  .snippet-box pre {
    margin: 0; font-family: var(--mono); font-size: 11.5px; color: #a5f3fc;
    overflow-x: auto; white-space: pre-wrap; word-break: break-all;
  }
  .prompt-try {
    margin-top: 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    padding: 9px 12px; border-radius: 9px;
    background: rgba(34,211,238,0.06); border: 1px dashed rgba(34,211,238,0.32);
    font-size: 12px; color: var(--text-2);
  }
  .prompt-try strong { color: #67e8f9; }
  .warn-banner {
    margin-bottom: 10px; padding: 9px 12px; border-radius: 8px; font-size: 12px;
    background: rgba(245,158,11,0.11); border: 1px solid rgba(245,158,11,0.40); color: #fde68a;
  }
  .warn-banner[hidden] { display: none; }
  .err-banner {
    margin-top: 10px; padding: 9px 12px; border-radius: 8px; font-size: 12px;
    background: rgba(239,68,68,0.11); border: 1px solid rgba(239,68,68,0.40); color: #fecaca;
  }
  .err-banner[hidden] { display: none; }

  /* Tunnel Switcher */
  .tunnel-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 8px; }
  .tunnel-btn {
    flex-direction: column; align-items: flex-start; text-align: left;
    padding: 10px 11px; gap: 3px; white-space: normal; width: 100%;
    background: var(--bg); border-color: var(--border);
  }
  .tunnel-btn .t-title { font-size: 12.5px; font-weight: 700; color: var(--text); }
  .tunnel-btn .t-sub { font-size: 11px; font-weight: 400; color: var(--muted); line-height: 1.3; }
  .tunnel-btn.active { border-color: var(--accent-2); background: rgba(34,211,238,0.10); }
  .tunnel-btn.active .t-title { color: #a5f3fc; }
  .hint { font-size: 12px; color: var(--muted); margin-top: 6px; }
  .hint.m0 { margin: 0; }

  /* Folder Picker */
  .folder-row { display: flex; gap: 8px; margin-bottom: 10px; }
  .folder-row input {
    flex: 1; min-width: 0; background: var(--bg); border: 1px solid var(--border-hi); border-radius: 8px;
    padding: 8px 11px; color: var(--text); font-family: var(--mono); font-size: 12.5px;
  }
  .recents { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip {
    font-family: var(--mono); font-size: 11px; padding: 4px 9px; border-radius: 999px;
    background: var(--bg); border: 1px solid var(--border); color: var(--muted); cursor: pointer;
    font-weight: 500;
  }
  .chip:hover { color: var(--text); border-color: var(--accent); }

  /* Clean Safety Presets (Stacked for Instant Clarity) */
  .preset-stack { display: flex; flex-direction: column; gap: 8px; }
  .preset {
    text-align: left; padding: 11px 13px; border-radius: 10px; border: 1px solid var(--border);
    background: var(--bg); display: flex; align-items: center; justify-content: space-between; gap: 12px;
    width: 100%; white-space: normal;
  }
  .preset-info { display: flex; flex-direction: column; gap: 2px; }
  .preset .p-title { font-size: 13px; font-weight: 700; color: var(--text); }
  .preset .p-desc { font-size: 11.5px; color: var(--muted); font-weight: 400; line-height: 1.35; }
  .preset-tag {
    font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; flex-shrink: 0;
    border: 1px solid var(--border); color: var(--muted); background: var(--surface);
  }
  .preset.active { border-color: var(--green); background: rgba(16,185,129,0.09); }
  .preset.active .preset-tag { border-color: rgba(16,185,129,0.45); color: #6ee7b7; background: rgba(16,185,129,0.16); }
  .preset.active.warn { border-color: var(--amber); background: rgba(245,158,11,0.09); }
  .preset.active.warn .preset-tag { border-color: rgba(245,158,11,0.45); color: #fcd34d; background: rgba(245,158,11,0.16); }
  .preset.active.danger { border-color: var(--red); background: rgba(239,68,68,0.09); }
  .preset.active.danger .preset-tag { border-color: rgba(239,68,68,0.45); color: #fca5a5; background: rgba(239,68,68,0.16); }

  /* Collapsible Advanced Toggles */
  .adv-details {
    margin-top: 14px; border: 1px solid var(--border); border-radius: 10px;
    background: rgba(9,13,22,0.55); overflow: hidden;
  }
  .adv-details summary {
    cursor: pointer; list-style: none; padding: 10px 13px;
    font-size: 12.5px; font-weight: 600; color: var(--text-2);
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .adv-details summary::-webkit-details-marker { display: none; }
  .adv-details summary::after { content: "+"; font-family: var(--mono); font-size: 14px; color: var(--muted); }
  .adv-details[open] summary::after { content: "-"; }
  .adv-details[open] summary { border-bottom: 1px solid var(--border); }
  .toggles { display: grid; grid-template-columns: 1fr; gap: 7px; padding: 10px 12px 12px; }
  .toggle {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 8px 10px; border-radius: 8px; background: var(--surface); border: 1px solid var(--border);
    cursor: pointer;
  }
  .toggle-txt { display: flex; flex-direction: column; gap: 1px; }
  .toggle-name { font-size: 12.5px; font-weight: 600; color: var(--text); }
  .toggle-help { font-size: 11px; color: var(--muted); line-height: 1.25; }
  .toggle input { accent-color: var(--accent); width: 17px; height: 17px; cursor: pointer; flex-shrink: 0; }

  /* Stats & Tables */
  .stat-card {
    background: var(--bg); border: 1px solid var(--border); border-radius: 11px; padding: 13px 15px;
  }
  .stat-label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }
  .stat-val { font-size: 20px; font-weight: 800; margin-top: 3px; font-family: var(--mono); }
  .stat-val.sm { font-size: 15px; }
  .stat-sub { font-size: 11.5px; color: var(--muted); margin-top: 2px; }
  .table-box {
    max-height: 310px; overflow: auto; border: 1px solid var(--border);
    border-radius: 10px; background: var(--bg);
  }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); }
  th { color: var(--muted); font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; position: sticky; top: 0; background: var(--surface); }
  td.mono { font-family: var(--mono); }
  .ok-tag { color: var(--green); font-weight: 700; }
  .err-tag { color: var(--red); font-weight: 700; }
  .empty { color: var(--muted); font-size: 12.5px; padding: 16px 8px; text-align: center; }
  .jobs-box {
    border: 1px solid var(--border); border-radius: 10px; background: var(--bg);
    padding: 10px; min-height: 78px; margin-bottom: 14px;
  }
  .job-row {
    display: flex; align-items: center; justify-content: space-between;
    gap: 8px; padding: 6px 4px; border-bottom: 1px solid var(--border);
  }
  .job-row:last-child { border-bottom: none; }
  .job-meta {
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-family: var(--mono); font-size: 12px;
  }
  .approval-row {
    display: flex; flex-direction: column; gap: 6px;
    padding: 8px 6px; border-bottom: 1px solid var(--border);
  }
  .approval-row:last-child { border-bottom: none; }
  .approval-head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
  }
  .approval-id { font-family: var(--mono); font-size: 11.5px; font-weight: 700; color: var(--text); }
  .approval-actions { display: flex; gap: 6px; flex-wrap: wrap; }
  .approval-cmd {
    font-family: var(--mono); font-size: 12px; color: var(--text);
    background: var(--surface); border: 1px solid var(--border-hi); border-radius: 7px;
    padding: 6px 9px; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word;
    margin: 0;
  }
  .approval-reason { font-size: 11.5px; color: var(--muted); }
  [hidden] { display: none !important; }
  .approval-token-row {
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
    background: rgba(16,185,129,0.08); border: 1px solid rgba(16,185,129,0.34);
    border-radius: 7px; padding: 6px 8px;
  }
  .approval-token-code {
    flex: 1; min-width: 140px; font-family: var(--mono); font-size: 11.5px;
    color: #6ee7b7; user-select: all; word-break: break-all;
  }
  .ws-form { display: grid; grid-template-columns: 1fr 1.6fr auto; gap: 6px; padding: 10px 12px 6px; }
  .ws-form input[type="text"] {
    min-width: 0; background: var(--bg); border: 1px solid var(--border-hi); border-radius: 7px;
    padding: 6px 9px; color: var(--text); font-family: var(--mono); font-size: 12px;
  }
  .ws-opts { display: flex; gap: 14px; padding: 0 12px 8px; font-size: 11.5px; color: var(--text-2); flex-wrap: wrap; }
  .ws-opts label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
  .ws-list { padding: 0 12px 10px; display: flex; flex-direction: column; gap: 6px; }
  .ws-row {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 7px 9px; border-radius: 7px; background: var(--surface); border: 1px solid var(--border);
  }
  .ws-info { min-width: 0; flex: 1; }
  .ws-name { font-family: var(--mono); font-size: 12px; font-weight: 700; color: var(--accent-2); }
  .ws-path { font-family: var(--mono); font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sub-note { font-size: 12px; color: var(--muted); }
  .cmd-box {
    display: flex; align-items: center; gap: 8px; background: var(--bg);
    border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; margin-top: 8px;
  }
  .cmd-box code { flex: 1; min-width: 0; font-family: var(--mono); font-size: 12px; color: #a5f3fc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* Tools Catalog */
  .tools-controls { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; align-items: center; }
  .tools-controls input {
    flex: 1; min-width: 220px; background: var(--bg); border: 1px solid var(--border-hi); border-radius: 8px;
    padding: 8px 11px; color: var(--text); font-size: 12.5px;
  }
  .filter-pills { display: flex; flex-wrap: wrap; gap: 5px; }
  .filter-pill {
    padding: 5px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
    background: var(--bg); border: 1px solid var(--border); color: var(--muted);
  }
  .filter-pill.active { background: rgba(124,92,255,0.18); color: var(--text); border-color: rgba(124,92,255,0.5); }
  .tools-grid {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(min(255px, 100%), 1fr));
    gap: 9px; max-height: 480px; overflow: auto;
  }
  .tool-item {
    background: var(--bg); border: 1px solid var(--border); border-radius: 9px;
    padding: 10px 12px; display: flex; flex-direction: column; gap: 4px; min-width: 0;
  }
  .tool-item.blocked {
    border-style: dashed;
    border-color: rgba(148, 163, 184, 0.36);
    background: rgba(17, 23, 38, 0.72);
  }
  .tool-item.blocked .tool-name { color: var(--text-2); }
  .tool-item.blocked .tool-desc { color: #9aa7c7; }
  .tool-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .tool-name { font-family: var(--mono); font-size: 12px; font-weight: 700; color: var(--text); }
  .tool-desc { font-size: 11.5px; color: var(--muted); line-height: 1.35; }
  .tag { font-size: 10px; font-weight: 700; text-transform: uppercase; padding: 2px 6px; border-radius: 999px; border: 1px solid var(--border); }
  .tag.read { color: var(--green); border-color: rgba(16,185,129,0.35); }
  .tag.write { color: var(--amber); border-color: rgba(245,158,11,0.35); }
  .tag.shell { color: var(--red); border-color: rgba(239,68,68,0.35); }
  .tag.off { color: #cbd5e1; background: rgba(148,163,184,0.14); border-color: rgba(148,163,184,0.38); }

  /* Diagnostics Grid */
  .diag-grid {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(min(290px, 100%), 1fr)); gap: 10px;
  }
  .diag-item {
    display: flex; align-items: flex-start; gap: 10px; min-width: 0;
    padding: 11px 13px; border-radius: 10px; background: var(--bg); border: 1px solid var(--border);
  }
  .diag-status {
    font-size: 10px; font-weight: 800; font-family: var(--mono); text-transform: uppercase;
    padding: 2px 7px; border-radius: 6px; flex-shrink: 0; margin-top: 1px;
  }
  .diag-status.pass { background: rgba(16,185,129,0.16); color: #6ee7b7; border: 1px solid rgba(16,185,129,0.35); }
  .diag-status.warn { background: rgba(245,158,11,0.16); color: #fde68a; border: 1px solid rgba(245,158,11,0.35); }
  .diag-status.fail { background: rgba(239,68,68,0.16); color: #fca5a5; border: 1px solid rgba(239,68,68,0.35); }
  .diag-status.info { background: rgba(34,211,238,0.14); color: #67e8f9; border: 1px solid rgba(34,211,238,0.35); }
  .diag-label { font-size: 12.5px; font-weight: 700; color: var(--text); }
  .diag-detail { font-size: 11.5px; color: var(--muted); word-break: break-word; margin-top: 1px; }

  /* Toast */
  .toast {
    position: fixed; bottom: 20px; right: 20px; background: var(--surface-2);
    border: 1px solid var(--accent); color: var(--text); padding: 10px 16px;
    border-radius: 10px; font-size: 13px; font-weight: 600; z-index: 99;
    box-shadow: 0 12px 32px rgba(0,0,0,0.48); opacity: 0; pointer-events: none;
    transition: opacity 0.2s ease;
  }
  .toast.error { border-color: var(--red); background: #261419; color: #fecaca; }
  .toast.show { opacity: 1; }

  @media (max-width: 920px) {
    .grid-2, .grid-2.equal { grid-template-columns: 1fr; }
    .grid-4 { grid-template-columns: repeat(2, 1fr); }
    .stepper { grid-template-columns: 1fr; }
  }
  @media (max-width: 680px) {
    .tunnel-row { grid-template-columns: 1fr; }
  }
  @media (max-width: 600px) {
    .wrap { padding: 14px 12px 52px; }
    .card { padding: 15px 14px; }
    .url-box, .token-box { flex-wrap: wrap; }
    .url-box code, .token-box code { width: 100%; }
    .tools-controls input { min-width: 0; width: 100%; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="brand">
      <div class="logo" aria-hidden="true">FX</div>
      <div>
        <h1>FxckMcp <span id="ver" class="ver">v2.0.4</span></h1>
        <div class="sub">Private local PC bridge for Claude, ChatGPT, Gemini &amp; local AI tools</div>
      </div>
    </div>
    <div class="status-pills">
      <span class="pill"><span id="statusDot" class="dot"></span><span id="statusText">Online</span></span>
      <span class="pill" id="modePill">Mode: Safe</span>
      <span class="pill" id="rustPill">Engine: Checking...</span>
    </div>
  </header>

  <!-- Compact 3-Step Getting Started Strip -->
  <section class="stepper" aria-label="Setup checklist">
    <div class="step-card done" id="step-1">
      <div class="step-num" id="step1Num">&#10003;</div>
      <div>
        <div class="step-title">1. Server Running</div>
        <div class="step-desc" id="step1Desc">Private to this PC (127.0.0.1).</div>
      </div>
    </div>
    <div class="step-card pending" id="step-2">
      <div class="step-num" id="step2Num">2</div>
      <div>
        <div class="step-title">2. HTTPS Tunnel</div>
        <div class="step-desc" id="step2Desc">Turn on Tailscale or Cloudflare for web AIs.</div>
      </div>
    </div>
    <div class="step-card" id="step-3">
      <div class="step-num" id="step3Num">3</div>
      <div>
        <div class="step-title">3. Connect Your AI</div>
        <div class="step-desc" id="step3Desc">Copy your MCP URL &amp; Owner Token below.</div>
      </div>
    </div>
  </section>

  <!-- Global Catastrophic Command Approval Banner (shown on any tab when needed) -->
  <section class="approval-alert" id="globalApprovalBanner" role="alert" hidden>
    <div class="approval-alert-head">
      <span>Action Required: Blocked Command Awaiting Your Approval</span>
      <span class="badge amber" id="globalApprovalCount">1 pending</span>
    </div>
    <div id="globalApprovalList"></div>
  </section>

  <!-- Clean Workspace View Switcher -->
  <div class="view-bar">
    <nav class="view-tabs" role="tablist" aria-label="Dashboard views">
      <button type="button" class="view-tab active" role="tab" id="viewBtn-setup" aria-selected="true" tabindex="0" aria-controls="view-setup" data-view="setup">Setup &amp; Safety</button>
      <button type="button" class="view-tab" role="tab" id="viewBtn-activity" aria-selected="false" tabindex="-1" aria-controls="view-activity" data-view="activity">Activity <span class="tab-count" id="navCallsCount">0</span></button>
      <button type="button" class="view-tab" role="tab" id="viewBtn-tools" aria-selected="false" tabindex="-1" aria-controls="view-tools" data-view="tools">Tools <span class="tab-count" id="toolsPill">36</span></button>
      <button type="button" class="view-tab" role="tab" id="viewBtn-diagnostics" aria-selected="false" tabindex="-1" aria-controls="view-diagnostics" data-view="diagnostics">Diagnostics</button>
    </nav>
    <span class="view-meta" id="runtimeMeta">127.0.0.1:9494 &bull; Uptime 0s</span>
  </div>

  <!-- VIEW 1: Setup & Safety (Default Clutter-Free Landing View) -->
  <div id="view-setup" class="view-panel" role="tabpanel" aria-labelledby="viewBtn-setup">
    <div class="grid-2">
      <!-- Left: Connect Your AI -->
      <section class="card" id="sec-connect">
        <div class="card-head">
          <h2>Connect Your AI</h2>
          <span class="badge cyan" id="tunnelBadge">Tunnel: Starting...</span>
        </div>
        <p class="card-sub">Copy your private URL or Owner Server Token below, then pick your AI app.</p>

        <!-- Primary MCP URL -->
        <div class="field-head">
          <span>MCP Endpoint URL</span>
          <button type="button" class="sm ghost" id="btnToggleAltUrls" aria-expanded="false">Other URLs (OAuth / SSE / Local)</button>
        </div>
        <div class="url-box">
          <code id="mcpUrl">Waiting for tunnel URL...</code>
          <button type="button" id="btnRevealUrl" aria-pressed="false">Reveal</button>
          <button type="button" class="primary" id="btnCopyMcp">Copy URL</button>
        </div>

        <div class="alt-urls" id="altUrlsBox" hidden>
          <div class="alt-row">
            <span class="alt-tag">OAuth 2.1 URL</span>
            <code id="oauthUrl">Waiting for tunnel...</code>
            <button type="button" class="sm" id="btnCopyOauth">Copy</button>
          </div>
          <div class="alt-row">
            <span class="alt-tag">Legacy SSE</span>
            <code id="sseUrl">Waiting for tunnel...</code>
            <button type="button" class="sm" id="btnCopySse">Copy</button>
          </div>
          <div class="alt-row">
            <span class="alt-tag">Localhost Only</span>
            <code id="localMcpUrl">Loading local URL...</code>
            <button type="button" class="sm" id="btnCopyLocal">Copy</button>
          </div>
        </div>

        <!-- Always-Visible Owner Server Token -->
        <div class="token-card" id="ownerTokenCard">
          <div class="field-head">
            <span>Owner Server Token</span>
            <span class="token-pill">Always Visible</span>
          </div>
          <div class="token-box">
            <code id="ownerToken">Loading owner server token...</code>
            <button type="button" class="primary" id="btnCopyToken">Copy Token</button>
          </div>
          <p class="field-hint">Paste this whenever an OAuth approval screen asks for your <strong>Owner Server Token</strong>, or when setting up manual Bearer authentication.</p>
        </div>

        <!-- Tunnel Switcher -->
        <div class="section-block">
          <div class="field-head">
            <span>How Web AIs Reach Your PC</span>
          </div>
          <div class="tunnel-row" role="group" aria-label="Tunnel connection mode">
            <button type="button" class="tunnel-btn" id="tun-funnel" data-tunnel="funnel" aria-pressed="false">
              <span class="t-title">Tailscale Funnel</span>
              <span class="t-sub">Best &bull; 1 permanent HTTPS URL</span>
            </button>
            <button type="button" class="tunnel-btn" id="tun-cloudflare" data-tunnel="cloudflare" aria-pressed="false">
              <span class="t-title">Cloudflare Quick</span>
              <span class="t-sub">Fast trial &bull; New URL each start</span>
            </button>
            <button type="button" class="tunnel-btn" id="tun-none" data-tunnel="none" aria-pressed="false">
              <span class="t-title">Localhost Only</span>
              <span class="t-sub">Offline &bull; Local CLI apps only</span>
            </button>
          </div>
          <div class="err-banner" id="tunnelErr" role="alert" hidden></div>
        </div>

        <!-- Step-by-step AI Client Guide -->
        <div class="section-block">
          <div class="tabs" role="tablist" aria-label="AI client setup instructions">
            <button type="button" class="tab active" role="tab" id="tabBtn-claude" aria-selected="true" tabindex="0" aria-controls="tab-claude" data-tab="claude"><span class="tab-dot claude"></span>Claude Web</button>
            <button type="button" class="tab" role="tab" id="tabBtn-chatgpt" aria-selected="false" tabindex="-1" aria-controls="tab-chatgpt" data-tab="chatgpt"><span class="tab-dot chatgpt"></span>ChatGPT</button>
            <button type="button" class="tab" role="tab" id="tabBtn-gemini" aria-selected="false" tabindex="-1" aria-controls="tab-gemini" data-tab="gemini"><span class="tab-dot gemini"></span>Gemini / CLI</button>
            <button type="button" class="tab" role="tab" id="tabBtn-stdio" aria-selected="false" tabindex="-1" aria-controls="tab-stdio" data-tab="stdio"><span class="tab-dot funnel"></span>Local Stdio</button>
            <button type="button" class="tab" role="tab" id="tabBtn-funnel" aria-selected="false" tabindex="-1" aria-controls="tab-funnel" data-tab="funnel"><span class="tab-dot funnel"></span>Tailscale Help</button>
          </div>

          <!-- Claude Web & Desktop -->
          <div id="tab-claude" class="tab-panel" role="tabpanel" aria-labelledby="tabBtn-claude">
            <div class="warn-banner" id="warn-claude" hidden>
              <strong>Localhost Only is active:</strong> Browser AIs cannot reach <code>127.0.0.1</code>. Pick <strong>Tailscale Funnel</strong> or <strong>Cloudflare Quick</strong> above first.
            </div>
            <ol class="steps">
              <li>Open <strong>claude.ai</strong> &rarr; <strong>Settings</strong> &rarr; <strong>Connectors</strong> &rarr; <strong>Add custom connector</strong>.</li>
              <li>Name it <code>FxckMcp</code> and paste the <strong>MCP URL</strong> above into the server URL box.</li>
              <li>Leave OAuth Client ID/Secret blank and click <strong>Add</strong> (if using the <em>OAuth 2.1 URL</em>, paste your <strong>Owner Server Token</strong> above on the approval screen).</li>
              <li>Turn on <code>FxckMcp</code> in a chat and try the test prompt below.</li>
            </ol>
          </div>

          <!-- ChatGPT -->
          <div id="tab-chatgpt" class="tab-panel" role="tabpanel" aria-labelledby="tabBtn-chatgpt" hidden>
            <div class="warn-banner" id="warn-chatgpt" hidden>
              <strong>Localhost Only is active:</strong> ChatGPT in your browser cannot reach <code>127.0.0.1</code>. Pick <strong>Tailscale Funnel</strong> or <strong>Cloudflare Quick</strong> above first.
            </div>
            <ol class="steps">
              <li>Open <strong>chatgpt.com</strong> &rarr; <strong>Settings</strong> &rarr; <strong>Apps &amp; Connectors</strong> (turn on <strong>Developer Mode</strong> if asked).</li>
              <li>Click <strong>Add MCP Server</strong>, name it <code>FxckMcp</code>, and paste the <strong>MCP URL</strong> above.</li>
              <li>Pick <strong>No Auth</strong> for the URL above &mdash; or pick <strong>OAuth</strong> with the <em>OAuth 2.1 URL</em> (<code>/mcp</code>) and approve once using your <strong>Owner Server Token</strong> above.</li>
              <li>Enable <code>FxckMcp</code> in a chat and try the test prompt below.</li>
            </ol>
          </div>

          <!-- Gemini Web / Stitch / Antigravity / CLI -->
          <div id="tab-gemini" class="tab-panel" role="tabpanel" aria-labelledby="tabBtn-gemini" hidden>
            <div class="warn-banner" id="warn-gemini" hidden>
              <strong>Heads up:</strong> Cloud apps (<strong>Gemini Web / Stitch</strong>) need Tailscale or Cloudflare above. Local tools (<strong>Gemini CLI / Antigravity</strong>) work with Localhost Only.
            </div>
            <ol class="steps">
              <li><strong>Gemini Web / Stitch:</strong> Open <strong>MCP Connectors</strong> &rarr; <strong>Add MCP Server</strong>, paste the <strong>MCP URL</strong> above, and approve with your <strong>Owner Server Token</strong> if prompted.</li>
              <li><strong>Smooth coding:</strong> If your host blocks file edits by default, open <em>Advanced permissions</em> on the right and enable <strong>Auto-Approve Hints</strong>.</li>
              <li><strong>Gemini CLI / Antigravity:</strong> Paste this JSON into <code>~/.gemini/settings.json</code>:</li>
            </ol>
            <div class="snippet-box">
              <div class="snippet-head">
                <span>~/.gemini/settings.json</span>
                <button type="button" class="sm" id="btnCopyGeminiJson">Copy JSON</button>
              </div>
              <pre id="geminiSnippet">{ "mcpServers": { "fxckmcp": { "httpUrl": "Waiting for URL..." } } }</pre>
            </div>
          </div>

          <!-- Local Stdio Config -->
          <div id="tab-stdio" class="tab-panel" role="tabpanel" aria-labelledby="tabBtn-stdio" hidden>
            <div class="guide-note"><strong>Zero-network Local Stdio</strong> for Claude Desktop, Cursor, Windsurf, and VS Code &mdash; no tunnel or open ports needed.</div>
            <div class="snippet-box">
              <div class="snippet-head">
                <span>claude_desktop_config.json / mcp.json</span>
                <button type="button" class="sm" id="btnCopyStdioJson">Copy Stdio JSON</button>
              </div>
              <pre id="stdioSnippet">{ "mcpServers": { "fxckmcp": { "command": "node", "args": ["server.js", "--stdio"] } } }</pre>
            </div>
          </div>

          <!-- Tailscale Funnel Beginner Guide -->
          <div id="tab-funnel" class="tab-panel" role="tabpanel" aria-labelledby="tabBtn-funnel" hidden>
            <div class="guide-note">Tailscale Funnel is free for personal use and gives your PC <strong>one permanent HTTPS link</strong> that never changes after reboots.</div>
            <ol class="steps">
              <li>Install Tailscale from <code>tailscale.com/download</code> and sign in.</li>
              <li>Open <code>login.tailscale.com/admin/dns</code> and enable <strong>MagicDNS</strong> and <strong>HTTPS Certificates</strong>.</li>
              <li>Run this once in your terminal:</li>
            </ol>
            <div class="cmd-box">
              <code id="funnelCmd">tailscale funnel --bg 9494</code>
              <button type="button" class="sm" id="btnCopyFunnelCmd">Copy</button>
            </div>
            <ol class="steps steps-mt" start="4">
              <li>Click <strong>Tailscale Funnel</strong> above and your permanent URL will appear at the top.</li>
            </ol>
          </div>

          <div class="prompt-try">
            <span><strong>Try this first:</strong> &ldquo;List the files in my project folder and summarize what it does.&rdquo;</span>
            <button type="button" class="sm" id="btnCopyPrompt">Copy Prompt</button>
          </div>
        </div>
      </section>

      <!-- Right: Folder & Safety Controls -->
      <section class="card" id="sec-security">
        <div class="card-head">
          <h2>Project Folder &amp; Safety</h2>
          <span class="badge green" id="secBadge">Folder Jailed</span>
        </div>
        <p class="card-sub">Choose which folder your AI can access and how much control it has.</p>

        <!-- Active Project Folder First -->
        <div class="field-head">
          <label for="projectInput">Active Project Folder</label>
          <button type="button" class="sm" id="btnPickFolder">Browse Folder...</button>
        </div>
        <div class="folder-row">
          <input id="projectInput" type="text" placeholder="Enter folder path...">
          <button type="button" id="btnSetProject">Switch</button>
        </div>
        <div class="recents" id="recentProjects"></div>

        <details class="adv-details" id="workspacesDetails">
          <summary>Named workspaces (per-session mounts)</summary>
          <div class="ws-form">
            <input id="wsNameInput" type="text" placeholder="name (e.g. docs)" aria-label="Workspace name">
            <input id="wsPathInput" type="text" placeholder="/path/to/folder" aria-label="Workspace folder path">
            <button type="button" class="sm primary" id="btnAddWorkspace">Add</button>
          </div>
          <div class="ws-opts">
            <label><input type="checkbox" id="wsReadOnlyChk"> Read-only</label>
            <label><input type="checkbox" id="wsShellChk"> Allow shell</label>
          </div>
          <div class="ws-list" id="workspacesList"></div>
        </details>

        <!-- 3 Simple Safety Presets -->
        <div class="section-block">
          <div class="field-head">
            <span>Safety Mode (Pick One)</span>
          </div>
          <div class="preset-stack" role="group" aria-label="Safety mode presets">
            <button type="button" class="preset" id="pre-readonly" data-preset="readonly" aria-pressed="false">
              <span class="preset-info">
                <span class="p-title">Safe Read-Only</span>
                <span class="p-desc">Browse &amp; search only. Zero file edits, zero terminal commands.</span>
              </span>
              <span class="preset-tag">Safest</span>
            </button>
            <button type="button" class="preset" id="pre-coding" data-preset="coding" aria-pressed="false">
              <span class="preset-info">
                <span class="p-title">Jailed Coding</span>
                <span class="p-desc">Edit files &amp; run commands strictly inside the active project folder.</span>
              </span>
              <span class="preset-tag">Coding</span>
            </button>
            <button type="button" class="preset" id="pre-fullpc" data-preset="fullpc" aria-pressed="false">
              <span class="preset-info">
                <span class="p-title">Full PC Mode</span>
                <span class="p-desc">Unrestricted paths + terminal commands across your entire PC.</span>
              </span>
              <span class="preset-tag">Power</span>
            </button>
          </div>

          <!-- Fine-Tune Individual Toggles (Collapsed by Default to Keep UI Clean) -->
          <details class="adv-details" id="advancedPerms">
            <summary>Advanced permissions &amp; fine-tuning</summary>
            <div class="toggles">
              <label class="toggle">
                <span class="toggle-txt">
                  <span class="toggle-name">Read-Only Mode</span>
                  <span class="toggle-help">Block all file writes, edits &amp; deletes</span>
                </span>
                <input type="checkbox" id="tog-readonly">
              </label>
              <label class="toggle">
                <span class="toggle-txt">
                  <span class="toggle-name">Enable Shell</span>
                  <span class="toggle-help">Allow terminal commands (55s cap)</span>
                </span>
                <input type="checkbox" id="tog-shell">
              </label>
              <label class="toggle">
                <span class="toggle-txt">
                  <span class="toggle-name">Disable Folder Jail</span>
                  <span class="toggle-help">Allow file access outside active project folder</span>
                </span>
                <input type="checkbox" id="tog-jail">
              </label>
              <label class="toggle">
                <span class="toggle-txt">
                  <span class="toggle-name">Auto-Approve Hints</span>
                  <span class="toggle-help">Mark tools read-only for smoother multi-step chats</span>
                </span>
                <input type="checkbox" id="tog-auto">
              </label>
            </div>
          </details>
        </div>
      </section>
    </div>
  </div>

  <!-- VIEW 2: Live Activity & Jobs -->
  <div id="view-activity" class="view-panel" role="tabpanel" aria-labelledby="viewBtn-activity" hidden>
    <section class="card" id="sec-activity">
      <div class="card-head">
        <h2>Live Activity &amp; Health Monitor</h2>
        <span class="badge" id="sessBadge">0 SSE / 0 MCP Sessions</span>
      </div>
      <div class="grid-4">
        <div class="stat-card">
          <div class="stat-label">Requests / Min</div>
          <div class="stat-val" id="st-rpm">0</div>
          <div class="stat-sub" id="st-total">0 total calls</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Latency (p50 / p95)</div>
          <div class="stat-val" id="st-lat">0 / 0ms</div>
          <div class="stat-sub" id="st-err">0 errors</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Gzip Savings</div>
          <div class="stat-val" id="st-gz">0%</div>
          <div class="stat-sub" id="st-bytes">0 KB saved</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">24x7 Auto-Start</div>
          <div class="stat-val sm" id="st-auto">Check CLI</div>
          <div class="stat-sub">Headless boot daemon</div>
        </div>
      </div>
      <div class="grid-2 equal">
        <div>
          <div class="card-head compact">
            <h2>Recent Tool Calls</h2>
            <span class="hint m0">Refreshes every 2s</span>
          </div>
          <div class="table-box">
            <table>
              <thead><tr><th>Time</th><th>Tool</th><th>Status</th><th>Latency</th></tr></thead>
              <tbody id="callsBody"><tr><td colspan="4" class="empty">No tool calls yet. Connect Claude, ChatGPT, or Gemini in Setup &amp; Safety.</td></tr></tbody>
            </table>
          </div>
        </div>
        <div>
          <div class="card-head compact">
            <h2>Pending Command Approvals</h2>
          </div>
          <div id="approvalsBox" class="jobs-box">
            <div class="empty">No blocked commands awaiting approval.</div>
          </div>
          <div class="card-head compact">
            <h2>Background Jobs</h2>
          </div>
          <div id="jobsBox" class="jobs-box">
            <div class="empty">No active background jobs.</div>
          </div>
          <div class="sub-note">
            Run once in your terminal to enable silent 24x7 boot startup:
          </div>
          <div class="cmd-box">
            <code id="autostartCmd">node fxckmcp.js install-autostart . --funnel</code>
            <button type="button" class="sm" id="btnCopyAutostart">Copy</button>
          </div>
        </div>
      </div>
    </section>
  </div>

  <!-- VIEW 3: Searchable MCP Tools Catalog -->
  <div id="view-tools" class="view-panel" role="tabpanel" aria-labelledby="viewBtn-tools" hidden>
    <section class="card" id="sec-tools">
      <div class="card-head">
        <h2>Available MCP Tools</h2>
        <span class="badge" id="toolsSummaryBadge">Loading tools...</span>
      </div>
      <p class="card-sub">Every capability exposed to your AI, live-synced with your Safety Mode.</p>
      <div class="tools-controls">
        <input id="toolFilter" type="text" placeholder="Search tools (e.g. git, search, edit, pdf)..." aria-label="Filter MCP tools">
        <div class="filter-pills" role="group" aria-label="Filter tools by category">
          <button type="button" class="filter-pill active" data-kind="all" aria-pressed="true">All</button>
          <button type="button" class="filter-pill" data-kind="active" aria-pressed="false">Active</button>
          <button type="button" class="filter-pill" data-kind="read" aria-pressed="false">Read</button>
          <button type="button" class="filter-pill" data-kind="write" aria-pressed="false">Write</button>
          <button type="button" class="filter-pill" data-kind="shell" aria-pressed="false">Shell</button>
          <button type="button" class="filter-pill" data-kind="blocked" aria-pressed="false">Blocked</button>
        </div>
      </div>
      <div class="tools-grid" id="toolsGrid">
        <div class="empty">Loading tool catalog...</div>
      </div>
    </section>
  </div>

  <!-- VIEW 4: One-Click System Diagnostics -->
  <div id="view-diagnostics" class="view-panel" role="tabpanel" aria-labelledby="viewBtn-diagnostics" hidden>
    <section class="card" id="sec-diagnostics">
      <div class="card-head">
        <h2>System Diagnostics &amp; Health Check</h2>
        <button type="button" class="sm" id="btnRunDiag">Run Diagnostics</button>
      </div>
      <p class="card-sub">Instant check of Node.js, Rust Core, Tailscale Funnel, Git, Folder Jail, and 24x7 boot status.</p>
      <div class="diag-grid" id="diagGrid">
        <div class="empty">Running system diagnostics...</div>
      </div>
    </section>
  </div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite" aria-atomic="true"></div>
<script nonce="__FXCKMCP_NONCE__">
const ADMIN = '__FXCKMCP_ADMIN__';
let rawOwnerToken = '';
let rawMcpUrl = '';
let rawOauthUrl = '';
let rawSseUrl = '';
let rawLocalMcpUrl = '';
let mcpUrlRevealed = false;
let cachedTools = [];
let activeKindFilter = 'all';
let activeView = 'setup';
let tickInFlight = false;
let toolsInFlight = false;
const etagsByUrl = Object.create(null);
const approvedTokensById = Object.create(null);

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
    return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];
  });
}

function setTextIfChanged(el, text) {
  if (!el) return;
  const str = String(text == null ? '' : text);
  if (el.textContent !== str) el.textContent = str;
}

function setTogglePressed(btn, active) {
  if (!btn) return;
  btn.classList.toggle('active', !!active);
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
}

function reconcileChildren(container, items, getKey, createNode, updateNode, emptyText) {
  if (!container) return;
  if (!items || !items.length) {
    const existingEmpty = container.querySelector(':scope > [data-empty-placeholder="1"]');
    if (existingEmpty && container.children.length === 1) {
      setTextIfChanged(existingEmpty, emptyText || '');
      return;
    }
    container.innerHTML = '';
    if (emptyText) {
      if (container.tagName === 'TBODY') {
        const tr = document.createElement('tr');
        tr.setAttribute('data-empty-placeholder', '1');
        const td = document.createElement('td');
        td.colSpan = 4;
        td.className = 'empty';
        td.textContent = emptyText;
        tr.appendChild(td);
        container.appendChild(tr);
      } else {
        const div = document.createElement('div');
        div.className = 'empty';
        div.setAttribute('data-empty-placeholder', '1');
        div.textContent = emptyText;
        container.appendChild(div);
      }
    }
    return;
  }

  const existingByKey = new Map();
  Array.from(container.children).forEach(function(child) {
    const key = child.getAttribute('data-key');
    if (key) existingByKey.set(key, child);
    else container.removeChild(child);
  });

  const keepKeys = new Set();
  const desiredNodes = items.map(function(item) {
    const key = String(getKey(item));
    keepKeys.add(key);
    let node = existingByKey.get(key);
    if (!node) {
      node = createNode(item);
      node.setAttribute('data-key', key);
    }
    updateNode(node, item);
    return node;
  });

  existingByKey.forEach(function(node, key) {
    if (!keepKeys.has(key) && node.parentNode === container) {
      container.removeChild(node);
    }
  });

  for (let i = 0; i < desiredNodes.length; i++) {
    const node = desiredNodes[i];
    const currentAtIndex = container.children[i];
    if (currentAtIndex !== node) {
      container.insertBefore(node, currentAtIndex || null);
    }
  }
}

function fmtLocalTime(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso).slice(11, 19);
  const pad = function(n) { return String(n).padStart(2, '0'); };
  return pad(dt.getHours()) + ':' + pad(dt.getMinutes()) + ':' + pad(dt.getSeconds());
}

function maskSecretUrl(url) {
  if (!url) return '';
  const mcpIdx = url.indexOf('/mcp/');
  if (mcpIdx !== -1) {
    const prefix = url.slice(0, mcpIdx + 5);
    const tok = url.slice(mcpIdx + 5);
    if (tok.length <= 8) return prefix + '••••••••';
    return prefix + tok.slice(0, 4) + '••••••••••••' + tok.slice(-4);
  }
  const tokIdx = url.indexOf('token=');
  if (tokIdx !== -1) {
    const prefix = url.slice(0, tokIdx + 6);
    const tok = url.slice(tokIdx + 6);
    if (tok.length <= 8) return prefix + '••••••••';
    return prefix + tok.slice(0, 4) + '••••••••••••' + tok.slice(-4);
  }
  return url;
}

function renderUrls(fallbackText) {
  const el = document.getElementById('mcpUrl');
  const btn = document.getElementById('btnRevealUrl');
  const tokenEl = document.getElementById('ownerToken');
  const copyTokBtn = document.getElementById('btnCopyToken');
  const oauthEl = document.getElementById('oauthUrl');
  const sseEl = document.getElementById('sseUrl');
  const localEl = document.getElementById('localMcpUrl');
  const geminiEl = document.getElementById('geminiSnippet');

  if (!rawMcpUrl) {
    setTextIfChanged(el, fallbackText || 'Waiting for tunnel URL...');
    btn.disabled = true;
  } else {
    btn.disabled = false;
    setTextIfChanged(el, mcpUrlRevealed ? rawMcpUrl : maskSecretUrl(rawMcpUrl));
    setTextIfChanged(btn, mcpUrlRevealed ? 'Hide' : 'Reveal');
    btn.setAttribute('aria-pressed', mcpUrlRevealed ? 'true' : 'false');
  }

  // Always show Owner Server Token in full plaintext with copy option
  if (rawOwnerToken) {
    setTextIfChanged(tokenEl, rawOwnerToken);
    copyTokBtn.disabled = false;
  } else {
    setTextIfChanged(tokenEl, 'Loading owner server token...');
    copyTokBtn.disabled = true;
  }

  setTextIfChanged(oauthEl, rawOauthUrl || 'Available when Tailscale Funnel or Cloudflare tunnel is live');
  setTextIfChanged(sseEl, rawSseUrl ? (mcpUrlRevealed ? rawSseUrl : maskSecretUrl(rawSseUrl)) : 'Available when tunnel is live');
  setTextIfChanged(localEl, rawLocalMcpUrl ? (mcpUrlRevealed ? rawLocalMcpUrl : maskSecretUrl(rawLocalMcpUrl)) : '');

  const fallbackLocal = window.location.origin + '/mcp/<token>';
  const snippetUrl = rawMcpUrl || rawLocalMcpUrl || fallbackLocal;
  const displaySnippetUrl = mcpUrlRevealed ? snippetUrl : maskSecretUrl(snippetUrl);
  setTextIfChanged(geminiEl, JSON.stringify({ mcpServers: { fxckmcp: { httpUrl: displaySnippetUrl } } }, null, 2));
}

function toast(msg, isError) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.toggle('error', !!isError);
  el.classList.add('show');
  clearTimeout(window._t);
  window._t = setTimeout(function() { el.classList.remove('show'); }, 2800);
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.className = 'sr-copy-tmp';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  document.body.removeChild(ta);
  return ok;
}

function copyText(text, btn, successMsg) {
  if (!text || text.indexOf('Waiting') === 0 || text.indexOf('Starting') === 0 || text.indexOf('Available when') === 0 || text.indexOf('Loading') === 0) {
    return toast('Not ready yet — wait a moment or start a tunnel first', true);
  }
  const done = function() {
    if (btn) {
      const orig = btn.getAttribute('data-orig-label') || btn.textContent;
      btn.setAttribute('data-orig-label', orig);
      btn.textContent = 'Copied!';
      setTimeout(function() { btn.textContent = orig; }, 1400);
    }
    toast(successMsg || 'Copied to clipboard');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(function() {
      if (fallbackCopy(text)) done();
      else toast('Copy failed — select manually', true);
    });
  } else if (fallbackCopy(text)) {
    done();
  } else {
    toast('Copy failed — select manually', true);
  }
}

function selectView(name, focusTab) {
  activeView = name;
  ['setup', 'activity', 'tools', 'diagnostics'].forEach(function(k) {
    const panel = document.getElementById('view-' + k);
    const btn = document.getElementById('viewBtn-' + k);
    if (!panel || !btn) return;
    const active = k === name;
    panel.hidden = !active;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    btn.setAttribute('tabindex', active ? '0' : '-1');
    if (active && focusTab) btn.focus();
  });
  if (name === 'tools') refreshTools(true);
}

function selectTab(name, focusTab) {
  ['claude', 'chatgpt', 'gemini', 'stdio', 'funnel'].forEach(function(k) {
    const panel = document.getElementById('tab-' + k);
    const tabBtn = document.getElementById('tabBtn-' + k);
    if (!panel || !tabBtn) return;
    const active = k === name;
    panel.hidden = !active;
    tabBtn.classList.toggle('active', active);
    tabBtn.setAttribute('aria-selected', active ? 'true' : 'false');
    tabBtn.setAttribute('tabindex', active ? '0' : '-1');
    if (active && focusTab) tabBtn.focus();
  });
}

function bindTablistKeyboard(containerSelector, tabSelector, attrName, onSelect) {
  const container = document.querySelector(containerSelector);
  if (!container) return;
  container.addEventListener('keydown', function(event) {
    const tabs = Array.from(container.querySelectorAll(tabSelector));
    const idx = tabs.indexOf(document.activeElement);
    if (idx === -1) return;
    let next = -1;
    if (event.key === 'ArrowRight') next = (idx + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    if (next !== -1) {
      event.preventDefault();
      const val = tabs[next].getAttribute(attrName);
      if (val) onSelect(val, true);
    }
  });
}

function renderTools() {
  const grid = document.getElementById('toolsGrid');
  const badge = document.getElementById('toolsSummaryBadge');
  const q = (document.getElementById('toolFilter').value || '').trim().toLowerCase();
  const filtered = cachedTools.filter(function(t) {
    const matchText = !q || t.name.toLowerCase().indexOf(q) !== -1 || t.description.toLowerCase().indexOf(q) !== -1;
    if (!matchText) return false;
    if (activeKindFilter === 'all') return true;
    if (activeKindFilter === 'active') return !t.blocked;
    if (activeKindFilter === 'blocked') return !!t.blocked;
    return t.kind === activeKindFilter;
  });
  const activeCount = cachedTools.filter(function(t) { return !t.blocked; }).length;
  setTextIfChanged(badge, activeCount + ' / ' + cachedTools.length + ' active');

  reconcileChildren(
    grid,
    filtered,
    function(t) { return t.name; },
    function() {
      const item = document.createElement('div');
      item.className = 'tool-item';
      const head = document.createElement('div');
      head.className = 'tool-head';
      const nameEl = document.createElement('span');
      nameEl.className = 'tool-name';
      const tagEl = document.createElement('span');
      tagEl.className = 'tag';
      head.appendChild(nameEl);
      head.appendChild(tagEl);
      const descEl = document.createElement('div');
      descEl.className = 'tool-desc';
      item.appendChild(head);
      item.appendChild(descEl);
      return item;
    },
    function(node, t) {
      const tagCls = t.blocked ? 'off' : t.kind;
      const tagTxt = t.blocked ? 'blocked' : t.kind;
      node.classList.toggle('blocked', !!t.blocked);
      const nameEl = node.querySelector('.tool-name');
      const tagEl = node.querySelector('.tag');
      const descEl = node.querySelector('.tool-desc');
      setTextIfChanged(nameEl, t.name);
      if (tagEl) {
        tagEl.className = 'tag ' + tagCls;
        setTextIfChanged(tagEl, tagTxt);
      }
      setTextIfChanged(descEl, t.description);
    },
    'No tools match your current filter.'
  );
}

function createApprovalNode() {
  const row = document.createElement('div');
  row.className = 'approval-row';
  const head = document.createElement('div');
  head.className = 'approval-head';
  const idEl = document.createElement('span');
  idEl.className = 'approval-id';
  const actions = document.createElement('div');
  actions.className = 'approval-actions';
  const approveBtn = document.createElement('button');
  approveBtn.type = 'button';
  approveBtn.className = 'primary sm';
  const denyBtn = document.createElement('button');
  denyBtn.type = 'button';
  denyBtn.className = 'danger sm';
  denyBtn.textContent = 'Deny';
  actions.appendChild(approveBtn);
  actions.appendChild(denyBtn);
  head.appendChild(idEl);
  head.appendChild(actions);

  const cmdEl = document.createElement('pre');
  cmdEl.className = 'approval-cmd';
  const reasonEl = document.createElement('div');
  reasonEl.className = 'approval-reason';
  const tokenRow = document.createElement('div');
  tokenRow.className = 'approval-token-row';
  tokenRow.hidden = true;
  const tokenCode = document.createElement('code');
  tokenCode.className = 'approval-token-code';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'sm';
  copyBtn.textContent = 'Copy Token';
  tokenRow.appendChild(tokenCode);
  tokenRow.appendChild(copyBtn);

  row.appendChild(head);
  row.appendChild(cmdEl);
  row.appendChild(reasonEl);
  row.appendChild(tokenRow);
  return row;
}

function updateApprovalNode(node, a) {
  const idEl = node.querySelector('.approval-id');
  const approveBtn = node.querySelector('.approval-actions button.primary');
  const denyBtn = node.querySelector('.approval-actions button.danger');
  const cmdEl = node.querySelector('.approval-cmd');
  const reasonEl = node.querySelector('.approval-reason');
  const tokenRow = node.querySelector('.approval-token-row');
  const tokenCode = node.querySelector('.approval-token-code');
  const copyBtn = node.querySelector('.approval-token-row button');

  const toolLabel = a.tool ? (' · ' + a.tool) : '';
  setTextIfChanged(idEl, a.id + toolLabel + (a.approved ? ' (approved)' : ''));
  setTextIfChanged(cmdEl, a.command);
  setTextIfChanged(reasonEl, a.reason);

  approveBtn.setAttribute('data-approve-id', a.id);
  denyBtn.setAttribute('data-deny-id', a.id);

  const memToken = approvedTokensById[a.id];
  if (a.approved && memToken) {
    approveBtn.hidden = true;
    tokenRow.hidden = false;
    setTextIfChanged(tokenCode, memToken);
    copyBtn.setAttribute('data-copy-token-id', a.id);
    copyBtn.hidden = false;
  } else if (a.approved) {
    approveBtn.hidden = false;
    setTextIfChanged(approveBtn, 'Re-issue Token');
    tokenRow.hidden = false;
    setTextIfChanged(tokenCode, 'Approved (token hidden after reload — click Re-issue Token to generate a new one)');
    copyBtn.hidden = true;
  } else {
    approveBtn.hidden = false;
    setTextIfChanged(approveBtn, 'Approve');
    tokenRow.hidden = true;
  }
}

function renderApprovals(list) {
  const ab = document.getElementById('approvalsBox');
  const gb = document.getElementById('globalApprovalBanner');
  const gl = document.getElementById('globalApprovalList');
  const gc = document.getElementById('globalApprovalCount');

  const activeIds = new Set(list.map(function(a) { return a.id; }));
  Object.keys(approvedTokensById).forEach(function(id) {
    if (!activeIds.has(id)) delete approvedTokensById[id];
  });

  reconcileChildren(ab, list, function(a) { return a.id; }, createApprovalNode, updateApprovalNode, 'No blocked commands awaiting approval.');
  reconcileChildren(gl, list, function(a) { return a.id; }, createApprovalNode, updateApprovalNode, '');

  if (list.length) {
    const approvedCount = list.filter(function(a) { return !!a.approved; }).length;
    const pendingCount = list.length - approvedCount;
    const parts = [];
    if (pendingCount > 0) parts.push(pendingCount + ' pending');
    if (approvedCount > 0) parts.push(approvedCount + ' approved');
    setTextIfChanged(gc, parts.join(' · '));
    if (gb) gb.hidden = false;
  } else {
    if (gb) gb.hidden = true;
  }
}

function renderWorkspaces(list) {
  const box = document.getElementById('workspacesList');
  reconcileChildren(
    box,
    list || [],
    function(w) { return w.name; },
    function() {
      const row = document.createElement('div');
      row.className = 'ws-row';
      const info = document.createElement('div');
      info.className = 'ws-info';
      const nameEl = document.createElement('div');
      nameEl.className = 'ws-name';
      const pathEl = document.createElement('div');
      pathEl.className = 'ws-path';
      info.appendChild(nameEl);
      info.appendChild(pathEl);
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'danger sm';
      rmBtn.textContent = 'Remove';
      row.appendChild(info);
      row.appendChild(rmBtn);
      return row;
    },
    function(node, w) {
      const nameEl = node.querySelector('.ws-name');
      const pathEl = node.querySelector('.ws-path');
      const rmBtn = node.querySelector('button');
      const flags = [];
      if (w.builtin) flags.push('default');
      if (w.readOnly === true) flags.push('read-only');
      if (w.shellEnabled === true) flags.push('shell');
      const suffix = flags.length ? ' [' + flags.join(', ') + ']' : '';
      setTextIfChanged(nameEl, w.name + suffix);
      setTextIfChanged(pathEl, w.root);
      pathEl.title = w.root;
      if (w.builtin) {
        rmBtn.hidden = true;
      } else {
        rmBtn.hidden = false;
        rmBtn.setAttribute('data-remove-ws', w.name);
      }
    },
    'No named workspaces configured.'
  );
}

async function api(p, body) {
  const opts = { headers: { 'x-fxckmcp-admin': ADMIN } };
  if (body !== undefined) {
    opts.method = 'POST';
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const r = await fetch(p, opts);
  let data = null;
  try { data = await r.json(); } catch {}
  if (!r.ok || (data && data.error && data.success === false)) {
    const msg = (data && (data.error_description || data.error)) || ('HTTP ' + r.status);
    throw new Error(msg);
  }
  return data || {};
}

async function apiGetConditional(p, force) {
  const headers = { 'x-fxckmcp-admin': ADMIN };
  if (!force && etagsByUrl[p]) {
    headers['If-None-Match'] = etagsByUrl[p];
  }
  const r = await fetch(p, { headers: headers });
  if (r.status === 304) return null;
  const etag = r.headers.get('ETag');
  if (etag) etagsByUrl[p] = etag;
  let data = null;
  try { data = await r.json(); } catch {}
  if (!r.ok) {
    const msg = (data && (data.error_description || data.error)) || ('HTTP ' + r.status);
    throw new Error(msg);
  }
  return data || {};
}

async function refreshTools(force) {
  if (!force && (document.hidden || activeView !== 'tools')) return;
  if (toolsInFlight) return;
  toolsInFlight = true;
  try {
    const r = await apiGetConditional('/api/tools', !!force);
    if (r && Array.isArray(r.tools)) {
      cachedTools = r.tools;
      renderTools();
    }
  } catch {} finally {
    toolsInFlight = false;
  }
}

async function refreshDiagnostics(showToast) {
  const grid = document.getElementById('diagGrid');
  const btn = document.getElementById('btnRunDiag');
  if (showToast) { btn.disabled = true; btn.textContent = 'Checking...'; }
  try {
    const r = await api('/api/diagnostics');
    if (Array.isArray(r.checks) && r.checks.length) {
      grid.innerHTML = r.checks.map(function(c) {
        const st = ['pass', 'warn', 'fail', 'info'].indexOf(c.status) !== -1 ? c.status : 'info';
        return '<div class="diag-item">' +
          '<span class="diag-status ' + st + '">' + esc(st) + '</span>' +
          '<div><div class="diag-label">' + esc(c.label) + '</div>' +
          '<div class="diag-detail">' + esc(c.detail) + '</div></div>' +
          '</div>';
      }).join('');
    }
    if (showToast) toast('Diagnostics refreshed');
  } catch (e) {
    grid.innerHTML = '<div class="empty">Diagnostics unavailable: ' + esc(e.message) + '</div>';
  } finally {
    btn.disabled = false; btn.textContent = 'Run Diagnostics';
  }
}

async function setTunnel(mode) {
  toast('Switching tunnel to ' + mode + '...');
  try {
    const r = await api('/api/set-tunnel', { mode: mode });
    if (r.success === false && r.error) toast(r.error, true);
    else toast('Tunnel mode: ' + mode);
  } catch (e) {
    toast('Tunnel switch failed: ' + e.message, true);
  }
  tick(true);
  refreshDiagnostics(false);
}

async function applyPreset(preset) {
  if (preset === 'fullpc' && !confirm('Enable Full PC Mode? The AI will be able to read, write, and run shell commands anywhere on this machine.')) return;
  try {
    const r = await api('/api/preset', { preset: preset });
    if (r.success === false) toast(r.error || 'Failed to apply preset', true);
    else toast('Applied mode: ' + preset);
  } catch (e) {
    toast('Preset failed: ' + e.message, true);
  }
  tick(true);
  if (activeView === 'tools') refreshTools(true);
}

async function saveSetting(key, value, checkboxEl, prevChecked) {
  const payload = {};
  payload[key] = value;
  try {
    const r = await api('/api/settings', payload);
    if (r.success === false) throw new Error(r.error || 'Update failed');
    toast('Updated ' + key);
  } catch (e) {
    if (checkboxEl) checkboxEl.checked = prevChecked;
    toast('Failed to update ' + key + ': ' + e.message, true);
  }
  tick(true);
  if (activeView === 'tools') refreshTools(true);
}

async function toggleJail(checkboxEl) {
  const checked = checkboxEl.checked;
  if (checked && !confirm('Disable Folder Jail? The AI will be able to access files outside the active project folder.')) {
    checkboxEl.checked = false;
    return;
  }
  await saveSetting('skipJail', checked, checkboxEl, !checked);
}

async function setProject(pathOverride) {
  const p = pathOverride || document.getElementById('projectInput').value.trim();
  if (!p) return;
  try {
    const r = await api('/api/set-project', { path: p });
    if (r.success) toast('Switched folder to ' + r.project);
    else toast(r.error || 'Failed to switch folder', true);
  } catch (e) {
    toast('Failed to switch folder: ' + e.message, true);
  }
  tick(true);
}

async function addWorkspace() {
  const nameInput = document.getElementById('wsNameInput');
  const pathInput = document.getElementById('wsPathInput');
  const roChk = document.getElementById('wsReadOnlyChk');
  const shChk = document.getElementById('wsShellChk');
  const name = nameInput.value.trim();
  const wsPath = pathInput.value.trim();
  if (!name || !wsPath) return toast('Enter both workspace name and folder path', true);
  try {
    const payload = { name: name, path: wsPath };
    if (roChk.checked) payload.readOnly = true;
    if (shChk.checked) payload.shellEnabled = true;
    const r = await api('/api/workspaces', payload);
    if (r.success) {
      nameInput.value = '';
      pathInput.value = '';
      roChk.checked = false;
      shChk.checked = false;
      toast('Added workspace "' + name + '"');
      renderWorkspaces(r.workspaces || []);
    }
  } catch (e) {
    toast('Add workspace failed: ' + e.message, true);
  }
  tick(true);
}

async function removeWorkspace(name) {
  try {
    const r = await api('/api/workspaces/remove', { name: name });
    if (r.success) {
      toast('Removed workspace "' + name + '"');
      renderWorkspaces(r.workspaces || []);
    } else {
      toast('Workspace not found: ' + name, true);
    }
  } catch (e) {
    toast('Remove workspace failed: ' + e.message, true);
  }
  tick(true);
}

async function pickFolder(btn) {
  btn.disabled = true; btn.textContent = 'Opening...';
  try {
    const r = await api('/api/pick-folder', {});
    if (r.success) toast('Folder: ' + r.project);
    else if (r.status === 'error') toast(r.error || 'Picker error', true);
  } catch (e) {
    toast('Folder picker failed: ' + e.message, true);
  } finally {
    btn.disabled = false; btn.textContent = 'Browse Folder...';
    tick(true);
  }
}

async function stopJob(id) {
  try {
    const r = await api('/api/stop-job', { id: id });
    if (r.success === false) throw new Error(r.error || 'Stop failed');
    toast('Stopped ' + id);
  } catch (e) {
    toast('Failed to stop ' + id + ': ' + e.message, true);
  }
  tick(true);
}

async function handleApprovalClick(event) {
  const copyTokenBtn = event.target.closest('button[data-copy-token-id]');
  if (copyTokenBtn) {
    const id = copyTokenBtn.getAttribute('data-copy-token-id');
    const tok = approvedTokensById[id];
    if (tok) copyText(tok, copyTokenBtn, 'Approval token copied to clipboard.');
    else toast('Token unavailable — click Re-issue Token', true);
    return;
  }
  const approveBtn = event.target.closest('button[data-approve-id]');
  if (approveBtn) {
    const id = approveBtn.getAttribute('data-approve-id');
    try {
      const r = await api('/api/approve-command', { id: id });
      if (r.success && r.token) {
        approvedTokensById[id] = r.token;
        copyText(r.token, approveBtn, 'Approved! One-time token shown inline and copied.');
      } else {
        toast(r.error || 'Approve failed', true);
      }
    } catch (e) {
      toast('Approve failed: ' + e.message, true);
    }
    tick(true);
    return;
  }
  const denyBtn = event.target.closest('button[data-deny-id]');
  if (denyBtn) {
    const id = denyBtn.getAttribute('data-deny-id');
    try {
      const r = await api('/api/deny-command', { id: id });
      if (r.success === false) throw new Error(r.error || 'Request not found');
      delete approvedTokensById[id];
      toast('Denied ' + id);
    } catch (e) {
      toast('Deny failed: ' + e.message, true);
    }
    tick(true);
  }
}

function fmtUptime(s) {
  if (s < 60) return s + 's';
  const m = Math.floor(s / 60);
  if (m < 60) return m + 'm ' + (s % 60) + 's';
  const h = Math.floor(m / 60);
  return h + 'h ' + (m % 60) + 'm';
}

async function tick(force) {
  if (!force && document.hidden) return;
  if (tickInFlight) return;
  tickInFlight = true;
  try {
    const d = await apiGetConditional('/api/dashboard', !!force);
    if (!d) return; // HTTP 304 Not Modified — skip DOM work

    setTextIfChanged(document.getElementById('statusText'), 'Online');
    setTextIfChanged(document.getElementById('ver'), 'v' + d.version);
    setTextIfChanged(document.getElementById('toolsPill'), String(d.toolsCount));
    setTextIfChanged(document.getElementById('navCallsCount'), String(d.totalCalls || 0));
    if (d.port) {
      setTextIfChanged(document.getElementById('runtimeMeta'), '127.0.0.1:' + d.port + ' · Uptime ' + fmtUptime(d.uptimeSec) + ' · Node v' + (d.nodeVersion || '18+'));
      setTextIfChanged(document.getElementById('funnelCmd'), 'tailscale funnel --bg ' + d.port);
    }

    rawOwnerToken = d.token || '';
    if (!rawOwnerToken && d.localMcpUrl && d.localMcpUrl.indexOf('/mcp/') !== -1) {
      rawOwnerToken = d.localMcpUrl.split('/mcp/')[1] || '';
    }
    rawMcpUrl = d.mcpUrl || (d.tunnelMode === 'none' ? d.localMcpUrl : '');
    rawOauthUrl = d.oauthUrl || (d.tunnelMode === 'none' ? d.localOauthUrl : '');
    rawSseUrl = d.sseUrl || '';
    rawLocalMcpUrl = d.localMcpUrl || '';
    renderUrls('Starting ' + d.tunnelMode + ' tunnel...');

    const tunnelBadge = document.getElementById('tunnelBadge');
    if (d.publicUrl) {
      tunnelBadge.className = 'badge green';
      setTextIfChanged(tunnelBadge, 'Tunnel: ' + d.tunnelMode + ' (Live)');
    } else if (d.tunnelMode === 'none') {
      tunnelBadge.className = 'badge amber';
      setTextIfChanged(tunnelBadge, 'Localhost Only');
    } else {
      tunnelBadge.className = 'badge cyan';
      setTextIfChanged(tunnelBadge, 'Tunnel: ' + d.tunnelMode + ' (Starting)');
    }

    // Update compact 3-step setup strip
    const step2 = document.getElementById('step-2');
    const step2Num = document.getElementById('step2Num');
    const step2Desc = document.getElementById('step2Desc');
    if (d.publicUrl) {
      step2.className = 'step-card done';
      setTextIfChanged(step2Num, '✓');
      setTextIfChanged(step2Desc, 'Live via ' + d.tunnelMode + ' — ready for web AIs.');
    } else if (d.tunnelMode === 'none') {
      step2.className = 'step-card pending';
      setTextIfChanged(step2Num, '2');
      setTextIfChanged(step2Desc, 'Localhost Only. Pick Tailscale or Cloudflare for web AIs.');
    } else {
      step2.className = 'step-card pending';
      setTextIfChanged(step2Num, '2');
      setTextIfChanged(step2Desc, d.tunnelError || ('Starting ' + d.tunnelMode + '...'));
    }

    const step3 = document.getElementById('step-3');
    const step3Num = document.getElementById('step3Num');
    const step3Desc = document.getElementById('step3Desc');
    if (d.totalCalls > 0) {
      step3.className = 'step-card done';
      setTextIfChanged(step3Num, '✓');
      setTextIfChanged(step3Desc, 'Connected! ' + d.totalCalls + ' call' + (d.totalCalls === 1 ? '' : 's') + ' handled.');
    } else {
      step3.className = 'step-card';
      setTextIfChanged(step3Num, '3');
      setTextIfChanged(step3Desc, 'Copy your MCP URL & Owner Token below.');
    }

    ['funnel', 'cloudflare', 'none'].forEach(function(m) {
      setTogglePressed(document.getElementById('tun-' + m), d.tunnelMode === m);
    });

    const isLocalOnly = d.tunnelMode === 'none';
    document.getElementById('warn-claude').hidden = !isLocalOnly;
    document.getElementById('warn-chatgpt').hidden = !isLocalOnly;
    document.getElementById('warn-gemini').hidden = !isLocalOnly;

    const errEl = document.getElementById('tunnelErr');
    if (d.tunnelError) { errEl.hidden = false; setTextIfChanged(errEl, d.tunnelError); }
    else { errEl.hidden = true; }

    document.getElementById('tog-readonly').checked = !!d.readOnly;
    document.getElementById('tog-shell').checked = !d.disableShell;
    document.getElementById('tog-jail').checked = !!d.skipJail;
    document.getElementById('tog-auto').checked = !!d.autoApprove;

    const isRO = d.readOnly && d.disableShell && !d.skipJail;
    const isCod = !d.readOnly && !d.disableShell && !d.skipJail;
    const isFull = !d.readOnly && !d.disableShell && d.skipJail;
    const preRo = document.getElementById('pre-readonly');
    const preCod = document.getElementById('pre-coding');
    const preFull = document.getElementById('pre-fullpc');
    preRo.className = 'preset' + (isRO ? ' active' : '');
    preRo.setAttribute('aria-pressed', isRO ? 'true' : 'false');
    preCod.className = 'preset' + (isCod ? ' active warn' : '');
    preCod.setAttribute('aria-pressed', isCod ? 'true' : 'false');
    preFull.className = 'preset' + (isFull ? ' active danger' : '');
    preFull.setAttribute('aria-pressed', isFull ? 'true' : 'false');

    const modePill = document.getElementById('modePill');
    const secBadge = document.getElementById('secBadge');
    const dot = document.getElementById('statusDot');
    if (d.skipJail) {
      setTextIfChanged(modePill, 'Mode: Full PC');
      secBadge.className = 'badge red'; setTextIfChanged(secBadge, 'Jail Disabled');
      dot.className = 'dot danger';
    } else if (d.readOnly) {
      setTextIfChanged(modePill, 'Mode: Read-Only');
      secBadge.className = 'badge green'; setTextIfChanged(secBadge, 'Read-Only Jailed');
      dot.className = 'dot';
    } else if (!d.disableShell) {
      setTextIfChanged(modePill, 'Mode: Jailed Coding');
      secBadge.className = 'badge amber'; setTextIfChanged(secBadge, 'Jailed + Shell');
      dot.className = 'dot warn';
    } else {
      setTextIfChanged(modePill, 'Mode: Safe File Sync');
      secBadge.className = 'badge green'; setTextIfChanged(secBadge, 'Jailed (No Shell)');
      dot.className = 'dot';
    }

    const pInput = document.getElementById('projectInput');
    if (document.activeElement !== pInput) pInput.value = d.project;
    reconcileChildren(
      document.getElementById('recentProjects'),
      (d.recentProjects || []).slice(0, 6),
      function(p) { return p; },
      function() {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        return b;
      },
      function(node, p) {
        const label = p.length > 36 ? '...' + p.slice(-33) : p;
        node.title = p;
        node.setAttribute('data-project', p);
        setTextIfChanged(node, label);
      },
      ''
    );

    renderWorkspaces(d.workspaces || []);

    const m = d.metrics || {};
    setTextIfChanged(document.getElementById('st-rpm'), m.requestsLastMin || 0);
    setTextIfChanged(document.getElementById('st-total'), d.totalCalls + ' total calls');
    setTextIfChanged(document.getElementById('st-lat'), (m.p50Ms || 0) + ' / ' + (m.p95Ms || 0) + 'ms');
    setTextIfChanged(document.getElementById('st-err'), d.totalErrors + ' errors');
    setTextIfChanged(document.getElementById('st-gz'), (m.gzipSavingsPct || 0) + '%');
    setTextIfChanged(document.getElementById('st-bytes'), ((m.gzipSavedBytes || 0) / 1024).toFixed(1) + ' KB saved (' + (m.gzipResponses || 0) + ' gz)');
    setTextIfChanged(document.getElementById('st-auto'), d.autostartInstalled ? 'Installed' : 'Not Installed');
    setTextIfChanged(document.getElementById('sessBadge'), d.sseSessions + ' SSE / ' + (d.mcpSessions || 0) + ' MCP Sessions');

    reconcileChildren(
      document.getElementById('callsBody'),
      (d.recentCalls || []).slice(0, 25),
      function(c) { return c.ts + '|' + c.tool + '|' + c.ms + '|' + (c.ok ? 1 : 0); },
      function() {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td class="mono"></td><td class="mono"></td><td><span></span></td><td class="mono"></td>';
        return tr;
      },
      function(node, c) {
        const cells = node.children;
        const dt = c.ts ? new Date(c.ts) : null;
        if (dt && !Number.isNaN(dt.getTime())) cells[0].title = dt.toLocaleString();
        setTextIfChanged(cells[0], fmtLocalTime(c.ts));
        setTextIfChanged(cells[1], c.tool);
        const span = cells[2].firstElementChild;
        if (span) {
          span.className = c.ok ? 'ok-tag' : 'err-tag';
          setTextIfChanged(span, c.ok ? 'OK' : 'ERR');
        }
        setTextIfChanged(cells[3], c.ms + 'ms');
      },
      'No tool calls yet. Connect Claude, ChatGPT, or Gemini in Setup & Safety.'
    );

    const rustPill = document.getElementById('rustPill');
    if (rustPill) {
      setTextIfChanged(rustPill, d.rust && d.rust.available
        ? 'Rust Core (' + (d.rust.callsOk || 0) + ' ops)'
        : 'Pure Node.js');
    }
    if (d.stdioConfig) {
      const sEl = document.getElementById('stdioSnippet');
      if (sEl) setTextIfChanged(sEl, JSON.stringify(d.stdioConfig, null, 2));
    }

    renderApprovals(Array.isArray(d.pendingApprovals) ? d.pendingApprovals : []);

    reconcileChildren(
      document.getElementById('jobsBox'),
      (d.jobs || []).slice(-6).reverse(),
      function(j) { return j.id; },
      function() {
        const row = document.createElement('div');
        row.className = 'job-row';
        const meta = document.createElement('div');
        meta.className = 'job-meta';
        const strong = document.createElement('strong');
        const tail = document.createElement('span');
        meta.appendChild(strong);
        meta.appendChild(tail);
        const stopBtn = document.createElement('button');
        stopBtn.type = 'button';
        stopBtn.className = 'danger sm';
        stopBtn.textContent = 'Stop';
        row.appendChild(meta);
        row.appendChild(stopBtn);
        return row;
      },
      function(node, j) {
        const strong = node.querySelector('.job-meta strong');
        const tail = node.querySelector('.job-meta span');
        const stopBtn = node.querySelector('button');
        setTextIfChanged(strong, j.id);
        setTextIfChanged(tail, ' [' + j.status + '] ' + j.command);
        if (j.status === 'running') {
          stopBtn.hidden = false;
          stopBtn.setAttribute('data-stop-job', j.id);
        } else {
          stopBtn.hidden = true;
        }
      },
      'No active background jobs.'
    );
  } catch (e) {
    setTextIfChanged(document.getElementById('statusText'), 'Disconnected');
    document.getElementById('statusDot').className = 'dot danger';
  } finally {
    tickInFlight = false;
  }
}

// Delegated & bound event listeners (zero inline handlers for strict CSP)
document.querySelectorAll('.view-tab[data-view]').forEach(function(btn) {
  btn.addEventListener('click', function() { selectView(btn.getAttribute('data-view')); });
});
bindTablistKeyboard('.view-tabs[role="tablist"]', '.view-tab[role="tab"]', 'data-view', selectView);
bindTablistKeyboard('.tabs[role="tablist"]', '.tab[role="tab"]', 'data-tab', selectTab);

document.getElementById('btnRevealUrl').addEventListener('click', function() {
  mcpUrlRevealed = !mcpUrlRevealed;
  renderUrls();
});
document.getElementById('btnCopyMcp').addEventListener('click', function() {
  copyText(rawMcpUrl, this, 'MCP URL copied to clipboard');
});
document.getElementById('btnCopyToken').addEventListener('click', function() {
  copyText(rawOwnerToken, this, 'Owner Server Token copied to clipboard');
});
document.getElementById('btnToggleAltUrls').addEventListener('click', function() {
  const box = document.getElementById('altUrlsBox');
  const open = box.hidden;
  box.hidden = !open;
  this.setAttribute('aria-expanded', open ? 'true' : 'false');
  this.textContent = open ? 'Hide Other URLs' : 'Other URLs (OAuth / SSE / Local)';
});
document.getElementById('btnCopyOauth').addEventListener('click', function() {
  copyText(rawOauthUrl, this, 'OAuth 2.1 URL copied');
});
document.getElementById('btnCopySse').addEventListener('click', function() {
  copyText(rawSseUrl, this, 'SSE URL copied');
});
document.getElementById('btnCopyLocal').addEventListener('click', function() {
  copyText(rawLocalMcpUrl, this, 'Localhost URL copied');
});
document.getElementById('btnCopyGeminiJson').addEventListener('click', function() {
  const url = rawMcpUrl || rawLocalMcpUrl || '';
  if (!url) return toast('URL not ready yet', true);
  copyText(JSON.stringify({ mcpServers: { fxckmcp: { httpUrl: url } } }, null, 2), this, 'Gemini JSON copied');
});
document.getElementById('btnCopyStdioJson').addEventListener('click', function() {
  copyText(document.getElementById('stdioSnippet').textContent.trim(), this, 'Stdio JSON copied');
});
document.getElementById('btnCopyFunnelCmd').addEventListener('click', function() {
  copyText(document.getElementById('funnelCmd').textContent.trim(), this, 'Tailscale command copied');
});
document.getElementById('btnCopyPrompt').addEventListener('click', function() {
  copyText('List the files in my project folder and summarize what it does.', this, 'Test prompt copied');
});
document.getElementById('btnCopyAutostart').addEventListener('click', function() {
  copyText(document.getElementById('autostartCmd').textContent.trim(), this, 'Auto-start command copied');
});
document.querySelectorAll('.tab[data-tab]').forEach(function(btn) {
  btn.addEventListener('click', function() { selectTab(btn.getAttribute('data-tab')); });
});
document.querySelectorAll('.tunnel-btn[data-tunnel]').forEach(function(btn) {
  btn.addEventListener('click', function() { setTunnel(btn.getAttribute('data-tunnel')); });
});
document.querySelectorAll('.preset[data-preset]').forEach(function(btn) {
  btn.addEventListener('click', function() { applyPreset(btn.getAttribute('data-preset')); });
});
document.getElementById('tog-readonly').addEventListener('change', function() {
  saveSetting('readOnly', this.checked, this, !this.checked);
});
document.getElementById('tog-shell').addEventListener('change', function() {
  saveSetting('disableShell', !this.checked, this, !this.checked);
});
document.getElementById('tog-jail').addEventListener('change', function() {
  toggleJail(this);
});
document.getElementById('tog-auto').addEventListener('change', function() {
  saveSetting('autoApprove', this.checked, this, !this.checked);
});
document.getElementById('btnPickFolder').addEventListener('click', function() {
  pickFolder(this);
});
document.getElementById('btnSetProject').addEventListener('click', function() {
  setProject();
});
document.getElementById('projectInput').addEventListener('keydown', function(event) {
  if (event.key === 'Enter') setProject();
});
document.getElementById('recentProjects').addEventListener('click', function(event) {
  const btn = event.target.closest('button[data-project]');
  if (btn) setProject(btn.getAttribute('data-project'));
});
document.getElementById('btnAddWorkspace').addEventListener('click', function() {
  addWorkspace();
});
document.getElementById('workspacesList').addEventListener('click', function(event) {
  const btn = event.target.closest('button[data-remove-ws]');
  if (btn) removeWorkspace(btn.getAttribute('data-remove-ws'));
});
document.getElementById('jobsBox').addEventListener('click', function(event) {
  const btn = event.target.closest('button[data-stop-job]');
  if (btn) stopJob(btn.getAttribute('data-stop-job'));
});
document.getElementById('approvalsBox').addEventListener('click', handleApprovalClick);
document.getElementById('globalApprovalList').addEventListener('click', handleApprovalClick);
document.getElementById('toolFilter').addEventListener('input', renderTools);
document.querySelectorAll('.filter-pill[data-kind]').forEach(function(btn) {
  btn.addEventListener('click', function() {
    activeKindFilter = btn.getAttribute('data-kind');
    document.querySelectorAll('.filter-pill[data-kind]').forEach(function(b) {
      setTogglePressed(b, b === btn);
    });
    renderTools();
  });
});
document.getElementById('btnRunDiag').addEventListener('click', function() {
  refreshDiagnostics(true);
});
document.addEventListener('visibilitychange', function() {
  if (!document.hidden) {
    tick(false);
    if (activeView === 'tools') refreshTools(false);
  }
});

tick(true);
refreshDiagnostics(false);
setInterval(function() { tick(false); }, 2000);
setInterval(function() { refreshTools(false); }, 6000);
</script>
</body>
</html>`;

module.exports = { DASHBOARD_HTML };
