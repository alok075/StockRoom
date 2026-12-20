import cors from 'cors';
import express, { type Request, type Response } from 'express';
import { config } from './config.js';
import { prisma } from './db.js';
import { ledgerRouter } from './ledgerRoutes.js';
import { getHealthReport } from './health.js';

const app = express();

app.use(cors());
app.use(express.json());
app.use('/api/stock', ledgerRouter(prisma));

app.get('/', (_req: Request, res: Response) => {
  res.json({
    name: 'StockRoom API',
    status: 'running',
    health: '/health',
  });
});

async function handleHealth(_req: Request, res: Response): Promise<void> {
  const report = await getHealthReport();
  res.status(200).json(report);
}

app.get('/health', handleHealth);
app.get('/api/health', handleHealth);

// Vercel runs the app itself, so only start a server on your own computer or Render.
if (!process.env.VERCEL) {
  const server = app.listen(config.port, () => {
    console.log(`StockRoom API listening on http://localhost:${config.port}`);
  });

  const shutdown = (signal: string): void => {
    console.log(`Received ${signal}, shutting down StockRoom API...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

export default app;
