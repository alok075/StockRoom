import cors from 'cors';
import express, { Router, type Request, type Response } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config.js';
import { getHealthReport } from './health.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { dataLoadRouter } from './modules/data-load/dataLoad.routes.js';
import { organisationRouter } from './modules/organisation/routes/index.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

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

  const apiRouter = Router();
  apiRouter.get('/health', handleHealth);
  apiRouter.use('/auth', authRouter);
  apiRouter.use('/', organisationRouter);
  apiRouter.use('/', dataLoadRouter);

  app.use('/api/v1', apiRouter);
  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
