import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Power, Search, Users } from 'lucide-react';
import { ApiError } from '../../api/client';
import { employeeApi, roleApi, siteApi } from '../../api/organisation.api';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/Pagination';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Employee,
  PaginationMeta,
  RecordStatus,
  Role,
  Site,
} from '../../types/organisation';

interface EmployeeFormState {
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  roleId: string;
  siteIds: string[];
  primarySiteId: string;
}

export function EmployeesPage() {
  const { user, hasPermission } = useAuth();
  const { showError, showSuccess } = useToast();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<RecordStatus | ''>('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeFormState>({
    employeeCode: '',
    fullName: '',
    email: '',
    phone: '',
    password: '',
    roleId: '',
    siteIds: [],
    primarySiteId: '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<Employee | null>(null);

  const canManageEmployees = hasPermission('employees:manage');

  useEffect(() => {
    Promise.all([siteApi.list({ limit: 100 }), roleApi.list({ limit: 100 })])
      .then(([sitesRes, rolesRes]) => {
        setSites(sitesRes.data);
        setRoles(
          rolesRes.data.filter(
            (r) => user?.role.code === 'SUPER_ADMIN' || r.code !== 'SUPER_ADMIN'
          )
        );
      })
      .catch(() => {});
  }, [user?.role.code]);

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await employeeApi.list({
        page,
        limit: 20,
        search: search.trim() || undefined,
        siteId: siteFilter || undefined,
        roleId: roleFilter || undefined,
        status: statusFilter,
      });
      setEmployees(res.data);
      setMeta(res.meta);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  }, [page, search, siteFilter, roleFilter, statusFilter, showError]);

  useEffect(() => {
    void fetchEmployees();
  }, [fetchEmployees]);

  const openCreateModal = () => {
    setEditing(null);
    const defaultRole = roles[0]?.id ?? '';
    const defaultSite = sites[0]?.id ? [sites[0].id] : [];
    setForm({
      employeeCode: '',
      fullName: '',
      email: '',
      phone: '',
      password: '',
      roleId: defaultRole,
      siteIds: defaultSite,
      primarySiteId: defaultSite[0] ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditing(emp);
    const assignedIds = emp.employeeSites.map((es) => es.site.id);
    const primary = emp.employeeSites.find((es) => es.isPrimary)?.site.id ?? assignedIds[0] ?? '';
    setForm({
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone,
      password: '',
      roleId: emp.roleId,
      siteIds: assignedIds,
      primarySiteId: primary,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const toggleSiteSelection = (siteId: string) => {
    setForm((prev) => {
      const exists = prev.siteIds.includes(siteId);
      const nextSiteIds = exists
        ? prev.siteIds.filter((id) => id !== siteId)
        : [...prev.siteIds, siteId];
      const nextPrimary = nextSiteIds.includes(prev.primarySiteId)
        ? prev.primarySiteId
        : nextSiteIds[0] ?? '';
      return { ...prev, siteIds: nextSiteIds, primarySiteId: nextPrimary };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (form.siteIds.length === 0) {
      setFormError('Assign at least one site to the employee');
      return;
    }
    if (!editing && form.password.length < 8) {
      setFormError('Initial password must be at least 8 characters');
      return;
    }
    if (editing && form.password && form.password.length < 8) {
      setFormError('New password must be at least 8 characters');
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await employeeApi.update(editing.id, {
          employeeCode: form.employeeCode.trim().toUpperCase(),
          fullName: form.fullName.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          ...(form.password ? { password: form.password } : {}),
          roleId: form.roleId,
          siteIds: form.siteIds,
          primarySiteId: form.primarySiteId || form.siteIds[0],
        });
        showSuccess('Employee updated successfully');
      } else {
        await employeeApi.create({
          employeeCode: form.employeeCode.trim().toUpperCase(),
          fullName: form.fullName.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          password: form.password,
          roleId: form.roleId,
          siteIds: form.siteIds,
          primarySiteId: form.primarySiteId || form.siteIds[0],
        });
        showSuccess('Employee created successfully');
      }
      setModalOpen(false);
      await fetchEmployees();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to save employee';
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
      await employeeApi.update(confirmTarget.id, { status: nextStatus });
      showSuccess(`Employee "${confirmTarget.fullName}" marked ${nextStatus}`);
      setConfirmTarget(null);
      await fetchEmployees();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to update employee status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Employees</h1>
          <p className="text-sm text-slate-600">
            Manage employee accounts, roles, and site access assignments.
          </p>
        </div>
        {canManageEmployees && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Add Employee</span>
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
            placeholder="Search by employee ID, name, email, or phone..."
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
          value={roleFilter}
          onChange={(e) => {
            setPage(1);
            setRoleFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Roles</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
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
        <LoadingSpinner label="Loading employees..." />
      ) : employees.length === 0 ? (
        <EmptyState
          title="No employees found"
          description="Try clearing filters or add a new employee."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Employee ID</th>
                  <th className="px-5 py-3">Name & Contact</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Assigned Sites</th>
                  <th className="px-5 py-3">Status</th>
                  {canManageEmployees && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-700">
                      {emp.employeeCode}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-slate-400" />
                        <div>
                          <div className="font-medium text-slate-900">{emp.fullName}</div>
                          <div className="text-xs text-slate-500">
                            {emp.email} · {emp.phone}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {emp.role.name}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {emp.employeeSites.map((es) => (
                          <span
                            key={es.site.id}
                            className={`rounded px-2 py-0.5 text-xs font-medium ${
                              es.isPrimary
                                ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {es.site.code}
                            {es.isPrimary ? ' ★' : ''}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={emp.status} />
                    </td>
                    {canManageEmployees && (
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Edit employee"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmTarget(emp)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title={emp.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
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
        title={editing ? 'Edit Employee' : 'Add Employee'}
        subtitle="Assign one role and one or more authorised sites within your company."
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Employee ID *</label>
              <input
                type="text"
                value={form.employeeCode}
                onChange={(e) => setForm({ ...form, employeeCode: e.target.value.toUpperCase() })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none"
                placeholder="KAR-010"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Full Name *</label>
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="Pooja Solanki"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Email *</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="pooja@kashviapparel.in"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Phone Number *</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="9826012345"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                {editing ? 'New Password (leave blank to keep)' : 'Password *'}
              </label>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="Min 8 characters"
                required={!editing}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Role *</label>
              <select
                value={form.roleId}
                onChange={(e) => setForm({ ...form, roleId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                required
              >
                <option value="">Select role...</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Assigned Sites * (select one or more)
            </label>
            <div className="mt-2 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
              {sites.map((site) => {
                const checked = form.siteIds.includes(site.id);
                return (
                  <label
                    key={site.id}
                    className={`flex cursor-pointer items-center justify-between rounded-md border px-3 py-2 text-xs ${
                      checked
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSiteSelection(site.id)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="font-mono font-semibold">{site.code}</span>
                      <span>{site.name}</span>
                    </span>
                    {checked && (
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.preventDefault();
                          setForm((p) => ({ ...p, primarySiteId: site.id }));
                        }}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          form.primarySiteId === site.id
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white text-slate-600 ring-1 ring-slate-300'
                        }`}
                      >
                        {form.primarySiteId === site.id ? 'Primary' : 'Set Primary'}
                      </button>
                    )}
                  </label>
                );
              })}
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
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Employee'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        title={confirmTarget?.status === 'ACTIVE' ? 'Deactivate Employee?' : 'Activate Employee?'}
        message={`Are you sure you want to ${
          confirmTarget?.status === 'ACTIVE' ? 'deactivate' : 'activate'
        } "${confirmTarget?.fullName}" (${confirmTarget?.employeeCode})?`}
        confirmLabel={confirmTarget?.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        confirmTone={confirmTarget?.status === 'ACTIVE' ? 'danger' : 'primary'}
        isSubmitting={submitting}
        onConfirm={handleToggleStatus}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
