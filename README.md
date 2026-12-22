# Home Rental Management System

## Environment
Copy `.env.example` to `.env.local` and fill values.

Required:
- `MONGODB_URI` - MongoDB connection string (replica set recommended for transactions)
- `AUTH_SECRET` - long random secret for signing session tokens
- `APP_URL` - base URL (e.g. http://localhost:3000)

Optional:
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` for seed script
- SMS/payment provider keys (see `.env.example`)

## Run locally
```bash
npm install
npm run dev          # web + API on :3000
```

The Expo app lives in `mobile/` (its own `package.json` and `node_modules`):
```bash
cd mobile
npm install
cp .env.example .env.local   # EXPO_PUBLIC_API_URL (10.0.2.2 for the Android emulator)
npx expo start
```
See [`docs/mobile-setup.md`](docs/mobile-setup.md) and [`mobile/README.md`](mobile/README.md).

## Seed demo data
```bash
npm run seed
```
Creates/updates **only the super admin** (`superadmin@rentmanager.app` / `Admin@12345` by default). No dummy buildings, tenants or payments are seeded. The super admin signs in with email; admins and tenants sign in with phone. Sign in and create admin workspaces from the Admins page.

After a schema change, sync MongoDB indexes with:
```bash
npm run db:sync-indexes
```

## Scripts
- `npm run dev` / `dev:web` - start the Next.js dev server
- `npm run dev:mobile` - start the Expo dev server (`mobile/`)
- `npm run build` - production build
- `npm run start` - start production server
- `npm run lint` - ESLint (web); `lint:all` includes the mobile app
- `npm run typecheck` - TypeScript check (web); `typecheck:all` includes the mobile app
- `npm test` - unit tests (allocation, ledger running balance, mobile token hashing/audience)
- `npm run i18n:check` - fail if en/bn message keys differ (web; the mobile app has its own)
- `npm run api:docs` - regenerate `docs/api/openapi.json` for the mobile API
- `npm run seed` - seed the super admin (no demo data)
- `npm run seed:demo` - create a re-runnable demo workspace (2 buildings, partial/lump-sum/credit payments, ended tenancy) for reports and PDF QA
- `npm run db:reset-demo` - remove all demo data but keep the super admin and settings (`-- --yes` to delete)

## Architecture
- **Next.js App Router + TypeScript (strict)** with Server Components and Server Actions.
- **MongoDB + Mongoose** for persistence. Money stored as integer minor units (paisa/cents).
- **Feature modules** in `src/modules/*`: `schema.ts` (Zod/types), `model.ts` (Mongoose), `repository.ts` (DB access), `service.ts` (business logic), `actions.ts` (server actions), `components/` (UI).
- **Shared libs** in `src/lib`: db connection, auth/session, RBAC, env validation, errors, money/date helpers, audit logger.
- **Integrations** in `src/integrations`: pluggable payment gateway, SMS provider and push (Expo) adapters (`mock` for dev).
- **Route groups**: `(auth)` for login/password change, `(admin)` for admin portal, `(tenant)` for tenant portal.
- **Mobile app** in `mobile/` (Expo Router, separate package). It talks only to `/api/mobile/v1` (token auth); no server code is imported into the app. The repo is intentionally not an npm workspace: the web app and the app have independent React Native / Next dependency trees.

## Docs
- [`docs/decisions.md`](docs/decisions.md) - key product/engineering decisions and assumptions (money, auth, RBAC, payments, ledger, reports, i18n, PDFs, tenancy lifecycle, defaults).
- [`docs/reports.md`](docs/reports.md) - report engine, registry, RBAC, aggregation semantics, CSV/PDF exports and the report catalog.
- [`docs/i18n.md`](docs/i18n.md) - next-intl setup, cookie locale strategy, message namespaces, Bangla fonts/PDF shaping and coverage.
- [`docs/multitenancy.md`](docs/multitenancy.md) - SaaS roles, ownership model, query isolation and enforcement layers.
- [`docs/security-audit.md`](docs/security-audit.md) - auth/JWT/cookie model, findings and fixes.
- [`docs/deployment.md`](docs/deployment.md) - local Docker, Vercel/env setup, cron endpoints, MongoDB replica set, webhook setup, and security checklist.
- [`docs/sms-setup.md`](docs/sms-setup.md) - payment SMS via SMS Gateway for Android: phone setup, env vars, webhooks, cron, template, troubleshooting.
- [`docs/mobile-setup.md`](docs/mobile-setup.md) - running the Expo app against the API (emulator, LAN, tunnel, push, deep links).
- [`docs/api.md`](docs/api.md) - mobile API conventions, token auth, endpoints, idempotency and RBAC.
- [`docs/release.md`](docs/release.md) - EAS profiles, signed APK distribution, keystore backup, iOS options and CI.

## Module map
- `auth` - sessions, password hashing, login/logout, password change/reset.
- `admins` - super-admin management of admin workspaces (create, enable/disable, password reset).
- `properties` - buildings, floors, apartments, bulk generation.
- `tenants` - tenant profiles.
- `tenancies` - assignment, move-out, tenancy history/lifecycle.
- `billing` - charge templates, invoices, invoice generation.
- `payments` - manual payments, claims, gateway adapter/webhooks, receipts, allocations, credit, public invoice links.
- `ledger` - append-only per-tenancy statement entries and running balances.
- `notifications` - in-app notification center, bell, bilingual announcements and fan-out.
- `announcements` - targeted announcements.
- `sms` - payment SMS logs, retries, Android gateway provider, webhooks, template settings.
- `messaging` - SMS provider adapter, templates, logs.
- `maintenance` - tenant maintenance requests (optional).
- `reports` - report registry, typed query, aggregation pipelines, CSV/PDF exports.
- `dashboard` - short-cached admin KPI/chart/list aggregations.
- `mobile` - versioned `/api/mobile/v1` routes, envelopes, tenant/admin mobile services.
- `mobile-auth` - bearer access tokens, rotating refresh tokens with reuse detection, device registry.
- `settings` - org settings, utility catalog, templates.
- `audit` - audit log.

## Security notes
- Passwords hashed with bcrypt (cost 12). Generated passwords are random, shown once, never stored in plaintext.
- Sessions are signed JWTs in httpOnly cookies; `tokenVersion` invalidates sessions on password reset/tenancy end/admin disable.
- RBAC enforced in `proxy.ts` and again inside every server action/service.
- Admin workspace isolation is enforced by `ownerId` scope filters in repositories and `assertOwner` in services (see [`docs/multitenancy.md`](docs/multitenancy.md)).
- Tenant data access is always scoped by active `tenancyId` from the session.
- Zod validation on inputs; Mongo operator injection guarded by schema validation/typed queries.
- Payments/invoices are append-only; corrections use reversals/voids.

## Adding a new module
1. Create `src/modules/<name>/` with `schema.ts`, `model.ts`, `repository.ts`, `service.ts`, `actions.ts`.
2. Keep DB calls in repository, business rules in service, auth/validation in actions.
3. Add UI under `components/` and a route under `src/app`.
4. Write audit log entries for state-changing actions.
