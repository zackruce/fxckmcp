<p align="center">
  <img src="docs/banner.svg" alt="FxckMcp — Give Claude Web, ChatGPT, and Gemini Web safe, instant access to your PC over MCP" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/zackruce/fxckmcp/releases/latest"><img src="https://img.shields.io/badge/Release-v2.0.5-22c55e.svg?logo=github&logoColor=white" alt="Release v2.0.5"></a>
  <a href="https://github.com/zackruce/fxckmcp/actions/workflows/ci.yml"><img src="https://github.com/zackruce/fxckmcp/actions/workflows/ci.yml/badge.svg" alt="CI Status"></a>
  <a href="AGENTS.md"><img src="https://img.shields.io/badge/AI%20Ready-AGENTS.md%20%7C%20llms.txt-a855f7.svg" alt="AI Ready"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-7c5cff.svg" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D18-10b981.svg" alt="Node.js 18+">
  <img src="https://img.shields.io/badge/Rust%20Core-Zero%20Crates%20(537%20KB)-f97316.svg" alt="Zero-Crate Rust Core">
  <img src="https://img.shields.io/badge/npm%20Deps-Zero-22d3ee.svg" alt="Zero npm Dependencies">
  <img src="https://img.shields.io/badge/Tools-36%20Built--In-38bdf8.svg" alt="36 Built-In Tools">
  <img src="https://img.shields.io/badge/MCP-HTTP%20%2B%20SSE%20%2B%20Stdio%20%2B%20Apps%20%2B%20OAuth%202.1-f59e0b.svg" alt="MCP Protocol">
</p>

<p align="center">
  <a href="#whats-new-in-v200">What's New in v2.0.0</a> &bull;
  <a href="#how-it-works-in-10-seconds">How It Works</a> &bull;
  <a href="#complete-beginner-setup-guide-no-local-ai-needed">Beginner Setup</a> &bull;
  <a href="#connect-your-web-ai-step-by-step">Connect Web &amp; Desktop AIs</a> &bull;
  <a href="#the-local-dashboard">Dashboard</a> &bull;
  <a href="#security-model--quick-preset-modes">Security</a> &bull;
  <a href="#all-36-built-in-tools--cli-reference">36 Tools &amp; CLI</a> &bull;
  <a href="#rust-core--stress-test-benchmarks">Benchmarks</a> &bull;
  <a href="CHANGELOG.md">Changelog</a> &bull;
  <a href="SECURITY.md">Security Policy</a>
</p>

# FxckMcp

**Give ChatGPT, Claude Web, Gemini Web / Stitch, and local desktop AI clients (Claude Desktop, Cursor, Windsurf) safe, Rust-accelerated access to your PC — with zero npm packages and zero external Rust crates.**

Most people already pay for **ChatGPT**, **Claude**, or **Gemini** in their browser. You shouldn't need another CLI subscription, a complicated IDE setup, or 400 npm packages just to let your AI read files, inspect screenshots/PDFs/DOCX/XLSX, edit code, interact with live REPLs, check `git diff`, or run tests on your computer.

**FxckMcp v2.0.0** pairs a **zero-dependency Node.js MCP server** with an optional **zero-crate Rust acceleration core (~537 KB)** and a private dark-mode loopback dashboard. Install it in 2 minutes, paste one secure link into your browser AI (or run `--stdio` locally), and you're done.

---

## What's New in v2.0.0

| Upgrade | What You Get |
| :--- | :--- |
| **Zero-Crate Rust Acceleration Core (`rust-core/`)** | Pure `std`-only persistent NDJSON engine (`fxckmcp-core`, ~537 KB) delivering **7.2x faster 10 MB log tailing**, **3.6x faster fuzzy edit hints**, **3.4x faster parallel search**, and **100% ReDoS-immune Thompson NFA regex** — with automatic crash/timeout recovery and zero-friction pure-Node.js fallback (`FXCKMCP_NO_RUST=1`). |
| **Native Multimodal Images & Office/PDF Engine (`lib/documents.js`)** | `read_file`, `read_files`, and `fetch_url` return native MCP `type: "image"` blocks for `PNG`/`JPEG`/`GIF`/`WebP`. New `read_document` & `write_document` tools read, create, and edit **PDF**, **DOCX** (Markdown, headings outline, XML text patch), and **XLSX/XLSM** (sheets, `r:id` resolution, ranges, search, generation) with **zero external dependencies** and ZIP/PDF-bomb output limits. |
| **Smarter Edits & Negative-Line Tailing** | `edit_file` & `multi_edit_file` preserve `CRLF`/`LF` line endings automatically; `edit_file` adds `expected_replacements` + Rust Levenshtein closest-match hints on miss; `read_file` supports negative `start_line` (e.g. `-50`) for instant 64 KB reverse-chunk tailing. |
| **Streaming Search & Interactive REPLs** | Paginated codebase search (`start_search` / `get_more_search_results` / `stop_search`), interactive stdin/stdout REPL control with prompt detection (`interact_with_process`), and cross-platform OS process tools (`list_processes`, `kill_process`). |
| **Catastrophic Command Guard + Approval Tokens (`lib/safety.js`)** | Even when Shell is ON, destructive commands (`rm -rf/-fr /`, drive-root deletes, `mkfs`/`format`, raw `dd`, `shutdown`, `curl \| sh`, `iwr \| iex`) are blocked until the local owner clicks **Approve** in the loopback dashboard to mint a single-use, SHA-256 command-bound `approval_token` (supported by both `execute_command` and `start_job`). |
| **Local `--stdio`, Non-Root Docker & MCP Apps** | Zero-network `fxckmcp . --stdio` for Claude Desktop / Cursor / Windsurf, multi-stage non-root `Dockerfile` (`FXCKMCP_HOST=0.0.0.0`), cross-chat history (`get_recent_tool_calls`), and 3 inline **MCP Apps** cards (`ui://fxckmcp/status-card`, `process-monitor`, `tool-history`). |

See the full release history in **[`CHANGELOG.md`](CHANGELOG.md)**.

---

## How It Works (In 10 Seconds)

```text
  [ Web & Desktop AIs ]       [ Tunnel or Local Pipe ]           [ Your PC (FxckMcp v2.0.0) ]
  ChatGPT / Claude /    --->  Tailscale Funnel (Permanent)  --->  127.0.0.1:9494 (or --stdio)
  Gemini Web / Stitch         Cloudflare Quick (Trial)            • Rust Core (0 crates) + Node
  Claude Desktop/Cursor       or --stdio / Docker Sandbox         • Folder Jail + Approval Tokens
                                                                  • 36 Local PC Tools + MCP Apps
                                                                  • Private Loopback Dashboard
```

1. **You run FxckMcp on your PC** (zero npm dependencies + optional zero-crate Rust core for native speed).
2. **Connect remotely or locally:** Use a free **Tailscale Funnel** / **Cloudflare Quick** HTTPS URL for browser AIs, or `--stdio` / Docker for local desktop AI clients.
3. **Control everything privately:** Manage security presets, active folder, pending command approvals, live metrics, and diagnostics from `http://127.0.0.1:9494/`.

<p align="center">
  <img src="docs/architecture.svg" alt="FxckMcp Architecture and Security Boundary" width="100%" />
</p>

---

## Complete Beginner Setup Guide (No Local AI Needed!)

Never used MCP or Node.js before? Follow these 5 numbered steps from top to bottom. It takes about **3 minutes**.

> **Already have a local AI coding agent?** You can skip the manual steps: just give `https://github.com/zackruce/fxckmcp` to your local AI and tell it *"Clone and set up FxckMcp on my PC"* — it will follow [`AGENTS.md`](AGENTS.md) automatically.

### Step 1: Install Node.js (Free, 1 Minute)

FxckMcp runs on **Node.js 18 or newer** with **zero external packages**.

- Go to **[nodejs.org](https://nodejs.org/)**, download the **LTS** installer for Windows, macOS, or Linux, and click Next through the installer.
- Verify it worked by opening **PowerShell** (Windows) or **Terminal** (macOS/Linux) and typing:
  ```bash
  node -v
  ```
  You should see something like `v22.x.x` (anything `v18` or higher works).

---

### Step 2: Download FxckMcp (Pick One Method)

#### Method A — Download ZIP (Easiest if you don't have Git)
1. Go to **[GitHub Releases (`v2.0.5`)](https://github.com/zackruce/fxckmcp/releases/latest)** and download **Source code (zip)**.
2. Unzip it somewhere easy to find — for example `C:\fxckmcp` on Windows or `~/fxckmcp` on macOS/Linux.
3. Open **PowerShell** / **Terminal** and go into that folder:
   ```bash
   cd C:\fxckmcp          # Windows example
   # cd ~/fxckmcp         # macOS / Linux example
   ```

#### Method B — One-Line Installer (Requires Git)
- **Windows (PowerShell):**
  ```powershell
  irm https://raw.githubusercontent.com/zackruce/fxckmcp/main/install.ps1 | iex
  ```
- **macOS / Linux (Terminal):**
  ```bash
  curl -fsSL https://raw.githubusercontent.com/zackruce/fxckmcp/main/install.sh | bash
  ```

#### Method C — Git Clone
```bash
git clone https://github.com/zackruce/fxckmcp.git
cd fxckmcp
```

---

### Step 3: Start FxckMcp

Pick how you want to start:

- **Fastest 10-second test (no account needed):**
  ```bash
  node fxckmcp.js . --cloudflare
  ```
- **Recommended permanent setup (after Step 4 Tailscale setup):**
  ```bash
  node fxckmcp.js . --funnel
  ```

Your browser will automatically open the private local dashboard at **`http://127.0.0.1:9494/`**.

> **Tip:** Replace `.` with the path to any project folder you want your AI to access, e.g. `node fxckmcp.js "C:\Users\You\Documents\my-app" --funnel`. You can also switch folders anytime inside the dashboard with the **Browse Folder...** button.

<p align="center">
  <img src="docs/terminal.svg" alt="FxckMcp CLI Quickstart and 24x7 Headless Startup Showcase" width="100%" />
</p>

---

### Step 4: Get a Permanent HTTPS URL with Tailscale Funnel (2 Minutes)

Browser AIs (ChatGPT, Claude Web, Gemini Web / Stitch) run in the cloud, so they **cannot** connect to `http://127.0.0.1:9494` directly. They need a secure `https://` URL.

**Tailscale Funnel** (free personal plan) gives your PC **one permanent HTTPS URL forever** that survives restarts and reboots:

1. Download and install Tailscale from **[tailscale.com/download](https://tailscale.com/download)** and sign in with Google, GitHub, or Microsoft.
2. Open the **[Tailscale Admin Console -> DNS](https://login.tailscale.com/admin/dns)** and toggle ON both **MagicDNS** and **HTTPS Certificates**.
3. Open PowerShell / Terminal and run:
   ```bash
   tailscale funnel --bg 9494
   ```
   *(If Tailscale prints a one-time approval URL to enable Funnel on your tailnet, click it and click **Enable**.)*
4. Start FxckMcp in Funnel mode (or click **Tailscale Funnel** inside the dashboard):
   ```bash
   node fxckmcp.js . --funnel
   ```
5. Look at the top of your dashboard (`http://127.0.0.1:9494/`) — you now have a permanent URL like:
   ```text
   https://<your-pc>.<your-tailnet>.ts.net/mcp/<your-secret-token>
   ```
   It will **never change**, even after restarting your PC.

---

### Step 5: Paste Your MCP URL Into Your Web AI

Click **Copy MCP URL** at the top of the dashboard (`http://127.0.0.1:9494/`), then follow the exact steps for your AI below.

---

## Connect Your Web AI (Step-by-Step)

The FxckMcp dashboard also includes an interactive **Connect Your AI Wizard** with these exact steps and one-click copy buttons.

<details open>
<summary><strong>🟢 1. ChatGPT (<code>chatgpt.com</code> — Connectors / Apps)</strong></summary>

<br />

1. Open **[chatgpt.com](https://chatgpt.com)** in your browser.
2. Click your profile icon -> **Settings** -> **Apps & Connectors** *(if you see **Advanced Settings**, turn on **Developer Mode**)*.
3. Click **Create** / **Add MCP Server** (or **New Connector**).
4. Set **Name** to `FxckMcp`.
5. **Choose your authentication method:**
   - **Easiest (Token-in-URL):** Paste your primary **MCP URL** (`https://<pc>.<tailnet>.ts.net/mcp/<token>`) and select **No Auth** (your secret bearer token is already inside the URL).
   - **OAuth 2.1 + PKCE:** Click **More URLs** in the FxckMcp dashboard, copy the **OAuth 2.1 URL** (`https://<pc>.<tailnet>.ts.net/mcp`), select **OAuth**, leave Client ID/Secret blank (FxckMcp supports Dynamic Client Registration automatically), and approve the one-time consent screen with your owner token.
6. Click **Save / Create**, enable `FxckMcp` in a new chat, and ask:
   > *"List the files in my active project folder and summarize what this project does."*

</details>

<details open>
<summary><strong>🟠 2. Claude (<code>claude.ai</code> &amp; Claude Desktop Custom Connectors)</strong></summary>

<br />

1. Open **[claude.ai](https://claude.ai)** (or **Claude Desktop**).
2. Go to **Settings** -> **Connectors** -> **Add custom connector**.
3. Set **Name** to `FxckMcp`.
4. Paste your **MCP URL** (`https://<pc>.<tailnet>.ts.net/mcp/<token>`) into the **Remote MCP server URL** box.
5. Leave **OAuth Client ID** and **OAuth Client Secret** blank (authentication is already handled by your secret token in the URL) and click **Add**.
6. Start a new chat, verify `FxckMcp` is enabled in the tools/connectors menu, and ask:
   > *"List the files in my active project folder and summarize what this project does."*

</details>

<details open>
<summary><strong>🔵 3. Gemini Web / Stitch / Antigravity &amp; Gemini CLI</strong></summary>

<br />

**For Gemini Web / Stitch (Cloud MCP Host):**
1. Open your workspace **Integrations / MCP Connectors** settings and click **Add MCP Server** (Streamable HTTP).
2. Paste your public HTTPS **MCP URL** (`https://<pc>.<tailnet>.ts.net/mcp/<token>`) and save.
3. **Recommended for smooth multi-step coding:** If your host restricts non-read-only tools by default, enable **Auto-Approve Hints** in Section 2 of the FxckMcp dashboard (or allow write/shell tools in your connector provider settings).
4. FxckMcp automatically caps shell commands at **55 seconds** and gzip-compresses responses (**91% smaller**) so Gemini never hits its 60-second `DEADLINE_EXCEEDED` timeout.

**For Gemini CLI / Antigravity (Local MCP Host):**
Add this to `~/.gemini/settings.json` (works with either your Localhost URL or your Tailscale Funnel URL — you can copy the ready-made JSON right from the **Gemini / CLI** tab in the dashboard):
```json
{
  "mcpServers": {
    "fxckmcp": {
      "httpUrl": "http://127.0.0.1:9494/mcp/<your-token>"
    }
  }
}
```

</details>

<details>
<summary><strong>⚡ 4. Claude Desktop / Cursor / Windsurf / VS Code (Local <code>--stdio</code>, Zero Network)</strong></summary>

<br />

Run FxckMcp directly over `stdin`/`stdout` with zero open ports, Rust acceleration, and Folder Jail enforced. You can also copy this pre-filled snippet from the **Local Stdio** tab inside the dashboard:

```json
{
  "mcpServers": {
    "fxckmcp": {
      "command": "node",
      "args": ["/path/to/fxckmcp/server.js", "--stdio", "/path/to/your/project"]
    }
  }
}
```

Pass `--enable-shell` or `--read-only` in `args` to customize permissions per workspace.

</details>

---

## Tailscale Funnel vs. Cloudflare Quick Tunnel

FxckMcp supports two free ways to give your browser AI a secure HTTPS link to your PC:

| Feature | Tailscale Funnel (**Recommended**) | Cloudflare Quick Tunnel (Instant Trial) |
| :--- | :--- | :--- |
| **Account Required?** | Free personal Tailscale account (2-minute setup) | **None** — works in 10 seconds |
| **URL Stability** | **1 Permanent URL Forever** (`https://<pc>.<tailnet>.ts.net/mcp/<token>`) | **New random URL every restart** (`*.trycloudflare.com`) |
| **Re-pasting in ChatGPT / Claude / Gemini** | **Never** — survives restarts & PC reboots | Every single time you restart FxckMcp |
| **AI Provider Reliability** | Rock-solid (zero bot challenges) | Cloudflare occasionally challenges cloud AI IPs |
| **24x7 Headless Boot Startup** | **Yes** — true set-and-forget | Not recommended (URL changes after reboot) |
| **Cost** | Free (Tailscale Personal plan) | Free |

> **Beginner Rule of Thumb:** Use `--cloudflare` if you just want to try FxckMcp right now in 10 seconds. Once you like it, spend 2 minutes setting up **Tailscale Funnel** so you never have to re-paste a connector URL again.

---

## The Local Dashboard

Whenever FxckMcp is running, open **`http://127.0.0.1:9494/`** in your browser. It is **strictly private to your PC** (never accessible over the internet) and organized into 5 clear panels:

1. **3-Step Setup Progress Strip** — Instantly shows whether your Local Server, HTTPS Tunnel, and AI Connection are green.
2. **Connect Your AI Wizard** — One-click copy for Primary MCP URL, OAuth 2.1 URL, Legacy SSE URL, Localhost URL, plus interactive tabs for **Claude Web**, **ChatGPT**, **Gemini / CLI**, **Local Stdio**, and **Tailscale Setup**, and a one-click Tunnel Mode switcher.
3. **Security Presets & Active Folder** — Switch between **Safe Read-Only**, **Jailed Coding**, and **Full PC Mode** in one click, toggle individual guardrails, or pick a new folder with your native OS folder picker.
4. **Live Activity, Approvals & Health Monitor** — Real-time requests/min, p50/p95 latency, Rust Core ops count, gzip bandwidth savings, pending catastrophic-command approvals, recent tool calls, active background jobs (with Stop buttons), and 24x7 auto-start status.
5. **Searchable MCP Tools & System Diagnostics** — Live search and filter all 36 tools (`All`, `Active`, `Read`, `Write`, `Shell`, `Blocked`) plus a one-click **Run Diagnostics** health check for Node.js, Rust Core, Tailscale, Git, Folder Jail, and Auto-Start.

---

## 24x7 Headless Auto-Start (Set & Forget)

Want your PC available to ChatGPT, Claude, or Gemini 24x7 — even after a Windows, macOS, or Linux reboot — with **zero terminal windows**?

```bash
# Install 24x7 headless startup (uses Tailscale Funnel by default)
node fxckmcp.js install-autostart /path/to/your/projects --funnel

# Optional: also enable shell commands in jailed coding mode
node fxckmcp.js install-autostart /path/to/your/projects --funnel --enable-shell

# Remove auto-start at any time
node fxckmcp.js uninstall-autostart
```

What this installs per platform:
- **Windows:** A silent `FxckMcp.vbs` entry in your Startup folder launching `scripts/fxckmcp-watchdog.ps1` with a single-instance mutex, zero console windows, local `/health` checks every 15s, and automatic Tailscale Funnel recovery.
- **macOS:** A user `LaunchAgent` (`~/Library/LaunchAgents/com.fxckmcp.agent.plist`) managed by `launchd` with `RunAtLoad` + `KeepAlive`.
- **Linux:** A `systemd --user` service (`~/.config/systemd/user/fxckmcp.service`) with `Restart=always`.

---

## Security Model & Quick Preset Modes

Switch security posture with one click in the dark-mode dashboard (or via CLI flags):

| Preset | File Reads | File Writes / Edits | Shell & Jobs | Folder Jail | Best For |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Safe Read-Only** | Yes | Blocked | Blocked | **Enforced** | Code reviews, Q&A, exploring unfamiliar repos |
| **Jailed Coding** | Yes | Inside project only | Inside project only | **Enforced** | Day-to-day coding, debugging, running unit tests |
| **Full PC Mode** | Anywhere | Anywhere | Anywhere | Disabled | Power users automating across drives (`--dangerously-skip-jail`) |

<details>
<summary><strong>🛡️ Built-in Security Hardening Details</strong></summary>

<br />

- **Loopback-Only Dashboard:** `/` and `/api/*` reject any request with tunnel/proxy headers (`X-Forwarded-For`, `CF-Ray`, `Tailscale-User-Login`) and require a per-process 256-bit `x-fxckmcp-admin` secret.
- **Strict Nonce CSP:** The dashboard enforces a per-request cryptographic nonce CSP with zero inline event handlers and zero external scripts/fonts.
- **Symlink, Null-Byte & Nested `.git` Jail:** `resolveInProject()` enforces realpath containment and blocks `../`, absolute escapes, symlinks pointing outside the project (including inside Rust `directory_tree` and `walk_files`), null bytes, and edits/deletes/moves targeting `.git/*`, nested `.git` repos, `.gitmodules`, or `.gitattributes` while shell is OFF.
- **Catastrophic Command Guard + Approval Tokens:** Even when Shell is ON, destructive shell patterns (`rm -rf/-fr /|~`, drive-root deletes, `mkfs`/`format`, raw `dd`, `shutdown`/`reboot`, `curl|wget ... | [sudo] sh`, `iwr|irm | iex`, fork bombs) are blocked unless paired with a single-use, SHA-256 command-bound `approval_token` granted in the local dashboard.
- **ReDoS & Document Bomb Protection:** Rust `search_files` runs a guaranteed linear-time Thompson NFA regex engine (with nested-quantifier rejection in Node fallback); OOXML/PDF parsers enforce `maxOutputLength` decompression caps against ZIP/PDF bombs.
- **SSRF & OAuth 2.1 Hardening:** `fetch_url` enforces `https://`, a 25s total deadline across redirects, and blocks private/loopback/CGNAT/link-local IPs after DNS resolution. OAuth enforces `S256`-only PKCE, owner-token consent, refresh-token rotation, and rate limits.
- **Browser Hardening & Non-Root Docker:** Blocks Private Network Access (PNA) preflights, DNS-rebinding `Host` headers, cross-site loopback POSTs, and oversized JSON-RPC batches (`>32`). Optional multi-stage `Dockerfile` runs as unprivileged user `fxckmcp` (`uid 10001`).

See **[`SECURITY.md`](SECURITY.md)** for full details and vulnerability reporting.

</details>

---

## All 36 Built-In Tools & CLI Reference

<details>
<summary><strong>🧰 Expand All 36 Built-In PC Tools</strong></summary>

<br />

| Category | Tool | Description |
| :--- | :--- | :--- |
| **Files & Media** | `read_file` | Read UTF-8 text (with `start_line`/`end_line` or negative reverse-tail), native PNG/JPEG/GIF/WebP images (`type: "image"`), or auto-extract PDF/DOCX/XLSX |
| | `read_files` | Batch-read multiple text files and/or images in a single round-trip |
| | `write_file` | Create or overwrite a text file (blocked in Read-Only mode) |
| | `write_files` | Batch-write multiple files in one call |
| | `edit_file` | Smart snippet replacement with CRLF/LF preservation, `expected_replacements`, and Rust fuzzy Levenshtein closest-match hints on miss |
| | `multi_edit_file` | Atomic multi-hunk file editor with CRLF/LF preservation |
| | `delete_file` | Delete a jailed file or folder (respects Read-Only & nested `.git` guard) |
| | `move_file` | Move or rename a jailed file or folder (respects Read-Only & nested `.git` guard) |
| | `list_directory` | List files and folders with byte sizes |
| | `directory_tree` | Compact depth-limited ASCII project tree (Rust-accelerated) |
| | `find_files` | Fast glob/pattern file finder (`*.js`, `src/**/*.ts`, Rust-accelerated) |
| | `search_files` | Parallel Rust search with ReDoS-proof Thompson NFA `regex`, `case_insensitive`, `file_pattern`, and `context_lines` |
| | `start_search` | Start a paginated streaming search session (`search_id` + first page) |
| | `get_more_search_results` | Page through results of an active `search_id` |
| | `stop_search` | Release memory for an active search session |
| | `get_file_info` | File size, type, and ISO timestamps |
| **Documents** | `read_document` | Native PDF text extraction, DOCX Markdown/outline, and XLSX/XLSM sheet/range/search (zero external packages) |
| | `write_document` | Create DOCX from Markdown, patch DOCX XML (`old_text`/`new_text`), generate XLSX from sheets JSON, or generate PDF |
| **Git (No Shell)** | `git_status` | Safe `git status --short --branch` (anti-hook flags) |
| | `git_diff` | Safe `git diff` for the repo or a single jailed path |
| | `git_log` | Recent commit history with optional `path`, `limit`, and `since` filters |
| | `git_blame` | Line-range `git blame` on a jailed file (`start_line`/`end_line`) |
| | `git_show` | Safe commit/ref inspection (defaults to `HEAD`; supports `stat_only: true`) |
| | `git_branches` | List local (or `all: true` remote) branches with latest commit & upstream tracking |
| **Shell & Processes** | `execute_command` | Run a command (opt-in; 55s cap; catastrophic command guard + one-time owner `approval_token`) |
| | `start_job` | Start a long-running or interactive background process (dev server, REPL, watcher) |
| | `interact_with_process` | Send stdin to a running job, wait for prompt/idle output, and paginate with negative tail offsets |
| | `job_status` | Inspect job status, exit code, and paginated/tailed logs |
| | `stop_job` | Kill a background job's entire process tree (`SIGTERM` -> `SIGKILL` escalation; requires Shell ON) |
| | `list_jobs` | List all background jobs |
| | `list_processes` | Cross-platform OS process list with PID, RSS memory, and filter (Rust `/proc` accelerated on Linux) |
| | `kill_process` | Terminate an OS process by PID (blocks PID 1 and FxckMcp itself; requires Shell ON) |
| **Web & Context** | `fetch_url` | Fetch public `https://` docs/APIs/images (SSRF-hardened, 25s total deadline) |
| | `get_recent_tool_calls` | Query local rotating `~/.fxckmcp/history.jsonl` for cross-chat context recovery |
| **Workspace** | `get_current_project` | Return the active project folder |
| | `set_project` | Switch active folder (hidden & blocked while Folder Jail is active) |

</details>

<details>
<summary><strong>⌨️ Expand Full CLI Reference, Rust Build &amp; Docker</strong></summary>

<br />

```bash
node fxckmcp.js [project-folder] [options]
node fxckmcp.js [project-folder] --stdio      # Local stdio transport (Claude Desktop / Cursor / Windsurf)
node fxckmcp.js doctor [--port 9494]          # Verify Node, Rust Core, Git, Tailscale, Cloudflared, port
node fxckmcp.js status [--port 9494] [--json] # Live health, Rust Core ops, tunnel URL, sessions, latency
node fxckmcp.js url [--port 9494] [--raw|--json] # Print ready-to-paste MCP/SSE/dashboard URLs
node fxckmcp.js tools [--port 9494] [--json]  # List all 36 MCP tools (live or offline)
node fxckmcp.js logs [--lines 50]             # Tail rotating server.log and watchdog.log
node fxckmcp.js install-autostart [options]   # Install 24x7 headless boot service
node fxckmcp.js uninstall-autostart           # Remove 24x7 headless boot service

# Optional: compile the 537 KB zero-crate Rust acceleration core (offline-buildable)
npm run build:rust

# Optional: run inside a non-root Docker sandbox
docker build -t fxckmcp:2.0.5 .
docker run --rm -p 127.0.0.1:9494:9494 -v "$(pwd):/workspace" fxckmcp:2.0.5
```

| Flag | Description |
| :--- | :--- |
| `--port <n>` | Local HTTP port (default: `9494`; auto-picks a free port if busy outside `--funnel`) |
| `--funnel` | Use Tailscale Funnel (recommended permanent URL) |
| `--cloudflare` | Use Cloudflare Quick Tunnel (zero-account temporary URL) |
| `--no-tunnel` | Localhost only |
| `--stdio` | Run as a zero-network local stdio MCP server for Claude Desktop / Cursor / Windsurf |
| `--no-open` | Don't auto-open the browser dashboard |
| `--read-only` | Start in Safe Read-Only mode |
| `--enable-shell` | Enable `execute_command`, interactive jobs, and `kill_process` |
| `--auto-approve` | Mark write/shell tools as read-only in MCP annotations (OFF by default) |
| `--no-auto-approve` | Explicitly keep write/shell tools marked destructive (the default) |
| `--dangerously-skip-jail` | Disable Folder Jail (Full PC Mode) |
| `--token <secret>` | Provide a custom bearer token |
| `--rotate-token` | Generate and save a new random bearer token in `~/.fxckmcp/token` |

</details>

---

## Rust Core & Stress-Test Benchmarks

Verified via `cargo test`, `npm test`, and `FXCKMCP_NO_RUST=1 npm test` (33 end-to-end functional, security, OAuth 2.1, SSE, stdio, document, REPL, and high-concurrency tests + 8 Rust unit tests — **100% pass, 0 errors** in both Rust and pure-Node modes):

<p align="center">
  <img src="docs/benchmarks.svg" alt="FxckMcp v2.0.0 Rust Core and Stress-Test Benchmarks" width="100%" />
</p>

| Benchmark Workload (500-File Repo + 10 MB Log) | Rust Core v2.0 (`537 KB`, 0 crates) | Pure Node.js Fallback | Speedup |
| :--- | :---: | :---: | :---: |
| **10 MB Log Reverse Tail (`start_line: -20`)** | **12.15 ms** | 87.21 ms | **7.18x faster** |
| **Fuzzy Levenshtein Edit Hint (2,000-line file)** | **20.74 ms** | 73.97 ms | **3.57x faster** |
| **500-File Parallel Literal Search** | **10.74 ms** | 36.19 ms | **3.37x faster** |
| **500-File Glob Discovery (`**/file_1*.js`)** | **3.51 ms** | 10.19 ms | **2.90x faster** |
| **500-File ReDoS-Proof Regex Search** | **20.91 ms** | 40.34 ms | **1.93x faster** (+ linear-time NFA) |
| **High-Concurrency Stress (24 workers, 200 calls + 16 SSE)** | **811 req/s** (p50 24 ms, **0 errors**) | 603 req/s (p50 29 ms, 0 errors) | **1.34x throughput** |
| **Gzip Compression (Async `zlib`)** | **91% payload reduction** (38.3 KB -> 3.35 KB) | 91% reduction | — |

Run the exact same verification suite on your own machine anytime:
```bash
npm run test:rust && npm test && FXCKMCP_NO_RUST=1 npm test
```

---

## FAQ

<details>
<summary><strong>Can someone on the internet open my FxckMcp dashboard?</strong></summary>

No. The dashboard (`/`) and all `/api/*` endpoints strictly reject any request that arrives through a tunnel or proxy header and require a per-process secret only served on `127.0.0.1`.
</details>

<details>
<summary><strong>Where is my secret token stored?</strong></summary>

In `~/.fxckmcp/token` (with `0600` permissions). Pass `--rotate-token` anytime to invalidate the old token and generate a new one.
</details>

<details>
<summary><strong>Why is Shell off by default?</strong></summary>

Most coding and document tasks only need file reads, searches, and edits. Keeping Shell opt-in means an AI can never run commands unless you explicitly flip **Enable Shell** in the dashboard or pass `--enable-shell`.
</details>

<details>
<summary><strong>Do I need Rust installed to use FxckMcp v2.0.0?</strong></summary>

No. Rust is 100% optional. If `cargo` is present during install (or when you run `npm run build:rust`), FxckMcp compiles its 537 KB zero-crate Rust acceleration core automatically. Otherwise, every single one of the 36 tools runs seamlessly in pure Node.js (you can also force pure-Node mode anytime with `FXCKMCP_NO_RUST=1`).
</details>

<details>
<summary><strong>Why did my Cloudflare URL stop working after I restarted my PC?</strong></summary>

Cloudflare Quick Tunnels generate a brand-new random `*.trycloudflare.com` URL on every launch. Switch to **Tailscale Funnel** (`--funnel`) for one permanent URL that survives restarts forever.
</details>

---

## Changelog & License

- **Release History:** See **[`CHANGELOG.md`](CHANGELOG.md)** and **[GitHub Releases](https://github.com/zackruce/fxckmcp/releases)**.
- **Security Policy:** See **[`SECURITY.md`](SECURITY.md)**.
- **License:** MIT License — see [LICENSE](LICENSE).
