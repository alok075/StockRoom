# Team Roles & Phase 1 Module Split

**Project:** StockRoom – Inventory Core (Kashvi Apparel Retail, Indore)
**Repository:** `https://github.com/alok075/StockRoom`
**Week 1 Milestone:** Agree team roles and split the 8 Phase 1 modules (Due: Fri, 11 Dec)

---

## 1. Team Members & Agreed Roles

| Member | GitHub Handle | Agreed Team Role | Status |
| :--- | :--- | :--- | :--- |
| Alok Kumar | `@alok075` | Repository Maintainer, Monorepo & Docker/Infra Setup *(scaffolded `apps/api`, `apps/web`, `docker-compose.yml`)* | Active |
| Harshavardhan | — | Backend & Frontend Developer (Module 1 – Organisation, Module 5 – Transfers, CI Setup) | Agreed |
| *[Teammate 3]* | *[@handle]* | *[Role — e.g., Item Master / Ledger Owner]* | Pending team sign-off |
| *[Teammate 4]* | *[@handle]* | *[Role — e.g., Receiving / Counts / Data Loader Owner]* | Pending team sign-off |

> **Action for Team Meeting:** Replace the `[Teammate]` placeholders above with the exact names, GitHub handles, and agreed team roles after team confirmation.

---

## 2. Phase 1 Module Ownership (8 Modules)

| # | Phase 1 Module | Primary Owner | Secondary / Reviewer | Status / Notes |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Organisation** *(Companies, Sites, Locations, Employees, Roles & RBAC)* | **Harshavardhan** | Alok Kumar (`@alok075`) | Backend APIs, Prisma models, React UI & tenant isolation tests pushed on `task/module-1-organisation` |
| 2 | **Item Master** *(Styles, Colours, Sizes / SKUs, Set Ratios)* | *[TBD — Assign Owner]* | *[TBD]* | Shared `Product` & `ProductVariant` schema contract defined in `apps/api/prisma/schema.prisma` |
| 3 | **Ledger** *(Immutable `StockMovement`, `StockBalance`, Running Balance)* | *[TBD — Assign Owner]* | *[TBD]* | Shared `StockBalance` & `StockMovement` contract defined in `apps/api/prisma/schema.prisma` |
| 4 | **Receiving** *(Purchase Orders & GRN against PO lines)* | *[TBD — Assign Owner]* | *[TBD]* | Must integrate with Item Master & Stock Ledger (`POST /api/v1/receipts`) |
| 5 | **Transfers** *(2-step Dispatch & Receive, Challan, Shortfalls, History)* | **Harshavardhan** | *[TBD]* | Schema (`Transfer`, `TransferItem`) ready; implementation planned in Phases 5–7 |
| 6 | **Counts** *(Cycle counts by rack/group, blind count, approval limits)* | *[TBD — Assign Owner]* | *[TBD]* | Fixed endpoints: `POST /api/v1/counts`, `POST /api/v1/counts/{id}/approve` |
| 7 | **Data Loader** *(One-time import of `KASHVI_STOCK_DUMP_18NOV.xlsx` + row report)* | *[TBD — Assign Owner]* | *[TBD]* | Must normalize 4,806 rows idempotently without creating duplicates |
| 8 | **Live Updates** *(Socket.io real-time stock/transfer broadcasts & BullMQ workers)* | *[TBD — Assign Owner]* | **Harshavardhan** *(for Transfers)* | `socket.io`, `ioredis`, and `bullmq` dependencies & `src/workers/` wired in `apps/api` |

---

## 3. Clashes & Integration Dependencies to Settle

1. **Shared Models (`Product`, `ProductVariant`, `StockBalance`, `StockMovement`):**
   - Item Master, Ledger, Receiving, Transfers, and Counts all depend on the same core tables. Any changes to `apps/api/prisma/schema.prisma` should be reviewed by all module owners via PR before merging to `main`.
2. **Socket.io Room Scoping:**
   - Live Updates and Transfers owners should align on company/site room naming (e.g., `company:<companyId>` and `site:<siteId>`) so stock updates never leak across companies.
3. **Working Practice Reminders (from Team Brief & BRD Annexure A.4):**
   - Never commit directly to `main`; create task branches (e.g., `task/item-master`, `task/module-5-transfers`).
   - Every PR requires at least one teammate review and passing GitHub Actions CI checks.
