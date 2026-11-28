export type OperationalSheetName =
  | 'استمارة تطوع'
  | 'قبول'
  | 'رفض'
  | 'تأجيل'
  | 'سجل ادارة التطوع';

export type UserRole =
  | 'مالك النظام'
  | 'مسؤول التطوع'
  | 'منسق التطوع'
  | 'مسؤول إدارة';

export interface UserPermissions {
  form: boolean;
  accepted: boolean;
  rejected: boolean;
  postponed: boolean;
  archive: boolean;
  editDecision: boolean;
  batchTransfer: boolean;
  exportToDept: boolean;
}

export interface AuthUser {
  rowIndex?: number;
  name: string;
  username: string;
  role: UserRole | string;
  department: string;
  permissions: UserPermissions;
  status: string;
}

export interface ManagedUser extends AuthUser {
  password?: string;
  passwordMasked?: boolean;
  isSelf?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

export interface ConnectionInfo {
  mode: 'gas' | 'sheets_api' | 'local';
  label: string;
  twoWaySync: boolean;
}

export interface VolunteerRow {
  rowIndex: number;
  data: Record<string, string | boolean | number>;
}

export interface SheetResponse {
  ok: boolean;
  sheetName: OperationalSheetName;
  headers: string[];
  rows: VolunteerRow[];
  totalBeforeFilter: number;
  syncedAt: string;
}

export interface DepartmentModule {
  id: string;
  title: string;
  description: string;
  sheetName: string;
  phase: number;
  enabled: boolean;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  details?: string;
}
