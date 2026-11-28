import React from 'react';
import { ArrowLeftRight, CheckCircle2, Clock3, Phone, Mail, Loader2, Eye } from 'lucide-react';
import type { OperationalSheetName, VolunteerRow } from '../types';
import {
  cleanTimeDisplay,
  getRowBool,
  getRowValue,
  getVolunteerGovernorate,
  isApprovedGov,
  normalizeArabic
} from '../utils/formatters';

interface VolunteerTableProps {
  sheetName: OperationalSheetName;
  headers: string[];
  rows: VolunteerRow[];
  canEditDecision: boolean;
  transferringRowIndex: number | null;
  onSelectRow: (row: VolunteerRow) => void;
  onSingleTransfer: (row: VolunteerRow) => void;
}

function StatusBadge({ status }: { status: string }) {
  const norm = normalizeArabic(status);
  if (norm === normalizeArabic('قبول')) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
        قبول
      </span>
    );
  }
  if (norm === normalizeArabic('رفض')) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
        رفض
      </span>
    );
  }
  if (norm === normalizeArabic('تأجيل')) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
        تأجيل
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500">
      قيد المراجعة
    </span>
  );
}

export const VolunteerTable: React.FC<VolunteerTableProps> = ({
  sheetName,
  headers,
  rows,
  canEditDecision,
  transferringRowIndex,
  onSelectRow,
  onSingleTransfer
}) => {
  const isArchive = sheetName === 'سجل ادارة التطوع';

  if (rows.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
          <Eye className="w-7 h-7" />
        </div>
        <h3 className="text-base font-bold text-slate-700">لا توجد بيانات مطابقة حالياً</h3>
        <p className="text-sm text-slate-400 mt-1">جرّب تعديل الفلاتر أو الضغط على زر تحديث ومزامنة الشيت.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="bg-emerald-950 text-white text-xs font-bold">
              <th className="py-3.5 px-4 whitespace-nowrap">#</th>
              {isArchive && <th className="py-3.5 px-4 whitespace-nowrap">الكود</th>}
              <th className="py-3.5 px-4 whitespace-nowrap">المتطوع</th>
              <th className="py-3.5 px-4 whitespace-nowrap">التواصل</th>
              <th className="py-3.5 px-4 whitespace-nowrap">المحافظة</th>
              <th className="py-3.5 px-4 whitespace-nowrap">الأيام والأوقات المتاحة</th>
              <th className="py-3.5 px-4 whitespace-nowrap">الإدارة</th>
              <th className="py-3.5 px-4 whitespace-nowrap">تأكيد المقابلة</th>
              <th className="py-3.5 px-4 whitespace-nowrap">الحالة</th>
              {!isArchive && canEditDecision && (
                <th className="py-3.5 px-4 whitespace-nowrap text-center">إجراء النقل</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {rows.map((row) => {
              const name = getRowValue(row.data, headers, 'الاسم') || 'بدون اسم';
              const phone = getRowValue(row.data, headers, 'رقم الهاتف');
              const email = getRowValue(row.data, headers, 'عنوان البريد الإلكتروني');
              const gov = getVolunteerGovernorate(row.data, headers);
              const days = getRowValue(row.data, headers, 'الأيام المتاحة للتطوع');
              const timeFrom = cleanTimeDisplay(getRowValue(row.data, headers, 'الوقت من'));
              const timeTo = cleanTimeDisplay(getRowValue(row.data, headers, 'الوقت الى'));
              const dept = getRowValue(row.data, headers, 'الادارة التابع لها');
              const status = getRowValue(row.data, headers, 'الحالة');
              const reason = getRowValue(row.data, headers, 'السبب');
              const interviewOk = getRowBool(row.data, headers, 'تأكيد المقابلة');
              const code = getRowValue(row.data, headers, 'الكود');
              const isTransferring = transferringRowIndex === row.rowIndex;

              return (
                <tr
                  key={row.rowIndex}
                  onClick={() => onSelectRow(row)}
                  className="hover:bg-emerald-50/60 transition cursor-pointer group"
                >
                  <td className="py-3 px-4 text-xs text-slate-400 font-mono">{row.rowIndex}</td>
                  {isArchive && (
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-gold-100 text-gold-700 border border-gold-200 font-mono text-xs font-bold">
                        {code || '—'}
                      </span>
                    </td>
                  )}
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900 group-hover:text-emerald-900">{name}</div>
                    {reason && (
                      <div className="text-xs text-slate-500 truncate max-w-[220px]" title={reason}>
                        {reason}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="flex flex-col gap-0.5 text-xs">
                      {phone && (
                        <span className="inline-flex items-center gap-1 text-slate-700 font-mono" dir="ltr">
                          <Phone className="w-3 h-3 text-emerald-700" />
                          {phone}
                        </span>
                      )}
                      {email && (
                        <span className="inline-flex items-center gap-1 text-slate-400 truncate max-w-[180px]">
                          <Mail className="w-3 h-3" />
                          {email}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-semibold ${
                        isApprovedGov(gov)
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/70'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {gov || '—'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-xs text-slate-700">{days || '—'}</div>
                    {(timeFrom || timeTo) && (
                      <div className="inline-flex items-center gap-1 text-[11px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded mt-1">
                        <Clock3 className="w-3 h-3" />
                        <span>
                          {timeFrom || '...'} - {timeTo || '...'}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="text-xs font-semibold text-slate-700">{dept || 'غير محددة'}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {interviewOk ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        مؤكد
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">غير مؤكد</span>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <StatusBadge status={status} />
                  </td>
                  {!isArchive && canEditDecision && (
                    <td
                      className="py-3 px-4 whitespace-nowrap text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={isTransferring}
                        onClick={() => onSingleTransfer(row)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white px-3 py-1.5 text-xs font-bold shadow-sm transition cursor-pointer"
                        title="تنفيذ النقل الفوري بناءً على الحالة والسبب"
                      >
                        {isTransferring ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ArrowLeftRight className="w-3.5 h-3.5 text-gold-400" />
                        )}
                        <span>نقل / تم</span>
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
