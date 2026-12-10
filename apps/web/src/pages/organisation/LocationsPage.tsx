import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, MapPin, Plus, Power, Search } from 'lucide-react';
import { ApiError } from '../../api/client';
import { locationApi, siteApi } from '../../api/organisation.api';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/Pagination';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Location,
  LocationType,
  PaginationMeta,
  RecordStatus,
  Site,
} from '../../types/organisation';

const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  MAIN_STORAGE: 'Main Storage',
  DISPLAY_AREA: 'Display Area',
  BACKROOM: 'Backroom',
  DAMAGED_STOCK: 'Damaged Stock Area',
  TAILORING_AREA: 'Tailoring Area',
  OTHER: 'Other',
};

interface LocationFormState {
  siteId: string;
  code: string;
  name: string;
  type: LocationType;
  description: string;
}

export function LocationsPage() {
  const { hasPermission } = useAuth();
  const { showError, showSuccess } = useToast();

  const [locations, setLocations] = useState<Location[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<RecordStatus | ''>('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Location | null>(null);
  const [form, setForm] = useState<LocationFormState>({
    siteId: '',
    code: '',
    name: '',
    type: 'MAIN_STORAGE',
    description: '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<Location | null>(null);

  const canManageLocations = hasPermission('sites:manage', 'locations:manage');

  useEffect(() => {
    siteApi
      .list({ limit: 100 })
      .then((res) => setSites(res.data))
      .catch(() => {});
  }, []);

  const fetchLocations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await locationApi.list({
        page,
        limit: 20,
        search: search.trim() || undefined,
        siteId: siteFilter || undefined,
        status: statusFilter,
      });
      setLocations(res.data);
      setMeta(res.meta);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to load locations');
    } finally {
      setLoading(false);
    }
  }, [page, search, siteFilter, statusFilter, showError]);

  useEffect(() => {
    void fetchLocations();
  }, [fetchLocations]);

  const openCreateModal = () => {
    setEditing(null);
    setForm({
      siteId: siteFilter || sites[0]?.id || '',
      code: '',
      name: '',
      type: 'MAIN_STORAGE',
      description: '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (loc: Location) => {
    setEditing(loc);
    setForm({
      siteId: loc.siteId,
      code: loc.code,
      name: loc.name,
      type: loc.type,
      description: loc.description ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.siteId || !form.code.trim() || form.name.trim().length < 2) {
      setFormError('Site, location code, and location name are required');
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await locationApi.update(editing.id, {
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          type: form.type,
          description: form.description.trim() || null,
        });
        showSuccess('Location updated successfully');
      } else {
        await locationApi.create({
          siteId: form.siteId,
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          type: form.type,
          description: form.description.trim() || null,
        });
        showSuccess('Location created successfully');
      }
      setModalOpen(false);
      await fetchLocations();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to save location';
      setFormError(msg);
      showError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!confirmTarget) return;
    setSubmitting(true);
    const nextStatus: RecordStatus = confirmTarget.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await locationApi.update(confirmTarget.id, { status: nextStatus });
      showSuccess(`Location "${confirmTarget.name}" marked ${nextStatus}`);
      setConfirmTarget(null);
      await fetchLocations();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to update location status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Locations</h1>
          <p className="text-sm text-slate-600">
            Sub-areas and racks inside each store, outlet, or godown.
          </p>
        </div>
        {canManageLocations && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Add Location</span>
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search locations by code or name..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={siteFilter}
          onChange={(e) => {
            setPage(1);
            setSiteFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Sites</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} – {s.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value as RecordStatus | '');
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading locations..." />
      ) : locations.length === 0 ? (
        <EmptyState
          title="No locations found"
          description="Select another site or create a new storage location."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Site</th>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-5 py-3">Location Name</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Status</th>
                  {canManageLocations && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {locations.map((loc) => (
                  <tr key={loc.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5 text-slate-700">
                      <span className="font-mono text-xs font-semibold">{loc.site?.code}</span>{' '}
                      <span className="text-slate-500">· {loc.site?.name}</span>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-700">
                      {loc.code}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-slate-400" />
                        <div>
                          <div className="font-medium text-slate-900">{loc.name}</div>
                          {loc.description && (
                            <div className="text-xs text-slate-500">{loc.description}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {LOCATION_TYPE_LABELS[loc.type] ?? loc.type}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={loc.status} />
                    </td>
                    {canManageLocations && (
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(loc)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Edit location"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmTarget(loc)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title={loc.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                          >
                            <Power className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        title={editing ? 'Edit Location' : 'Add Location'}
        subtitle="Location codes must be unique within the selected site."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Site *</label>
            <select
              value={form.siteId}
              onChange={(e) => setForm({ ...form, siteId: e.target.value })}
              disabled={Boolean(editing)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              required
            >
              <option value="">Select a site...</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} – {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Location Code *</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none"
                placeholder="RACK-A1"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Location Type *</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as LocationType })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Object.entries(LOCATION_TYPE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Location Name *</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              placeholder="Rack A1 - Kurtas"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              placeholder="Optional notes about what is stored here..."
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Location'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        title={confirmTarget?.status === 'ACTIVE' ? 'Deactivate Location?' : 'Activate Location?'}
        message={`Are you sure you want to ${
          confirmTarget?.status === 'ACTIVE' ? 'deactivate' : 'activate'
        } "${confirmTarget?.name}" (${confirmTarget?.code})?`}
        confirmLabel={confirmTarget?.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        confirmTone={confirmTarget?.status === 'ACTIVE' ? 'danger' : 'primary'}
        isSubmitting={submitting}
        onConfirm={handleToggleStatus}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
