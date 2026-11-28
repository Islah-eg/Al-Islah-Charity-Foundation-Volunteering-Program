import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Layers, RefreshCw, Search, Loader2, Eye, X, Lock } from 'lucide-react';
import { api } from '../api/client';
import type { DepartmentModule, VolunteerRow } from '../types';
import { cleanTimeDisplay, getRowValue } from '../utils/formatters';

interface ExternalDeptPageProps {
  onNotify: (type: 'success' | 'error' | 'info', title: string, details?: string) => void;
}

export const ExternalDeptPage: React.FC<ExternalDeptPageProps> = ({ onNotify }) => {
  const [modules, setModules] = useState<DepartmentModule[]>([]);
  const [activeModuleId, setActiveModuleId] = useState('main_volunteering');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<VolunteerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedRow, setSelectedRow] = useState<VolunteerRow | null>(null);

  const loadData = useCallback(
    async (modId: string) => {
      setLoading(true);
      try {
        const [modsRes, sheetRes] = await Promise.all([
          api.listExternalModules(),
          api.getExternalSheet(modId)
        ]);
        setModules(modsRes.modules);
        setHeaders(sheetRes.headers);
        setRows(sheetRes.rows);
      } catch (err) {
        onNotify('error', 'تعذر تحميل الشيت الخارجي', err instanceof Error ? err.message : undefined);
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    loadData(activeModuleId);
  }, [activeModuleId, loadData]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      Object.values(r.data).some((v) => String(v ?? '').toLowerCase().includes(q))
    );
  }, [rows, search]);

  return (
    <div className="space-y-5">
      {/* رأس الصفحة ومعمارية الوحدات */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-emerald-950 flex items-center gap-2">
              <Building2 className="w-6 h-6 text-gold-600" />
              <span>شيت إدارة التطوع الخارجي (نظام الوحدات Modular)</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              يستقبل المتطوعين المقبولين المرحّلين بالأكواد الرسمية (1.1، 12.1، 24.1...)، ومجهز معمارياً لإضافة صفحات الإدارات التخصصية في المرحلة الثانية دون المساس بالبيانات الحالية.
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadData(activeModuleId)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3.5 py-2 text-xs font-bold text-emerald-900 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>مزامنة الشيت الخارجي</span>
          </button>
        </div>

        {/* تبويبات الوحدات (المرحلة 1 مفعلة + المرحلة 2 جاهزة للتوسع) */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <span className="text-xs font-bold text-slate-400 flex items-center gap-1 ml-1">
            <Layers className="w-3.5 h-3.5" />
            الوحدات المسجلة:
          </span>
          {modules.map((mod) => (
            <button
              key={mod.id}
              type="button"
              disabled={!mod.enabled}
              onClick={() => mod.enabled && setActiveModuleId(mod.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                mod.id === activeModuleId
                  ? 'bg-emerald-900 text-white border-emerald-900 shadow-sm'
                  : mod.enabled
                    ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                    : 'bg-slate-50 text-slate-400 border-dashed border-slate-200 cursor-not-allowed'
              }`}
              title={mod.description}
            >
              {!mod.enabled && <Lock className="w-3 h-3" />}
              <span>{mod.title}</span>
              <span className="text-[10px] opacity-80">
                {mod.phase === 1 ? '(المرحلة 1)' : '(المرحلة 2)'}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* بحث */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالكود أو الاسم أو الإدارة أو رقم الهاتف..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="text-xs font-bold text-emerald-900 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200">
          إجمالي المتطوعين المرحّلين: {filteredRows.length}
        </div>
      </div>

      {/* الجدول */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-emerald-950 text-white text-xs font-bold">
                <th className="py-3.5 px-4">الكود</th>
                <th className="py-3.5 px-4">الاسم</th>
                <th className="py-3.5 px-4">الهاتف / الواتساب</th>
                <th className="py-3.5 px-4">البريد الإلكتروني</th>
                <th className="py-3.5 px-4">الإدارة التابع لها</th>
                <th className="py-3.5 px-4">الأيام والأوقات المتاحة</th>
                <th className="py-3.5 px-4">الحالة والسبب</th>
                <th className="py-3.5 px-4 text-center">التفاصيل (16 بنداً)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-700" />
                    جاري مزامنة صفحة إدارة التطوع...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    لا توجد سجلات مرحّلة في هذه الصفحة حتى الآن.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const code = getRowValue(row.data, headers, 'الكود');
                  const name = getRowValue(row.data, headers, 'الاسم');
                  const phone = getRowValue(row.data, headers, 'رقم الهاتف');
                  const wa = getRowValue(row.data, headers, 'رقم الواتساب');
                  const email = getRowValue(row.data, headers, 'عنوان البريد الإلكتروني');
                  const dept = getRowValue(row.data, headers, 'الادارة التابع لها');
                  const days = getRowValue(row.data, headers, 'الأيام المتاحة للتطوع');
                  const tFrom = cleanTimeDisplay(getRowValue(row.data, headers, 'الوقت من'));
                  const tTo = cleanTimeDisplay(getRowValue(row.data, headers, 'الوقت الى'));
                  const status = getRowValue(row.data, headers, 'الحالة');
                  const reason = getRowValue(row.data, headers, 'السبب');

                  return (
                    <tr key={row.rowIndex} className="hover:bg-emerald-50/40 transition">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex px-2.5 py-1 rounded-lg bg-gold-100 text-gold-700 border border-gold-200 font-mono text-xs font-extrabold">
                          {code || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">{name}</td>
                      <td className="py-3 px-4 text-xs font-mono" dir="ltr">
                        <div>{phone}</div>
                        {wa && wa !== phone && <div className="text-emerald-700">WA: {wa}</div>}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{email}</td>
                      <td className="py-3 px-4">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                          {dept}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div>{days || '—'}</div>
                        {(tFrom || tTo) && (
                          <div className="text-emerald-800 font-semibold mt-0.5">
                            {tFrom} - {tTo}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-bold text-emerald-700">{status}</div>
                        <div className="text-slate-500 max-w-[200px] truncate" title={reason}>
                          {reason}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedRow(row)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-emerald-800 hover:text-white text-slate-700 px-3 py-1.5 text-xs font-bold transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>عرض التفاصيل</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* نافذة عرض عمود التفاصيل المجمع */}
      {selectedRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-gold-400/30 overflow-hidden max-h-[85vh] flex flex-col">
            <div className="bg-emerald-950 text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base">
                  {getRowValue(selectedRow.data, headers, 'الاسم')}
                </h3>
                <div className="text-xs text-gold-300 font-mono mt-0.5">
                  الكود الرسمي: {getRowValue(selectedRow.data, headers, 'الكود')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="p-1 rounded-lg bg-emerald-900 hover:bg-emerald-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-3 bg-slate-50">
              <div className="text-xs font-extrabold text-emerald-900">
                سجل البنود التفصيلية وسجل التواصل الأول والثاني:
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                {getRowValue(selectedRow.data, headers, 'تفاصيل') || 'لا توجد تفاصيل إضافية مسجلة.'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
