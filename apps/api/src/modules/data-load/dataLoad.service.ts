import fs from 'node:fs/promises';
import path from 'node:path';
import type { DataImportStatus, ImportRowOutcome, Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../../config/prisma.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { buildPaginatedResult, getPaginationParams } from '../../utils/pagination.js';
import { normalizeStockRow } from './dataLoad.normalizer.js';
import { parseStockWorkbook } from './dataLoad.parser.js';
import {
  SITE_QUANTITY_COLUMNS,
  type NormalizedStockRow,
  type SiteQuantityColumn,
} from './dataLoad.types.js';

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildOpeningImportKey(skuCode: string, siteCode: SiteQuantityColumn): string {
  return `OPENING_STOCK:${skuCode}:${siteCode}`;
}

export function createDataLoadService(db: PrismaClient = defaultPrisma) {
  async function writeJobCsvReportFile(jobId: string): Promise<string> {
    const job = await db.dataImportJob.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new NotFoundError('Data import job not found');
    }

    const rows = await db.dataImportRow.findMany({
      where: { jobId },
      orderBy: { rowNumber: 'asc' },
    });

    const header = [
      'row_number',
      'outcome',
      'raw_style_code',
      'raw_description',
      'raw_colour',
      'raw_size',
      'raw_season',
      'raw_mrp',
      'raw_supplier',
      'raw_receipt_date',
      'raw_S1',
      'raw_S2',
      'raw_S3',
      'raw_S4',
      'raw_S5',
      'raw_OUT',
      'raw_GDN',
      'normalized_style_code',
      'normalized_sku_code',
      'normalized_colour',
      'normalized_size',
      'normalized_season',
      'normalized_mrp',
      'normalized_supplier',
      'normalized_receipt_date',
      'corrections',
      'reason',
      'stock_applied',
      'movements_created',
    ].join(',');

    const lines = rows.map((row) => {
      const qty = (row.rawQuantities ?? {}) as Record<string, unknown>;
      const corrections = Array.isArray(row.corrections)
        ? (row.corrections as Array<{ field?: string; from?: string; to?: string }>)
            .map((c) => `${c.field}: "${c.from ?? ''}" -> "${c.to ?? ''}"`)
            .join(' | ')
        : '';

      return [
        row.rowNumber,
        row.outcome,
        row.rawStyleCode,
        row.rawDescription,
        row.rawColour,
        row.rawSize,
        row.rawSeason,
        row.rawMrp,
        row.rawSupplier,
        row.rawReceiptDate,
        qty.S1 ?? '',
        qty.S2 ?? '',
        qty.S3 ?? '',
        qty.S4 ?? '',
        qty.S5 ?? '',
        qty.OUT ?? '',
        qty.GDN ?? '',
        row.normalizedStyleCode,
        row.normalizedSkuCode,
        row.normalizedColour,
        row.normalizedSize,
        row.normalizedSeason,
        row.normalizedMrp?.toString() ?? '',
        row.normalizedSupplier,
        row.normalizedReceiptDate ? row.normalizedReceiptDate.toISOString().slice(0, 10) : '',
        corrections,
        row.reason,
        row.stockApplied,
        row.movementsCreated,
      ]
        .map((cell) => escapeCsvCell(cell as string | number | boolean | null))
        .join(',');
    });

    const reportsDir = path.resolve(process.cwd(), 'reports');
    await fs.mkdir(reportsDir, { recursive: true });
    const reportPath = path.join(reportsDir, `data-load-${jobId}.csv`);
    await fs.writeFile(reportPath, [header, ...lines].join('\n'), 'utf8');
    return reportPath;
  }

  async function createQueuedJob(input: {
    companyId: string;
    triggeredById: string;
    filePath?: string;
  }) {
    const parsed = await parseStockWorkbook(input.filePath);
    console.log(
      `[DataLoad] Workbook "${parsed.fileName}" sheet "${parsed.sheetName}" parsed: ${parsed.rows.length} data rows (headers: ${parsed.headers.join(', ')})`,
    );

    const job = await db.dataImportJob.create({
      data: {
        companyId: input.companyId,
        fileName: parsed.fileName,
        fileHash: parsed.fileHash,
        sheetName: parsed.sheetName,
        status: 'QUEUED',
        totalRows: parsed.rows.length,
        triggeredById: input.triggeredById,
      },
    });

    return { job, parsed };
  }

  async function processImportJob(jobId: string, explicitFilePath?: string) {
    const job = await db.dataImportJob.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new NotFoundError('Data import job not found');
    }

    await db.dataImportJob.update({
      where: { id: jobId },
      data: {
        status: 'PROCESSING',
        startedAt: new Date(),
        errorMessage: null,
      },
    });

    try {
      const parsed = await parseStockWorkbook(explicitFilePath);
      console.log(
        `[DataLoad][Job ${jobId}] Processing ${parsed.rows.length} data rows from sheet "${parsed.sheetName}"`,
      );

      // Normalize all rows deterministically and catch duplicate SKUs within the file
      const normalizedRows: NormalizedStockRow[] = [];
      const seenSkuCodes = new Set<string>();

      for (const rawRow of parsed.rows) {
        const result = normalizeStockRow(rawRow);
        if (result.outcome !== 'SKIPPED' && result.normalized.skuCode) {
          if (seenSkuCodes.has(result.normalized.skuCode)) {
            normalizedRows.push({
              ...result,
              outcome: 'SKIPPED',
              reason: `Duplicate SKU (${result.normalized.skuCode}) in import file`,
            });
            continue;
          }
          seenSkuCodes.add(result.normalized.skuCode);
        }
        normalizedRows.push(result);
      }

      const validRows = normalizedRows.filter(
        (r) =>
          r.outcome !== 'SKIPPED' &&
          r.normalized.styleCode &&
          r.normalized.skuCode &&
          r.normalized.colour &&
          r.normalized.size &&
          r.normalized.mrp !== null &&
          r.normalized.quantities !== null,
      );

      const sites = await db.site.findMany({
        where: {
          companyId: job.companyId,
          code: { in: [...SITE_QUANTITY_COLUMNS] },
        },
        include: {
          locations: {
            where: { code: 'MAIN' },
            take: 1,
          },
        },
      });

      const siteByCode = new Map(sites.map((s) => [s.code, s]));
      const missingSites = SITE_QUANTITY_COLUMNS.filter((code) => !siteByCode.has(code));
      if (missingSites.length > 0) {
        throw new BadRequestError(
          `Company is missing required site codes for import: ${missingSites.join(', ')}`,
        );
      }

      // Run idempotent database load inside a generous timeout transaction
      const summary = await db.$transaction(
        async (tx) => {
          // 1. Upsert distinct Products by (companyId, styleCode)
          const uniqueProducts = new Map<
            string,
            {
              styleCode: string;
              name: string;
              category: string | null;
              season: string | null;
              supplierName: string | null;
            }
          >();

          for (const row of validRows) {
            const styleCode = row.normalized.styleCode!;
            if (!uniqueProducts.has(styleCode)) {
              uniqueProducts.set(styleCode, {
                styleCode,
                name: row.normalized.description!,
                category: row.normalized.category,
                season: row.normalized.season,
                supplierName: row.normalized.supplier,
              });
            }
          }

          await tx.product.createMany({
            data: Array.from(uniqueProducts.values()).map((p) => ({
              companyId: job.companyId,
              styleCode: p.styleCode,
              name: p.name,
              category: p.category,
              season: p.season,
              supplierName: p.supplierName,
            })),
            skipDuplicates: true,
          });

          const allProducts = await tx.product.findMany({
            where: {
              companyId: job.companyId,
              styleCode: { in: Array.from(uniqueProducts.keys()) },
            },
            select: { id: true, styleCode: true },
          });
          const productIdByStyle = new Map(allProducts.map((p) => [p.styleCode, p.id]));

          // 2. Create missing ProductVariants by (companyId, skuCode)
          await tx.productVariant.createMany({
            data: validRows.map((row) => ({
              companyId: job.companyId,
              productId: productIdByStyle.get(row.normalized.styleCode!)!,
              skuCode: row.normalized.skuCode!,
              colour: row.normalized.colour!,
              size: row.normalized.size!,
              mrp: row.normalized.mrp!,
            })),
            skipDuplicates: true,
          });

          const allVariants = await tx.productVariant.findMany({
            where: {
              companyId: job.companyId,
              skuCode: { in: validRows.map((r) => r.normalized.skuCode!) },
            },
            select: { id: true, skuCode: true },
          });
          const variantIdBySku = new Map(allVariants.map((v) => [v.skuCode, v.id]));

          // 3. Check existing OPENING_STOCK import keys for strict idempotency
          const existingMovements = await tx.stockMovement.findMany({
            where: {
              companyId: job.companyId,
              movementType: 'OPENING_STOCK',
              importKey: { not: null },
            },
            select: { importKey: true },
          });
          const existingImportKeys = new Set(
            existingMovements.map((m) => m.importKey).filter((k): k is string => Boolean(k)),
          );

          // Fetch existing balances for this company's MAIN locations to compute updated onHandQty cleanly
          const existingBalances = await tx.stockBalance.findMany({
            where: { companyId: job.companyId },
            select: {
              id: true,
              siteId: true,
              locationId: true,
              variantId: true,
              onHandQty: true,
              firstReceiptDate: true,
            },
          });
          const balanceMap = new Map(
            existingBalances.map((b) => [`${b.siteId}:${b.locationId ?? 'NULL'}:${b.variantId}`, b]),
          );

          const movementsToCreate: Prisma.StockMovementCreateManyInput[] = [];
          const newBalancesToCreate: Prisma.StockBalanceCreateManyInput[] = [];
          const balancesToIncrement: Array<{ id: string; delta: number; firstReceiptDate: Date | null }> = [];

          let alreadyImportedRows = 0;
          const rowStockStats = new Map<number, { stockApplied: boolean; movementsCreated: number }>();

          for (const row of validRows) {
            const skuCode = row.normalized.skuCode!;
            const variantId = variantIdBySku.get(skuCode)!;
            const quantities = row.normalized.quantities!;
            let movementsForRow = 0;
            let rowAlreadyHadOpeningStock = false;

            for (const siteCode of SITE_QUANTITY_COLUMNS) {
              const qty = quantities[siteCode];
              if (qty <= 0) {
                continue;
              }

              const importKey = buildOpeningImportKey(skuCode, siteCode);
              if (existingImportKeys.has(importKey)) {
                rowAlreadyHadOpeningStock = true;
                continue;
              }

              existingImportKeys.add(importKey);
              const site = siteByCode.get(siteCode)!;
              const locationId = site.locations[0]?.id ?? null;
              const balKey = `${site.id}:${locationId ?? 'NULL'}:${variantId}`;
              const existingBal = balanceMap.get(balKey);
              const balanceAfter = (existingBal?.onHandQty ?? 0) + qty;

              if (existingBal) {
                existingBal.onHandQty = balanceAfter;
                balancesToIncrement.push({
                  id: existingBal.id,
                  delta: qty,
                  firstReceiptDate:
                    existingBal.firstReceiptDate ?? row.normalized.receiptDate ?? null,
                });
              } else {
                balanceMap.set(balKey, {
                  id: '',
                  siteId: site.id,
                  locationId,
                  variantId,
                  onHandQty: balanceAfter,
                  firstReceiptDate: row.normalized.receiptDate ?? null,
                });
                newBalancesToCreate.push({
                  companyId: job.companyId,
                  siteId: site.id,
                  locationId,
                  variantId,
                  onHandQty: qty,
                  firstReceiptDate: row.normalized.receiptDate ?? null,
                });
              }

              movementsToCreate.push({
                companyId: job.companyId,
                siteId: site.id,
                locationId,
                variantId,
                movementType: 'OPENING_STOCK',
                quantityDelta: qty,
                inTransitDelta: 0,
                balanceAfter,
                reason: `Kashvi Excel import row #${row.rowNumber}`,
                notes: `${row.normalized.styleCode} | ${row.normalized.colour} | ${row.normalized.size}`,
                referenceType: 'DATA_IMPORT',
                referenceId: job.id,
                importKey,
                actorId: job.triggeredById,
                occurredAt: row.normalized.receiptDate ?? new Date(),
              });
              movementsForRow += 1;
            }

            if (rowAlreadyHadOpeningStock && movementsForRow === 0) {
              alreadyImportedRows += 1;
            }

            rowStockStats.set(row.rowNumber, {
              stockApplied: movementsForRow > 0,
              movementsCreated: movementsForRow,
            });
          }

          for (const chunk of chunkArray(newBalancesToCreate, 1000)) {
            await tx.stockBalance.createMany({ data: chunk, skipDuplicates: true });
          }

          for (const upd of balancesToIncrement) {
            await tx.stockBalance.update({
              where: { id: upd.id },
              data: {
                onHandQty: { increment: upd.delta },
                version: { increment: 1 },
                ...(upd.firstReceiptDate ? { firstReceiptDate: upd.firstReceiptDate } : {}),
              },
            });
          }

          for (const chunk of chunkArray(movementsToCreate, 1000)) {
            await tx.stockMovement.createMany({ data: chunk, skipDuplicates: true });
          }

          // 4. Write all DataImportRow report entries (clear if re-running same jobId)
          await tx.dataImportRow.deleteMany({ where: { jobId: job.id } });

          const rowRecords: Prisma.DataImportRowCreateManyInput[] = normalizedRows.map((row) => {
            const stats = rowStockStats.get(row.rowNumber);
            const variantId = row.normalized.skuCode
              ? variantIdBySku.get(row.normalized.skuCode) ?? null
              : null;

            return {
              companyId: job.companyId,
              jobId: job.id,
              rowNumber: row.rowNumber,
              rawStyleCode: row.raw.styleCode,
              rawDescription: row.raw.description,
              rawColour: row.raw.colour,
              rawSize: row.raw.size,
              rawSeason: row.raw.season,
              rawMrp: row.raw.mrp,
              rawSupplier: row.raw.supplier,
              rawReceiptDate: row.raw.receiptDate,
              rawQuantities: row.raw.quantities as Prisma.InputJsonValue,
              normalizedStyleCode: row.normalized.styleCode,
              normalizedSkuCode: row.normalized.skuCode,
              normalizedDescription: row.normalized.description,
              normalizedColour: row.normalized.colour,
              normalizedSize: row.normalized.size,
              normalizedSeason: row.normalized.season,
              normalizedMrp: row.normalized.mrp,
              normalizedSupplier: row.normalized.supplier,
              normalizedReceiptDate: row.normalized.receiptDate,
              outcome: row.outcome,
              corrections: row.corrections as unknown as Prisma.InputJsonValue,
              reason: row.reason,
              stockApplied: stats?.stockApplied ?? false,
              movementsCreated: stats?.movementsCreated ?? 0,
              variantId,
            };
          });

          for (const chunk of chunkArray(rowRecords, 500)) {
            await tx.dataImportRow.createMany({ data: chunk });
          }

          let loadedCount = 0;
          let correctedCount = 0;
          let skippedCount = 0;
          for (const r of normalizedRows) {
            if (r.outcome === 'LOADED') loadedCount += 1;
            else if (r.outcome === 'CORRECTED') correctedCount += 1;
            else skippedCount += 1;
          }

          const updatedJob = await tx.dataImportJob.update({
            where: { id: job.id },
            data: {
              status: 'COMPLETED',
              totalRows: normalizedRows.length,
              loadedCount,
              correctedCount,
              skippedCount,
              alreadyImportedRows,
              completedAt: new Date(),
            },
          });

          return {
            job: updatedJob,
            movementsCreatedTotal: movementsToCreate.length,
          };
        },
        { timeout: 120000 },
      );

      await writeJobCsvReportFile(job.id);
      console.log(
        `[DataLoad][Job ${job.id}] Completed: total=${summary.job.totalRows}, loaded=${summary.job.loadedCount}, corrected=${summary.job.correctedCount}, skipped=${summary.job.skippedCount}, movementsCreated=${summary.movementsCreatedTotal}, alreadyImportedRows=${summary.job.alreadyImportedRows}`,
      );

      return summary.job;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error during data import';
      await db.dataImportJob.update({
        where: { id: jobId },
        data: {
          status: 'FAILED',
          errorMessage: message,
          completedAt: new Date(),
        },
      });
      throw error;
    }
  }

  async function listJobs(companyId: string, query: { page?: string; limit?: string; status?: DataImportStatus }) {
    const pagination = getPaginationParams(query.page, query.limit);
    const where: Prisma.DataImportJobWhereInput = {
      companyId,
      ...(query.status ? { status: query.status } : {}),
    };

    const [items, total] = await Promise.all([
      db.dataImportJob.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
        include: {
          triggeredBy: {
            select: { id: true, fullName: true, employeeCode: true, email: true },
          },
        },
      }),
      db.dataImportJob.count({ where }),
    ]);

    return buildPaginatedResult(items, total, pagination);
  }

  async function getJobById(companyId: string, jobId: string) {
    const job = await db.dataImportJob.findFirst({
      where: { id: jobId, companyId },
      include: {
        triggeredBy: {
          select: { id: true, fullName: true, employeeCode: true, email: true },
        },
      },
    });
    if (!job) {
      throw new NotFoundError('Data import job not found');
    }
    return job;
  }

  async function listJobRows(
    companyId: string,
    jobId: string,
    query: {
      page?: string;
      limit?: string;
      outcome?: ImportRowOutcome;
      search?: string;
    },
  ) {
    const job = await db.dataImportJob.findFirst({
      where: { id: jobId, companyId },
      select: { id: true },
    });
    if (!job) {
      throw new NotFoundError('Data import job not found');
    }

    const pagination = getPaginationParams(query.page, query.limit ?? '50');
    const search = query.search?.trim();

    const where: Prisma.DataImportRowWhereInput = {
      companyId,
      jobId,
      ...(query.outcome ? { outcome: query.outcome } : {}),
      ...(search
        ? {
            OR: [
              { rawStyleCode: { contains: search, mode: 'insensitive' } },
              { normalizedStyleCode: { contains: search, mode: 'insensitive' } },
              { normalizedSkuCode: { contains: search, mode: 'insensitive' } },
              { rawDescription: { contains: search, mode: 'insensitive' } },
              { reason: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      db.dataImportRow.findMany({
        where,
        orderBy: { rowNumber: 'asc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      db.dataImportRow.count({ where }),
    ]);

    return buildPaginatedResult(items, total, pagination);
  }

  async function getJobReportContent(companyId: string, jobId: string, format: 'csv' | 'json') {
    const job = await getJobById(companyId, jobId);
    if (format === 'json') {
      const rows = await db.dataImportRow.findMany({
        where: { companyId, jobId },
        orderBy: { rowNumber: 'asc' },
      });
      return { job, rows };
    }

    const reportPath = await writeJobCsvReportFile(job.id);
    const csv = await fs.readFile(reportPath, 'utf8');
    return { job, csv, reportPath };
  }

  async function listProductsWithStock(
    companyId: string,
    query: { page?: string; limit?: string; search?: string },
  ) {
    const pagination = getPaginationParams(query.page, query.limit ?? '25');
    const search = query.search?.trim();
    const where: Prisma.ProductWhereInput = {
      companyId,
      ...(search
        ? {
            OR: [
              { styleCode: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
              { supplierName: { contains: search, mode: 'insensitive' } },
              { variants: { some: { skuCode: { contains: search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      db.product.findMany({
        where,
        orderBy: { styleCode: 'asc' },
        skip: pagination.skip,
        take: pagination.limit,
        include: {
          variants: {
            orderBy: [{ colour: 'asc' }, { size: 'asc' }],
            include: {
              stockBalances: {
                select: {
                  siteId: true,
                  onHandQty: true,
                  inTransitQty: true,
                  customerHoldQty: true,
                  tailorHoldQty: true,
                  site: { select: { code: true, name: true } },
                },
              },
            },
          },
        },
      }),
      db.product.count({ where }),
    ]);

    return buildPaginatedResult(items, total, pagination);
  }

  async function listStockMovements(
    companyId: string,
    query: { page?: string; limit?: string; productId?: string; siteId?: string },
  ) {
    const pagination = getPaginationParams(query.page, query.limit ?? '50');
    const where: Prisma.StockMovementWhereInput = {
      companyId,
      ...(query.siteId ? { siteId: query.siteId } : {}),
      ...(query.productId ? { variant: { productId: query.productId } } : {}),
    };

    const [items, total] = await Promise.all([
      db.stockMovement.findMany({
        where,
        orderBy: { occurredAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
        include: {
          site: { select: { id: true, code: true, name: true } },
          variant: {
            select: {
              id: true,
              skuCode: true,
              colour: true,
              size: true,
              product: { select: { id: true, styleCode: true, name: true } },
            },
          },
          actor: { select: { id: true, fullName: true, employeeCode: true } },
        },
      }),
      db.stockMovement.count({ where }),
    ]);

    return buildPaginatedResult(items, total, pagination);
  }

  return {
    createQueuedJob,
    processImportJob,
    listJobs,
    getJobById,
    listJobRows,
    getJobReportContent,
    listProductsWithStock,
    listStockMovements,
  };
}

export const dataLoadService = createDataLoadService();
