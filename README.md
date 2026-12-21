# Home Rental Management System

## Environment
Copy `.env.example` to `.env.local` and fill values.

Required:
- `MONGODB_URI` - MongoDB connection string (replica set recommended for transactions)
- `AUTH_SECRET` - long random secret for signing session tokens
- `APP_URL` - base URL (e.g. http://localhost:3000)

Optional:
- `SEED_ADMIN_PHONE`, `SEED_ADMIN_PASSWORD` for seed script
- SMS/payment provider keys (see `.env.example`)

## Run locally
```bash
npm install
npm run dev
```

## Seed demo data
```bash
npm run seed
```
Creates an admin (`01700000000` / `Admin@12345` by default), a sample building/floors/apartments, one active tenant and one ended tenancy.

## Scripts
- `npm run dev` - start dev server
- `npm run build` - production build
- `npm run start` - start production server
- `npm run lint` - ESLint
- `npm run typecheck` - TypeScript check
- `npm run test` - Vitest unit + integration tests
- `npm run seed` - seed demo data

## Architecture
- **Next.js App Router + TypeScript (strict)** with Server Components and Server Actions.
- **MongoDB + Mongoose** for persistence. Money stored as integer minor units (paisa/cents).
- **Feature modules** in `src/modules/*`: `schema.ts` (Zod/types), `model.ts` (Mongoose), `repository.ts` (DB access), `service.ts` (business logic), `actions.ts` (server actions), `components/` (UI).
- **Shared libs** in `src/lib`: db connection, auth/session, RBAC, env validation, errors, money/date helpers, audit logger.
- **Integrations** in `src/integrations`: pluggable payment gateway and SMS provider adapters (`mock` for dev).
- **Route groups**: `(auth)` for login/password change, `(admin)` for admin portal, `(tenant)` for tenant portal.

## Docs
- [`docs/decisions.md`](docs/decisions.md) - key product/engineering decisions and assumptions (money, auth, RBAC, payments, webhooks, tenancy lifecycle, defaults).
- [`docs/deployment.md`](docs/deployment.md) - local Docker, Vercel/env setup, cron endpoints, MongoDB replica set, webhook setup, and security checklist.
- [`docs/sms-setup.md`](docs/sms-setup.md) - payment SMS via SMS Gateway for Android: phone setup, env vars, webhooks, cron, template, troubleshooting.

## Module map
- `auth` - sessions, password hashing, login/logout, password change/reset.
- `properties` - buildings, floors, apartments, bulk generation.
- `tenants` - tenant profiles.
- `tenancies` - assignment, move-out, tenancy history/lifecycle.
- `billing` - charge templates, invoices, invoice generation.
- `payments` - manual payments, claims, gateway adapter/webhooks, receipts.
- `notifications` - in-app notification center.
- `announcements` - targeted announcements.
- `sms` - payment SMS logs, retries, Android gateway provider, webhooks, template settings.
- `messaging` - SMS provider adapter, templates, logs.
- `maintenance` - tenant maintenance requests (optional).
- `reports` - collection/dues/ledger reports.
- `settings` - org settings, utility catalog, templates.
- `audit` - audit log.

## Security notes
- Passwords hashed with bcrypt (cost 12). Generated passwords are random, shown once, never stored in plaintext.
- Sessions are signed JWTs in httpOnly cookies; `tokenVersion` invalidates sessions on password reset/tenancy end.
- RBAC enforced in `proxy.ts` and again inside every server action/service.
- Tenant data access is always scoped by active `tenancyId` from the session.
- Zod validation on inputs; Mongo operator injection guarded by schema validation/typed queries.
- Payments/invoices are append-only; corrections use reversals/voids.

## Adding a new module
1. Create `src/modules/<name>/` with `schema.ts`, `model.ts`, `repository.ts`, `service.ts`, `actions.ts`.
2. Keep DB calls in repository, business rules in service, auth/validation in actions.
3. Add UI under `components/` and a route under `src/app`.
4. Write audit log entries for state-changing actions.
