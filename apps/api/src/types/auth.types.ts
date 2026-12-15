export interface AuthenticatedUser {
  employeeId: string;
  companyId: string;
  email: string;
  fullName: string;
  roleId: string;
  roleCode: string;
  isSuperAdmin: boolean;
  permissions: string[];
  assignedSiteIds: string[];
}

export interface JwtPayload {
  sub: string;
  companyId: string;
  email: string;
  roleCode: string;
}
