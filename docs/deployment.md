# Deployment guide

This app is a Next.js 16 (App Router) + Mongoose application. It expects a MongoDB **replica set** (transactions and production-safe Mongoose behavior) and server-side secrets.

## Prerequisites
- Node.js 22+ (matches Docker image) and npm.
- MongoDB 7+ running as a replica set. A standalone MongoDB will not satisfy replica-set connection strings.
- A way to schedule cron HTTP calls (Vercel Cron or external scheduler).

## Environment variables

Copy `.env.example` to `.env.local` for local dev. Set the same values in your deployment platform.

| Variable | Required | Purpose / notes |
|---|---:|---|
| `MONGODB_URI` | yes | Mongo connection string. Must point to a replica set (e.g. Atlas `mongodb+srv://...` or local rs0). |
| `AUTH_SECRET` | yes | Long random secret (32+ chars in production; the dev default is rejected in production) for signing session JWTs. |
| `APP_URL` | yes | Public base URL, e.g. `https://your-domain.example`. Used for callbacks/links and CSRF origin checks. |
| `CRON_SECRET` | required in production | Shared secret for cron endpoints. Requests must send `Authorization: Bearer <CRON_SECRET>`. |
| `PAYMENT_WEBHOOK_SECRET` | required in production | HMAC-SHA256 shared secret used to verify `x-webhook-signature` on payment webhooks. |
| `SMS_PROVIDER` | no | `mock` by default; `android` selects the SMS Gateway for Android adapter (see `docs/sms-setup.md`). |
| `SMS_GATEWAY_URL` | no | Gateway base URL, default `https://api.sms-gate.app/3rdparty/v1`. |
| `SMS_GATEWAY_USER` / `SMS_GATEWAY_PASS` | for android | Basic-auth credentials from the gateway app Home tab. Server-side only. |
| `SMS_WEBHOOK_SECRET` | recommended | HMAC signing key for `POST /api/webhooks/sms` (also accepts a shared token). |
| `SMS_MAX_ATTEMPTS` | no | Payment SMS retry budget (default `4`). |
| `PAYMENT_PROVIDER` | no | `mock` by default. Selects payment gateway adapter. |
| `ADMIN_EMAIL` | no | Super admin email used for sign-in (local seed only). |
| `ADMIN_PASSWORD` | no | Super admin password (local seed only). |
| `ADMIN_NAME` | no | Super admin display name. |
| `SSLCOMMERZ_*` | provider-specific | Only needed when wiring a real SSLCommerz adapter. |

**Security:** never commit real secrets. Rotate `AUTH_SECRET`/webhook secrets if exposed (rotating `AUTH_SECRET` invalidates existing sessions).

## Local development (Node)

1. Install deps:
   ```bash
   npm install
   ```
2. Start MongoDB as a replica set (see Docker option below) and set `MONGODB_URI`.
3. Create env file:
   ```bash
   copy .env.example .env.local
   ```
4. Run:
   ```bash
   npm run dev
   ```
5. Seed the platform account (optional):
   ```bash
   npm run seed
   ```
   Creates/updates only the super admin: `superadmin@rentmanager.app` / `Admin@12345` (override via `ADMIN_*`; change the password in production). The super admin signs in with email; admins and tenants use phone.

## Local development (Docker)

The repo includes `docker-compose.yml` and `Dockerfile`.

### MongoDB only (recommended for normal `next dev`)
Starts a single-node Mongo replica set and persists data in a Docker volume:

```bash
docker compose up -d mongo
```

Then point `.env.local` at:

```env
MONGODB_URI=mongodb://localhost:27017/home_rental?replicaSet=rs0&directConnection=true
```

The mongo healthcheck auto-runs `rs.initiate()` on first boot.

### App + MongoDB (containerized)
```bash
docker compose --profile app up -d --build
```

- App: http://localhost:3000
- The compose `app` service uses `MONGODB_URI=mongodb://mongo:27017/home_rental?replicaSet=rs0&directConnection=true` (internal Docker network host is `mongo`).
- Provide real secrets via environment/`.env` (compose reads `${VAR:-default}` substitutions).

To seed inside the running app container:
```bash
docker compose --profile app exec app npm run seed
```

## Production build (self-hosted)

```bash
npm ci
npm run build
npm run start
```

Ensure all required env vars are set in the process environment. Run behind HTTPS (TLS termination at proxy/load balancer).

## Vercel deployment

1. Import the Git repository into Vercel.
2. Framework preset: **Next.js**. Build command: `npm run build` (default). Output: default.
3. Add environment variables (Production/Preview as appropriate):
   - `MONGODB_URI` (Atlas replica set URI)
   - `AUTH_SECRET` (strong random value)
   - `APP_URL` (e.g. `https://<project>.vercel.app` or custom domain)
   - `CRON_SECRET`
   - `PAYMENT_WEBHOOK_SECRET`
   - `SMS_PROVIDER` / `PAYMENT_PROVIDER` and provider keys as needed
4. Deploy.

### MongoDB Atlas (replica set requirement)
- Use an Atlas cluster (M0+). Atlas clusters run as replica sets and provide an `mongodb+srv://` URI compatible with Mongoose/transactions.
- Create a DB user with least privilege for the app database.
- Network access: allow Vercel egress/IP access per your Atlas/network policy (or use Atlas network peering/private endpoint where applicable). Avoid `0.0.0.0/0` in production unless you understand the risk.
- Put the full SRV connection string in `MONGODB_URI`.

### Cron endpoints (Vercel)
The app exposes cron handlers under `src/app/api/cron/`:
- `GET|POST /api/cron/generate-invoices` — generates due invoices (idempotent; safe to call on schedule).
- `GET|POST /api/cron/sms-retry` — retries due payment SMS and resets rows stuck in `SENDING` (see `docs/sms-setup.md`).

Both require `Authorization: Bearer <CRON_SECRET>` in production. Without a configured `CRON_SECRET` they fail closed (503 in production, admin session allowed in development).

Configure Vercel Cron (in `vercel.json` or Vercel dashboard) to call the endpoints with an Authorization header:

```json
{
  "crons": [
    {
      "path": "/api/cron/generate-invoices",
      "schedule": "0 2 * * *"
    },
    {
      "path": "/api/cron/sms-retry",
      "schedule": "* * * * *"
    }
  ]
}
```

Also protect the route with `CRON_SECRET`. On Vercel, configure the cron to send `Authorization: Bearer <CRON_SECRET>` (or verify Vercel's cron signature mechanism if you adopt it). Do not leave cron endpoints unauthenticated in production.

> Note: A reminders cron route is not present in the current codebase; add `src/app/api/cron/reminders/route.ts` before scheduling it.

## Webhook setup (payments)

- Endpoint: `POST /api/webhooks/payment`
- Signature: HMAC-SHA256 of the raw request body using `PAYMENT_WEBHOOK_SECRET`, sent as header `x-webhook-signature` (hex).
- The handler rejects invalid signatures (401), invalid JSON (400), missing fields (400), and treats duplicate gateway order IDs as idempotent duplicates.
- Configure the real payment provider to POST to:
  `https://<your-domain>/api/webhooks/payment`
- Use the same shared secret on both sides. For local testing, compute the signature over the exact raw JSON body.

## Webhook setup (SMS delivery status)

- Endpoint: `POST /api/webhooks/sms`
- Signature: `X-Signature` = hex HMAC-SHA256 of `rawBody + X-Timestamp` using `SMS_WEBHOOK_SECRET` (the app signing key). A shared token is also accepted via `x-webhook-secret` or `?token=`.
- Register `sms:sent`, `sms:delivered`, `sms:failed`, `sms:cancelled` from **Admin → Settings → Payment SMS → Register webhooks**, or with curl (see `docs/sms-setup.md`).
- Updates are idempotent and never downgrade `DELIVERED`.

Example (local/manual test concept):
```bash
# signature = HMAC_SHA256_HEX(PAYMENT_WEBHOOK_SECRET, raw_body)
# curl -X POST http://localhost:3000/api/webhooks/payment \
#   -H "content-type: application/json" \
#   -H "x-webhook-signature: <hex>" \
#   -d '{"orderId":"gw_123","amount":1000,"tenancyId":"<id>"}'
```

## Security checklist

- [ ] Set a strong random `AUTH_SECRET` (32+ chars; the dev default is rejected in production).
- [ ] Set `CRON_SECRET` and require it on all cron routes.
- [ ] Set `PAYMENT_WEBHOOK_SECRET` and verify provider webhook signatures.
- [ ] Set `SMS_WEBHOOK_SECRET` and register SMS webhooks; keep gateway credentials server-side.
- [ ] Use HTTPS in production; keep session cookies `secure` (automatic when `NODE_ENV=production`).
- [ ] Use a MongoDB replica set; restrict DB user privileges and network access.
- [ ] Set a strong `ADMIN_PASSWORD`; never run the default password in production.
- [ ] Run `npm run db:sync-indexes` after deploying schema changes.
- [ ] Keep `SMS_PROVIDER`/`PAYMENT_PROVIDER` on real, reviewed adapters before accepting real traffic.
- [ ] Review RBAC on any new server action/route (enforce in proxy + service/action).
- [ ] Do not expose stack traces or secrets in logs/responses.
- [ ] Back up MongoDB and test restore.
- [ ] Add rate limiting / WAF rules for login and webhook endpoints (edge/proxy).
- [ ] Run `npm run lint` and `npm run typecheck` in CI before deploy.

## Operational checks

- Health: `GET /api/health`
- After deploy: confirm login, admin/tenant RBAC, invoice generation cron auth, and webhook signature rejection/acceptance.
