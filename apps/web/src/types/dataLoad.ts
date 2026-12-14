import { PaginatedResponse } from './organisation';

export type DataImportStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
export type ImportRowOutcome = 'LOADED' | 'CORRECTED' | 'SKIPPED';

export interface RowCorrection {
  field: string;
  from: string;
  to: string;
  note: string;
}

export interface DataImportJob {
  id: string;
  companyId: string;
  fileName: string;
  fileHash: string;
  sheetName: string;
  queueJobId?: string | null;
  status: DataImportStatus;
  totalRows: number;
  loadedCount: number;
  correctedCount: number;
  skippedCount: number;
  alreadyImportedRows: number;
  errorMessage?: string | null;
  triggeredById: string;
  triggeredBy?: {
    id: string;
    fullName: string;
    employeeCode: string;
    email: string;
  };
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DataImportRow {
  id: string;
  jobId: string;
  rowNumber: number;
  rawStyleCode?: string | null;
  rawDescription?: string | null;
  rawColour?: string | null;
  rawSize?: string | null;
  rawSeason?: string | null;
  rawMrp?: string | null;
  rawSupplier?: string | null;
  rawReceiptDate?: string | null;
  rawQuantities: Record<string, number | string | null>;
  normalizedStyleCode?: string | null;
  normalizedSkuCode?: string | null;
  normalizedDescription?: string | null;
  normalizedColour?: string | null;
  normalizedSize?: string | null;
  normalizedSeason?: string | null;
  normalizedMrp?: string | null;
  normalizedSupplier?: string | null;
  normalizedReceiptDate?: string | null;
  outcome: ImportRowOutcome;
  corrections: RowCorrection[];
  reason?: string | null;
  stockApplied: boolean;
  movementsCreated: number;
}

export type PaginatedDataImportJobs = PaginatedResponse<DataImportJob>;
export type PaginatedDataImportRows = PaginatedResponse<DataImportRow>;
