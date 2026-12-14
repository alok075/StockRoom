import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { KASHVI_EXPECTED_HEADERS, type RawStockExcelRow } from './dataLoad.types.js';
import { BadRequestError } from '../../utils/errors.js';

export interface ParsedWorkbookResult {
  fileName: string;
  filePath: string;
  fileHash: string;
  sheetName: string;
  headers: string[];
  rows: RawStockExcelRow[];
}

export function resolveDefaultKashviWorkbookPath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'data', 'KASHVI_STOCK_DUMP_18NOV.xlsx'),
    path.resolve(process.cwd(), 'apps', 'api', 'data', 'KASHVI_STOCK_DUMP_18NOV.xlsx'),
    path.resolve(process.cwd(), '..', 'KASHVI_STOCK_DUMP_18NOV.xlsx'),
    path.resolve(process.cwd(), '..', '..', '..', 'KASHVI_STOCK_DUMP_18NOV.xlsx'),
  ];

  return candidates[0]!;
}

export async function findReadableWorkbookPath(explicitPath?: string): Promise<string> {
  if (explicitPath) {
    await fs.access(explicitPath);
    return explicitPath;
  }

  const candidates = [
    path.resolve(process.cwd(), 'data', 'KASHVI_STOCK_DUMP_18NOV.xlsx'),
    path.resolve(process.cwd(), 'apps', 'api', 'data', 'KASHVI_STOCK_DUMP_18NOV.xlsx'),
    path.resolve(process.cwd(), '..', 'KASHVI_STOCK_DUMP_18NOV.xlsx'),
    path.resolve(process.cwd(), '..', '..', 'KASHVI_STOCK_DUMP_18NOV.xlsx'),
  ];

  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Try next path candidate
    }
  }

  throw new BadRequestError(
    'Kashvi stock Excel workbook (KASHVI_STOCK_DUMP_18NOV.xlsx) was not found on disk.',
  );
}

function unwrapCellValue(value: ExcelJS.CellValue): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'object' && !(value instanceof Date)) {
    if ('result' in value) {
      return value.result ?? null;
    }
    if ('text' in value) {
      return value.text;
    }
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join('');
    }
  }
  return value;
}

export async function parseStockWorkbook(explicitPath?: string): Promise<ParsedWorkbookResult> {
  const filePath = await findReadableWorkbookPath(explicitPath);
  const buffer = await fs.readFile(filePath);
  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

  const workbook = new ExcelJS.Workbook();
  // ExcelJS expects a standard Node Buffer / ArrayBuffer cleanly across TS strict types
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

  const worksheet = workbook.getWorksheet('STOCK') ?? workbook.worksheets[0];
  if (!worksheet) {
    throw new BadRequestError('Workbook contains no worksheets');
  }

  const headerRow = worksheet.getRow(1);
  const headerIndexMap = new Map<string, number>();
  const headers: string[] = [];

  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const label = String(unwrapCellValue(cell.value) ?? '').trim();
    if (label) {
      headers.push(label);
      headerIndexMap.set(label.toUpperCase(), colNumber);
    }
  });

  const missingHeaders = KASHVI_EXPECTED_HEADERS.filter(
    (expected) => !headerIndexMap.has(expected),
  );
  if (missingHeaders.length > 0) {
    throw new BadRequestError(
      `Workbook header is missing required columns: ${missingHeaders.join(', ')}`,
    );
  }

  const rows: RawStockExcelRow[] = [];
  for (let excelRowIdx = 2; excelRowIdx <= worksheet.rowCount; excelRowIdx += 1) {
    const row = worksheet.getRow(excelRowIdx);
    const getCol = (colName: (typeof KASHVI_EXPECTED_HEADERS)[number]): unknown => {
      const colIdx = headerIndexMap.get(colName);
      if (!colIdx) return null;
      return unwrapCellValue(row.getCell(colIdx).value);
    };

    const rawValues = KASHVI_EXPECTED_HEADERS.map((col) => getCol(col));
    const isCompletelyEmpty = rawValues.every(
      (v) => v === null || v === undefined || String(v).trim() === '',
    );
    if (isCompletelyEmpty) {
      continue;
    }

    rows.push({
      rowNumber: rows.length + 1,
      STYLE_CD: getCol('STYLE_CD'),
      DESC: getCol('DESC'),
      CLR: getCol('CLR'),
      SZ: getCol('SZ'),
      SEASON: getCol('SEASON'),
      MRP: getCol('MRP'),
      S1: getCol('S1'),
      S2: getCol('S2'),
      S3: getCol('S3'),
      S4: getCol('S4'),
      S5: getCol('S5'),
      OUT: getCol('OUT'),
      GDN: getCol('GDN'),
      SUPP: getCol('SUPP'),
      RCPT_DT: getCol('RCPT_DT'),
    });
  }

  return {
    fileName: path.basename(filePath),
    filePath,
    fileHash,
    sheetName: worksheet.name,
    headers,
    rows,
  };
}
