import React from 'react';
import { Users, CheckSquare, Send, MapPin } from 'lucide-react';
import type { OperationalSheetName, VolunteerRow } from '../types';
import {
  getRowBool,
  getRowValue,
  getVolunteerGovernorate,
  isApprovedGov,
  normalizeArabic
} from '../utils/formatters';

interface StatsBarProps {
  sheetName: OperationalSheetName;
  headers: string[];
  rows: VolunteerRow[];
  filteredCount: number;
}

export const StatsBar: React.FC<StatsBarProps> = ({ sheetName, headers, rows, filteredCount }) => {
  const total = rows.length;
  const confirmedInterviews = rows.filter((r) => getRowBool(r.data, headers, 'تأكيد المقابلة')).length;

  let readyCount = 0;
  let readyLabel = 'مستوفٍ لشروط النقل';

  if (sheetName === 'استمارة تطوع') {
    readyCount = rows.filter((r) => {
      const st = normalizeArabic(getRowValue(r.data, headers, 'الحالة'));
      const validSt = ['قبول', 'رفض', 'تأجيل'].some((x) => normalizeArabic(x) === st);
      const reason = getRowValue(r.data, headers, 'السبب').trim();
      const interview = getRowBool(r.data, headers, 'تأكيد المقابلة');
      const dec = getRowValue(r.data, headers, 'تأكيد القرار').trim();
      return validSt && reason !== '' && interview && dec !== '' && dec !== 'false';
    }).length;
    readyLabel = 'جاهز للنقل الجماعي';
  } else if (sheetName === 'قبول') {
    readyCount = rows.filter((r) => {
      const dept = getRowValue(r.data, headers, 'الادارة التابع لها').trim();
      const sendFlag = getRowBool(r.data, headers, 'ارسال الى أدارة التطوع');
      const st = normalizeArabic(getRowValue(r.data, headers, 'الحالة'));
      const interview = getRowBool(r.data, headers, 'تأكيد المقابلة');
      const dec = getRowValue(r.data, headers, 'تأكيد القرار').trim();
      const gov = getVolunteerGovernorate(r.data, headers);
      return (
        dept !== '' &&
        sendFlag &&
        st === normalizeArabic('قبول') &&
        interview &&
        dec !== '' &&
        dec !== 'false' &&
        isApprovedGov(gov)
      );
    }).length;
    readyLabel = 'جاهز للنقل الجماعي';
  } else if (sheetName === 'رفض' || sheetName === 'تأجيل') {
    readyCount = rows.filter((r) => {
      const st = normalizeArabic(getRowValue(r.data, headers, 'الحالة'));
      const reason = getRowValue(r.data, headers, 'السبب').trim();
      const interview = getRowBool(r.data, headers, 'تأكيد المقابلة');
      const dec = getRowValue(r.data, headers, 'تأكيد القرار').trim();
      return st !== '' && st !== normalizeArabic(sheetName) && reason !== '' && interview && dec !== '';
    }).length;
    readyLabel = 'تغيّرت حالته وجاهز للنقل';
  } else {
    readyCount = rows.filter((r) => getRowValue(r.data, headers, 'الكود').trim() !== '').length;
    readyLabel = 'سجلات بكود رسمي';
  }

  const approvedGovCount = rows.filter((r) => isApprovedGov(getVolunteerGovernorate(r.data, headers))).length;

  const cards = [
    {
      label: 'إجمالي السجلات',
      value: total,
      sub: filteredCount !== total ? `المعروض بعد الفلترة: ${filteredCount}` : 'إجمالي الصفحة الحالية',
      icon: Users,
      accent: 'text-emerald-800 bg-emerald-50 border-emerald-200'
    },
    {
      label: 'تأكيد المقابلة',
      value: confirmedInterviews,
      sub: `${total > 0 ? Math.round((confirmedInterviews / total) * 100) : 0}% من الإجمالي`,
      icon: CheckSquare,
      accent: 'text-sky-800 bg-sky-50 border-sky-200'
    },
    {
      label: readyLabel,
      value: readyCount,
      sub: 'مستوفٍ لكافة الشروط',
      icon: Send,
      accent: 'text-amber-800 bg-amber-50 border-gold-400/50'
    },
    {
      label: 'المحافظات المعتمدة',
      value: approvedGovCount,
      sub: 'القاهرة • الدقهلية • المنيا',
      icon: MapPin,
      accent: 'text-emerald-900 bg-gold-50 border-gold-200'
    }
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.label}
            className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex items-center justify-between gap-3"
          >
            <div>
              <div className="text-xs font-bold text-slate-500">{c.label}</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{c.value}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{c.sub}</div>
            </div>
            <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${c.accent}`}>
              <Icon className="w-5 h-5" />
            </div>
          </div>
        );
      })}
    </div>
  );
};
