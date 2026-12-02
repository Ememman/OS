# Security Policy

Security is a priority for **Portfolio OS** (`https://emman-os-portfolio.com` and `https://portfolio-os-api-5c7z.onrender.com`). We appreciate responsible disclosure of any vulnerabilities you discover.

---

## Supported Versions

Only the latest deployed version on the `main` branch is actively supported with security updates.

| Branch / Version | Supported |
| :--- | :---: |
| `main` (Production) | ✅ Yes |
| `dev` (Pre-release) | ⚠️ Best effort |
| Older commits / forks | ❌ No |

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, pull requests, or public chatrooms.**

Instead, report them privately using one of the following methods:

1. **GitHub Private Vulnerability Reporting (Preferred):**
   Go to the repository's **Security** tab → **Advisories** → **Report a vulnerability** (`https://github.com/Ememman/OS/security/advisories/new`).
2. **Direct Email:**
   Send details to **mendozajamesemmanuel@gmail.com** with the subject line:
   `[Security] Portfolio OS — <short summary>`

### What to Include
To help reproduce and resolve the issue quickly, please include:
- A clear description of the vulnerability and its potential impact.
- Affected URL, endpoint, or source file path.
- Step-by-step reproduction instructions or a minimal proof of concept.
- Any suggested fix or mitigation (optional).

### Response Timeline
- **Acknowledgment:** Within **48–72 hours** of receiving your report.
- **Triage & Assessment:** Within **5 business days**.
- **Fix & Disclosure:** Once patched and deployed to production, we will coordinate disclosure and credit you (if desired).

---

## Security Architecture & Safeguards

Portfolio OS implements the following baseline protections:
- **Origin Allowlist (CORS & Socket.IO):** Only explicitly trusted production domains, preview deployments, and localhost origins are accepted by the API server.
- **Authentication & Ownership Checks:** Administrative endpoints (such as `GET /api/contact/inquiries`) are protected with timing-safe `ADMIN_API_KEY` verification; chat message removals verify sender session ownership (`x-client-id`) or admin credentials.
- **Input Sanitization & Rate Limiting:** User-submitted content (chat, guestbook, contact inquiries, project feedback, URLs, and avatars) is validated, sanitized against XSS/unsafe URI schemes, and rate-limited.
- **Sandboxed Execution & Headers:** CodePlay previews execute inside a restricted iframe sandbox, and HTTP security headers (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) are enforced on both the frontend and backend.
- **Secret Management:** Database credentials and API keys are never hardcoded and are loaded strictly from environment variables (`MONGODB_URI`, `ADMIN_API_KEY`, `YOUTUBE_API_KEY`).

---

## Scope

### In Scope
- `https://emman-os-portfolio.com` (Cloudflare Workers frontend)
- `https://portfolio-os-api-5c7z.onrender.com` (Render Express & Socket.IO backend)
- Source code in `client/` and `server/` of `Ememman/OS`

### Out of Scope
- Denial-of-service (DoS / DDoS) or volumetric load testing against hosted free-tier infrastructure
- Automated vulnerability scanners that spam public endpoints (chat, guestbook, contact form, or leaderboard)
- Third-party external services (GitHub API, iTunes API, YouTube API, Open-Meteo, Cloudflare, Vercel, Render)
- Social engineering or physical attacks
