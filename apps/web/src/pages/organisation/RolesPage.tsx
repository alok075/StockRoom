import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, ShieldCheck } from 'lucide-react';
import { ApiError } from '../../api/client';
import { roleApi } from '../../api/organisation.api';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Permission, Role } from '../../types/organisation';

export function RolesPage() {
  const { user, hasPermission } = useAuth();
  const { showError, showSuccess } = useToast();

  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Role | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canAssignRoles = hasPermission('roles:assign');
  const isSuperAdmin = user?.role.code === 'SUPER_ADMIN';

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        roleApi.list({ limit: 50 }),
        roleApi.listPermissions(),
      ]);
      setRoles(rolesRes.data);
      setPermissions(permsRes.data);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to load roles');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const openCreateModal = () => {
    setEditing(null);
    setCode('');
    setName('');
    setDescription('');
    setSelectedPermissionIds([]);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (role: Role) => {
    setEditing(role);
    setCode(role.code);
    setName(role.name);
    setDescription(role.description ?? '');
    setSelectedPermissionIds(role.rolePermissions.map((rp) => rp.permission.id));
    setFormError(null);
    setModalOpen(true);
  };

  const togglePermission = (id: string) => {
    setSelectedPermissionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if ((!editing && code.trim().length < 2) || name.trim().length < 2) {
      setFormError('Role code and name must be at least 2 characters');
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await roleApi.update(editing.id, {
          name: name.trim(),
          description: description.trim() || null,
          permissionIds: selectedPermissionIds,
        });
        showSuccess('Role updated successfully');
      } else {
        await roleApi.create({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          description: description.trim() || null,
          permissionIds: selectedPermissionIds,
        });
        showSuccess('Role created successfully');
      }
      setModalOpen(false);
      await fetchData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to save role';
      setFormError(msg);
      showError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const groupedPermissions = permissions.reduce<Record<string, Permission[]>>((acc, perm) => {
    if (!acc[perm.module]) acc[perm.module] = [];
    acc[perm.module].push(perm);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Roles & Permissions</h1>
          <p className="text-sm text-slate-600">
            Configure role-based access control across organisation and stock transfer operations.
          </p>
        </div>
        {canAssignRoles && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Create Custom Role</span>
          </button>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading roles and permissions..." />
      ) : roles.length === 0 ? (
        <EmptyState
          title="No roles found"
          description="Create a role to start assigning permissions."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {roles.map((role) => {
            const canEditThisRole = canAssignRoles && (!role.isSystem || isSuperAdmin);
            return (
              <div
                key={role.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                        <ShieldCheck className="h-5 w-5" />
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-slate-900">{role.name}</h3>
                          {role.isSystem && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                              System
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-xs text-slate-500">{role.code}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={role.status} />
                      {canEditThisRole && (
                        <button
                          type="button"
                          onClick={() => openEditModal(role)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Edit role permissions"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {role.description && (
                    <p className="mt-2.5 text-sm text-slate-600">{role.description}</p>
                  )}

                  <div className="mt-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Granted Permissions ({role.rolePermissions.length})
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {role.rolePermissions.map((rp) => (
                        <span
                          key={rp.id}
                          className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700"
                          title={rp.permission.description ?? rp.permission.code}
                        >
                          {rp.permission.code}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  {role._count?.employees ?? 0} assigned employee(s)
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        title={editing ? `Edit Role: ${editing.name}` : 'Create Custom Role'}
        subtitle="Select the exact permissions granted to employees holding this role."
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
              <label className="block text-xs font-medium text-slate-700">Role Code *</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                disabled={Boolean(editing)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase disabled:bg-slate-100"
                placeholder="MERCHANDISER"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Role Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Merchandiser"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Role responsibilities..."
            />
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-medium text-slate-700">Permissions</label>
            {Object.entries(groupedPermissions).map(([moduleName, perms]) => (
              <div key={moduleName} className="rounded-lg border border-slate-200 p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {moduleName}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {perms.map((perm) => {
                    const checked = selectedPermissionIds.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className="flex cursor-pointer items-start gap-2 rounded-md p-1.5 text-xs hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePermission(perm.id)}
                          className="mt-0.5 rounded border-slate-300 text-indigo-600"
                        />
                        <div>
                          <div className="font-mono font-medium text-slate-800">{perm.code}</div>
                          {perm.description && (
                            <div className="text-slate-500">{perm.description}</div>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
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
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Role'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
