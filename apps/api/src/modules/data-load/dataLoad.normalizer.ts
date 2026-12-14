import type {
  NormalizedStockRow,
  RawStockExcelRow,
  RowCorrection,
  SiteQuantities,
  SiteQuantityColumn,
} from './dataLoad.types.js';
import { SITE_QUANTITY_COLUMNS } from './dataLoad.types.js';

const COLOUR_ALIAS_MAP: Record<string, string> = {
  PCH: 'Peach',
  PEACH: 'Peach',
  GRY: 'Grey',
  GRAY: 'Grey',
  GREY: 'Grey',
  PNK: 'Pink',
  PINK: 'Pink',
  'BABY PINK': 'Baby Pink',
  TL: 'Teal',
  TEEL: 'Teal',
  TEAL: 'Teal',
  MUS: 'Mustard',
  MUSTERED: 'Mustard',
  MUSTARD: 'Mustard',
  GRN: 'Green',
  GREEN: 'Green',
  'BOTTLE GREEN': 'Bottle Green',
  BLK: 'Black',
  BLACK: 'Black',
  MRN: 'Maroon',
  MEHROON: 'Maroon',
  MAROON: 'Maroon',
  WINE: 'Wine',
  OW: 'Off White',
  OFFWHITE: 'Off White',
  'OFF WHITE': 'Off White',
  CREAM: 'Cream',
  NVY: 'Navy Blue',
  NAVY: 'Navy Blue',
  'N.BLUE': 'Navy Blue',
  'NAVY BLUE': 'Navy Blue',
};

const DESC_COLOUR_KEYS = [
  'BOTTLE GREEN',
  'BABY PINK',
  'NAVY BLUE',
  'OFF WHITE',
  'OFFWHITE',
  'N.BLUE',
  'MUSTARD',
  'MUSTERED',
  'MEHROON',
  'MAROON',
  'PEACH',
  'GREEN',
  'BLACK',
  'CREAM',
  'GREY',
  'GRAY',
  'PINK',
  'TEAL',
  'TEEL',
  'WINE',
  'NAVY',
];

const SEASON_ALIAS_MAP: Record<string, string> = {
  FEST26: 'FEST26',
  'FEST-26': 'FEST26',
  'FESTIVE 26': 'FEST26',
  FEST25: 'FEST25',
  'FEST-25': 'FEST25',
  'FESTIVE 25': 'FEST25',
  AW26: 'AW26',
  'AW 26': 'AW26',
  'AUTUMN 26': 'AW26',
  SS26: 'SS26',
  SUMMER26: 'SS26',
  'SUMMER 26': 'SS26',
  OLD: 'OLD',
  '2024': '2024',
};

const SUPPLIER_ALIAS_MAP: Record<string, string> = {
  JPH: 'Jaipur Print House',
  'JAIPUR PRINTS': 'Jaipur Print House',
  'JAIPUR PRINT HOUSE': 'Jaipur Print House',
  'KOLKATA SAREE DEPO': 'Kolkata Saree Depot',
  'K.S.DEPOT': 'Kolkata Saree Depot',
  'KOLKATA SAREE DEPOT': 'Kolkata Saree Depot',
  'S.B.GARMENTS': 'Shree Balaji Garments',
  'SHRI BALAJI GARMENT': 'Shree Balaji Garments',
  'SHREE BALAJI GARMENTS': 'Shree Balaji Garments',
  'SURAT TEX HUB': 'Surat Textile Hub',
  'SURAT TEXTILES': 'Surat Textile Hub',
  'SURAT TEXTILE HUB': 'Surat Textile Hub',
  'MALWA ETHNIC': 'Malwa Ethnic Wear',
  'MALWA ETHNICS PVT': 'Malwa Ethnic Wear',
  'MALWA ETHNIC WEAR': 'Malwa Ethnic Wear',
};

const STYLE_CATEGORY_MAP: Record<string, string> = {
  DRS: 'Dress',
  KRT: 'Kurta',
  KST: 'Kurta Set',
  TOP: 'Top',
  PLZ: 'Palazzo',
  LEG: 'Legging',
};

function rawString(val: unknown): string | null {
  if (val === null || val === undefined) {
    return null;
  }
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function toTitleCase(input: string): string {
  return input
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeStyleCode(
  rawStyle: string | null,
  corrections: RowCorrection[],
): { styleCode: string | null; embeddedSize: string | null } {
  if (!rawStyle) {
    return { styleCode: null, embeddedSize: null };
  }
  const upper = rawStyle.trim().toUpperCase().replace(/\s+/g, ' ');
  let styleCode = upper;
  let embeddedSize: string | null = null;

  const withEmbedded = upper.match(/^([A-Z]{3})-(\d{4})-(.+)$/);
  if (withEmbedded) {
    styleCode = `${withEmbedded[1]}-${withEmbedded[2]}`;
    embeddedSize = withEmbedded[3]!.trim();
    corrections.push({
      field: 'STYLE_CD',
      from: rawStyle,
      to: styleCode,
      note: 'Removed embedded size suffix from style code',
    });
    return { styleCode, embeddedSize };
  }

  const withSpace = upper.match(/^([A-Z]{3})\s+(\d{4})$/);
  if (withSpace) {
    styleCode = `${withSpace[1]}-${withSpace[2]}`;
  } else {
    const noHyphen = upper.match(/^([A-Z]{3})(\d{4})$/);
    if (noHyphen) {
      styleCode = `${noHyphen[1]}-${noHyphen[2]}`;
    }
  }

  if (styleCode !== rawStyle) {
    corrections.push({
      field: 'STYLE_CD',
      from: rawStyle,
      to: styleCode,
      note: 'Standardized style code casing and hyphen format',
    });
  }

  return { styleCode, embeddedSize };
}

function normalizeDescription(rawDesc: string | null, corrections: RowCorrection[]): string | null {
  if (!rawDesc) {
    return null;
  }
  const collapsed = rawDesc.trim().replace(/\s+/g, ' ');
  const isAllUpper = collapsed === collapsed.toUpperCase() && /[A-Z]/.test(collapsed);
  const isAllLower = collapsed === collapsed.toLowerCase() && /[a-z]/.test(collapsed);
  const normalized = isAllUpper || isAllLower ? toTitleCase(collapsed) : collapsed;
  if (normalized !== rawDesc) {
    corrections.push({
      field: 'DESC',
      from: rawDesc,
      to: normalized,
      note: 'Normalized item description casing/spacing',
    });
  }
  return normalized;
}

function normalizeColour(
  rawClr: string | null,
  rawDesc: string | null,
  corrections: RowCorrection[],
): string | null {
  if (rawClr) {
    const key = rawClr.trim().replace(/\s+/g, ' ').toUpperCase();
    const mapped = COLOUR_ALIAS_MAP[key] ?? toTitleCase(rawClr.trim());
    if (mapped !== rawClr) {
      corrections.push({
        field: 'CLR',
        from: rawClr,
        to: mapped,
        note: 'Standardized colour alias or spelling',
      });
    }
    return mapped;
  }

  if (rawDesc) {
    const upperDesc = rawDesc.toUpperCase();
    for (const candidate of DESC_COLOUR_KEYS) {
      const regex = new RegExp(`(?:^|[^A-Z0-9.])${escapeRegExp(candidate)}(?:$|[^A-Z0-9.])`);
      if (regex.test(upperDesc)) {
        const mapped = COLOUR_ALIAS_MAP[candidate] ?? toTitleCase(candidate);
        corrections.push({
          field: 'CLR',
          from: '',
          to: mapped,
          note: 'Extracted missing colour from item description',
        });
        return mapped;
      }
    }
  }

  return null;
}

function normalizeSize(
  rawSize: string | null,
  embeddedSize: string | null,
  corrections: RowCorrection[],
): string | null {
  const effectiveRaw = rawSize ?? embeddedSize;
  if (!effectiveRaw) {
    return null;
  }

  const upper = effectiveRaw.trim().replace(/\s+/g, ' ').toUpperCase();
  let normalized: string;
  if (upper === 'FREE SIZE' || upper === 'F/S' || upper === 'FREE') {
    normalized = 'Free';
  } else if (upper === '2XL') {
    normalized = 'XXL';
  } else {
    normalized = upper;
  }

  if (!rawSize && embeddedSize) {
    corrections.push({
      field: 'SZ',
      from: '',
      to: normalized,
      note: 'Extracted missing size from STYLE_CD suffix',
    });
  } else if (normalized !== rawSize) {
    corrections.push({
      field: 'SZ',
      from: rawSize ?? '',
      to: normalized,
      note: 'Standardized size label',
    });
  }

  return normalized;
}

function normalizeSeason(rawSeason: string | null, corrections: RowCorrection[]): string | null {
  if (!rawSeason) {
    return null;
  }
  const key = rawSeason.trim().replace(/\s+/g, ' ').toUpperCase();
  const normalized = SEASON_ALIAS_MAP[key] ?? key;
  if (normalized !== rawSeason) {
    corrections.push({
      field: 'SEASON',
      from: rawSeason,
      to: normalized,
      note: 'Standardized season code',
    });
  }
  return normalized;
}

function normalizeSupplier(rawSupp: string | null, corrections: RowCorrection[]): string | null {
  if (!rawSupp) {
    return null;
  }
  const key = rawSupp.trim().replace(/\s+/g, ' ').toUpperCase();
  const normalized = SUPPLIER_ALIAS_MAP[key] ?? rawSupp.trim();
  if (normalized !== rawSupp) {
    corrections.push({
      field: 'SUPP',
      from: rawSupp,
      to: normalized,
      note: 'Standardized supplier name',
    });
  }
  return normalized;
}

function normalizeMrp(
  rawVal: unknown,
  rawStr: string | null,
  corrections: RowCorrection[],
): number | null {
  if (rawVal === null || rawVal === undefined || rawStr === null) {
    return null;
  }
  if (typeof rawVal === 'number') {
    if (!Number.isFinite(rawVal) || rawVal <= 0) {
      return null;
    }
    return Math.round(rawVal * 100) / 100;
  }

  const cleaned = rawStr
    .replace(/\/-$/g, '')
    .replace(/[₹,\s]/g, '')
    .trim();
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  const rounded = Math.round(parsed * 100) / 100;
  corrections.push({
    field: 'MRP',
    from: rawStr,
    to: String(rounded),
    note: 'Stripped currency/suffix characters from MRP',
  });
  return rounded;
}

function normalizeReceiptDate(
  rawVal: unknown,
  rawStr: string | null,
  corrections: RowCorrection[],
): Date | null {
  if (rawVal === null || rawVal === undefined || rawStr === null) {
    return null;
  }
  if (rawVal instanceof Date && !Number.isNaN(rawVal.getTime())) {
    return new Date(Date.UTC(rawVal.getUTCFullYear(), rawVal.getUTCMonth(), rawVal.getUTCDate()));
  }

  // dd-mm-yy (e.g. 14-06-25)
  const ddmmyy = rawStr.match(/^(\d{2})-(\d{2})-(\d{2})$/);
  if (ddmmyy) {
    const day = Number(ddmmyy[1]);
    const month = Number(ddmmyy[2]);
    const year = 2000 + Number(ddmmyy[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isNaN(dt.getTime())) {
      const iso = dt.toISOString().slice(0, 10);
      corrections.push({
        field: 'RCPT_DT',
        from: rawStr,
        to: iso,
        note: 'Converted dd-mm-yy date to ISO YYYY-MM-DD',
      });
      return dt;
    }
  }

  // dd/mm/yyyy (e.g. 25/09/2026)
  const ddmmyyyy = rawStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (ddmmyyyy) {
    const day = Number(ddmmyyyy[1]);
    const month = Number(ddmmyyyy[2]);
    const year = Number(ddmmyyyy[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isNaN(dt.getTime())) {
      return dt;
    }
  }

  // ISO yyyy-mm-dd
  const isoMatch = rawStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const dt = new Date(`${rawStr}T00:00:00.000Z`);
    if (!Number.isNaN(dt.getTime())) {
      return dt;
    }
  }

  return null;
}

function parseQuantities(row: RawStockExcelRow): {
  rawMap: Record<SiteQuantityColumn, number | string | null>;
  parsed: SiteQuantities | null;
  skipReason: string | null;
} {
  const rawMap = {} as Record<SiteQuantityColumn, number | string | null>;
  const parsed = {} as SiteQuantities;
  const negativeCols: string[] = [];
  const invalidCols: string[] = [];

  for (const col of SITE_QUANTITY_COLUMNS) {
    const val = row[col];
    if (val === null || val === undefined || String(val).trim() === '') {
      rawMap[col] = 0;
      parsed[col] = 0;
      continue;
    }

    const num = typeof val === 'number' ? val : Number(String(val).trim());
    if (!Number.isFinite(num) || !Number.isInteger(num)) {
      rawMap[col] = String(val);
      invalidCols.push(`${col} (${String(val)})`);
      continue;
    }

    rawMap[col] = num;
    parsed[col] = num;
    if (num < 0) {
      negativeCols.push(`${col} (${num})`);
    }
  }

  if (negativeCols.length > 0) {
    return {
      rawMap,
      parsed: null,
      skipReason: `Negative stock quantity in ${negativeCols.join(', ')}; stock cannot go below zero`,
    };
  }
  if (invalidCols.length > 0) {
    return {
      rawMap,
      parsed: null,
      skipReason: `Non-integer stock quantity in ${invalidCols.join(', ')}`,
    };
  }

  return { rawMap, parsed, skipReason: null };
}

export function normalizeStockRow(row: RawStockExcelRow): NormalizedStockRow {
  const rawStyleCode = rawString(row.STYLE_CD);
  const rawDescription = rawString(row.DESC);
  const rawColour = rawString(row.CLR);
  const rawSize = rawString(row.SZ);
  const rawSeason = rawString(row.SEASON);
  const rawMrp = rawString(row.MRP);
  const rawSupplier = rawString(row.SUPP);
  const rawReceiptDate = rawString(row.RCPT_DT);

  const qtyResult = parseQuantities(row);
  const rawSummary = {
    styleCode: rawStyleCode,
    description: rawDescription,
    colour: rawColour,
    size: rawSize,
    season: rawSeason,
    mrp: rawMrp,
    supplier: rawSupplier,
    receiptDate: rawReceiptDate,
    quantities: qtyResult.rawMap,
  };

  const corrections: RowCorrection[] = [];
  const { styleCode, embeddedSize } = normalizeStyleCode(rawStyleCode, corrections);
  const description = normalizeDescription(rawDescription, corrections);
  const colour = normalizeColour(rawColour, rawDescription, corrections);
  const size = normalizeSize(rawSize, embeddedSize, corrections);
  const season = normalizeSeason(rawSeason, corrections);
  const mrp = normalizeMrp(row.MRP, rawMrp, corrections);
  const supplier = normalizeSupplier(rawSupplier, corrections);
  const receiptDate = normalizeReceiptDate(row.RCPT_DT, rawReceiptDate, corrections);

  const skipReasons: string[] = [];
  if (!styleCode) {
    skipReasons.push('Missing style code');
  }
  if (!description) {
    skipReasons.push('Missing item description');
  }
  if (!colour) {
    skipReasons.push('Missing colour (not present in CLR or DESC)');
  }
  if (!size) {
    skipReasons.push('Missing size');
  }
  if (mrp === null) {
    skipReasons.push('Missing or non-positive MRP');
  }
  if (qtyResult.skipReason) {
    skipReasons.push(qtyResult.skipReason);
  }

  const category = styleCode ? (STYLE_CATEGORY_MAP[styleCode.slice(0, 3)] ?? 'Apparel') : null;
  const skuCode =
    styleCode && colour && size
      ? `${styleCode}-${colour.toUpperCase().replace(/[^A-Z0-9]+/g, '')}-${size.toUpperCase().replace(/[^A-Z0-9]+/g, '')}`
      : null;

  if (skipReasons.length > 0) {
    return {
      rowNumber: row.rowNumber,
      outcome: 'SKIPPED',
      reason: skipReasons.join('; '),
      corrections,
      raw: rawSummary,
      normalized: {
        styleCode,
        skuCode,
        description,
        category,
        colour,
        size,
        season,
        mrp,
        supplier,
        receiptDate,
        quantities: qtyResult.parsed,
      },
    };
  }

  return {
    rowNumber: row.rowNumber,
    outcome: corrections.length > 0 ? 'CORRECTED' : 'LOADED',
    reason: null,
    corrections,
    raw: rawSummary,
    normalized: {
      styleCode,
      skuCode,
      description,
      category,
      colour,
      size,
      season,
      mrp,
      supplier,
      receiptDate,
      quantities: qtyResult.parsed,
    },
  };
}
