export const SITE_QUANTITY_COLUMNS = ['S1', 'S2', 'S3', 'S4', 'S5', 'OUT', 'GDN'] as const;
export type SiteQuantityColumn = (typeof SITE_QUANTITY_COLUMNS)[number];

export const KASHVI_EXPECTED_HEADERS = [
  'STYLE_CD',
  'DESC',
  'CLR',
  'SZ',
  'SEASON',
  'MRP',
  'S1',
  'S2',
  'S3',
  'S4',
  'S5',
  'OUT',
  'GDN',
  'SUPP',
  'RCPT_DT',
] as const;

export interface RawStockExcelRow {
  rowNumber: number;
  STYLE_CD: unknown;
  DESC: unknown;
  CLR: unknown;
  SZ: unknown;
  SEASON: unknown;
  MRP: unknown;
  S1: unknown;
  S2: unknown;
  S3: unknown;
  S4: unknown;
  S5: unknown;
  OUT: unknown;
  GDN: unknown;
  SUPP: unknown;
  RCPT_DT: unknown;
}

export interface RowCorrection {
  field: string;
  from: string;
  to: string;
  note: string;
}

export type SiteQuantities = Record<SiteQuantityColumn, number>;

export interface NormalizedStockRow {
  rowNumber: number;
  outcome: 'LOADED' | 'CORRECTED' | 'SKIPPED';
  reason: string | null;
  corrections: RowCorrection[];
  raw: {
    styleCode: string | null;
    description: string | null;
    colour: string | null;
    size: string | null;
    season: string | null;
    mrp: string | null;
    supplier: string | null;
    receiptDate: string | null;
    quantities: Record<SiteQuantityColumn, number | string | null>;
  };
  normalized: {
    styleCode: string | null;
    skuCode: string | null;
    description: string | null;
    category: string | null;
    colour: string | null;
    size: string | null;
    season: string | null;
    mrp: number | null;
    supplier: string | null;
    receiptDate: Date | null;
    quantities: SiteQuantities | null;
  };
}
