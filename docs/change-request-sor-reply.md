# Change Request Assessment — Sale-or-Return (SOR)

**Client Contact:** Nikhil Jain (Kashvi Apparel Retail)  
**Reply Sent By:** Alok Kumar  
**Date Recorded:** 28 December 2026  
**Target Release Decision:** Defer SOR tracking to Release 1.1 (early January 2027), keeping Release 1.0.0 stable.

---

## What Changes

- Add an ownership flag (`OWNED` vs `SOR`) and return due date (`15 Feb`) to stock and purchase order lines.
- Update stock and valuation reports to separate `SOR` stock from owned stock.
- Add a **"Due Back to Supplier"** report/list for tracking items approaching the return deadline.

## Effort

- Estimated **~3–4 working days** across schema updates, receiving/ledger rules, reporting updates, and automated tests.

## Risk

- **High** for the current Release `1.0.0`, because ownership separation touches core stock tracking, purchase order receiving, and every inventory report right before month-end release freeze.

## Recommendation

- Keep **Release `1.0.0`** stable within the agreed BRD scope.
- Deliver Sale-or-Return (`SOR`) tracking in **Release `1.1`** during the first week of January 2027—well ahead of the 15 February supplier return date.
