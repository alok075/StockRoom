# StockRoom Release v1.0.0 Notes

**Project:** StockRoom (Kashvi Apparel Retail — BRD `LV/DEL/BRD/2026-115`)  
**Repository:** https://github.com/alok075/StockRoom  
**Release Tag:** `v1.0.0`

## Included in v1.0.0

- **Monorepo & Local Infrastructure**: Node 22 + Express TypeScript API (`apps/api`), React 18 + TypeScript + Vite web app (`apps/web`), and Docker Compose for PostgreSQL 16 and Redis 7 (`docker-compose.yml`).
- **Core Prisma Schema & Migrations** (5 applied migrations):
  - `companies`, `sites`, `locations`, `staff_roles`, `item_variants` (company-scoped item code uniqueness)
  - `movements` append-only stock ledger with PostgreSQL immutability trigger (`RECEIPT`, `DISPATCH`, `ADJUSTMENT`, `REVERSAL`)
  - `purchase_orders`, `purchase_order_lines`, `receipts`, `receipt_lines` with partial receipts and atomic over-receipt rejection
  - `employees` & `employee_sessions` enforcing multi-company and site-level bearer authentication (`404` across company boundaries)
- **API Endpoints**:
  - Health checks: `/health`, `/api/health`, `/api/v1/health`
  - Auth & organisation/product/stock APIs: `/api/v1/auth/login`, `/api/v1/products`, `/api/v1/stock`, `/api/stock/*`
  - Purchasing & receiving: `POST /api/v1/purchase-orders`, `GET /api/v1/purchase-orders/:id`, `POST /api/v1/receipts`
- **Web Workspace**: Login/session flow, product & stock view, ledger movements, and purchase order receiving UI (`apps/web/src/App.tsx`, `apps/web/src/Warehouse.tsx`).
- **Change Request Decision**: Sale-or-Return (`SOR`) request assessed and deferred to Release `1.1` (see [docs/change-request-sor-reply.md](./change-request-sor-reply.md)).

## Verification Summary (Verified on `main` before tagging `v1.0.0`)

- `npm run db:generate` — passed (`@prisma/client` `v6.19.3`)
- `npm run db:deploy` — all 5 Prisma migrations applied cleanly
- `npm run typecheck` — passed (`@stockroom/api` and `@stockroom/web`)
- `npm run build` — passed (`tsc` and `vite build`)
- `npm run test` — `4/4` tests passed (`ledger.test.ts` + `tests/receipts.test.ts`)

## Last-Day Submission Confirmation (Due 31 Dec 2026)

- **Planned submission date:** 31 December 2026 (last day of the month)
- **Submitted by:** Alok Kumar
- **Confirmation status:** _Pending submission on 31 December 2026 — paste confirmation ID / screenshot link here after submitting._
