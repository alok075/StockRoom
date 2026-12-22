# Purchase Order & Receiving Rules (BRD Section 7.4 & Section 12)

Derived from `LV/DEL/BRD/2026-115` (Kashvi Apparel Retail, BRD v1.0):

- **R14**: Record a purchase order with supplier, site, and item lines (each line tracks `orderedQuantity` and `receivedQuantity`).
- **R15 (Part Receipts)**: Receiving against a purchase order is allowed across one or more deliveries (part delivery is normal). Open/remaining quantity on each line is `orderedQuantity - receivedQuantity`.
- **R16 & Acceptance #5 (No Over-Receipt)**: Receiving more than the ordered quantity (`receivedQuantity + incomingQuantity > orderedQuantity`) is strictly rejected by the API with an error (not a warning), and no partial database state is persisted.
- **R17**: Each receipt records the supplier challan number and the season when provided.
- **R9, R10, R13**: Stock increases only via immutable movement records inside an atomic database transaction with row-level locking so concurrent receipts cannot over-receive a PO line.
- **Annexure A.3**: Receiving endpoint is `POST /api/v1/receipts`.
