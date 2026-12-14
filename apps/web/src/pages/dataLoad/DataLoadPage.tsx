import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Play,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { dataLoadApi } from '../../api/dataLoad.api';
import { ApiError } from '../../api/client';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Pagination } from '../../components/ui/Pagination';
import { DataImportJob, DataImportRow, ImportRowOutcome } from '../../types/dataLoad';
import { PaginationMeta } from '../../types/organisation';

const OUTCOME_BADGE: Record<ImportRowOutcome, { label: string; className: string }> = {
  LOADED: {
    label: 'Loaded',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  },
  CORRECTED: {
    label: 'Corrected',
    className: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  },
  SKIPPED: {
    label: 'Skipped',
    className: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  },
};

export function DataLoadPage() {
  const [jobs, setJobs] = useState<DataImportJob[]>([]);
  const [selectedJob, setSelectedJob] = useState<DataImportJob | null>(null);
  const [rows, setRows] = useState<DataImportRow[]>([]);
  const [rowMeta, setRowMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 50,
    totalPages: 1,
  });

  const [outcomeFilter, setOutcomeFilter] = useState<ImportRowOutcome | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadingRows, setLoadingRows] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchJobs = useCallback(async (preferredJobId?: string) => {
    setLoadingJobs(true);
    try {
      const res = await dataLoadApi.listJobs({ page: 1, limit: 15 });
      setJobs(res.data);
      if (preferredJobId) {
        const match = res.data.find((j) => j.id === preferredJobId) ?? res.data[0] ?? null;
        setSelectedJob(match);
      } else {
        setSelectedJob((prev) => {
          if (prev) {
            return res.data.find((j) => j.id === prev.id) ?? res.data[0] ?? null;
          }
          return res.data[0] ?? null;
        });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load data import jobs');
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    void fetchJobs();
  }, [fetchJobs]);

  // Poll while the selected job is still QUEUED or PROCESSING
  useEffect(() => {
    if (!selectedJob || (selectedJob.status !== 'QUEUED' && selectedJob.status !== 'PROCESSING')) {
      return;
    }
    const interval = setInterval(async () => {
      try {
        const res = await dataLoadApi.getJobById(selectedJob.id);
        setSelectedJob(res.data);
        setJobs((prev) => prev.map((j) => (j.id === res.data.id ? res.data : j)));
      } catch {
        // Ignore transient poll errors
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [selectedJob]);

  const fetchRows = useCallback(async () => {
    if (!selectedJob || selectedJob.status !== 'COMPLETED') {
      setRows([]);
      setRowMeta({ total: 0, page: 1, limit: 50, totalPages: 1 });
      return;
    }

    setLoadingRows(true);
    try {
      const res = await dataLoadApi.listJobRows(selectedJob.id, {
        page,
        limit: 50,
        outcome: outcomeFilter,
        search: debouncedSearch,
      });
      setRows(res.data);
      setRowMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load row report');
    } finally {
      setLoadingRows(false);
    }
  }, [selectedJob, page, outcomeFilter, debouncedSearch]);

  useEffect(() => {
    void fetchRows();
  }, [fetchRows]);

  const handleRunImport = async () => {
    setError(null);
    setNotice(null);
    setTriggering(true);
    try {
      const res = await dataLoadApi.triggerKashviLoad(false);
      const job = res.data.job;
      setNotice(
        `Import job ${job.id.slice(0, 8)} queued (${res.data.executionMode}). Reading ${job.totalRows.toLocaleString()} rows...`,
      );
      await fetchJobs(job.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to trigger stock data load');
    } finally {
      setTriggering(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (!selectedJob) return;
    setDownloading(true);
    setError(null);
    try {
      await dataLoadApi.downloadCsvReport(selectedJob.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download CSV report');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">
            <Database className="h-4 w-4" />
            <span>Week 2 · BullMQ Data Load & Ledger Sync</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Client Stock Data Import Report
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Loads <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">KASHVI_STOCK_DUMP_18NOV.xlsx</code>{' '}
            via BullMQ background job into the Item Master and immutable Stock Ledger. Running twice produces the exact same counts and stock balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedJob?.status === 'COMPLETED' && (
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={downloading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>{downloading ? 'Downloading...' : 'Download Full CSV Report'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRunImport}
            disabled={triggering}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {triggering ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>{triggering ? 'Queueing Job...' : 'Run Kashvi Data Load'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
          {notice}
        </div>
      )}

      {/* KPI Summary Cards */}
      {selectedJob && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>TOTAL EXCEL ROWS</span>
              <FileSpreadsheet className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {selectedJob.totalRows.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Sheet: {selectedJob.sheetName} · Status: <strong>{selectedJob.status}</strong>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
              <span>LOADED CLEANLY</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-emerald-700">
              {selectedJob.loadedCount.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-slate-500">Valid without changes</div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-amber-700">
              <span>CORRECTED & LOADED</span>
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-amber-700">
              {selectedJob.correctedCount.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-slate-500">Standardized formatting / aliases</div>
          </div>

          <div className="rounded-xl border border-rose-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-rose-700">
              <span>SKIPPED WITH REASON</span>
              <XCircle className="h-4 w-4 text-rose-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-rose-700">
              {selectedJob.skippedCount.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Re-import idempotent skips: {selectedJob.alreadyImportedRows.toLocaleString()}
            </div>
          </div>
        </div>
      )}

      {/* Job Run History */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Import Job Runs</h2>
          <button
            type="button"
            onClick={() => void fetchJobs()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {loadingJobs ? (
          <div className="p-8">
            <LoadingSpinner />
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState
            title="No data import runs yet"
            description="Click 'Run Kashvi Data Load' above to process all 4,806 client stock rows via BullMQ."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Run Time</th>
                  <th className="px-4 py-3">File / Queue Job</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Loaded</th>
                  <th className="px-4 py-3">Corrected</th>
                  <th className="px-4 py-3">Skipped</th>
                  <th className="px-4 py-3">Idempotent Re-reads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {jobs.map((job) => {
                  const isSelected = selectedJob?.id === job.id;
                  return (
                    <tr
                      key={job.id}
                      onClick={() => {
                        setSelectedJob(job);
                        setPage(1);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-indigo-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                        {new Date(job.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <div className="font-medium text-slate-800">{job.fileName}</div>
                        <div className="text-[11px] text-slate-400">
                          {job.queueJobId ? `BullMQ #${job.queueJobId}` : 'In-process / direct'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                          {job.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{job.totalRows}</td>
                      <td className="px-4 py-3 font-semibold text-emerald-700">{job.loadedCount}</td>
                      <td className="px-4 py-3 font-semibold text-amber-700">{job.correctedCount}</td>
                      <td className="px-4 py-3 font-semibold text-rose-700">{job.skippedCount}</td>
                      <td className="px-4 py-3 text-slate-600">{job.alreadyImportedRows}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Row-by-Row Report Table */}
      {selectedJob && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Row-by-Row Report ({selectedJob.totalRows.toLocaleString()} rows)
              </h2>
              <p className="text-xs text-slate-500">
                Every data row shows its raw values, normalized SKU details, and exact corrections or skip reason.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search style, SKU, reason..."
                  className="rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <select
                value={outcomeFilter}
                onChange={(e) => {
                  setOutcomeFilter(e.target.value as ImportRowOutcome | '');
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">All Outcomes</option>
                <option value="LOADED">Loaded</option>
                <option value="CORRECTED">Corrected</option>
                <option value="SKIPPED">Skipped</option>
              </select>
            </div>
          </div>

          {loadingRows ? (
            <div className="p-8">
              <LoadingSpinner />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              title="No matching rows"
              description={
                selectedJob.status !== 'COMPLETED'
                  ? `Job is currently ${selectedJob.status}. Rows appear as soon as processing finishes.`
                  : 'Try adjusting your outcome filter or search query.'
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Row #</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Raw Excel Input</th>
                      <th className="px-4 py-3">Normalized SKU & Price</th>
                      <th className="px-4 py-3">Site Stock (S1..S5 / OUT / GDN)</th>
                      <th className="px-4 py-3">Corrections / Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {rows.map((row) => {
                      const badge = OUTCOME_BADGE[row.outcome];
                      const q = row.rawQuantities ?? {};
                      return (
                        <tr key={row.id} className="align-top hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-slate-700">
                            #{row.rowNumber}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            <div className="font-semibold text-slate-900">
                              {row.rawStyleCode ?? '—'} · {row.rawDescription ?? '—'}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              CLR: {row.rawColour ?? '∅'} | SZ: {row.rawSize ?? '∅'} | MRP:{' '}
                              {row.rawMrp ?? '∅'} | Season: {row.rawSeason ?? '∅'}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            <div className="font-mono font-medium text-indigo-700">
                              {row.normalizedSkuCode ?? '—'}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {row.normalizedColour ?? '—'} / {row.normalizedSize ?? '—'} · ₹
                              {row.normalizedMrp ?? '—'}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-600">
                            {`${q.S1 ?? 0}/${q.S2 ?? 0}/${q.S3 ?? 0}/${q.S4 ?? 0}/${q.S5 ?? 0} | ${q.OUT ?? 0} | ${q.GDN ?? 0}`}
                          </td>
                          <td className="px-4 py-3">
                            {row.reason && (
                              <div className="font-medium text-rose-700">{row.reason}</div>
                            )}
                            {Array.isArray(row.corrections) && row.corrections.length > 0 ? (
                              <ul className="space-y-0.5 text-[11px] text-amber-800">
                                {row.corrections.map((c, idx) => (
                                  <li key={idx}>
                                    <strong>{c.field}:</strong> "{c.from || '∅'}" → "{c.to}"
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              !row.reason && (
                                <span className="text-[11px] text-slate-400">Clean row (no edits)</span>
                              )
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination meta={rowMeta} onPageChange={(nextPage) => setPage(nextPage)} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
