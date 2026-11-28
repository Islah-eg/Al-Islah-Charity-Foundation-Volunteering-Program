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
const GAS_WEBAPP_URL = String(import.meta.env.VITE_GAS_WEBAPP_URL || '').trim();
const GAS_API_SECRET = String(import.meta.env.VITE_GAS_API_SECRET || '').trim();

export function isDirectGasMode(): boolean {
  return GAS_WEBAPP_URL.length > 0;
}

export function getSessionToken(): string {
  try {
    return (
      window.sessionStorage.getItem(SESSION_TOKEN_KEY) ||
      window.localStorage.getItem(SESSION_TOKEN_KEY) ||
      ''
    );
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
      window.localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

interface ApiFetchOptions extends RequestInit {
  action?: string;
  params?: Record<string, unknown>;
}

function parseRouteAndParams(
  url: string,
  extraParams?: Record<string, unknown>
): { route: string; params: Record<string, unknown> } {
  const [route, queryString] = url.split('?');
  const params: Record<string, unknown> = { ...(extraParams || {}) };
  if (queryString) {
    const searchParams = new URLSearchParams(queryString);
    searchParams.forEach((value, key) => {
      params[key] = value;
    });
  }
  return { route, params };
}

function parseBodyPayload(body: BodyInit | null | undefined): Record<string, unknown> {
  if (!body || typeof body !== 'string') return {};
  try {
    const parsed = JSON.parse(body);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function gasFetch<T>(url: string, options: ApiFetchOptions = {}): Promise<T> {
  const token = getSessionToken();
  const method = String(options.method || 'GET').toUpperCase();
  const { route, params } = parseRouteAndParams(url, options.params);
  const payload = parseBodyPayload(options.body);

  // إرسال POST بترويسة text/plain;charset=utf-8 حصرياً لتجنب طلبات CORS Preflight (OPTIONS) في Google Apps Script
  const res = await fetch(GAS_WEBAPP_URL, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify({
      route,
      action: options.action || route,
      method,
      secret: GAS_API_SECRET,
      token,
      payload,
      params
    })
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('استجابة غير صالحة من خادم Google Apps Script. تأكد من نشر Web App بصلاحية "Anyone".');
  }

  const statusCode = typeof data.status === 'number' ? data.status : res.status;
  if (statusCode === 401 && route !== '/api/auth/login') {
    setSessionToken('');
  }
  if (!res.ok || data.ok === false) {
    throw new Error(
      String(data.error || data.message || `خطأ في الاتصال (${statusCode})`)
    );
  }
  return data as T;
}

async function apiFetch<T>(url: string, options: ApiFetchOptions = {}): Promise<T> {
  if (GAS_WEBAPP_URL) {
    return gasFetch<T>(url, options);
  }

  const token = getSessionToken();
  const { action: _action, params: _params, ...fetchOptions } = options;
  const res = await fetch(url, {
    ...fetchOptions,
    credentials: 'omit',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(fetchOptions.headers || {})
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
        action: 'login',
        method: 'POST',
        body: JSON.stringify({ username, password })
      }
    );
    setSessionToken(res.token);
    return res;
  },

  async logout() {
    try {
      await apiFetch<{ ok: true }>('/api/auth/logout', {
        action: 'logout',
        method: 'POST'
      });
    } finally {
      setSessionToken('');
    }
  },

  me() {
    return apiFetch<{ ok: true; user: AuthUser; connection: ConnectionInfo }>('/api/auth/me', {
      action: 'me',
      method: 'GET'
    });
  },

  changeOwnerPassword(newPassword: string) {
    return apiFetch<{ ok: true; message: string }>('/api/auth/change-owner-password', {
      action: 'changeOwnerPassword',
      method: 'POST',
      body: JSON.stringify({ newPassword })
    });
  },

  getSheet(sheetName: OperationalSheetName) {
    return apiFetch<SheetResponse>(`/api/volunteers/sheets/${encodeURIComponent(sheetName)}`, {
      action: 'getSheet',
      method: 'GET',
      params: { sheetName }
    });
  },

  updateRow(sheetName: OperationalSheetName, rowIndex: number, updates: Record<string, unknown>) {
    return apiFetch<{ ok: true; rowIndex: number }>(
      `/api/volunteers/sheets/${encodeURIComponent(sheetName)}/rows/${rowIndex}`,
      {
        action: 'updateRow',
        method: 'PATCH',
        params: { sheetName, rowIndex },
        body: JSON.stringify({ updates })
      }
    );
  },

  singleTransfer(sheetName: OperationalSheetName, rowIndex: number) {
    return apiFetch<{ ok: true; movedCount: number; from: string; to: string; volunteerName: string }>(
      `/api/volunteers/sheets/${encodeURIComponent(sheetName)}/rows/${rowIndex}/transfer`,
      {
        action: 'singleTransfer',
        method: 'POST',
        params: { sheetName, rowIndex }
      }
    );
  },

  batchTransferForm() {
    return apiFetch<{
      ok: true;
      totalMoved: number;
      skipped: number;
      breakdown: Record<string, number>;
    }>('/api/volunteers/batch-transfer/form', {
      action: 'batchTransferForm',
      method: 'POST'
    });
  },

  batchTransferStatus() {
    return apiFetch<{
      ok: true;
      totalMoved: number;
      movements: Array<{ name: string; from: string; to: string }>;
    }>('/api/volunteers/batch-transfer/status', {
      action: 'batchTransferStatus',
      method: 'POST'
    });
  },

  transferAccepted() {
    return apiFetch<{
      ok: true;
      transferredCount: number;
      skippedCount: number;
      transferred: Array<{ name: string; code: string; department: string; governorate: string }>;
    }>('/api/volunteers/transfer-accepted', {
      action: 'transferAccepted',
      method: 'POST'
    });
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
      {
        action: 'transferToDepartment',
        method: 'POST',
        params: { sheetName, rowIndex }
      }
    );
  },

  listUsers() {
    return apiFetch<{ ok: true; users: ManagedUser[] }>('/api/users', {
      action: 'listUsers',
      method: 'GET'
    });
  },

  upsertUser(user: Partial<AuthUser> & { password?: string }) {
    return apiFetch<{ ok: true; action: 'created' | 'updated'; username: string }>('/api/users', {
      action: 'upsertUser',
      method: 'POST',
      body: JSON.stringify(user)
    });
  },

  deleteUser(username: string) {
    return apiFetch<{ ok: true; deleted: string }>(`/api/users/${encodeURIComponent(username)}`, {
      action: 'deleteUser',
      method: 'DELETE',
      params: { username }
    });
  },

  listExternalModules() {
    return apiFetch<{ ok: true; modules: DepartmentModule[] }>('/api/departments/modules', {
      action: 'listExternalModules',
      method: 'GET'
    });
  },

  getExternalSheet(moduleId: string) {
    return apiFetch<{
      ok: true;
      module: DepartmentModule;
      headers: string[];
      rows: VolunteerRow[];
      syncedAt: string;
    }>(`/api/departments/modules/${encodeURIComponent(moduleId)}`, {
      action: 'getExternalSheet',
      method: 'GET',
      params: { moduleId }
    });
  }
};
