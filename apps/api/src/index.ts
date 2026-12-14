import http from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { prisma } from './config/prisma.js';
import { closeDataLoadWorker } from './workers/dataLoad.worker.js';

const app = createApp();
const server = http.createServer(app);

server.listen(config.port, () => {
  console.log(`StockRoom API listening on http://localhost:${config.port}`);
});

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down StockRoom API...`);
  server.close(async () => {
    await closeDataLoadWorker();
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
