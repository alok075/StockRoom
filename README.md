# StockRoom

Node 22 + React 18 TypeScript monorepo skeleton with Docker Compose for local PostgreSQL and Redis.

## Project Structure

- `apps/api` — Node 22 + TypeScript + Express API (`http://localhost:4000`, health check at `/health` and `/api/health`)
- `apps/web` — React 18 + TypeScript + Vite web app (`http://localhost:5173`)
- `docker-compose.yml` — Local PostgreSQL 16 and Redis 7 services

## Prerequisites

- Node.js `>=22` (see `.nvmrc`)
- Docker Desktop / Docker Compose (with WSL 2 enabled on Windows)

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
   docker compose up -d
   ```

4. Install dependencies:

   ```bash
   npm install
   ```

5. Run database migrations and generate the Prisma client:

   ```bash
   npm run db:migrate
   ```

6. Start both the API and web dev servers:

   ```bash
   npm run dev
   ```

   - Web placeholder app: `http://localhost:5173`
   - API health endpoint: `http://localhost:4000/health`

## Scripts

- `npm run dev` — Run `@stockroom/api` and `@stockroom/web` concurrently
- `npm run dev:api` — Run only the Node TypeScript API
- `npm run dev:web` — Run only the React 18 Vite app
- `npm run db:generate` — Generate the Prisma Client
- `npm run db:migrate` — Run Prisma development migrations
- `npm run db:deploy` — Apply pending Prisma migrations
- `npm run typecheck` — Type-check both TypeScript workspaces
- `npm run build` — Build both workspaces into `dist/`

