# Kashvi implementation checklist

Compared the original and updated StockRoom Client Clarifications and Decision Log with the Project Overview and Development Plan. D01-D06 are dated 2026-12-07. The updated workbook adds Client Response Summary. Proposed handling in Data Review is pending client confirmation. Verified against Kashvi BRD v1.0 LV/DEL/BRD/2026-115 and the 18 November stock workbook.

| Source and module | Existing implementation | Required change and status | Acceptance test |
| --- | --- | --- | --- |
| Plan, company isolation | Company and StaffRole exist. Ledger accepts an actor. | Implemented employee sessions and scoped organisation, site, item and user reads. | Log in as A, verify own records and deny B identifiers and spoofed scope. |
| Plan, stock | Ledger sums signed integer quantities by company, site and variant. | Authenticated ledger routes and stock by site implemented. Transit pending. | A sees its own balance only. Reject foreign movements, sites, variants and reversals. Integration tests use actual login alongside isolated ledger tests. |
| Receiving rules R14-R17 | Purchase orders and partial receipts exist. | Company, site and actor enforced on orders and receipts. Per-line R17 metadata pending. | Reject B order as A without changing received quantities or movements. Retain over-receipt regression. |
| D01, transfers | Ledger dispatch exists. | Missing direct store transfer workflow. Require sending manager dispatch before departure without godown approval. Track in transit until destination records actual receipt. Require reason for shortage and manager note above one per 50. Reject double receipt. | Allow authorized direct dispatch within company. Deny unauthorized sender and foreign destination. |
| D02, sales | Variant ledger exists. | Missing daily style and quantity upload followed by tag-based size confirmation. Design pending. | Import size-free report and confirm actual sizes at closing. |
| D03, alterations | Site model exists. | Missing At Tailor status, tailor reference and counts. Retain store association. | Assign pieces to two tailors and verify separate company-scoped counts and unchanged store. |
| D04, stock loader | Integer ledger available. | Blocked on Farukh Sheikh's 140 style-colour ratios. Remaining GDN goods are loose pieces. | Reconcile supplied ratios to size totals and preserve loose counts. Never infer ratios. |
| D05, organisation | Company-owned sites exist. | Site codes verified. Exact display names absent from workbook. S1-S5 are Indore stores, OUT is Dewas Naka outlet, GDN is central godown. | Compare all seven names to source within company and flag mismatches. |
| D06, opening stock | Approval roles undecided. | Proposal only. Site manager verifies store or outlet quantities, godown lead verifies GDN, separate central approver signs off. Await client approval. | Verify unresolved negative entries cannot enter the approved opening batch. |
| R35-R37, ageing | No style-colour ageing view. | Pending. Age from first group receipt per style-colour within company. Exclude outlet, default over 90 days configurable by category. Show site, size and MRP value. Marking creates outlet transfer. Missing dates unresolved. | Check multiple sites, day 90 and 91, missing dates and company separation. |
| R31-R34, holds | No hold lifecycle. | Pending. Capture customer name and phone, include placement day in three days, allow one two-day store manager extension. Auto-release and list expired holds. Exclude held and tailor pieces from availability. | Check placement day, expiry, unauthorized and repeat extensions. |
| R5-R8, item master | ItemVariant has isActive. | Pending. Shared style-colour MRP, size SKUs and stock grid. Deactivate styles, users and sites. Blank and zero prices unresolved. | Check price consistency across sizes and retained history after deactivation. |
| R1-R4, access | Balance GET now checks company across sites. Writes and reversals remain site restricted. | Implemented. One personal login, one role, one or more assigned sites. Disable departed users. Annexure A.2 requires 404 across companies. | Same-company unassigned balance succeeds, posting and reversal fail. Disabled and expired sessions tested. |
| R9-R13, ledger | Append-only movements and concurrency tests. | Running stock card pending. Restrict manual reasons per rule 9 and require note for other. | Verify 50 concurrent posts, nonnegative stock, reversal and administrator requirement above 20 pieces or Rs 25,000 per line. |
| R23-R26, counts | No count workflow. | Blind partial counts with reason and approval. | Manager can approve two pieces per rack. Three requires godown in-charge or administrator. |
| R27-R30, sets | No set tracking. | Expand size quantities atomically. Audit breaks by actor and time. | Ratio 1-2-2-2-1 adds eight pieces. Reject broken set transfer. |
| R38-R40, import | No loader on current main. | Await approved mappings and corrections. | Load twice, unchanged balances and 4,806 accounted rows. |

## Workbook audit

The single STOCK sheet has 4,806 data rows. There are 309 blank colours, 118 blank and 90 zero MRP values, 804 blank first receipt dates and 56 rows with negative quantities. Negative cells by site are S1 12, S2 6, S3 14, S4 5, S5 11, OUT 8 and GDN 0. Exception groups may overlap. No opening stock was imported.

## Annexure A.3 route checks

Existing GET /api/v1/health and POST /api/v1/receipts require regression coverage. R17 requires challan and season per received line. Under /api/v1, POST /auth/login and GET /products?search= are implemented. GET /stock?productId= returns on-hand quantities. Pending features include transit balances, POST /transfers, POST /transfers/{id}/receive, POST /counts and POST /counts/{id}/approve.
