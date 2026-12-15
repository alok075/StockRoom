# StockRoom Design Document (Module 1 – Organisation & Module 5 – Transfers)

## 1. Architecture Overview

- **Monorepo:** `apps/api` (Node.js 22, TypeScript, Express, Prisma, Redis/BullMQ, Socket.io) and `apps/web` (React 18, TypeScript, Vite, Tailwind CSS).
- **Multi-Company Isolation:** Every tenant-owned table carries `companyId`. Cross-company reads/mutations return HTTP `404 Not Found` per BRD Annexure A.2.
- **Immutable Stock Ledger:** Stock is never edited directly. Transfers integrate with `StockBalance` and append-only `StockMovement` inside Prisma `$transaction` blocks.

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    Company ||--o{ Site : owns
    Company ||--o{ Location : scopes
    Company ||--o{ Employee : employs
    Company ||--o{ Role : defines
    Site ||--o{ Location : contains
    Site ||--o{ EmployeeSite : assigns
    Employee ||--o{ EmployeeSite : works_at
    Role ||--o{ Employee : assigned_to
    Role ||--o{ RolePermission : grants
    Permission ||--o{ RolePermission : included_in

    Company ||--o{ Product : owns
    Product ||--o{ ProductVariant : has_skus
    Site ||--o{ StockBalance : holds
    ProductVariant ||--o{ StockBalance : tracked_in
    Site ||--o{ StockMovement : records
    ProductVariant ||--o{ StockMovement : ledger_for

    Site ||--o{ Transfer : source_or_destination
    Transfer ||--|{ TransferItem : contains
    ProductVariant ||--o{ TransferItem : transfers
    Transfer ||--o{ StockMovement : generates
```

## 3. REST API Design

### Auth (`/api/v1/auth` & `/api/auth`)
- `POST /api/v1/auth/login` — Authenticate with email/password, return JWT & user context
- `GET /api/v1/auth/me` — Fetch authenticated employee profile, permissions, and assigned sites

### Module 1 – Organisation (`/api/...` & `/api/v1/...`)
- **Companies:** `GET /api/companies`, `POST /api/companies`, `GET /api/companies/:id`, `PUT /api/companies/:id`
- **Sites:** `GET /api/sites`, `POST /api/sites`, `GET /api/sites/:id`, `PUT /api/sites/:id`
- **Locations:** `GET /api/locations`, `POST /api/locations`, `PUT /api/locations/:id`
- **Employees:** `GET /api/employees`, `POST /api/employees`, `GET /api/employees/:id`, `PUT /api/employees/:id`
- **Roles:** `GET /api/roles`, `GET /api/roles/permissions`, `POST /api/roles`, `PUT /api/roles/:id`

### Module 5 – Transfers (Planned Phases 5–7)
- `GET /api/v1/transfers`, `POST /api/v1/transfers`, `GET /api/v1/transfers/:id`
- `POST /api/v1/transfers/:id/dispatch`
- `POST /api/v1/transfers/:id/receive`
- `POST /api/v1/transfers/:id/cancel`
