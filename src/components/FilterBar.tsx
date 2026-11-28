import React from 'react';
import { Search, RotateCcw, RefreshCw } from 'lucide-react';

export interface FilterState {
  search: string;
  governorate: string;
  status: string;
  department: string;
  interviewConfirmed: string;
}

interface FilterBarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  governorates: string[];
  departments: string[];
  lockedDepartment?: string;
  onReset: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  onChange,
  governorates,
  departments,
  lockedDepartment,
  onReset,
  onRefresh,
  refreshing
}) => {
  const update = (key: keyof FilterState, value: string) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
        {/* شريط البحث الفوري */}
        <div className="xl:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => update('search', e.target.value)}
            placeholder="بحث فوري بالاسم أو رقم الهاتف أو البريد أو الكود..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
          />
        </div>

        {/* المحافظة */}
        <select
          value={filters.governorate}
          onChange={(e) => update('governorate', e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
        >
          <option value="">كل المحافظات</option>
          {governorates.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        {/* الحالة */}
        <select
          value={filters.status}
          onChange={(e) => update('status', e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
        >
          <option value="">كل الحالات</option>
          <option value="قبول">قبول</option>
          <option value="رفض">رفض</option>
          <option value="تأجيل">تأجيل</option>
          <option value="__empty__">بدون حالة محددة</option>
        </select>

        {/* الإدارة */}
        <select
          value={lockedDepartment || filters.department}
          disabled={Boolean(lockedDepartment)}
          onChange={(e) => update('department', e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none disabled:opacity-75 disabled:bg-emerald-50 disabled:text-emerald-900 disabled:font-bold"
        >
          {lockedDepartment ? (
            <option value={lockedDepartment}>الإدارة: {lockedDepartment}</option>
          ) : (
            <>
              <option value="">كل الإدارات</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </>
          )}
        </select>

        {/* تأكيد المقابلة */}
        <select
          value={filters.interviewConfirmed}
          onChange={(e) => update('interviewConfirmed', e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
        >
          <option value="">تأكيد المقابلة: الكل</option>
          <option value="yes">مؤكد فقط</option>
          <option value="no">غير مؤكد</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
        <div className="text-xs text-slate-500">
          اضغط على أي صف لفتح بطاقة المتطوع الكاملة وتعديل بيانات المتابعة والقرار لحظياً.
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-600 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>مسح الفلاتر</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-900 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>تحديث ومزامنة الشيت</span>
          </button>
        </div>
      </div>
    </div>
  );
};
