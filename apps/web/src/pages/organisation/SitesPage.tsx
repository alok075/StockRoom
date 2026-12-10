import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Power, Search, Store } from 'lucide-react';
import { ApiError } from '../../api/client';
import { siteApi } from '../../api/organisation.api';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/Pagination';
import { SiteTypeBadge, StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PaginationMeta, RecordStatus, Site, SiteType } from '../../types/organisation';

interface SiteFormState {
  code: string;
  name: string;
  type: SiteType;
  address: string;
  phone: string;
  email: string;
}

const emptyForm: SiteFormState = {
  code: '',
  name: '',
  type: 'STORE',
  address: '',
  phone: '',
  email: '',
};

export function SitesPage() {
  const { hasPermission } = useAuth();
  const { showError, showSuccess } = useToast();

  const [sites, setSites] = useState<Site[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<SiteType | ''>('');
  const [statusFilter, setStatusFilter] = useState<RecordStatus | ''>('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);
  const [form, setForm] = useState<SiteFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<Site | null>(null);

  const canManageSites = hasPermission('sites:manage');

  const fetchSites = useCallback(async () => {
    setLoading(true);
    try {
      const res = await siteApi.list({
        page,
        limit: 20,
        search: search.trim() || undefined,
        type: typeFilter || undefined,
        status: statusFilter,
      });
      setSites(res.data);
      setMeta(res.meta);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to load sites');
    } finally {
      setLoading(false);
    }
  }, [page, search, typeFilter, statusFilter, showError]);

  useEffect(() => {
    void fetchSites();
  }, [fetchSites]);

  const openCreateModal = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (site: Site) => {
    setEditing(site);
    setForm({
      code: site.code,
      name: site.name,
      type: site.type,
      address: site.address ?? '',
      phone: site.phone ?? '',
      email: site.email ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.code.trim() || form.name.trim().length < 2) {
      setFormError('Site code and name are required');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        type: form.type,
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
      };

      if (editing) {
        await siteApi.update(editing.id, payload);
        showSuccess('Site updated successfully');
      } else {
        await siteApi.create(payload);
        showSuccess('Site created successfully');
      }
      setModalOpen(false);
      await fetchSites();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to save site';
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
      await siteApi.update(confirmTarget.id, { status: nextStatus });
      showSuccess(`Site "${confirmTarget.name}" marked ${nextStatus}`);
      setConfirmTarget(null);
      await fetchSites();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to update site status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sites</h1>
          <p className="text-sm text-slate-600">
            Stores, outlets, and godowns associated with your company.
          </p>
        </div>
        {canManageSites && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Add Site</span>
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
            placeholder="Search sites by code, name, or address..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => {
            setPage(1);
            setTypeFilter(e.target.value as SiteType | '');
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Site Types</option>
          <option value="STORE">Store</option>
          <option value="OUTLET">Outlet</option>
          <option value="GODOWN">Godown</option>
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
        <LoadingSpinner label="Loading sites..." />
      ) : sites.length === 0 ? (
        <EmptyState
          title="No sites found"
          description="No stores, outlets, or godowns match your current filters."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-5 py-3">Site Name</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Address & Contact</th>
                  <th className="px-5 py-3">Locations / Staff</th>
                  <th className="px-5 py-3">Status</th>
                  {canManageSites && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sites.map((site) => (
                  <tr key={site.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-700">
                      {site.code}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <Store className="h-4 w-4 text-slate-400" />
                        <div>
                          <div className="font-medium text-slate-900">{site.name}</div>
                          <div className="text-xs text-slate-500">{site.company?.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <SiteTypeBadge type={site.type} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      <div>{site.address || '—'}</div>
                      <div className="text-xs text-slate-500">
                        {[site.phone, site.email].filter(Boolean).join(' · ')}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {site._count?.locations ?? 0} locations · {site._count?.employeeSites ?? 0} staff
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={site.status} />
                    </td>
                    {canManageSites && (
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(site)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Edit site"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmTarget(site)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title={site.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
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
        title={editing ? 'Edit Site' : 'Add Site'}
        subtitle="Site codes must be unique within the same company."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Site Code *</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none"
                placeholder="S6"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Site Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="Store 6"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Site Type *</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as SiteType })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="STORE">Store</option>
                <option value="OUTLET">Outlet</option>
                <option value="GODOWN">Godown</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              placeholder="Indore, Madhya Pradesh"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="0731-4001008"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="store@kashviapparel.in"
              />
            </div>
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
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Site'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        title={confirmTarget?.status === 'ACTIVE' ? 'Deactivate Site?' : 'Activate Site?'}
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
