import { createServer } from 'node:http';
import { config } from './config.js';
import { prisma } from './db.js';
import { createApp } from './app.js';
import { attachRealtime, type StockUpdateHandler } from './realtime.js';

let onStockUpdated: StockUpdateHandler | undefined;
const app = createApp(prisma, {
  onStockUpdated: (event) => onStockUpdated?.(event),
});

// Vercel runs the app itself, so only start a server on your own computer or Render.
if (!process.env.VERCEL) {
  const server = createServer(app);
  const realtime = attachRealtime(server, prisma);
  onStockUpdated = realtime.emitStockUpdated;

  server.listen(config.port, () => {
    console.log(`StockRoom API listening on http://localhost:${config.port}`);
  });

  const shutdown = (signal: string): void => {
    console.log(`Received ${signal}, shutting down StockRoom API...`);
    realtime.io.close(() => {
      void prisma.$disconnect().finally(() => {
        process.exit(0);
      });
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

export default app;
