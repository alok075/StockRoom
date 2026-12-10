# StockRoom – Inventory Core

Node 22 + React 18 TypeScript monorepo for **Kashvi Apparel Retail, Indore** (Module 1: Organisation & Module 5: Transfers), with Docker Compose for PostgreSQL and Redis and GitHub Actions CI.

## Project Structure

- `apps/api` — Node 22 + TypeScript + Express + Prisma API (`http://localhost:4000`)
  - `src/modules/auth/` — JWT login & session profile (`/api/v1/auth/login`, `/api/v1/auth/me`)
  - `src/modules/organisation/` — Companies, Sites, Locations, Employees, Roles & Permissions
  - `src/workers/` — BullMQ worker queue definitions
  - `prisma/schema.prisma` & `prisma/seed.ts` — PostgreSQL schema & Kashvi Apparel Retail seed data
  - `test/` — Vitest + Supertest API & multi-tenant isolation tests
- `apps/web` — React 18 + TypeScript + Vite + Tailwind CSS dashboard (`http://localhost:5173`)
- `docs/` — Week 1 client clarification list, team roles & module split, decision log, and Module 1 + Module 5 design document
- `docker-compose.yml` — Local PostgreSQL 16 and Redis 7 services
- `.github/workflows/ci.yml` — Automated Prisma validation, typecheck, build, and test pipeline

## Prerequisites

- Node.js `>=22` (see `.nvmrc`)
- Docker Desktop / Docker Compose

## Getting Started

1. Clone the repository and enter the directory:
   ```bash
   git clone https://github.com/alok075/StockRoom.git
   cd StockRoom
   ```

2. Create your local environment file:
   ```bash
   cp .env.example .env
   ```

3. Start PostgreSQL and Redis:
   ```bash
   docker compose up -d postgres redis
   ```

4. Install dependencies and generate Prisma client:
   ```bash
   npm install
   npm run prisma:generate
   ```

5. Run database migrations and seed Kashvi Apparel Retail data:
   ```bash
   npm run prisma:migrate -- --name init
   npm run prisma:seed
   ```

6. Start both the API and web dev servers:
   ```bash
   npm run dev
   ```
   - Web app: `http://localhost:5173`
   - API health endpoint: `http://localhost:4000/health` and `http://localhost:4000/api/v1/health`

## Seeded Test Accounts (Password: `StockRoom@2026`)

- **Company Admin (Kashvi):** `nikhil.jain@kashviapparel.in`
- **Super Admin:** `superadmin@stockroom.in`
- **Warehouse Staff (Godown):** `farukh.sheikh@kashviapparel.in`
- **Store 1 Manager:** `manager.s1@kashviapparel.in`
- **Store 1 Staff:** `staff.s1@kashviapparel.in`
- **Isolated Demo Company Admin:** `admin@malwademo.in`

## Scripts

- `npm run dev` — Run `@stockroom/api` and `@stockroom/web` concurrently
- `npm run dev:api` — Run only the Node TypeScript API
- `npm run dev:web` — Run only the React 18 Vite app
- `npm run typecheck` — Type-check both TypeScript workspaces
- `npm run build` — Build both workspaces into `dist/`
- `npm test` — Run backend unit, RBAC, and multi-tenant isolation tests
- `npm run prisma:validate` — Validate Prisma schema
- `npm run prisma:generate` — Generate Prisma client
- `npm run prisma:migrate` — Run Prisma migrations
- `npm run prisma:seed` — Seed initial roles, permissions, Kashvi sites, and test users
