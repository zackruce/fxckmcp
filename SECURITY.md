# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :---: |
| `2.0.x` | Yes |
| `< 2.0.0` | No (upgrade to latest `2.0.x`) |

## Security Architecture Summary

FxckMcp is designed to fail closed by default:
- **Loopback-only control plane:** The web dashboard (`/`) and `/api/*` endpoints verify that the TCP peer address (`req.socket.remoteAddress`) is a loopback address (`127.0.0.0/8`, `::1`, or `::ffff:127.0.0.0/104`), require a loopback `Host` header, reject tunnel/proxy headers (`X-Forwarded-For`, `CF-Ray`, `Tailscale-User-Login`), and require a per-process 256-bit `x-fxckmcp-admin` secret.
- **Authenticated MCP plane:** `/mcp`, `/sse`, `/messages`, and `/call` require a bearer token (`~/.fxckmcp/token`, mode `0600`) or an owner-approved OAuth 2.1 + PKCE (`S256`-only) access token.
- **Folder Jail & Git Guard:** File tools enforce realpath containment inside the active project folder (blocking `../`, symlinks escaping the jail, null bytes, and `.git` / `.gitmodules` / `.gitattributes` modifications while shell is OFF).
- **Opt-In Shell + Approval Tokens:** Shell execution (`execute_command`, `start_job`, `interact_with_process`, `kill_process`) is OFF by default. Even when enabled, catastrophic command patterns require a single-use, command-bound SHA-256 approval token minted by the local owner in the dashboard.
- **SSRF & Document Guards:** `fetch_url` enforces `https://` and rejects private/loopback/link-local/CGNAT IPs after DNS resolution; OOXML/PDF parsers cap decompressed stream sizes against ZIP/PDF bombs.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, open a private report via the repository's **Security -> Advisories -> Report a vulnerability** page on GitHub (`zackruce/fxckmcp`) with:
1. Affected version, OS, and Node.js / Rust version.
2. Minimal reproduction steps or proof-of-concept request.
3. Expected vs. actual security boundary behavior.

Reports are acknowledged promptly, and verified fixes are released with credit to the reporter unless anonymity is requested.
