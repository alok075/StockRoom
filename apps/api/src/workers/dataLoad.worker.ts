import { Queue, Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import { config } from '../config.js';
import { prisma } from '../config/prisma.js';
import { dataLoadService } from '../modules/data-load/dataLoad.service.js';
import { WORKER_QUEUES } from './index.js';

export interface DataLoadQueuePayload {
  importJobId: string;
  companyId: string;
  filePath?: string;
}

let queueConnection: Redis | null = null;
let workerConnection: Redis | null = null;
let dataLoadQueue: Queue<DataLoadQueuePayload> | null = null;
let dataLoadWorker: Worker<DataLoadQueuePayload> | null = null;

function createRedisConnection(): Redis {
  return new Redis(config.redisUrl, {
    maxRetriesPerRequest: null,
    lazyConnect: true,
    enableReadyCheck: true,
    connectTimeout: 1500,
    retryStrategy: () => null,
  });
}

async function ensureQueueReady(): Promise<boolean> {
  try {
    if (!queueConnection) {
      queueConnection = createRedisConnection();
      queueConnection.on('error', () => {
        // Silence noisy unhandled error events when Redis is offline locally
      });
    }
    if (queueConnection.status !== 'ready') {
      await queueConnection.connect();
    }
    await queueConnection.ping();

    if (!dataLoadQueue) {
      dataLoadQueue = new Queue<DataLoadQueuePayload>(WORKER_QUEUES.DATA_LOAD, {
        connection: queueConnection,
        defaultJobOptions: {
          attempts: 2,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: 50,
          removeOnFail: 50,
        },
      });
    }

    startDataLoadWorker();
    return true;
  } catch {
    return false;
  }
}

export function startDataLoadWorker(): Worker<DataLoadQueuePayload> | null {
  if (dataLoadWorker) {
    return dataLoadWorker;
  }

  workerConnection = createRedisConnection();
  workerConnection.on('error', () => {
    // Worker logs offline errors safely without crashing HTTP server
  });

  dataLoadWorker = new Worker<DataLoadQueuePayload>(
    WORKER_QUEUES.DATA_LOAD,
    async (bullJob: Job<DataLoadQueuePayload>) => {
      console.log(
        `[BullMQ Worker:${WORKER_QUEUES.DATA_LOAD}] Running job ${bullJob.id} (importJobId=${bullJob.data.importJobId})`,
      );
      const completed = await dataLoadService.processImportJob(
        bullJob.data.importJobId,
        bullJob.data.filePath,
      );
      return {
        importJobId: completed.id,
        status: completed.status,
        totalRows: completed.totalRows,
        loadedCount: completed.loadedCount,
        correctedCount: completed.correctedCount,
        skippedCount: completed.skippedCount,
      };
    },
    {
      connection: workerConnection,
      concurrency: 1,
    },
  );

  dataLoadWorker.on('completed', (job) => {
    console.log(`[BullMQ Worker:${WORKER_QUEUES.DATA_LOAD}] Completed job ${job.id}`);
  });

  dataLoadWorker.on('failed', (job, err) => {
    console.error(`[BullMQ Worker:${WORKER_QUEUES.DATA_LOAD}] Failed job ${job?.id}:`, err.message);
  });

  return dataLoadWorker;
}

export async function closeDataLoadWorker(): Promise<void> {
  if (dataLoadWorker) {
    await dataLoadWorker.close().catch(() => undefined);
    dataLoadWorker = null;
  }
  if (dataLoadQueue) {
    await dataLoadQueue.close().catch(() => undefined);
    dataLoadQueue = null;
  }
  if (workerConnection) {
    await workerConnection.quit().catch(() => undefined);
    workerConnection = null;
  }
  if (queueConnection) {
    await queueConnection.quit().catch(() => undefined);
    queueConnection = null;
  }
}

export async function triggerKashviDataLoad(input: {
  companyId: string;
  triggeredById: string;
  filePath?: string;
  runSynchronously?: boolean;
}) {
  const { job, parsed } = await dataLoadService.createQueuedJob({
    companyId: input.companyId,
    triggeredById: input.triggeredById,
    filePath: input.filePath,
  });

  if (input.runSynchronously) {
    const completed = await dataLoadService.processImportJob(job.id, parsed.filePath);
    return {
      job: completed,
      executionMode: 'direct-sync' as const,
    };
  }

  const redisReady = await ensureQueueReady();
  if (redisReady && dataLoadQueue) {
    const bullJob = await dataLoadQueue.add('kashvi-stock-import', {
      importJobId: job.id,
      companyId: job.companyId,
      filePath: parsed.filePath,
    });

    const updated = await prisma.dataImportJob.update({
      where: { id: job.id },
      data: { queueJobId: String(bullJob.id ?? '') },
    });

    return {
      job: updated,
      executionMode: 'bullmq' as const,
    };
  }

  console.warn(
    `[DataLoad] Redis unavailable at ${config.redisUrl}; executing import job ${job.id} asynchronously in background task`,
  );
  setImmediate(() => {
    void dataLoadService.processImportJob(job.id, parsed.filePath).catch((err) => {
      console.error(`[DataLoad] Background fallback failed for job ${job.id}:`, err);
    });
  });

  return {
    job,
    executionMode: 'in-process-fallback' as const,
  };
}
