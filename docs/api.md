# Mobile API (`/api/mobile/v1`)

Token-based API used by the Expo app. It calls the same services as the web app (billing, payments, ledger, reports, notifications) - no business logic is duplicated.

- OpenAPI: [`docs/api/openapi.json`](api/openapi.json), served at `/api/mobile/v1/docs` outside production.
- Regenerate with `npm run api:docs`.
- Implementation: `src/app/api/mobile/v1/**` (routes), `src/modules/mobile/**` (tenant/admin services), `src/modules/mobile-auth/**` (tokens/devices).

## Envelope

```json
{ "ok": true, "data": {}, "meta": { "page": 1, "pageSize": 20, "total": 3, "totalPages": 1 } }
{ "ok": false, "error": { "code": "VALIDATION", "message": "…", "details": [{ "path": "amount", "message": "…" }] } }
```

Messages follow `Accept-Language: en|bn` where a translation exists. All inputs are Zod-validated; invalid ids are rejected before any query.

## Authentication

| Endpoint | Purpose |
|---|---|
| `POST /auth/login` | `{identifier,password,deviceId,platform,appVersion?,locale?}` → access token (15 min) + refresh token (30 days) |
| `POST /auth/refresh` | `{refreshToken,deviceId}` → rotated pair |
| `POST /auth/logout` | revoke this device's refresh family, clear push token |
| `POST /auth/logout-all` | revoke all mobile refresh tokens of the user |
| `POST /auth/change-password` | allowed while `mustChangePassword`; bumps `tokenVersion`, revokes other sessions |

- `Authorization: Bearer <accessToken>`.
- Refresh tokens are stored **hashed** (`MobileRefreshToken.tokenHash`) with a family id and device id. Presenting an already-rotated token revokes the whole family (reuse detection).
- Access tokens carry the existing `tokenVersion`; ending a tenancy, disabling a user or changing a password invalidates them immediately (`requireMobileAuth` re-reads the user).
- Web cookie sessions are unchanged and use a different JWT audience, so tokens cannot be replayed between web and mobile.
- Login is rate-limited by the existing auth service; generic error messages prevent account enumeration.

## Devices and push

`POST /devices` `{deviceId,platform,pushToken?,appVersion?,locale?}` upserts the device. `DELETE /devices/:id` removes it.
The notification service creates in-app rows and then sends Expo push messages (localized title/body from the stored message key + params, `data.link` for deep links), respecting muted notification types. Invalid tokens are cleared. Push failures never fail the original action. Provider: `PUSH_PROVIDER=mock|expo`.

## Tenant endpoints (session's active tenancy only)

`GET/PATCH /me`, `GET /me/tenancy`, `GET /me/summary`, `GET /me/invoices`, `GET /me/invoices/:id`, `GET /me/invoices/:id/pdf`, `GET /me/statement`, `GET /me/statement/pdf`, `GET/POST /me/payments`, `GET /me/payments/:id`, `GET /me/payments/status?orderId=`, `GET /me/notifications`, `POST /me/notifications/:id/read`, `POST /me/notifications/read-all`, `GET /me/announcements`, `GET /me/announcements/:id`, `POST /me/uploads` (multipart proof, 5 MB), `POST /me/locale`.

- Every query is scoped by `viewer.tenancyId`; an invoice, payment or announcement from another tenancy returns 404.
- `POST /me/payments` requires `idempotencyKey` (unique per user). `mode: "ONLINE"` creates a gateway checkout and returns `checkoutUrl` + `orderId`; `mode: "CLAIM"` records a `PENDING_CONFIRMATION` payment. Repeating the key returns the original response instead of double-charging.
- Online payment confirmation is driven by the gateway webhook. The app may only poll `GET /me/payments/status?orderId=…`; it can never mark a payment paid.

## Admin endpoints (RBAC)

`GET /admin/dashboard`, `GET/POST /admin/payments`, `GET /admin/payments/:id`, `POST /admin/payments/:id/approve` (optional allocation override), `POST /admin/payments/:id/reject`, `GET /admin/tenants`, `GET /admin/tenants/:id`, `GET /admin/apartments`, `GET /admin/apartments/:id`, `GET/POST /admin/announcements`, `GET /admin/reports` (registry), `GET /admin/reports/:type`, `GET /admin/reports/:type/pdf`, `GET /admin/notifications`, `GET /admin/buildings`.

Admins are always scoped to `ownerId = session.sub`; the super admin sees all workspaces. Tenants receive `403` on every admin route.

## File downloads

PDF endpoints require the bearer token. The app downloads with `expo-file-system` (auth header) and opens the share sheet. Tokens are never placed in URLs.

## Other

`GET /app-config` (public): app versions, maintenance flag, currency, supported locales, feature flags, deep-link scheme.
`GET /.well-known/assetlinks.json` and `/.well-known/apple-app-site-association`: App Links / Universal Links verification, configured via env.

## Testing

A development smoke run exercised: public app config, admin login/RBAC, tenant forced password change, refresh rotation and reuse revocation, cross-tenant 404, invoice/statement PDFs, device registration, idempotent claim submission, admin approval, announcement fan-out, notification read/read-all and logout. All 30 checks passed against a seeded demo workspace (the workspace was removed afterwards).

`npm test` covers refresh-token hashing and JWT audience separation (web vs mobile) alongside the payment/ledger unit tests; `mobile` has its own Jest suite for client helpers and a UI component test.
