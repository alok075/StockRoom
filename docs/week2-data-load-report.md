# Week 2: Kashvi Stock Data Load & Row-by-Row Report

**Module / Milestone:** Week 2 — Ledger, Items and Data Load  
**Source File:** `KASHVI_STOCK_DUMP_18NOV.xlsx` (`apps/api/data/KASHVI_STOCK_DUMP_18NOV.xlsx`)  
**Sheet:** `STOCK` (**4,806 data rows**, 4,807 rows total including header)

---

## 1. Client Workbook Schema & First Five Rows

### Column Names (15)
1. `STYLE_CD` — Style code (with mixed casing, spaces, missing hyphens, and occasional embedded size suffix)
2. `DESC` — Product description (mixed casing; sometimes repeats colour name)
3. `CLR` — Colour name or abbreviation (309 blank rows; 51 inferable from `DESC`)
4. `SZ` — Size (`S`, `M`, `L`, `XL`, `XXL`, `2XL`, `38`–`44`, `Free`, `Free Size`, `F/S`; 379 blank rows when embedded in `STYLE_CD`)
5. `SEASON` — Season label (`FEST26`, `Fest-26`, `Festive 26`, `AW26`, `AW 26`, `Autumn 26`, `SS26`, `Summer26`, `OLD`, `2024`, blank)
6. `MRP` — Maximum Retail Price (`2499`, `"2499/-"`, `0`, or blank)
7. `S1` — Store 1 quantity
8. `S2` — Store 2 quantity
9. `S3` — Store 3 quantity
10. `S4` — Store 4 quantity
11. `S5` — Store 5 quantity
12. `OUT` — Outlet quantity
13. `GDN` — Godown quantity
14. `SUPP` — Supplier name or abbreviation (`JPH`, `S.B.Garments`, `KOLKATA SAREE DEPO`, `SURAT TEX HUB`, `MALWA ETHNIC`, etc.)
15. `RCPT_DT` — Receipt date (`dd-mm-yy`, `dd/mm/yyyy`, or blank)

### First Five Data Rows (Raw Excel Values)

| Row # | STYLE_CD | DESC | CLR | SZ | SEASON | MRP | S1 | S2 | S3 | S4 | S5 | OUT | GDN | SUPP | RCPT_DT |
| ---: | :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- | :--- |
| 1 | `DRS-2987` | `Dress Rayon Maxi` | `Baby Pink` | `2XL` | `OLD` | `2499` | 1 | 3 | 1 | 0 | 0 | 2 | 12 | `KOLKATA SAREE DEPO` | `14-06-25` |
| 2 | `top 3007` | `Tunic Cotton` | `Teel` | `XL` | `Fest-26` | `1299` | 9 | 9 | 9 | 0 | 2 | 9 | 12 | `JPH` | `11-03-26` |
| 3 | `DRS-3009` | `Dress Rayon Maxi` | `Mustard` | `44` | `AW 26` | `1299` | 0 | 1 | 2 | 6 | 1 | 4 | 2 | `Surat Textile Hub` | `25/09/2026` |
| 4 | `DRS-1396` | `DRESS RAYON MAXI GREY` | `Grey` | `44` | `FEST25` | `799` | 4 | 1 | 3 | 0 | 0 | 6 | 24 | `Malwa Ethnic Wear` | `21/07/2024` |
| 5 | `LEG-2993` | `Legging Ankle Length` | *(blank)* | `42` | `Summer26` | `1299` | 9 | 1 | 1 | 3 | 0 | 1 | 24 | `S.B.Garments` | `01/04/2026` |

---

## 2. BullMQ Background Job & Idempotency Implementation

- **BullMQ Queue & Worker (`apps/api/src/workers/dataLoad.worker.ts`):**
  - Queue `data-load` (`WORKER_QUEUES.DATA_LOAD`) reads `KASHVI_STOCK_DUMP_18NOV.xlsx`, logs the sheet name, headers, and `4,806` data row count, then executes `dataLoadService.processImportJob(...)`.
  - Falls back cleanly to an in-process background task if Redis is offline locally.
- **Normalizer (`apps/api/src/modules/data-load/dataLoad.normalizer.ts`):**
  - Categorizes each row deterministically into `LOADED`, `CORRECTED` (recording every field-level correction), or `SKIPPED` (with explicit reasons: negative quantities in any site column, missing unrecoverable colour, missing size, or missing/non-positive MRP).
- **Idempotent Ledger Writes (`apps/api/src/modules/data-load/dataLoad.service.ts`):**
  - Upserts `Product` (`[companyId, styleCode]`) and `ProductVariant` (`[companyId, skuCode]`) cleanly.
  - Inserts `OPENING_STOCK` entries into `StockMovement` keyed by `@@unique([companyId, importKey])` where `importKey = OPENING_STOCK:<skuCode>:<siteCode>`.
  - Re-running the load job checks existing `importKey` records so `StockBalance.onHandQty` and `StockMovement` counts remain **100% identical** while emitting the exact same **4,806-row** report.
- **Report File & Screen:**
  - Persists every row in `DataImportRow` (`rowNumber` 1–4,806), writes a full **4,807-line CSV report** (`reports/data-load-<jobId>.csv`, also downloadable from `GET /api/v1/data-loads/:id/report?format=csv`), and displays searchable/filterable row results in the React UI at `/data-load` (`apps/web/src/pages/dataLoad/DataLoadPage.tsx`).

---

## 3. Verified Execution Summary (Run 1 vs Run 2)

Verified via `apps/api/test/dataLoad.test.ts` (running against an in-memory Prisma test harness on the real 4,806-row workbook):

| Metric | Run 1 (Initial Load) | Run 2 (Re-run) |
| --- | ---: | ---: |
| `totalRows` | **4,806** | **4,806** |
| `loadedCount` (`LOADED`) | **54** | **54** |
| `correctedCount` (`CORRECTED`) | **4,247** | **4,247** |
| `skippedCount` (`SKIPPED`) | **505** | **505** |
| `movementsCreated` (`OPENING_STOCK`) | **22,964** | **0** |
| `alreadyImportedRows` (idempotent skips) | **0** | **4,301** |
| CSV report lines (header + rows) | **4,807** | **4,807** |
