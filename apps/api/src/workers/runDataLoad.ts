import { prisma } from '../config/prisma.js';
import { closeDataLoadWorker, triggerKashviDataLoad } from './dataLoad.worker.js';

async function main() {
  const companyCode = process.env.IMPORT_COMPANY_CODE ?? 'KASHVI';
  const company = await prisma.company.findUnique({ where: { code: companyCode } });
  if (!company) {
    throw new Error(`Company with code "${companyCode}" not found. Run prisma seed first.`);
  }

  const admin = await prisma.employee.findFirst({
    where: { companyId: company.id, status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
  });
  if (!admin) {
    throw new Error(`No active employee found for company "${companyCode}".`);
  }

  const result = await triggerKashviDataLoad({
    companyId: company.id,
    triggeredById: admin.id,
    runSynchronously: true,
  });

  console.log('Data load CLI completed:', {
    jobId: result.job.id,
    status: result.job.status,
    totalRows: result.job.totalRows,
    loadedCount: result.job.loadedCount,
    correctedCount: result.job.correctedCount,
    skippedCount: result.job.skippedCount,
    alreadyImportedRows: result.job.alreadyImportedRows,
  });
}

main()
  .catch((err) => {
    console.error('Data load CLI failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDataLoadWorker();
    await prisma.$disconnect();
  });
