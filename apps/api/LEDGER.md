# Stock movement ledger

From the repository root, run `npm run db:generate`. Review the pending migrations
and target DATABASE_URL before running `npm run db:deploy` on your development database.
Run `npm run dev:api` after setting up access.

## Access

Production middleware must authorize each operation and set res.locals.ledgerActor
to { companyId, actorId, siteIds } before the router. The actor ID is a string
until staff accounts exist. Only grant write access to trusted operators.
Count approval, transfer state and order limits belong to the calling workflows.
Requests without an identity return 401.

For local testing only, set NODE_ENV=development, LEDGER_DEV_TOKEN (a long random
secret), LEDGER_COMPANY_ID, LEDGER_ACTOR_ID and LEDGER_SITE_IDS (comma-separated)
in the root .env. Use existing company, site and item IDs. Send the header
`Authorization: Bearer <your token>`. Keep these settings out of production.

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

## Integration test

Run `node --import tsx --test ledger.test.ts` from apps/api.
Uses LEDGER_TEST_URL or DATABASE_URL on localhost. The test creates and removes
a unique PostgreSQL schema and requires permission to create schemas.
