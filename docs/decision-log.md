# StockRoom Repository Decision Log

Required per BRD Annexure A.4 (*"A decision log is kept in the repository"*).

| Date | Decision | Rationale | Owner |
| :--- | :--- | :--- | :--- |
| 2026-12-10 | Adopt npm workspaces monorepo (`apps/api`, `apps/web`) with ESM (`"type": "module"`, `NodeNext`) | Matches initial team skeleton (`90e5b7f`) and keeps API + Web types and scripts unified | Alok Kumar / Harshavardhan |
| 2026-12-10 | Enforce multi-company isolation by returning HTTP `404 Not Found` for cross-company record lookups | Required by BRD Annexure A.2 so one tenant cannot infer another tenant's record existence | Harshavardhan |
| 2026-12-10 | Mount REST routes on both `/api/v1` and `/api` | Satisfies BRD Annexure A.3 automated test addresses (`/api/v1/...`) alongside `/api/...` routes | Harshavardhan |
| 2026-12-10 | Include shared `Product`, `ProductVariant`, `StockBalance`, and `StockMovement` contracts in `prisma/schema.prisma` | Allows Module 1 and Module 5 to integrate cleanly with Item Master and Ledger without duplicating stock tables | Harshavardhan |
| 2026-12-10 | Seed Kashvi's 7 sites (`S1`–`S5`, `OUT`, `GDN`) with `GDN` at Palda Industrial Area and `OUT` at Dewas Naka | Aligns directly with BRD Section 2, `KASHVI_document_formats.pdf`, and `KASHVI_STOCK_DUMP_18NOV.xlsx` | Harshavardhan |
