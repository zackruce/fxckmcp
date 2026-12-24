# AGENTS.md — Guide for AI Coding Agents Working on FxckMcp

## Project Overview
**FxckMcp v2.0.5** (`zackruce/fxckmcp`) is a zero-dependency Node.js (>= 18) + optional zero-crate Rust acceleration core (`rust-core/`) MCP server and local dark-mode web dashboard that gives browser-based and desktop AI clients (**Claude Web**, **ChatGPT**, **Gemini Web**, **Claude Desktop**, **Cursor**) safe, controlled access to a local PC over MCP (Streamable HTTP, legacy SSE, local `--stdio`, and OAuth 2.1 with PKCE).

## Repository Layout
- `fxckmcp.js` — CLI entrypoint & launcher (`fxckmcp [folder]`, `--stdio`, `doctor`, `status`, `url`, `tools`, `logs`, `install-autostart`, `uninstall-autostart`).
- `server.js` — Hardened HTTP/SSE/Stdio MCP server, 36 built-in tools, MCP Apps (`ui://fxckmcp/*`), folder jail, nested `.git` write guard, SSRF guard, OAuth 2.1 + PKCE, async gzip compression, rotating logs, `/api/diagnostics`, `/api/approvals`, Tailscale Funnel & Cloudflare Quick Tunnel manager.
- `dashboard.js` — Embedded dark-mode HTML/CSS/JS web dashboard (loopback-only, strict nonce CSP, 3-step onboarding strip, Connect Your AI wizard including Local Stdio config, Rust Core status pill, Pending Command Approvals UI, category-filterable MCP tools, and one-click diagnostics).
- `rust-core/` — Zero-external-crate Rust (`std`-only) persistent NDJSON acceleration engine (`fxckmcp-core`, ~537 KB stripped): parallel multi-threaded file search, ReDoS-immune Thompson NFA regex engine with literal-prefix prefilter, reverse-chunk 64 KB file tailing, Levenshtein fuzzy diffing, and cross-platform OS process listing.
- `lib/rust-bridge.js` — Persistent NDJSON IPC bridge with crash auto-recovery and automatic pure-Node.js fallback (`FXCKMCP_NO_RUST=1`).
- `lib/documents.js` — Pure-Node (`zlib` + `Buffer`) native image (PNG/JPEG/GIF/WebP -> MCP `type: "image"`), PDF, DOCX (outline/Markdown/XML edit), and XLSX/XLSM (sheets/range/search/write) engine.
- `lib/safety.js` — Catastrophic command guard with SHA-256 command-bound one-time approval tokens + rotating `~/.fxckmcp/history.jsonl` context recovery log.
- `lib/mcp-apps.js` — MCP Apps (`text/html;profile=mcp-app`) inline UI widgets (`ui://fxckmcp/status-card`, `process-monitor`, `tool-history`).
- `Dockerfile` — Multi-stage Rust + Node 22 non-root sandbox image (`FXCKMCP_HOST=0.0.0.0`).
- `CHANGELOG.md` & `SECURITY.md` — Full release history (`v1.0.0` -> `v2.0.0`) and security architecture / private vulnerability reporting policy.
- `scripts/` — Windows `.bat`, PowerShell 24x7 watchdog (`fxckmcp-watchdog.ps1`), and silent `.vbs` launcher.
- `install.ps1` / `install.sh` — One-line installers for Windows and macOS/Linux.
- `test/stress_test.js` — End-to-end functional, security, OAuth, SSE, stdio, Rust-core, and high-concurrency stress-test suite (33 tests).
- `docs/` — Custom SVG banner, architecture diagram, terminal showcase, and benchmark chart.

## Non-Negotiable Constraints
1. **Zero npm runtime dependencies & zero external Cargo crates.** Everything runs on pure Node.js 18+ built-ins and Rust `std` (offline-buildable anywhere).
2. **Fail closed on auth & admin plane.** Never run unauthenticated; never expose `/` or `/api/*` through a tunnel (must require loopback Host + no proxy headers + per-process `x-fxckmcp-admin` secret).
3. **Shell OFF by default, Folder Jail ON by default.** Never weaken default safety postures; catastrophic commands always require one-time owner approval tokens.
4. **Verify every change** by running `cargo test --manifest-path rust-core/Cargo.toml`, `npm test`, and `FXCKMCP_NO_RUST=1 npm test` and ensuring 100% pass with 0 errors.
