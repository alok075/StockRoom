import {
  AuthUser,
  Company,
  Employee,
  Location,
  LocationType,
  PaginatedResponse,
  Permission,
  RecordStatus,
  Role,
  Site,
  SiteType,
} from '../types/organisation';
import { apiRequest, buildQueryString } from './client';

export interface ListFilter {
  page?: number;
  limit?: number;
  search?: string;
  status?: RecordStatus | '';
  companyId?: string;
  siteId?: string;
  roleId?: string;
  type?: string;
}

export const authApi = {
  login: (email: string, password: string) =>
    apiRequest<{ success: true; data: { accessToken: string; user: AuthUser } }>(
      '/api/v1/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }
    ),
  me: () => apiRequest<{ success: true; data: AuthUser }>('/api/v1/auth/me'),
};

export const companyApi = {
  list: (filter: ListFilter = {}) =>
    apiRequest<PaginatedResponse<Company>>(`/api/companies${buildQueryString({ ...filter })}`),
  getById: (id: string) =>
    apiRequest<{ success: true; data: Company }>(`/api/companies/${id}`),
  create: (body: Partial<Company> & { code: string; name: string }) =>
    apiRequest<{ success: true; data: Company }>('/api/companies', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (id: string, body: Partial<Company>) =>
    apiRequest<{ success: true; data: Company }>(`/api/companies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
};

export const siteApi = {
  list: (filter: ListFilter = {}) =>
    apiRequest<PaginatedResponse<Site>>(`/api/sites${buildQueryString({ ...filter })}`),
  getById: (id: string) =>
    apiRequest<{ success: true; data: Site }>(`/api/sites/${id}`),
  create: (body: {
    companyId?: string;
    code: string;
    name: string;
    type: SiteType;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    status?: RecordStatus;
  }) =>
    apiRequest<{ success: true; data: Site }>('/api/sites', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (id: string, body: Partial<Site>) =>
    apiRequest<{ success: true; data: Site }>(`/api/sites/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
};

export const locationApi = {
  list: (filter: ListFilter = {}) =>
    apiRequest<PaginatedResponse<Location>>(`/api/locations${buildQueryString({ ...filter })}`),
  create: (body: {
    siteId: string;
    code: string;
    name: string;
    type: LocationType;
    description?: string | null;
    status?: RecordStatus;
  }) =>
    apiRequest<{ success: true; data: Location }>('/api/locations', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (id: string, body: Partial<Location>) =>
    apiRequest<{ success: true; data: Location }>(`/api/locations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
};

export const employeeApi = {
  list: (filter: ListFilter = {}) =>
    apiRequest<PaginatedResponse<Employee>>(`/api/employees${buildQueryString({ ...filter })}`),
  getById: (id: string) =>
    apiRequest<{ success: true; data: Employee }>(`/api/employees/${id}`),
  create: (body: {
    companyId?: string;
    employeeCode: string;
    fullName: string;
    email: string;
    phone: string;
    password: string;
    roleId: string;
    siteIds: string[];
    primarySiteId?: string;
    status?: RecordStatus;
  }) =>
    apiRequest<{ success: true; data: Employee }>('/api/employees', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (
    id: string,
    body: {
      employeeCode?: string;
      fullName?: string;
      email?: string;
      phone?: string;
      password?: string;
      roleId?: string;
      siteIds?: string[];
      primarySiteId?: string;
      status?: RecordStatus;
    }
  ) =>
    apiRequest<{ success: true; data: Employee }>(`/api/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
};

export const roleApi = {
  listPermissions: () =>
    apiRequest<{ success: true; data: Permission[] }>('/api/roles/permissions'),
  list: (filter: ListFilter = {}) =>
    apiRequest<PaginatedResponse<Role>>(`/api/roles${buildQueryString({ ...filter })}`),
  create: (body: {
    companyId?: string | null;
    code: string;
    name: string;
    description?: string | null;
    permissionIds?: string[];
    status?: RecordStatus;
  }) =>
    apiRequest<{ success: true; data: Role }>('/api/roles', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (
    id: string,
    body: {
      name?: string;
      description?: string | null;
      permissionIds?: string[];
      status?: RecordStatus;
    }
  ) =>
    apiRequest<{ success: true; data: Role }>(`/api/roles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
};
