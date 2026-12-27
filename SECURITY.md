# Security Policy

Security and family privacy (especially protecting children's photos and home addresses) are top priorities for **Family Quest Hub**.

## Reporting a Vulnerability
**Please do NOT open a public GitHub Issue for security vulnerabilities.**

Instead, please report them privately using **GitHub Private Vulnerability Reporting**:
1. Go to the repository's **Security** tab.
2. Click **Advisories** → **Report a vulnerability**.
3. Describe the issue, steps to reproduce, and potential impact.

We aim to acknowledge reports within **72 hours** and share a fix timeline as quickly as possible.

## What's in Scope
- Authentication, session, Magic Link, or refresh token bypasses
- Broken Circle isolation (accessing another family Circle's data, quests, posts, or members)
- Private media proxy leaks (`/api/media/[...key]`) or missing auth/Circle checks
- Exposure of server-only secrets (`AUTH_SECRET`, `VAPID_PRIVATE_KEY`, `GEMINI_API_KEY`, `GOOGLE_MAPS_API_KEY`)
- SSRF, XSS, CSRF, or SQL injection vulnerabilities
- Push notification subscription hijack or unauthorized sends

## Supported Versions
| Version | Supported |
| :--- | :--- |
| `main` (latest) | ✅ Yes |
| Older commits | Please update to latest `main` |

Thank you for helping keep families safe!
