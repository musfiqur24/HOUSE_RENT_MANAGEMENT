# Reports

Admin reports live under `/admin/reports`. The hub lists every report; each report page has a shared filter bar, a paginated table (cards on mobile), database-computed totals, active-filter chips, CSV export and a PDF download.

## Architecture

```
UI  /admin/reports/[report]/page.tsx
      └─ ReportFilterBar (client)  ── GET query params
      └─ ReportTable (server)
API /api/reports/[report]/export?format=csv|pdf
      └─ same runReport() as the UI
Service src/modules/reports/service.ts
      └─ reportQuerySchema (Zod) + RBAC + dispatch
Registry src/modules/reports/definitions.ts
      └─ REPORT id -> title/description/filters/columns
Repository src/modules/reports/repository.ts
      └─ MongoDB aggregation pipelines, $facet for rows + totals + count
```

### One typed query

`reportQuerySchema` in `src/modules/reports/schema.ts` is shared by the page, the CSV/PDF route and tests:

- ids: `buildingId`, `floorId`, `apartmentId`, `tenancyId`, `tenantProfileId`, `adminId`
- time: `from`/`to` (`YYYY-MM`), `month`, `year`
- `status` (invoice status), `groupBy` (aging by tenant/building)
- `page`, `pageSize` (5-100 in the UI, 5000 for exports), `sort`, `dir`

Date ranges are capped at 60 months by the service.

### The registry

Adding a report is:

1. Add its id to `REPORT_IDS` (`schema.ts`).
2. Add a `ReportDefinition` entry in `definitions.ts` (title/description keys, filters, columns, landscape, required filters).
3. Write one aggregation function in `repository.ts` returning `{ rows, totalRows, totals }`.
4. Map the id to that function in `RUNNERS` (`service.ts`).
5. Add `reports.definitions.<id>.title/description` and any new column labels to `messages/en.json` and `messages/bn.json`.

### RBAC and scoping

- Tenants are rejected in `runReport` and never reach `/admin/reports` (proxy + page).
- Admins are always scoped to `ownerId = session.sub`; an `adminId` in the URL is ignored for admins.
- The super admin sees every workspace and may filter by admin (which sets `ownerId`).
- Building/floor/apartment filters resolve to owner-scoped apartment ids before aggregation.
- Every export route re-checks the session and role; tenant report data exports are written to the audit log (`report.export`).

### Pagination and totals

Large lists use MongoDB `$facet`: one branch for `$skip/$limit` rows, one for the total count and one for `$group` totals. Totals are never summed in the browser. The statement report pages `LedgerEntry` directly with `skip/limit` and aggregates debit/credit totals in the database.

## Report catalog

| Report | Filters | Notes |
|---|---|---|
| `building-rent` | building, range | Per building: units/occupied/vacant, billed, collected, outstanding, %. |
| `building-monthly` | building, range | Month-by-month billed/collected/outstanding. |
| `building-yearly` | building, range | Year-by-year version of the above. |
| `admin-collection` | admin, range | Confirmed payments grouped by approving/recording admin, split by method. |
| `tenant-rent` | building, tenant, range | Per tenancy: billed, collected, outstanding, credit, last payment, months overdue. |
| `tenant-monthly` | tenant, building, range | Requires a tenant; month-by-month. |
| `tenant-yearly` | tenant, building, range | Requires a tenant; year-by-year. |
| `tenant-statement` | tenant, range | All-time ledger statement with running balance. |
| `arrears-aging` | building, group by | Overdue balance in 0-30 / 31-60 / 61+ buckets. |
| `payment-method` | building, range | Cash / bank / wallet / online counts and totals. |
| `daily-collection` | building, range | Day-by-day (Asia/Dhaka) with method split; defaults to the last 30 days. |
| `apartment-history` | apartment | Tenancy starts, invoices and payments across time. |

## Data semantics

- **Billed** = sum of `Invoice.total` for non-draft, non-void invoices (unless a status filter is chosen).
- **Collected** in rent reports = sum of `Invoice.paidAmount` (allocation-based, so credit applied to an invoice is counted). The admin/daily/method reports use confirmed `Payment.amount` by `paidAt`.
- **Outstanding** = sum of `Invoice.balance`.
- **Credit** = confirmed payment money minus effective allocations, per tenancy (never below zero).
- **Statement** rows come from the append-only `LedgerEntry` collection, which is backfilled for tenancies that predate the ledger.

The seeded demo dataset (`npm run seed:demo`) exercises partial payments, a two-month gap followed by a lump sum, an overpayment credit and an ended tenancy. `npm test` covers allocation and ledger math; a manual check against the ledger was used to confirm aggregation totals match statement balances (outstanding + credit relationship).

## PDF generation

PDFs are HTML rendered by headless Chromium (`playwright-core` + installed Edge/Chrome, or `CHROMIUM_PATH`). This is deliberate: pure-JS PDF libraries do not shape Bangla conjuncts correctly. Templates embed Noto Sans Bengali and Inter from `public/fonts` as base64. The shared shell provides A4/landscape print CSS, repeated table headers, page numbers, filters, generated date/time and a "Generated by" footer. See `src/lib/pdf-render/`.

## Verify

```bash
npm run seed:demo          # demo workspace with partial/lump-sum/credit/ended cases
npm run dev                # sign in as 01700000001 / Admin@12345
npm test                   # allocation + ledger unit tests
npm run i18n:check         # message key parity
npm run typecheck
npm run build
```
