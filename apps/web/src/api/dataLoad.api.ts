import {
  DataImportJob,
  ImportRowOutcome,
  PaginatedDataImportJobs,
  PaginatedDataImportRows,
} from '../types/dataLoad';
import { apiRequest, buildQueryString, getStoredToken } from './client';

export const dataLoadApi = {
  triggerKashviLoad: (synchronous = false) =>
    apiRequest<{
      success: true;
      data: {
        job: DataImportJob;
        executionMode: 'bullmq' | 'in-process-fallback' | 'direct-sync';
      };
    }>('/api/v1/data-loads/kashvi', {
      method: 'POST',
      body: JSON.stringify({ synchronous }),
    }),

  listJobs: (params: { page?: number; limit?: number } = {}) =>
    apiRequest<PaginatedDataImportJobs>(
      `/api/v1/data-loads${buildQueryString({ ...params })}`,
    ),

  getJobById: (id: string) =>
    apiRequest<{ success: true; data: DataImportJob }>(`/api/v1/data-loads/${id}`),

  listJobRows: (
    id: string,
    params: { page?: number; limit?: number; outcome?: ImportRowOutcome | ''; search?: string } = {},
  ) =>
    apiRequest<PaginatedDataImportRows>(
      `/api/v1/data-loads/${id}/rows${buildQueryString({ ...params })}`,
    ),

  downloadCsvReport: async (id: string): Promise<void> => {
    const token = getStoredToken();
    const res = await fetch(`/api/v1/data-loads/${id}/report?format=csv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error(`Failed to download report (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kashvi-data-load-report-${id}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
