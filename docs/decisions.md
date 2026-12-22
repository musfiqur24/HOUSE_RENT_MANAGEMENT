# Decisions and assumptions

This document records implementation choices made for the Home Rental Management System where the product requirements were ambiguous or where a safe default was needed. It is the source of truth for "why" behind defaults; change these deliberately and update code/config together.

## 1. Money and locale
- **Currency:** BDT is the default display currency.
- **Minor units:** All monetary amounts are stored as integer minor units (paisa, 1 BDT = 100). Services convert/format at the edge (`src/lib/money.ts`).
- **Rounding:** Gateway amounts are rounded to the nearest minor unit when converting from user-entered decimals. No floating-point arithmetic is used for stored balances.

## 2. Authentication and sessions
- **Session transport:** Signed JWT (HS256, issuer/audience pinned) in an `httpOnly` cookie (`hrms_session`), `sameSite=lax`, `secure` in production, 24-hour max age. Nothing is stored in `localStorage`.
- **Token claims:** `sub`, `role`, `tokenVersion`, `tenancyId`, `tenantProfileId`, `mustChangePassword`. Roles are signed claims in the JWT payload (the JWT header is unauthenticated metadata).
- **Session validity:** The JWT carries `tokenVersion`. Every privileged request resolves the fresh user from the database and rejects sessions whose token version or active flag no longer match (`getCurrentUser`). This makes password changes, resets, admin disabling, and tenancy revocation take effect across devices.
- **Password hashing:** `bcryptjs` with cost factor **12**.
- **Generated passwords:** Random passwords for newly provisioned tenant users are generated server-side, returned to the admin once, and never stored in plaintext. Only the bcrypt hash is persisted.
- **Must-change-password:** Provisioned users are flagged to change their password on first login; this is enforced by the proxy and again by `requireRole`.

## 3. RBAC and tenancy scoping
- **Roles:** `SUPER_ADMIN` (platform owner), `ADMIN` (workspace owner), `TENANT` (portal).
- **Workspace ownership:** Buildings, floors, apartments, tenancies, tenant profiles, invoices, payments, announcements, SMS logs and audit entries carry an `ownerId`. Admins are restricted to `ownerId === their user id`; the super admin is unrestricted. See [`multitenancy.md`](multitenancy.md).
- **Enforcement:** RBAC is enforced in `src/proxy.ts` (route gate), in pages, and again inside server actions/services (`assertOwner`) (defense in depth).
- **Tenant data scope:** Tenant reads/writes are scoped by the active `tenancyId` from the authenticated session, not by user-supplied IDs. Ended tenancies lose portal access.
- **Admin management:** Only the super admin can create, enable/disable or reset the password of admins. Disabling bumps `tokenVersion`, revoking live sessions.

## 4. Data model and lifecycle
- **No hard deletes:** Payments, invoices, and audit-relevant records are append-only. Corrections use reversals/voids/status transitions, not destructive deletes.
- **Tenancy lifecycle:** Move-out ends the tenancy, deactivates tenant portal access (user deactivated + `tokenVersion` bumped), and frees the apartment. Historical records remain.
- **Idempotency:** Payment webhook processing uses the gateway order/transaction ID as the idempotency key; duplicate webhooks return a duplicate response without creating a second confirmed payment.

## 5. Payments
- **Manual payments:** Admin-recorded payments are confirmed immediately and allocated to the oldest unpaid invoices first (due date, then creation). Overpayment becomes credit (`creditAmount`) rather than a negative invoice balance.
- **Tenant claims:** Tenant-submitted payment claims are recorded as `PENDING_CONFIRMATION` and require explicit admin approval before allocation.
- **Online gateway:** A provider interface (`PaymentGateway`) abstracts checkout/verify/webhook handling. The default adapter is `mock` for local development. Real providers (e.g. SSLCommerz) plug in behind the same interface.
- **Webhook security:** The payment webhook verifies an HMAC-SHA256 signature (`x-webhook-signature`) using a shared secret (`PAYMENT_WEBHOOK_SECRET`). Invalid signatures are rejected with 401.
- **Webhook trust boundary:** Signature verification is required; payload fields are still validated (order id, amount, tenancy). Amounts are interpreted as minor/major units per adapter contract—confirm when wiring a real gateway.

## 6. Messaging / SMS
- **Provider interface:** SMS is behind a `SmsProvider` adapter; default is `mock` (logs to console, no external call).
- **Delivery:** SMS failures should not corrupt core business transactions; logs capture provider responses.

## 7. Notifications and announcements
- **In-app notifications:** Stored and shown in the notification center.
- **Announcement targeting:** Tenant-visible announcements are filtered so `publishAt >= tenancy.startDate` (and other targeting rules) to avoid leaking pre-tenancy notices to a tenant.

## 8. Caching / rendering
- **`cacheComponents: false`:** Disabled in `next.config.ts`. The app is dynamic and Mongo-backed; disabling component caching avoids stale authenticated/tenant-scoped data. Revisit only with explicit cache invalidation per tenancy/user.

## 9. Cron / scheduled jobs
- **Endpoints:** Cron-style work is exposed as HTTP routes under `src/app/api/cron/*` (e.g. invoice generation). Routes require a `Bearer $CRON_SECRET` when `CRON_SECRET` is configured.
- **Scheduling:** The app does not run an in-process scheduler; use Vercel Cron, an external scheduler, or a platform cron to call the endpoints.

## 10. Seed and demo data
- **Seed command:** `npm run seed` (tsx) creates/updates only the super admin account.
- **Default super admin:** email `superadmin@rentmanager.app`, password `Admin@12345` (overridable via `ADMIN_*` env vars). The super admin signs in with email; admins and tenants sign in with phone. Change these in any non-local environment.
- **No demo data:** buildings, tenants, invoices and payments are intentionally not seeded. Admins are created in-app by the super admin.

## 11. Environment and secrets
- **Validation:** Env vars are parsed/validated in `src/lib/env.ts` with safe development defaults. Production must supply real secrets.
- **Secrets to set for real deployments:** `AUTH_SECRET`, `MONGODB_URI`, `CRON_SECRET`, `PAYMENT_WEBHOOK_SECRET`, and any provider keys. Never commit `.env.local`.

## 12. Known gaps / follow-ups
- Real SMS and real payment gateway adapters are stubs/selectable but not fully production-wired.
- Webhook payload schema should be tightened per real provider contract.
- Rate limiting/abuse protection for auth and webhook endpoints should be added at the edge for production.
- Automated tests are not tracked in this repository; rely on `npm run typecheck`, `npm run build` and manual QA before releasing.

## 13. Payments ledger, reports, i18n and PDFs

### Payments, allocation and credit
- **Ledger is append-only and authoritative for statements.** `LedgerEntry` rows have `debit`, `credit` and a stored `runningBalance` (`previous + debit - credit`). Corrections are `REVERSAL` rows; payments are never deleted.
- **Credit is derived, not a stored wallet.** Credit = confirmed payment money − effective `PaymentAllocation` rows (payment-backed and credit-applied), clamped at zero. A `CREDIT_APPLIED` ledger row is informational (zero net) because the receivable was already reduced by the overpayment credit and the invoice debit; it records that credit was consumed.
- **Allocation is FIFO** by due date then period. An explicit admin override replaces FIFO for the listed invoices; any remainder becomes credit (per the requirement). A single preferred invoice (the legacy `invoiceId` input) is allocated first and the remainder continues FIFO.
- **Auto-apply:** held credit is applied when an invoice is issued, inside the same transaction (`issueInvoice`).
- **Reversals unwind credit:** reversing a payment restores its invoice allocations; if the reversal removes credit already applied to other invoices, those credit allocations are unwound newest-first with additional reversal rows.
- **Receipt snapshot:** on confirmation the payment stores an immutable `receiptSnapshot` (amounts, method, allocations by period). PDFs regenerate from it; later renames or edits cannot change an issued receipt.
- **Ledger order is insertion order** (`createdAt`, `_id`), not the business date: a back-dated payment inserted later is still the tail of the running-balance chain. `npm run ledger:repair` recomputes stored balances for ledgers written before this fix.
- **Concurrency guards:** web payment submissions carry an idempotency key (unique index), active allocations are unique per payment+invoice, invoice issue and payment reversal use atomic status transitions, and duplicate invoice generation is caught by the `(tenancyId, period)` index. The non-transaction fallback is serialized with a per-tenancy database lease.
- **Manual payments confirm immediately** (existing rule) and allocate FIFO. The allocation override UI is on pending-claim approval; the service/API also accepts explicit allocations for manual payments. A two-step manual confirmation was not introduced to avoid changing existing payment rules.
- **Transactions:** MongoDB transactions are the primary path. On a standalone MongoDB in development only, `runInTransaction` retries the callback without a session and logs a warning; production never falls back. Docker Compose runs a replica set.

### Public invoice links
- 32 random bytes, base64url, shown once. Only a SHA-256 hash is stored. Resolution is by hash plus a constant-time comparison, with expiry, revocation, view counters and generic 404s for every invalid state.
- Public pages expose only that payment/receipt, use `noindex`, mask the phone to its last four digits and never link into the portal.

### Reports
- **Collected** in rent reports is `Invoice.paidAmount` (allocation-based); collection reports use confirmed `Payment.amount` by `paidAt`. Both are documented in `docs/reports.md`.
- Report totals are computed by MongoDB aggregation `$facet` branches, not in the browser. Exports reuse the exact same `runReport` pipeline as the UI and are audit-logged.
- Report exports are capped at 5,000 rows per page for safety; the UI caps page size at 100.
- Dashboard aggregates are cached in-process for 30 seconds per viewer/filter key (no cross-workspace sharing). Use Redis if multiple instances need shared caching.

### PDFs
- **HTML → PDF via headless Chromium** (`playwright-core` using installed Edge/Chrome or `CHROMIUM_PATH`) because pure-JS PDF libraries mis-shape Bangla conjuncts. Noto Sans Bengali and Inter are embedded as base64. Rendering is limited to two concurrent jobs with a timeout (`PDF_TIMEOUT_MS`, default 30s).

### i18n
- **next-intl with a cookie locale and no URL prefix**, mirrored to `User.locale`; documented in `docs/i18n.md`. This was chosen so existing deep links keep working. Root layout resolves the locale server-side, so there is no flicker.
- Bangla translations cover all new and core surfaces; older screens still contain English literals and are a tracked follow-up (the key-parity script guards whatever has been extracted).

### Tenancy and notifications
- **`leaseEndDate`** was added to tenancies (optional) so "leases ending soon" is real data instead of guessing from `endDate` (which is only set at move-out).
- Tenant notifications carry `tenantScopeId`; a returning tenant only sees notifications from their current tenancy. Per-user `notificationPrefs.mutedTypes` can mute categories.
- Announcements are bilingual; fan-out is batched (500 per insert) and targets only active tenancies. Scheduled announcements are fanned out by the cron endpoint. After deploying this change, set `fanoutAt` on already-delivered legacy announcements to avoid re-notifying them.

### Local development
- `npm run seed:demo` creates a re-runnable demo workspace (partial payment, two-month gap + lump sum, overpayment credit, ended tenancy, two buildings) for reports/PDF QA. It deletes only its own demo-owned records first.
- On this machine the local MongoDB is standalone, so development uses the documented transaction fallback; the Docker Compose replica set is the production-shaped setup.

## 14. Mobile app (Expo)

### Repository layout
- **No npm workspace.** `mobile/` is an independent package with its own `package.json`, lockfile and `node_modules` (React Native and Next.js have conflicting dependency trees). It is excluded from the web `tsconfig.json` and root ESLint. Shared contracts live in the OpenAPI document (`docs/api/openapi.json`), not a shared package; the app keeps its own DTO types.
- Native `android/`/`ios/` folders are generated by Expo and not committed.

### Mobile auth
- Access tokens are 15-minute JWTs with the same claims and secret as web sessions but a **different audience** (`home-rental-mobile`), so a web cookie cannot be replayed as a bearer token or vice versa. Web cookie auth is unchanged.
- Refresh tokens are 30-day random values stored **hashed** with a family id and device id. Every refresh rotates; presenting a rotated token revokes the family (reuse detection). `tokenVersion` still invalidates access tokens on password change, tenancy end or account disable.
- `mustChangePassword` blocks all routes except change-password. Changing the password revokes every mobile refresh token and issues a new pair for the current device.
- Login reuses the existing `authenticate` service (rate limits, password verification, audit), never a copy.

### Payments on mobile
- Manual claims reuse `recordPayment` with `confirm:false`; admin approval reuses `approveClaim` with the existing allocation override.
- Online checkout reuses the payment gateway adapter. The app may only poll order status; confirmation is the signed server webhook. Client-reported success is never trusted.
- Idempotency is a separate `MobileIdempotency` collection keyed by `(userId, key)` instead of changing the web `Payment` schema. A retry returns the original response; concurrent duplicates get 409.

### Push, uploads, deep links, offline
- Push is an adapter (`PUSH_PROVIDER=mock|expo`). Notifications are still stored in-app; push is a delivery layer with localized title/body and deep-link data. Push failures never fail the original action; invalid tokens are removed.
- Proof uploads go to `public/uploads/claims` with type/size checks (5 MB; PNG/JPEG/WebP/PDF). Production should move the storage behind the same endpoint (object storage).
- Deep links from notifications are web paths; the app maps them through an allow-list to Expo Router routes and the server re-authorizes every resource. Unknown paths fall back to the role home.
- TanStack Query persists read-only cache data for offline viewing. Financial writes are never queued offline; biometrics are only a convenience lock over the server session.
- Expo push requires FCM/APNs credentials in real builds; the mock provider is used by default in development.
- Bundled Bangla fonts in the app are a follow-up (system Bengali fonts are used on device); server PDFs already embed Noto Sans Bengali.
