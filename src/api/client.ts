import type {
  AuthUser,
  ConnectionInfo,
  DepartmentModule,
  ManagedUser,
  OperationalSheetName,
  SheetResponse,
  VolunteerRow
} from '../types';

const SESSION_TOKEN_KEY = 'elislah_tab_session_token';

export function getSessionToken(): string {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setSessionToken(token: string) {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getSessionToken();
  const res = await fetch(url, {
    ...options,
    credentials: 'omit',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/auth/login') {
    setSessionToken('');
  }
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || data.message || `خطأ في الاتصال (${res.status})`);
  }
  return data as T;
}

export const api = {
  async login(username: string, password: string) {
    const res = await apiFetch<{ ok: true; token: string; user: AuthUser; connection: ConnectionInfo }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ username, password })
      }
    );
    setSessionToken(res.token);
    return res;
  },

  async logout() {
    try {
      await apiFetch<{ ok: true }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setSessionToken('');
    }
  },

  me() {
    return apiFetch<{ ok: true; user: AuthUser; connection: ConnectionInfo }>('/api/auth/me');
  },

  changeOwnerPassword(newPassword: string) {
    return apiFetch<{ ok: true; message: string }>('/api/auth/change-owner-password', {
      method: 'POST',
      body: JSON.stringify({ newPassword })
    });
  },

  getSheet(sheetName: OperationalSheetName) {
    return apiFetch<SheetResponse>(`/api/volunteers/sheets/${encodeURIComponent(sheetName)}`);
  },

  updateRow(sheetName: OperationalSheetName, rowIndex: number, updates: Record<string, unknown>) {
    return apiFetch<{ ok: true; rowIndex: number }>(
      `/api/volunteers/sheets/${encodeURIComponent(sheetName)}/rows/${rowIndex}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ updates })
      }
    );
  },

  singleTransfer(sheetName: OperationalSheetName, rowIndex: number) {
    return apiFetch<{ ok: true; movedCount: number; from: string; to: string; volunteerName: string }>(
      `/api/volunteers/sheets/${encodeURIComponent(sheetName)}/rows/${rowIndex}/transfer`,
      { method: 'POST' }
    );
  },

  batchTransferForm() {
    return apiFetch<{
      ok: true;
      totalMoved: number;
      skipped: number;
      breakdown: Record<string, number>;
    }>('/api/volunteers/batch-transfer/form', { method: 'POST' });
  },

  batchTransferStatus() {
    return apiFetch<{
      ok: true;
      totalMoved: number;
      movements: Array<{ name: string; from: string; to: string }>;
    }>('/api/volunteers/batch-transfer/status', { method: 'POST' });
  },

  transferAccepted() {
    return apiFetch<{
      ok: true;
      transferredCount: number;
      skippedCount: number;
      transferred: Array<{ name: string; code: string; department: string; governorate: string }>;
    }>('/api/volunteers/transfer-accepted', { method: 'POST' });
  },

  transferToDepartment(sheetName: OperationalSheetName, rowIndex: number) {
    return apiFetch<{
      ok: true;
      name: string;
      code: string;
      department: string;
      governorate: string;
    }>(
      `/api/volunteers/sheets/${encodeURIComponent(sheetName)}/rows/${rowIndex}/transfer-to-department`,
      { method: 'POST' }
    );
  },

  listUsers() {
    return apiFetch<{ ok: true; users: ManagedUser[] }>('/api/users');
  },

  upsertUser(user: Partial<AuthUser> & { password?: string }) {
    return apiFetch<{ ok: true; action: 'created' | 'updated'; username: string }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(user)
    });
  },

  deleteUser(username: string) {
    return apiFetch<{ ok: true; deleted: string }>(`/api/users/${encodeURIComponent(username)}`, {
      method: 'DELETE'
    });
  },

  listExternalModules() {
    return apiFetch<{ ok: true; modules: DepartmentModule[] }>('/api/departments/modules');
  },

  getExternalSheet(moduleId: string) {
    return apiFetch<{
      ok: true;
      module: DepartmentModule;
      headers: string[];
      rows: VolunteerRow[];
      syncedAt: string;
    }>(`/api/departments/modules/${encodeURIComponent(moduleId)}`);
  }
};
