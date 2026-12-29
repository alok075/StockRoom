# StockRoom Phase 1 — Live Presentation Rehearsal Notes

**Project:** StockRoom – Inventory Core (Kashvi Apparel Retail, Indore)  
**Repository:** `https://github.com/alok075/StockRoom`  
**Milestone:** Rehearse the live presentation so each member explains and modifies their own module cleanly without notes.

---

## 1. Module Bullet Points & Live Modification Plan

### 1.1 Harshavardhan — Module 1 (Organisation) & Week 2 (BullMQ Data Loader)
*Branch: `task/module-1-organisation` / `task/week2-data-load`*

- **What it does (Organisation):** Implements multi-company isolation (`Company`), Kashvi's 7 sites (`S1`–`S5`, `OUT`, `GDN`), site locations (`MAIN`, `DISP`, `BACK`, `DMG`, `TAIL`), employees with multi-site assignment, and permission-based RBAC across `apps/api/src/modules/organisation/` and the React pages under `apps/web/src/pages/organisation/`.
- **What it does (Data Loader):** Parses all **4,806** rows of `KASHVI_STOCK_DUMP_18NOV.xlsx` via BullMQ queue `data-load` (`apps/api/src/workers/dataLoad.worker.ts`), classifies every row as `LOADED` (**54**), `CORRECTED` (**4,247**), or `SKIPPED` (**505**), writes idempotent `OPENING_STOCK` entries keyed by `@@unique([companyId, importKey])`, exports a **4,807-line CSV report**, and renders the searchable report UI at `/data-load` (`apps/web/src/pages/dataLoad/DataLoadPage.tsx`).
- **How it is tested:** Verified with 13 automated Vitest + Supertest tests in `apps/api/test/organisation.test.ts` (10 tests covering auth, RBAC `403`, duplicate code `409`, tenant `404` isolation, and role updates) and `apps/api/test/dataLoad.test.ts` (3 tests verifying all 4,806 Excel rows, normalizer rules, Run 1 vs Run 2 idempotency with `0` duplicate stock movements, and cross-company isolation).
- **Planned Live Change (60s):** Add a new colour alias inside `COLOUR_ALIAS_MAP` in `apps/api/src/modules/data-load/dataLoad.normalizer.ts` (or update a badge label in `DataLoadPage.tsx`) and re-run `npm test` to confirm immediate pass.

---

### 1.2 Mayuri Kulkarni (`@myukulk`) — Stock Movement Ledger & Company/Site Isolation
*Commits on `main`: `dd1c3fb`, `966dc0e`*

- **What it does (Stock Ledger):** Implements an append-only `StockMovement` ledger (`apps/api/src/ledger.ts`, `apps/api/src/ledgerRoutes.ts`) with running balance checks and explicit movement reversals so stock balances are never edited directly or allowed below zero.
- **What it does (Isolation & Sessions):** Enforces company and site isolation using employee sessions (`apps/api/src/access.ts`), wiring protected routes across `apps/api/src/app.ts` and the React workspace UI (`apps/web/src/App.tsx`, `apps/web/src/Warehouse.tsx`).
- **How it is tested:** Verified by `apps/api/ledger.test.ts` and PostgreSQL integration tests covering balance checks, reversals, and employee session company/site access enforcement.
- **Planned Live Change (60s):** Adjust a validation rule or reversal check in `apps/api/src/ledger.ts` and re-run `ledger.test.ts` live *(exact change to be confirmed by Mayuri during pair rehearsal)*.

---

### 1.3 Alok Kumar (`@alok075`) — Core Prisma Schema, Purchase Orders & Receiving
*Commits on `main`: `47f3266`, `7df2959`, `9230b0f`*

- **What it does:** Defines core Prisma schema/migrations alongside the Purchase Order and Goods Receipt APIs (`apps/api/src/routes/purchaseOrders.ts`, `apps/api/src/routes/receipts.ts`, `apps/api/src/services/receiving.ts`).
- **Business rules enforced:** Supports partial deliveries against purchase orders while validating received quantities and rejecting over-receipts on the backend.
- **How it is tested:** Verified by automated integration tests in `apps/api/tests/receipts.test.ts` covering partial PO receiving and over-receipt rejection.
- **Planned Live Change (60s):** Update a receiving validation message or PO status filter in `apps/api/src/services/receiving.ts` and re-run `apps/api/tests/receipts.test.ts` live *(exact change to be confirmed by Alok during pair rehearsal)*.

---

### 1.4 Mohammed Afrath (`@Afrath`) — Phase 1 Design Alignment & Deployment Setup
*Commits on `main`: `265c2d3`, `a0455fa`–`494a179`*

- **What it does:** Documented Phase 1 architecture alignment (`drafteddoc.md`) covering multi-company separation, ledger invariants, and Kashvi Excel import requirements.
- **Deployment setup:** Configured production API route rewrites and startup entry compatibility (`vercel.json` and `apps/api/src/index.ts` adjustments).
- **How it is verified:** End-to-end build (`npm run build`) and Vercel rewrite validation against API health/auth endpoints.
- **Planned Live Change (60s):** Update a deployment route/checklist item or header configuration and run `npm run build` live *(exact change to be confirmed by Afrath during pair rehearsal)*.

---

## 2. Pair Practice & Full End-to-End Dry Run Schedule

1. **Step 1 — Pair Practice (10 mins):** Each presenter explains their 3 bullets without reading notes to one teammate (`Harshavardhan ↔ Alok`, `Mayuri ↔ Afrath`), then swaps.
2. **Step 2 — Pre-Flight Check (5 mins before dry run):**
   - Ensure PostgreSQL and Redis are running (`docker compose up -d postgres redis`) with `.env` configured locally.
   - Run `npm run typecheck && npm test` to verify a clean baseline before starting the timer.
3. **Step 3 — Full Timed End-to-End Run (~25 mins):**
   - Project & Kashvi Architecture Intro: **2 mins**
   - 4 Members × (**5 mins** explanation/demo without notes + **1 min** live code edit & verification): **24 mins**
   - Revert temporary demo edits afterwards (`git checkout -- <file>`) to leave branches clean.
