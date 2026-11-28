import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Rocket, RefreshCw, UploadCloud, Loader2, ShieldAlert } from 'lucide-react';
import { api, getSessionToken } from './api/client';
import type {
  AuthUser,
  ConnectionInfo,
  OperationalSheetName,
  ToastMessage,
  VolunteerRow
} from './types';
import {
  COMMON_DEPARTMENTS,
  getRowBool,
  getRowValue,
  getVolunteerGovernorate,
  normalizeArabic
} from './utils/formatters';
import { LoginScreen } from './components/LoginScreen';
import { Sidebar, type ActivePage } from './components/Sidebar';
import { StatsBar } from './components/StatsBar';
import { FilterBar, type FilterState } from './components/FilterBar';
import { VolunteerTable } from './components/VolunteerTable';
import { VolunteerModal } from './components/VolunteerModal';
import { PermissionsPage } from './components/PermissionsPage';
import { ExternalDeptPage } from './components/ExternalDeptPage';
import { OwnerPasswordModal } from './components/OwnerPasswordModal';
import { ToastContainer } from './components/Toast';

const INITIAL_FILTERS: FilterState = {
  search: '',
  governorate: '',
  status: '',
  department: '',
  interviewConfirmed: ''
};

function getDefaultPageForUser(user: AuthUser): ActivePage {
  const isOwner = normalizeArabic(user.role) === normalizeArabic('مالك النظام');
  if (isOwner || user.permissions.form) return { kind: 'sheet', sheetName: 'استمارة تطوع' };
  if (user.permissions.accepted) return { kind: 'sheet', sheetName: 'قبول' };
  if (user.permissions.rejected) return { kind: 'sheet', sheetName: 'رفض' };
  if (user.permissions.postponed) return { kind: 'sheet', sheetName: 'تأجيل' };
  if (user.permissions.archive) return { kind: 'sheet', sheetName: 'سجل ادارة التطوع' };
  if (normalizeArabic(user.role) === normalizeArabic('مسؤول التطوع')) return { kind: 'permissions' };
  return { kind: 'sheet', sheetName: 'استمارة تطوع' };
}

export function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [connection, setConnection] = useState<ConnectionInfo | null>(null);

  const [activePage, setActivePage] = useState<ActivePage>({
    kind: 'sheet',
    sheetName: 'استمارة تطوع'
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ownerPasswordOpen, setOwnerPasswordOpen] = useState(false);

  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<VolunteerRow[]>([]);
  const [syncedAt, setSyncedAt] = useState<string>('');
  const [loadingSheet, setLoadingSheet] = useState(false);

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [selectedRow, setSelectedRow] = useState<VolunteerRow | null>(null);
  const [transferringRowIndex, setTransferringRowIndex] = useState<number | null>(null);
  const [runningBatch, setRunningBatch] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, details?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, details }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    if (!getSessionToken()) {
      setUser(null);
      setAuthChecking(false);
      return;
    }
    api
      .me()
      .then((res) => {
        setUser(res.user);
        setConnection(res.connection);
        setActivePage(getDefaultPageForUser(res.user));
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, []);

  const loadSheet = useCallback(
    async (sheetName: OperationalSheetName) => {
      setLoadingSheet(true);
      try {
        const res = await api.getSheet(sheetName);
        setHeaders(res.headers);
        setRows(res.rows);
        setSyncedAt(res.syncedAt);
      } catch (err) {
        notify('error', `تعذر تحميل صفحة ${sheetName}`, err instanceof Error ? err.message : undefined);
        setRows([]);
      } finally {
        setLoadingSheet(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (!user) return;
    if (activePage.kind === 'sheet') {
      setFilters(INITIAL_FILTERS);
      setSelectedRow(null);
      loadSheet(activePage.sheetName);
    }
  }, [user, activePage, loadSheet]);

  const handleLogin = async (username: string, password: string) => {
    const res = await api.login(username, password);
    setUser(res.user);
    setConnection(res.connection);
    setActivePage(getDefaultPageForUser(res.user));
    notify('success', `مرحباً بك يا ${res.user.name || res.user.username}`);
  };

  const handleLogout = async () => {
    await api.logout().catch(() => undefined);
    setUser(null);
    setRows([]);
    setSelectedRow(null);
  };

  const isOwner = user ? normalizeArabic(user.role) === normalizeArabic('مالك النظام') : false;
  const isDeptManager = user ? normalizeArabic(user.role) === normalizeArabic('مسؤول إدارة') : false;
  const lockedDepartment =
    isDeptManager && user?.department && user.department !== 'الكل' ? user.department : undefined;

  const canEditDecision = user ? isOwner || user.permissions.editDecision : false;
  const canBatchTransfer = user ? isOwner || user.permissions.batchTransfer : false;
  const canExportToDept = user ? isOwner || user.permissions.exportToDept : false;

  const uniqueGovernorates = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      const g = getVolunteerGovernorate(r.data, headers);
      if (g) set.add(g);
    }
    return Array.from(set);
  }, [rows, headers]);

  const filteredRows = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return rows.filter((row) => {
      if (q) {
        const name = getRowValue(row.data, headers, 'الاسم').toLowerCase();
        const phone = getRowValue(row.data, headers, 'رقم الهاتف').toLowerCase();
        const wa = getRowValue(row.data, headers, 'رقم الواتساب').toLowerCase();
        const email = getRowValue(row.data, headers, 'عنوان البريد الإلكتروني').toLowerCase();
        const code = getRowValue(row.data, headers, 'الكود').toLowerCase();
        if (
          !name.includes(q) &&
          !phone.includes(q) &&
          !wa.includes(q) &&
          !email.includes(q) &&
          !code.includes(q)
        ) {
          return false;
        }
      }

      if (filters.governorate) {
        const gov = getVolunteerGovernorate(row.data, headers);
        if (normalizeArabic(gov) !== normalizeArabic(filters.governorate)) return false;
      }

      if (filters.status) {
        const st = getRowValue(row.data, headers, 'الحالة').trim();
        if (filters.status === '__empty__') {
          if (st !== '') return false;
        } else if (normalizeArabic(st) !== normalizeArabic(filters.status)) {
          return false;
        }
      }

      if (filters.department && !lockedDepartment) {
        const dept = getRowValue(row.data, headers, 'الادارة التابع لها');
        if (normalizeArabic(dept) !== normalizeArabic(filters.department)) return false;
      }

      if (filters.interviewConfirmed) {
        const confirmed = getRowBool(row.data, headers, 'تأكيد المقابلة');
        if (filters.interviewConfirmed === 'yes' && !confirmed) return false;
        if (filters.interviewConfirmed === 'no' && confirmed) return false;
      }

      return true;
    });
  }, [rows, headers, filters, lockedDepartment]);

  const handleSaveRow = async (rowIndex: number, updates: Record<string, unknown>) => {
    if (activePage.kind !== 'sheet') return;
    try {
      await api.updateRow(activePage.sheetName, rowIndex, updates);
      notify('success', 'تم حفظ التعديلات ومزامنتها فوراً في Google Sheets');
      setSelectedRow(null);
      await loadSheet(activePage.sheetName);
    } catch (err) {
      notify('error', 'تعذر حفظ التعديلات', err instanceof Error ? err.message : undefined);
      throw err;
    }
  };

  const handleSingleTransfer = async (row: VolunteerRow) => {
    if (activePage.kind !== 'sheet') return;
    setTransferringRowIndex(row.rowIndex);
    try {
      const res = await api.singleTransfer(activePage.sheetName, row.rowIndex);
      notify('success', `تم نقل "${res.volunteerName}" إلى صفحة (${res.to})`);
      await loadSheet(activePage.sheetName);
    } catch (err) {
      notify('error', 'تعذر تنفيذ النقل الفردي', err instanceof Error ? err.message : undefined);
    } finally {
      setTransferringRowIndex(null);
    }
  };

  const handleTransferToDepartment = async (rowIndex: number, updates: Record<string, unknown>) => {
    if (activePage.kind !== 'sheet') return;
    try {
      await api.updateRow(activePage.sheetName, rowIndex, updates);
      const res = await api.transferToDepartment(activePage.sheetName, rowIndex);
      notify(
        'success',
        `تم نقل "${res.name}" إلى إدارة التطوع بنجاح`,
        `الكود الرسمي: ${res.code} | الإدارة: ${res.department} (${res.governorate})`
      );
      setSelectedRow(null);
      await loadSheet(activePage.sheetName);
    } catch (err) {
      notify('error', 'تعذر النقل لإدارة التطوع', err instanceof Error ? err.message : undefined);
      await loadSheet(activePage.sheetName);
    }
  };

  const handleBatchTransferForm = async () => {
    if (activePage.kind !== 'sheet') return;
    if (
      !window.confirm(
        'سيتم فحص جميع صفوف "استمارة تطوع" المستوفية للشروط الأربعة (الحالة + السبب + تأكيد المقابلة + تأكيد القرار) ونقلها دفعة واحدة. هل تريد المتابعة؟'
      )
    ) {
      return;
    }
    setRunningBatch('form');
    try {
      const res = await api.batchTransferForm();
      const details = `قبول: ${res.breakdown['قبول'] || 0} | رفض: ${res.breakdown['رفض'] || 0} | تأجيل: ${res.breakdown['تأجيل'] || 0}\nصفوف متبقية (غير مستوفية): ${res.skipped}`;
      notify(
        res.totalMoved > 0 ? 'success' : 'info',
        res.totalMoved > 0
          ? `تم نقل ${res.totalMoved} متطوعاً دفعة واحدة بنجاح`
          : 'لم يتم العثور على صفوف مستوفية للشروط الأربعة',
        details
      );
      await loadSheet(activePage.sheetName);
    } catch (err) {
      notify('error', 'فشل النقل الجماعي', err instanceof Error ? err.message : undefined);
    } finally {
      setRunningBatch(null);
    }
  };

  const handleBatchTransferStatus = async () => {
    if (activePage.kind !== 'sheet') return;
    if (
      !window.confirm(
        'سيتم فحص صفحات (قبول / رفض / تأجيل) ونقل الصفوف التي تغيّرت حالتها لوجهة مختلفة ومستوفية للشروط الأربعة. هل تريد المتابعة؟'
      )
    ) {
      return;
    }
    setRunningBatch('status');
    try {
      const res = await api.batchTransferStatus();
      const details =
        res.movements.length > 0
          ? res.movements.map((m) => `• ${m.name}: ${m.from} ← ${m.to}`).join('\n')
          : 'تأكد من تغيير الحالة لوجهة مختلفة واكتمال السبب وتأكيد المقابلة وتأكيد القرار.';
      notify(
        res.totalMoved > 0 ? 'success' : 'info',
        res.totalMoved > 0
          ? `تم نقل ${res.totalMoved} سجل بين صفحات الفرز`
          : 'لا توجد سجلات متغيرة الحالة وجاهزة للنقل',
        details
      );
      await loadSheet(activePage.sheetName);
    } catch (err) {
      notify('error', 'فشل النقل الجماعي بين حالات الفرز', err instanceof Error ? err.message : undefined);
    } finally {
      setRunningBatch(null);
    }
  };

  const handleTransferAccepted = async () => {
    if (activePage.kind !== 'sheet') return;
    if (
      !window.confirm(
        'سيتم ترحيل جميع المتطوعين المستوفين للشروط (حالة قبول + تأكيد المقابلة + تحديد الإدارة) إلى شيت إدارة التطوع الخارجي دفعة واحدة مع توليد الأكواد الرسمية والأرشفة في سجل إدارة التطوع. هل تريد المتابعة؟'
      )
    ) {
      return;
    }
    setRunningBatch('export');
    try {
      const res = await api.transferAccepted();
      const details =
        res.transferred.length > 0
          ? res.transferred
              .map((t) => `• ${t.name} | كود: ${t.code} | ${t.department} (${t.governorate})`)
              .join('\n')
          : `سجلات لم تستوفِ كافة الشروط أو المحافظات المعتمدة: ${res.skippedCount}`;
      notify(
        res.transferredCount > 0 ? 'success' : 'warning',
        res.transferredCount > 0
          ? `تم ترحيل ${res.transferredCount} متطوعاً لإدارة التطوع بنجاح`
          : 'لم يتم ترحيل أي سجل (تحقق من حالة القبول وتأكيد المقابلة وتحديد الإدارة والمحافظة المعتمدة)',
        details
      );
      await loadSheet(activePage.sheetName);
    } catch (err) {
      notify('error', 'فشل ترحيل المقبولين لإدارة التطوع', err instanceof Error ? err.message : undefined);
    } finally {
      setRunningBatch(null);
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-emerald-950 text-white gap-3">
        <Loader2 className="w-9 h-9 animate-spin text-gold-400" />
        <div className="text-sm font-bold text-emerald-100">جاري تحميل منظومة مؤسسة الإصلاح الخيرية...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginScreen onLogin={handleLogin} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-100/80">
      <Sidebar
        user={user}
        connection={connection}
        activePage={activePage}
        onSelectPage={setActivePage}
        onOpenOwnerPassword={() => setOwnerPasswordOpen(true)}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* شريط علوي للهاتف والعنوان السريع */}
        <header className="bg-white border-b border-slate-200/80 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 sticky top-0 z-20 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
              aria-label="فتح القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="text-sm sm:text-base font-extrabold text-emerald-950">
                {activePage.kind === 'sheet'
                  ? `صفحة: ${activePage.sheetName}`
                  : activePage.kind === 'external'
                    ? 'إدارة التطوع (الشيت الخارجي)'
                    : 'إدارة الصلاحيات والمستخدمين'}
              </div>
              <div className="text-[11px] text-slate-400">
                مؤسسة الإصلاح الخيرية • نظام إدارة التطوع والمقابلات
                {syncedAt && activePage.kind === 'sheet' && (
                  <span className="mr-2 text-emerald-700 font-medium">
                    • آخر مزامنة: {new Date(syncedAt).toLocaleTimeString('ar-EG')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {lockedDepartment && (
            <div className="hidden sm:inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-1.5 rounded-xl text-xs font-bold">
              <ShieldAlert className="w-4 h-4 text-gold-600" />
              <span>نطاق العرض: إدارة {lockedDepartment}</span>
            </div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 space-y-5 max-w-[1600px] w-full mx-auto">
          {activePage.kind === 'permissions' && (
            <PermissionsPage currentUser={user} onNotify={notify} />
          )}

          {activePage.kind === 'external' && <ExternalDeptPage onNotify={notify} />}

          {activePage.kind === 'sheet' && (
            <>
              {/* شريط أزرار العمليات الجماعية والترحيل */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-lg font-extrabold text-emerald-950">{activePage.sheetName}</h1>
                  <p className="text-xs text-slate-500">
                    {activePage.sheetName === 'استمارة تطوع' &&
                      'استعراض المتقدمين الجدد ومتابعة التواصل الأول والثاني والمقابلة.'}
                    {activePage.sheetName === 'قبول' &&
                      'المتطوعون المقبولون — جاهزون للمراجعة وتحديد الإدارة والنقل لشيت إدارة التطوع من بطاقة المتطوع.'}
                    {activePage.sheetName === 'رفض' && 'سجل الحالات المرفوضة مع أسباب القرار.'}
                    {activePage.sheetName === 'تأجيل' && 'الحالات المؤجلة لإعادة التواصل والمتابعة لاحقاً.'}
                    {activePage.sheetName === 'سجل ادارة التطوع' &&
                      'الأرشيف الداخلي الدائم للمتطوعين المرحّلين بالأكواد الرسمية.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {activePage.sheetName === 'استمارة تطوع' && canBatchTransfer && (
                    <button
                      type="button"
                      disabled={runningBatch !== null}
                      onClick={handleBatchTransferForm}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white px-4 py-2.5 text-xs font-bold shadow-sm transition cursor-pointer"
                    >
                      {runningBatch === 'form' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Rocket className="w-4 h-4 text-gold-400" />
                      )}
                      <span>🚀 نقل جماعي (استمارة تطوع)</span>
                    </button>
                  )}

                  {(activePage.sheetName === 'قبول' ||
                    activePage.sheetName === 'رفض' ||
                    activePage.sheetName === 'تأجيل') &&
                    canBatchTransfer && (
                      <button
                        type="button"
                        disabled={runningBatch !== null}
                        onClick={handleBatchTransferStatus}
                        className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white px-4 py-2.5 text-xs font-bold shadow-sm transition cursor-pointer"
                      >
                        {runningBatch === 'status' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <RefreshCw className="w-4 h-4 text-gold-400" />
                        )}
                        <span>🔄 نقل جماعي (قبول / رفض / تأجيل)</span>
                      </button>
                    )}

                  {activePage.sheetName === 'قبول' && canExportToDept && (
                    <button
                      type="button"
                      disabled={runningBatch !== null}
                      onClick={handleTransferAccepted}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#0f4c81] hover:bg-[#0b3a63] disabled:opacity-60 text-white border border-[#0a3254] px-4 py-2.5 text-xs font-bold shadow-sm transition cursor-pointer"
                    >
                      {runningBatch === 'export' ? (
                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                      ) : (
                        <UploadCloud className="w-4 h-4 text-white" />
                      )}
                      <span>ترحيل المقبولين لإدارة التطوع</span>
                    </button>
                  )}
                </div>
              </div>

              <StatsBar
                sheetName={activePage.sheetName}
                headers={headers}
                rows={rows}
                filteredCount={filteredRows.length}
              />

              <FilterBar
                filters={filters}
                onChange={setFilters}
                governorates={uniqueGovernorates}
                departments={COMMON_DEPARTMENTS}
                lockedDepartment={lockedDepartment}
                onReset={() => setFilters(INITIAL_FILTERS)}
                onRefresh={() => loadSheet(activePage.sheetName)}
                refreshing={loadingSheet}
              />

              {loadingSheet ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center shadow-sm">
                  <Loader2 className="w-8 h-8 animate-spin mx-auto text-emerald-700 mb-3" />
                  <div className="text-sm font-bold text-slate-600">
                    جاري مزامنة بيانات "{activePage.sheetName}" من Google Sheets...
                  </div>
                </div>
              ) : (
                <VolunteerTable
                  sheetName={activePage.sheetName}
                  headers={headers}
                  rows={filteredRows}
                  canEditDecision={canEditDecision}
                  transferringRowIndex={transferringRowIndex}
                  onSelectRow={setSelectedRow}
                  onSingleTransfer={handleSingleTransfer}
                />
              )}
            </>
          )}
        </main>
      </div>

      {selectedRow && activePage.kind === 'sheet' && (
        <VolunteerModal
          sheetName={activePage.sheetName}
          headers={headers}
          row={selectedRow}
          canEditDecision={canEditDecision}
          canExportToDept={canExportToDept}
          onClose={() => setSelectedRow(null)}
          onSave={handleSaveRow}
          onTransferToDepartment={handleTransferToDepartment}
        />
      )}

      {ownerPasswordOpen && (
        <OwnerPasswordModal onClose={() => setOwnerPasswordOpen(false)} onNotify={notify} />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
