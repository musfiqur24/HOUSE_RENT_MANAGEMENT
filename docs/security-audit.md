# Security audit

Date: 2026-12-22
Scope: authentication, authorization, multi-tenant isolation, API routes, webhooks, secrets, headers, dependencies and deployment defaults.

Method: manual review of every server action, route handler, service and auth helper, plus `npm audit` and a production-mode smoke test (build + `next start` + browser render).

## How authentication works now

- Login verifies the password with bcrypt (cost 12) and signs a **JWT (HS256)**.
- The JWT carries signed claims: `sub` (user id), `role` (`SUPER_ADMIN` / `ADMIN` / `TENANT`), `tokenVersion`, `tenancyId`, `tenantProfileId`, `mustChangePassword`.
- The token is stored in an **httpOnly, SameSite=Lax cookie** (`hrms_session`; `Secure` in production). Nothing is stored in `localStorage`/`sessionStorage`.
- Every request re-verifies the signature, algorithm, issuer and audience. Privileged code additionally reloads the user from MongoDB and compares `tokenVersion`/`isActive` (`getCurrentUser`), so disabling a user or changing their role takes effect immediately.
- Roles live in the **signed JWT payload (claims)**, not the JWT header. The header only describes `alg`/`typ` and is not authenticated data.

## Findings

Severity: **C** critical, **H** high, **M** medium, **L** low. Status: **Fixed** or **Accepted**.

| # | Sev | Finding | Status |
| --- | --- | --- | --- |
| 1 | H | Server actions authorized from the raw JWT only. A disabled admin / stale role could keep invoking actions until token expiry. | Fixed |
| 2 | H | `/api/cron/generate-invoices` ran unauthenticated when `CRON_SECRET` was unset. | Fixed |
| 3 | H | `generateMonthlyInvoices` was exported from a `"use server"` module, making it a publicly callable server action with no auth check. | Fixed |
| 4 | H | Payment webhook idempotency was check-then-insert: concurrent deliveries could record the payment twice. | Fixed |
| 5 | H | Production secrets silently fell back to published dev defaults (`AUTH_SECRET`, payment webhook, cron). | Fixed |
| 6 | H | Admin PDF endpoints loaded invoices/payments without workspace scope, allowing cross-admin downloads. | Fixed |
| 7 | H | A tenant account could be attached to a second active tenancy (cross-workspace hijack / inconsistent portal state). | Fixed |
| 8 | M | No security headers or CSP; `X-Powered-By` exposed. | Fixed |
| 9 | M | CSRF origin check allowed requests with no `Origin` header. | Fixed |
| 10 | M | Login skipped bcrypt for unknown phones, enabling timing-based account enumeration. | Fixed |
| 11 | M | `mustChangePassword` was enforced only in the proxy, not in actions/API routes. | Fixed |
| 12 | M | PDF routes returned raw internal error messages. | Fixed |
| 13 | M | JWT had no algorithm/issuer/audience pinning and a 7-day lifetime. | Fixed |
| 14 | M | Checkout accepted any `invoiceId` from a tenant. | Fixed |
| 15 | M | MongoDB container was published on all host interfaces without auth. | Fixed |
| 16 | M | Receipt-number partial index used an expression MongoDB rejects; index never existed. | Fixed |
| 17 | L | In-memory rate limiting is per process and keyed by spoofable `x-forwarded-for`. | Accepted |
| 18 | L | Logout deletes the cookie but does not revoke an already-stolen token. | Accepted |
| 19 | L | CSP allows inline scripts/styles (required by Next.js without a nonce pipeline). | Accepted |
| 20 | L | SMS webhook has no timestamp freshness window (status updates are idempotent; DELIVERED is terminal). | Accepted |
| 21 | L | Disabling an admin does not suspend their tenants' portal logins. | Accepted |
| 22 | L | Payment webhook trusts the gateway-signed tenancy/amount (signature is the trust boundary). | Accepted |
| 23 | M | The seed script printed the super admin password to the console/logs. | Fixed |

## What was changed

1. **DB-validated authorization in actions** – every server action now resolves `getCurrentUser()` (checks `isActive`, `tokenVersion`, DB role) instead of trusting the JWT alone. `requireRole` also rejects `mustChangePassword` sessions.
2. **Cron auth** – both cron routes always require a valid `Authorization: Bearer <CRON_SECRET>` or (development only) an admin session; in production a missing secret fails closed with 503.
3. **No business logic in action modules** – invoice cron work moved to `src/modules/billing/cron.ts`.
4. **Webhook idempotency** – the gateway order id is attached at payment creation and protected by a unique partial index (`unique_gateway_order`); duplicate deliveries return `{ duplicate: true }`. Signature comparison is constant-time.
5. **Secrets fail closed** – `AUTH_SECRET` must be 32+ random characters in production, the payment webhook refuses to run with no/default secret, cron refuses without a secret, and the seed script refuses the default password in production. `docker-compose.yml` no longer ships production secret defaults.
6. **Workspace isolation** – invoice/payment PDFs are scoped for admins; checkout validates that the invoice belongs to the caller's tenancy; a unique partial index enforces one active tenancy per tenant account.
7. **Headers** – `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, HSTS and a production CSP; `poweredByHeader: false`.
8. **CSRF** – cookie-authenticated mutations require a matching `Origin` (or `Referer` fallback); neither is rejected.
9. **Login timing** – a dummy bcrypt hash is always compared.
10. **JWT hardening** – algorithm pinned to HS256, issuer/audience verified, role/version claims validated, lifetime reduced to 24 h, cookie max-age aligned.
11. **Password limits** – max 72 bytes (bcrypt truncation limit) on login/change/admin creation.
12. **Docker** – Mongo published on `127.0.0.1` only; the app image already runs as a non-root user.
13. **Indexes** – `npm run db:sync-indexes` creates the new ownership, gateway-order and one-active-tenancy-per-user indexes.

## Verified controls

- No `localStorage`/`sessionStorage`/`document.cookie` usage anywhere.
- No `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `child_process` usage.
- All 30 server actions were enumerated and reviewed; only `loginAction` is public by design.
- Tenant pages and APIs filter by the session's DB-backed `tenancyId`.
- Cross-admin reads/writes are scoped by `ownerId` in repositories and re-checked with `assertOwner` in services.
- Webhook signatures use HMAC-SHA256 with constant-time comparison; the SMS webhook fails closed when no secret is configured.
- `npm audit --omit=dev`: **0 vulnerabilities**.
- Production build, `next start` smoke test and CSP header check pass; login renders correctly under the CSP.
- End-to-end browser test: the super admin signs in, lands on the platform dashboard, the httpOnly session cookie is set, and `localStorage`/`sessionStorage` are empty.

## Required deployment configuration

```env
AUTH_SECRET=<32+ random characters>
CRON_SECRET=<random>
PAYMENT_WEBHOOK_SECRET=<random>
SMS_WEBHOOK_SECRET=<random>
APP_URL=https://your-domain
SEED_ADMIN_PASSWORD=<strong, non-default>
```

Then `npm run db:sync-indexes`. Use HTTPS. Rotate any secret that has ever been committed or shared.
