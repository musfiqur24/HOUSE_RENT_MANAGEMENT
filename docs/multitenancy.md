# Multi-tenant (SaaS) data model

Rent Manager is a multi-tenant SaaS: one platform owner (super admin), many
admin workspaces, and tenants inside each workspace. This document is the
source of truth for who can see what and how ownership is represented.

## Roles

| Role | Scope | Can do |
| --- | --- | --- |
| `SUPER_ADMIN` | Whole platform | Signs in with email. Create/enable/disable admins, reset admin passwords, read and act on every workspace, see platform-wide and per-admin reports, configure settings and SMS. |
| `ADMIN` | One workspace (`ownerId = user._id`) | Manage own buildings/floors/apartments, assign/end tenancies, generate invoices, record/reverse payments, post announcements, view own reports and audit log. |
| `TENANT` | One active tenancy | See only their own apartment, invoices, payments, announcements, notifications and profile. |

The super admin is the only account created by the seed script. Admins are
created from **Admin → Admins**.

## Ownership field

Every workspace-owned document carries `ownerId` (Mongo `ObjectId` → `User`):

```
User (SUPER_ADMIN) ── controls ──▶ User (ADMIN) ── owns ──▶ Building
                                                              │
                                                              ▼
                                                     Floor ──▶ Apartment
                                                                  │
                                                                  ▼
                                                              Tenancy ──▶ TenantProfile
                                                                  │          User (TENANT)
                                                                  ▼
                                                          Invoice ──▶ Payment

Announcement.ownerId  → admin workspace (absent = platform-wide)
SmsLog.ownerId        → admin workspace
AuditLog.ownerId      → admin workspace
```

`ownerId` is denormalized on purpose: list queries filter one field instead of
joining through apartment → building on every request.

## Query isolation

`src/lib/access.ts` is the single place that builds scope:

- `ownerFilter(viewer)` → `{}` for `SUPER_ADMIN`, `{ ownerId: viewer.sub }` for `ADMIN`.
- `assertOwner(viewer, ownerId)` → throws `403 FORBIDDEN` on cross-workspace access.
- `canAccessOwner(viewer, ownerId)` → boolean variant.

Repositories accept an optional `Viewer` and merge `ownerFilter` into every
query. Services re-check ownership after loading a document by id, so guessing
another workspace's id can never succeed. Pages pass the fresh user from
`getCurrentUser()`; super-admin-only pages redirect other roles.

Tenant access is a separate path: the session's active `tenancyId` (validated
against the database in `getCurrentUser`) is always the filter, never an id from
the request. Ended tenancies revoke portal access.

## Enforcement layers

1. `src/proxy.ts` – route gate (authenticated / role redirects).
2. Page/layout – `requireAdmin` / `requireTenant`, super-admin page guards.
3. Server action – role check before parsing input.
4. Service – `assertOwner` after loading the target record.
5. Repository – `ownerFilter` on list and lookup queries.
6. PDF/API routes – tenant tenancy check or admin `ownerFilter`.

## Invariants kept from the single-tenant design

- At most one `ACTIVE` tenancy per apartment (partial unique index).
- One invoice per `(tenancyId, period)`.
- Payments are append-only; corrections are `REVERSED` rows.
- Receipt numbers are unique when present.
- Tenant claims stay `PENDING_CONFIRMATION` until an admin approves them.

## Why Mongoose (and not Prisma)

The existing system is MongoDB + Mongoose with transactions and a large body of
repositories/tests. Prisma would mean a database engine change and a rewrite of
every repository and transaction. The SaaS ownership model only needs new
indexed fields plus scope filters, so it is implemented in Mongoose. A Prisma
schema could mirror the same ownership columns (`ownerId` foreign keys) if the
project ever migrates to SQL.

Run `npm run db:sync-indexes` after deploying schema changes to create the new
`ownerId` indexes (Mongo has no table migrations; this is the migration step).

## Seed policy

`npm run seed` creates/updates **only** the super admin (`ADMIN_*` env vars). No
buildings, tenants, invoices or payments are seeded. All demo data was removed
from the script.
