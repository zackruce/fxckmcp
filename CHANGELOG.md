# Changelog

All notable changes to **FxckMcp** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.0.5] — 2026-12-25

Security hardening, reliability fixes, ReDoS-proof pure-JS fallback matchers, and Android/Termux support ([#7](https://github.com/zackruce/fxckmcp/pull/7), [#8](https://github.com/zackruce/fxckmcp/pull/8)) with zero new npm dependencies and zero Rust core protocol changes.

### Security & Hardening (PR #7)
- **Loopback TCP peer verification (`server.js`, `Dockerfile`, `SECURITY.md`):** Added `isLoopbackRemoteAddress(addr)` requiring actual loopback TCP peer addresses (`127.0.0.0/8`, `::1`, `::ffff:127.0.0.0/104`) on `/`, `/dashboard`, `/health`, and `/api/*` so remote peers spoofing `Host: 127.0.0.1` always receive `404` while authenticated `/mcp` routes continue working. Aligned `--host`/`--port` CLI precedence over `FXCKMCP_HOST`/`FXCKMCP_PORT` and removed hardcoded `FXCKMCP_PORT` from `Dockerfile`.
- **Linear-time NFA regex & DP glob fallback (`lib/safe-matcher.js`, `server.js`):** Replaced native `RegExp` execution in pure-JS fallback paths for `find_files` and `search_files` with a zero-dependency Thompson NFA regex engine (4096-instruction cap, literal-prefix prefilter, fail-fast rejection of backreferences/lookarounds) and dynamic-programming glob matcher mirroring `rust-core`.

### Reliability & Output Safety (PR #7)
- **`edit_file` safety & CRLF integrity (`server.js`):** Rejects empty/non-string `old_text` (preventing `indexOf('')` event-loop freezes) and non-string `new_text`; unconditionally normalizes and restores CRLF endings to prevent mixed line endings.
- **Batch & output caps (`server.js`):** Enforced `read_files` batch limits (`50` files, `10` images, `20 MB` total image bytes), prevented oversized images from falling through to text reads, and applied the shared `450,000`-char `capText` budget across `__mcpContent` text blocks while preserving image blocks.
- **Fresh-clone test accuracy (`test/stress_test.js`, `.github/workflows/ci.yml`):** Detects live Rust availability via `GET /health` (`rust.available`) and adds `node --check lib/safe-matcher.js` to CI.

### Platform Support (PR #8)
- **Android / Termux support (`rust-core/src/ops.rs`, `server.js`):** Enabled `/proc`-based `list_processes` on Android (removing unused-code warnings and tightening `list_processes_returns_current_pid`), and updated `spawnShell()` to resolve Termux/Android POSIX `sh` paths (`$PREFIX/bin/sh`, `/data/data/com.termux/files/usr/bin/sh`, `/system/bin/sh`) without changing Linux, macOS, or Windows behavior.

---

## [2.0.4] — 2026-12-21

Dashboard UX overhaul making setup cleaner and more approachable for first-time users, with an always-visible **Owner Server Token** and one-click copy.

### Added
- **Always-visible Owner Server Token with one-click copy (`dashboard.js`, `server.js`):** Exposed `token` on the loopback-only `GET /api/dashboard` endpoint (still strictly protected by the per-process `x-fxckmcp-admin` secret and loopback host/proxy guards) and added a dedicated, always-visible **Owner Server Token** card right beneath the MCP Endpoint URL with a one-click **Copy Token** button (plus a clipboard fallback) so approving OAuth 2.1 consent screens or configuring Bearer auth never requires hunting through terminal logs.
- **Global Pending Command Approval banner (`dashboard.js`):** When a catastrophic shell command is blocked and awaiting approval, an alert banner now appears across all dashboard views so you can Approve or Deny without switching tabs.

### Changed
- **Clutter-free tabbed dashboard UI (`dashboard.js`):** Reorganized the loopback web dashboard into 4 focused workspace views — **Setup & Safety**, **Activity**, **Tools**, and **Diagnostics** — so beginners land on a calm, focused 2-column setup screen instead of a long wall of metrics and tool cards.
- **Beginner-friendly controls (`dashboard.js`):** Simplified the header status bar, tightened the 3-step setup strip, moved **Active Project Folder** to the top of the right-hand card above 3 plain-English **Safety Mode** cards (**Safe Read-Only**, **Jailed Coding**, **Full PC Mode**), and tucked individual fine-tuning checkboxes into a collapsible **Advanced permissions & fine-tuning** drawer while keeping all existing controls, APIs, strict nonce CSP, and zero-dependency architecture intact.

---

## [2.0.3] — 2026-12-21

Patch release fixing multi-hop Chromium OAuth consent redirects (Gemini Web) and eliminating spurious `401 Unauthorized` warning spam in `logs/server.log` from browser `/favicon.ico` requests and external Tailscale Funnel scanner probes.

### Fixed
- **Multi-hop OAuth consent `form-action` CSP in Chromium (`server.js`, `test/stress_test.js` — PR #4 by @Stiggimy, fixes #3):** Updated the `/oauth/authorize` consent page `Content-Security-Policy` to `form-action 'self' ${redirectOrigin} https:` so multi-hop OAuth callbacks (such as Gemini Web's `oauth-redirect.googleusercontent.com` -> `gemini.google.com`) succeed without Chromium blocking downstream redirects, while keeping server-side `validRedirectUri()` validation, `default-src 'none'`, and `frame-ancestors 'none'` intact.
- **`204 No Content` for `/favicon.ico` (`server.js`, `test/stress_test.js` — PR #6 by @Stiggimy, addresses #5):** Handled `GET` and `HEAD /favicon.ico` right after `OPTIONS` with `204 No Content` so visiting the local dashboard no longer logs spurious `[WARN] 401 Unauthorized GET /favicon.ico` entries.
- **Route-aware `401` logging for external scanner/bot probes (`server.js`, `test/stress_test.js` — closes #5):** Scoped `[WARN] 401 Unauthorized` logging strictly to protected MCP/OAuth routes (`/mcp`, `/sse`, `/messages`, `/call`, `/oauth/*`). Unknown scanner paths (e.g. `/robots.txt`, `/licensor.js`, `/assets/js/auth.js`) still return `401 Unauthorized` without spamming `server.log` unless `FXCKMCP_DEBUG=1` is set (which logs them at `DEBUG`).
  - Huge thanks to **@Stiggimy** (Manuel Pazzaglini) for diagnosing and fixing both the multi-hop Gemini Web OAuth CSP issue (#3, PR #4) and the `/favicon.ico` + Funnel scanner log noise (#5, PR #6), and to **@Mofi317** for clarifying the Chrome/Brave v2.0.1 vs v2.0.2 redirect behavior on #3.

---

## [2.0.2] — 2026-12-17

Patch release fixing Chrome/Chromium Content Security Policy (`form-action`) blocking OAuth consent redirects when connecting Claude Web, ChatGPT, and other browser MCP clients.

### Fixed
- **OAuth consent `form-action` CSP redirect in Chrome/Chromium (`server.js`, `test/stress_test.js` — PR #2 by @kanalia7355, fixes #1):** Included the validated `redirect_uri` origin in the `/oauth/authorize` consent page's `Content-Security-Policy: form-action 'self' <origin>` header (strictly gated behind `validRedirectUri()`). Chromium enforces `form-action` across `302` form submission redirects, which previously blocked clicking **Approve** in Chrome and Brave when connecting browser MCP clients over Tailscale Funnel or Cloudflare Tunnel. Added a regression test in `test/stress_test.js` verifying the consent page CSP header allows the validated redirect origin.
  - Thanks to **@DaveidWeba** for reporting (#1), **@cross-star97** for reproducing, **@kanalia7355** for the clean fix & regression test (#2), and **@Mofi317** for verifying live on Chrome/Brave over Cloudflare Tunnel.

---

## [2.0.1] — 2026-12-15

Patch release fixing Windows PowerShell 5.1 installer compatibility, Windows drive-root autostart escaping, and local-time rendering across the dashboard and MCP Apps.

### Fixed
- **Windows PowerShell 5.1 installer (`install.ps1`):** Replaced an un-BOM'd UTF-8 em-dash (`—`) with ASCII `-` so PowerShell 5.1's Windows-1252 parser no longer crashes with unterminated-string errors during `irm ... | iex`. Added a Windows PowerShell 5.1 `Parser::ParseFile` gate to CI (`.github/workflows/ci.yml`) and a pure-ASCII regression check to `test/stress_test.js`.
- **Windows drive-root autostart (`fxckmcp.js`, `scripts/fxckmcp-watchdog.ps1`):** Fixed `escapeVbsArg()` and watchdog `Start-Process` quoting so Windows drive roots like `D:\` double their trailing backslash (`D:\\`) instead of being stripped to `D:` or escaping the closing quote in `CommandLineToArgvW`.
- **Local-time timestamps (`dashboard.js`, `lib/mcp-apps.js`):** Recent tool-call timestamps in the loopback dashboard (`fmtLocalTime()` with full `toLocaleString()` hover tooltip) and the `ui://fxckmcp/tool-history` MCP App card (`fmtLocalTimestamp()`) now render in local system time instead of raw UTC ISO strings.

---

## [2.0.0] — 2026-12-15

Major release adding an optional zero-crate Rust acceleration core, 9 new MCP tools (**36 total**), native multimodal images and Office/PDF document processing, interactive process REPLs, MCP Apps inline UI widgets, local `--stdio` transport, non-root Docker sandboxing, and catastrophic-command approval tokens — while keeping **zero npm runtime dependencies** and seamless pure-Node.js fallback.

### Added
- **Zero-Crate Rust Acceleration Core (`rust-core/`, `lib/rust-bridge.js`):**
  - Pure `std`-only Rust persistent NDJSON worker (`fxckmcp-core`, ~537 KB stripped) with sub-millisecond IPC, automatic crash/timeout recovery, and transparent pure-Node.js fallback (`FXCKMCP_NO_RUST=1`).
  - Parallel multi-threaded file search with a **ReDoS-immune linear-time Thompson NFA regex engine** and literal-prefix prefilter (`3.4x` faster search).
  - Reverse-chunk 64 KB file tailing for negative `start_line` reads (`7.2x` faster on 10 MB logs).
  - Bounded Levenshtein fuzzy diff engine for smart `edit_file` miss recovery (`3.6x` faster).
  - Fast glob file finder (`2.9x` faster), depth-limited ASCII directory tree builder, and cross-platform OS process lister (direct `/proc` on Linux, `ps` on macOS, `tasklist` on Windows).
- **Native Images & Zero-Dependency Office/PDF Engine (`lib/documents.js`):**
  - `read_file`, `read_files`, and `fetch_url` automatically return native MCP `type: "image"` base64 blocks for `PNG`, `JPEG`, `GIF`, and `WebP` (magic-byte verified).
  - New `read_document` and `write_document` tools for `.pdf` (extract pages/text & generate PDF 1.4), `.docx` (Markdown/headings outline, create from Markdown, lossless XML text patching), and `.xlsx`/`.xlsm` (sheet list, `r:id` relationship resolution, cell ranges like `A1:D20`, cell search, workbook generation) with ZIP/PDF bomb output-size limits.
- **9 New MCP Tools (27 -> 36 total):**
  - `read_document`, `write_document` — native PDF, DOCX, and XLSX/XLSM read/create/edit.
  - `start_search`, `get_more_search_results`, `stop_search` — paginated streaming search sessions for large codebases.
  - `interact_with_process` — stdin/stdout interactive REPL control (Python/Node/SQLite/SSH) with prompt detection and negative-offset log tailing.
  - `list_processes`, `kill_process` — cross-platform OS process inspection and termination (requires Shell ON; blocks PID 1 and FxckMcp itself).
  - `get_recent_tool_calls` — cross-chat context recovery via auto-rotating local `~/.fxckmcp/history.jsonl`.
- **Smarter File Editing & Reverse Tailing:**
  - `edit_file` and `multi_edit_file` now preserve original `CRLF`/`LF` line endings automatically.
  - `edit_file` supports `expected_replacements` and returns Rust-accelerated fuzzy Levenshtein closest-match hints when `old_text` misses.
  - `read_file` supports negative `start_line` (e.g., `-50`) for instant reverse-chunk log tailing.
- **Catastrophic Command Guard & Owner Approval Tokens (`lib/safety.js`):**
  - Blocks destructive command patterns (`rm -rf/-fr /|~`, drive-root deletes including `Remove-Item -Recurse -Force C:\`, disk formatters, raw `dd`, shutdown/reboot, `curl|wget ... | [sudo] sh`, PowerShell `iwr|irm | iex`, fork bombs) even when Shell is ON.
  - Creates a pending approval in the loopback dashboard (`/api/approvals`, `/api/approve-command`, `/api/deny-command`) that mints a single-use, SHA-256 command-bound `approval_token` accepted by both `execute_command` and `start_job`.
- **MCP Apps Inline UI Widgets (`lib/mcp-apps.js`):**
  - Added `resources/list` and `resources/read` serving `text/html;profile=mcp-app` cards (`ui://fxckmcp/status-card`, `ui://fxckmcp/process-monitor`, `ui://fxckmcp/tool-history`).
- **Local `--stdio` Transport & Non-Root Docker Image:**
  - `fxckmcp [folder] --stdio` (and `server.js --stdio`) runs zero-network stdio MCP for Claude Desktop, Cursor, Windsurf, and VS Code, with a ready-to-copy **Local Stdio** tab in the dashboard.
  - Added multi-stage `Dockerfile` (Rust builder + Node 22 slim non-root user, `FXCKMCP_HOST=0.0.0.0`).
- **Security & Repo Hygiene:**
  - Added `SECURITY.md`, `.gitattributes` (enforcing LF line endings), and included `rust-core/Cargo.lock` in npm package allowlist.
  - Extended CI matrix (`.github/workflows/ci.yml`) to build & test Rust core plus run the full 33-test suite in both Rust-active and `FXCKMCP_NO_RUST=1` pure-Node fallback modes across Ubuntu, macOS, and Windows (Node 18/20/22).

### Changed
- Upgraded gzip response compression to asynchronous `zlib.gzip` so large payloads never block the event loop.
- Updated `install.ps1` and `install.sh` to automatically build the optional Rust acceleration core when `cargo` is installed (falling back cleanly to pure Node.js otherwise).
- Updated `dashboard.js` with Rust Core live ops status pill, Pending Command Approvals panel, Local Stdio tab, and 36-tool indicator.

### Fixed
- **macOS Node 18 CLI JSON truncation:** Replaced abrupt `process.exit()` calls in `fxckmcp.js` with `flushAndExit()` so piped JSON output (`fxckmcp tools --json`, `url --json`, `status --json`) always flushes before exit.
- **Docker host binding:** Added `FXCKMCP_HOST` / `--host` support (defaulting to `127.0.0.1` locally and `0.0.0.0` in Docker) so container port forwarding works out of the box.
- **Stdio framing & EOF drain:** Serialized `--stdio` JSON-RPC message handling through a sequential promise queue and drained pending async tool calls before exiting on `stdin` EOF.
- **Positional project precedence:** Explicit CLI project path arguments now take precedence over an inherited `FXCKMCP_PROJECT` environment variable.
- **Document & search edge cases:** Fixed `.xlsx` `r:id` worksheet resolution and self-closing styled cells (`<c r="A1" s="1"/>`), escaped `$` replacement tokens in `editDocxText`, fixed Rust `search.rs` `has_more` truncation flag and `build_tree` symlink skipping, fixed `**/` glob segment boundaries in `regex_engine.rs`, and switched `tail_file` chunk assembly from $O(N^2)$ to $O(N)$.
- **Hardening regressions:** Added nested `.git` directory guard on `delete_file`/`move_file`, required Shell ON for `stop_job`, enforced JSON-RPC batch max size (`32`), restricted wildcard CORS off `/oauth/authorize`, added `POST /oauth/authorize` rate limiting, and escalated POSIX `stop_job` from `SIGTERM` to `SIGKILL` after 3s.

---

## [1.3.0] — 2026-12-15

### Added
- Complete dark-mode dashboard UX overhaul: 3-step Setup Progress strip, interactive **Connect Your AI** wizard (Claude Web, ChatGPT, Gemini/CLI, Tailscale Setup tabs), and one-click `/api/diagnostics` panel.
- Beginner-friendly step-by-step README documentation for non-CLI users.

---

## [1.2.0] — 2026-12-14

### Added
- Searchable, category-filterable MCP Tools panel in the loopback dashboard and `GET /api/tools` endpoint.
- `multi_edit_file` (atomic multi-hunk edits), upgraded `search_files` (regex, case-insensitive, `file_pattern`, `context_lines`), `git_show`, and `git_branches` (27 built-in tools).
- CLI QoL subcommands: `fxckmcp tools --json`, `fxckmcp url --raw|--json`, and `fxckmcp status --json`.

---

## [1.1.0] — 2026-12-14

### Added
- 6 new MCP tools: `find_files`, `directory_tree`, `git_log`, `git_blame`, `delete_file`, and `move_file`.
- Hardened MCP transport, installers, 24x7 headless auto-start (`install-autostart` / `uninstall-autostart`), cross-platform CI matrix, and expanded security/stress test coverage.

### Fixed
- Resolved OAuth/Tailscale Funnel host validation bypass and dashboard security hardening issues.

---

## [1.0.0] — 2026-12-13

### Added
- Initial public release of **FxckMcp**: zero-dependency Node.js MCP bridge for Claude Web, ChatGPT, and Gemini Web.
- Streamable HTTP (`/mcp`), legacy SSE (`/sse` + `/messages`), OAuth 2.1 + PKCE with Dynamic Client Registration, Tailscale Funnel & Cloudflare Quick Tunnel support, Folder Jail, opt-in Shell, SSRF protection, and private loopback dark-mode dashboard.
