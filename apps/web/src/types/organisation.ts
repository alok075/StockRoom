export type RecordStatus = 'ACTIVE' | 'INACTIVE';
export type SiteType = 'STORE' | 'OUTLET' | 'GODOWN';
export type LocationType =
  | 'MAIN_STORAGE'
  | 'DISPLAY_AREA'
  | 'BACKROOM'
  | 'DAMAGED_STOCK'
  | 'TAILORING_AREA'
  | 'OTHER';

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  meta: PaginationMeta;
}

export interface Company {
  id: string;
  code: string;
  name: string;
  gstin?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  phone?: string | null;
  email?: string | null;
  status: RecordStatus;
  createdAt: string;
  updatedAt: string;
  _count?: {
    sites: number;
    employees: number;
    locations?: number;
  };
}

export interface Site {
  id: string;
  companyId: string;
  code: string;
  name: string;
  type: SiteType;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  status: RecordStatus;
  createdAt: string;
  updatedAt: string;
  company?: {
    id: string;
    code: string;
    name: string;
  };
  locations?: Location[];
  _count?: {
    locations: number;
    employeeSites: number;
  };
}

export interface Location {
  id: string;
  companyId: string;
  siteId: string;
  code: string;
  name: string;
  type: LocationType;
  description?: string | null;
  status: RecordStatus;
  createdAt: string;
  updatedAt: string;
  site?: {
    id: string;
    code: string;
    name: string;
    type: SiteType;
  };
}

export interface Permission {
  id: string;
  code: string;
  module: string;
  description?: string | null;
}

export interface Role {
  id: string;
  companyId?: string | null;
  code: string;
  name: string;
  description?: string | null;
  isSystem: boolean;
  status: RecordStatus;
  rolePermissions: Array<{
    id: string;
    permission: Permission;
  }>;
  _count?: {
    employees: number;
  };
}

export interface Employee {
  id: string;
  companyId: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  roleId: string;
  status: RecordStatus;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
  company?: {
    id: string;
    code: string;
    name: string;
  };
  role: {
    id: string;
    code: string;
    name: string;
  };
  employeeSites: Array<{
    isPrimary: boolean;
    site: {
      id: string;
      code: string;
      name: string;
      type: SiteType;
      status: RecordStatus;
    };
  }>;
}

export interface AuthUser {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  company: {
    id: string;
    code: string;
    name: string;
    status: RecordStatus;
  };
  role: {
    id: string;
    code: string;
    name: string;
  };
  permissions: string[];
  sites: Array<{
    id: string;
    code: string;
    name: string;
    type: SiteType;
    status: RecordStatus;
    isPrimary: boolean;
  }>;
}
