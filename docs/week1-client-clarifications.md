# Week 1 Deliverable: Client Clarification Questions

**Client:** Kashvi Apparel Retail, Indore
**Reference:** `Kashvi-BRD-v1.0.pdf`, `KASHVI_document_formats.pdf`, `KASHVI_STOCK_DUMP_18NOV.xlsx`

## Clarifications Needed from Client Contact (Nikhil Jain / Pooja Solanki / Farukh Sheikh)

1. **Store-to-Store Transfers (BRD Section 7.5 R22 / Open Point 2):**
   - Should direct Store-to-Store transfers be permitted between any two stores of Kashvi Apparel Retail, or only routed via Godown (`GDN`) unless approved by a Store Manager / Admin?
2. **Alteration Tailor Representation (BRD Section 7.8 R34 / Open Point 4):**
   - Should the alteration tailor be modelled as a **Site** (`SiteType`), a **Location** (`TAILORING_AREA`) under a store, or a non-transferable hold status (`tailorHoldQty`)?
3. **Numeric vs Letter Sizes (BRD Section 8 & Open Point 6):**
   - In `KASHVI_STOCK_DUMP_18NOV.xlsx`, sizes include `S, M, L, XL, XXL, 2XL` as well as `38, 40, 42, 44`, and `Free`, `Free Size`, `F/S`. Should `38–44` stay distinct from `S–XXL`, and should `Free` / `Free Size` / `F/S` be normalized to one standard label (`F/S`)?
4. **Stock Dump Anomalies Before Loading (BRD Section 8):**
   - How should negative quantities (e.g., `-1`, `-2`, `-3`), blank/zero MRPs, and blank `RCPT_DT` (1 in 6 rows) be treated in the opening stock row report?
   - Which `GDN` quantities in the dump represent **sets** vs **loose pieces**, and what are the set ratios (Open Point 5)?
5. **Short Receipt & In-Transit Reconciliation (BRD R20 & Business Rule 5):**
   - When `receivedQty < dispatchedQty`, should the shortfall remain in `inTransitQty` until a Store Manager closes it with a note, or be moved via an explicit `TRANSFER_SHORTFALL_RESOLUTION` ledger entry?
6. **Store 1–5 Addresses & Contacts:**
   - Please confirm exact branch names/addresses and phone numbers for `S1`–`S5` (currently seeded with Vijay Nagar / Rajwada placeholders alongside Palda Godown and Dewas Naka Outlet).
