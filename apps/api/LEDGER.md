# Stock movement ledger

From the repository root, run `npm run db:generate`. Review the pending migrations
and target DATABASE_URL before running `npm run db:deploy` on your development database.
Run `npm run dev:api` after setting up access.

## Access

On an empty local database, run `npm run setup:admin --workspace=@stockroom/api`
from the repository root in an interactive terminal. Enter the company, site and
login, then a password of 15 to 256 characters. Never place the password in Git.
Login names are lowercased and unique across the installation.

POST /api/v1/auth/login with JSON fields `login` and `password`. Send the returned
token in `Authorization: Bearer <token>` over HTTPS. Sessions expire after eight
hours. GET /api/v1/auth/me returns the current user. POST /api/v1/auth/logout
revokes that session. Failed logins are limited per IP per process. Configure
shared rate limits at the gateway when running multiple instances.

Active employees need an active assigned site. Stock balances cover the company.
Movement history and writes are restricted to assigned sites. Site-specific
roles further restrict assignments. StaffRole.permissions controls access.

- `stock:write` permits manual ledger entries and reversals.
- `receiving` permits purchase order reads, creation and receiving.
- `users:read` permits GET /api/users.
- `users:manage` permits POST /api/users/:id/deactivate and revokes all target sessions.

Use GET /api/organisations/me, /api/sites, /api/items, /api/items/:id and
/api/v1/products?search= for company data. GET /api/v1/stock?productId= takes
an item variant ID and returns on-hand pieces by site. Transit requires the
transfer module. Authentication, membership and permission checks run on each request.

## Requests under /api/stock

POST /movements accepts JSON like

```json
{
  "siteId": "site-id",
  "itemVariantId": "variant-id",
  "type": "RECEIPT",
  "quantity": 10,
  "reason": "Delivery received",
  "reference": "PO-42"
}
```

Use positive pieces for RECEIPT, negative for DISPATCH and either sign for
ADJUSTMENT. Zero and fractional values are invalid. Optional locationId records
the rack. Balance is per site. Optional reference links to an external document.
Repeated POSTs create separate movements, so check history before retrying.

- GET /movements accepts siteId, itemVariantId, limit (1–100, default 50) and offset (default 0). Returns newest first.
- GET /movements/:id returns a single entry.
- GET /balance?siteId=site-id&itemVariantId=variant-id returns the signed sum as quantity.
- POST /movements/:id/reverse accepts `{"reason":"Duplicate delivery"}` once per original entry.

Writes return 201 with movement and balance. Invalid input returns 400,
missing or inaccessible records return 404, and stock or reversal conflicts return 409.
To correct an entry, reverse it and submit the correct entry separately.

## Inventory counts under /api/v1/inventory-counts

POST `/` accepts `siteId`, `itemVariantId` and `countedQuantity`. The API captures
the current ledger balance as `systemQuantity`. Matching quantities are created
as `APPROVED` without a movement; differing quantities are created as `PENDING`
without changing stock. GET `/` lists counts for the caller's assigned sites.

POST `/:id/approve` approves a pending count and atomically records one
`ADJUSTMENT` movement for `countedQuantity - systemQuantity`. The movement
references the count ID and records the approver as its actor. A repeated
approval returns 409. Count creation and approval require `stock:write`.

## Integration test

Run `npm test` from the repository root. The integration tests use
`LEDGER_TEST_URL` when set, otherwise `DATABASE_URL`; the URL must point to a
local PostgreSQL database. The tests create and remove unique schemas and
require permission to create schemas.
