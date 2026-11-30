# SECURITY.md — ExpenseTrack Security Policy

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Email: [your-email@example.com]  
Response time: within 48 hours.

---

## Security Architecture

### Authentication
- **Mechanism**: JSON Web Token (JWT) delivered exclusively via **HttpOnly, Secure, SameSite=Lax cookies**.
- Tokens are **never** stored in `localStorage` or `sessionStorage`.
- Tokens are signed with `HS256` and minimum 32-character secret.
- Token version field (`tokenVersion`) in `User` model — increment to invalidate all sessions.
- `none` algorithm explicitly rejected.

### CSRF Protection
- All state-changing requests require `X-Requested-With: XMLHttpRequest` header.
- CORS allowlist enforced — origins not in the allowlist receive HTTP 403.
- SameSite=Lax cookies provide additional CSRF protection.

### Rate Limiting
- General API: 300 requests / 15 min per IP
- Auth endpoints (login/register): 10 requests / 15 min per IP+email
- Email-based: 30 failed attempts / hour per email (`skipSuccessfulRequests: true`)

### Input Validation
- All API inputs validated with `express-validator`.
- Monetary amounts validated to ≥0, max 1,000,000,000, max 2 decimal places.
- CSV export cells sanitized against formula injection (`=`, `+`, `-`, `@`, TAB, CR prefix).
- MongoDB queries use Mongoose schemas — no raw query string injection.

### Database Safety Guards
- Atlas connections blocked in non-production environments unless explicit `--i-know-this-is-production` flag.
- Administrative scripts use `assertSafeDatabase()` before any writes.
- All financial mutations use MongoDB transactions for atomicity.

### HTTP Security Headers (via Helmet)
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- Content-Security-Policy configured by Helmet defaults.

### Secrets
- JWT secret validated at startup: minimum 32 characters, no placeholder patterns.
- Secrets never logged, printed, or committed.
- `.env` files are gitignored.

---

## Known Limitations
- Free-tier Render deployment has cold-start latency (not a security issue).
- MongoDB Atlas M0 free tier has shared infrastructure (acceptable for personal finance tracker).

---

## Dependency Auditing
Run `npm audit` in both `server/` and `client/` regularly.  
Critical/high severity vulnerabilities should be patched within 7 days.
