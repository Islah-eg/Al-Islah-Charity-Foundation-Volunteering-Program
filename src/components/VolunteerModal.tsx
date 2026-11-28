import React, { useMemo, useState } from 'react';
import {
  X,
  Save,
  ArrowLeftRight,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Clock,
  FileText,
  ShieldAlert,
  Loader2,
  MessageSquare
} from 'lucide-react';
import type { OperationalSheetName, VolunteerRow } from '../types';
import {
  COMMON_DEPARTMENTS,
  FOLLOWUP_FIELD_NAMES,
  GOVERNORATE_HEADER_ALIASES,
  GOVERNORATE_OPTIONS,
  VOLUNTEER_DAYS,
  buildTimeText,
  cleanTimeDisplay,
  getRowBool,
  getRowValue,
  getVolunteerGovernorate,
  inputDateToSheet,
  normalizeArabic,
  parseTimeParts,
  sheetDateToInput
} from '../utils/formatters';

interface VolunteerModalProps {
  sheetName: OperationalSheetName;
  headers: string[];
  row: VolunteerRow;
  canEditDecision: boolean;
  canExportToDept: boolean;
  onClose: () => void;
  onSave: (rowIndex: number, updates: Record<string, unknown>) => Promise<void>;
  onTransferToDepartment: (rowIndex: number, updates: Record<string, unknown>) => Promise<void>;
}

const HOURS_12 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const MINUTES = ['00', '15', '30', '45'];

function normalizeSelectGovernorate(rawGov: string): string {
  const norm = normalizeArabic(rawGov);
  const found = GOVERNORATE_OPTIONS.find((opt) => normalizeArabic(opt) === norm);
  return found || rawGov.trim();
}

function TimePickerClean({
  label,
  value,
  onChange
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const parsed = useMemo(() => parseTimeParts(value), [value]);

  const handlePart = (part: 'hour' | 'minute' | 'period', val: string) => {
    const nextHour = part === 'hour' ? val : parsed.hour || '02';
    const nextMin = part === 'minute' ? val : parsed.minute || '00';
    const nextPeriod = (part === 'period' ? val : parsed.period) as 'ص' | 'م';
    if (!nextHour) {
      onChange('');
      return;
    }
    onChange(buildTimeText(nextHour, nextMin, nextPeriod));
  };

  return (
    <div>
      <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
        <Clock className="w-3.5 h-3.5 text-emerald-700" />
        <span>{label}</span>
      </label>
      <div className="flex items-center gap-1.5">
        <select
          value={parsed.hour}
          onChange={(e) => handlePart('hour', e.target.value)}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
        >
          <option value="">الساعة</option>
          {HOURS_12.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <select
          value={parsed.minute}
          onChange={(e) => handlePart('minute', e.target.value)}
          disabled={!parsed.hour}
          className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-emerald-700 focus:outline-none disabled:opacity-50"
        >
          {MINUTES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={parsed.period}
          onChange={(e) => handlePart('period', e.target.value)}
          disabled={!parsed.hour}
          className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold focus:border-emerald-700 focus:outline-none disabled:opacity-50"
        >
          <option value="ص">ص</option>
          <option value="م">م</option>
        </select>
      </div>
      {value && <div className="text-[11px] text-emerald-800 mt-1 font-semibold">النص المحفوظ: {cleanTimeDisplay(value)}</div>}
    </div>
  );
}

export const VolunteerModal: React.FC<VolunteerModalProps> = ({
  sheetName,
  headers,
  row,
  canEditDecision,
  canExportToDept,
  onClose,
  onSave,
  onTransferToDepartment
}) => {
  const [contact1Date, setContact1Date] = useState(getRowValue(row.data, headers, 'تاريخ التواصل الاول'));
  const [reply1, setReply1] = useState(getRowValue(row.data, headers, 'الرد 1'));
  const [contact2Date, setContact2Date] = useState(getRowValue(row.data, headers, 'تاريخ التواصل الثانى'));
  const [reply2, setReply2] = useState(getRowValue(row.data, headers, 'الرد 2'));
  const [availableDays, setAvailableDays] = useState(getRowValue(row.data, headers, 'الأيام المتاحة للتطوع'));
  const [timeFrom, setTimeFrom] = useState(cleanTimeDisplay(getRowValue(row.data, headers, 'الوقت من')));
  const [timeTo, setTimeTo] = useState(cleanTimeDisplay(getRowValue(row.data, headers, 'الوقت الى')));
  const [status, setStatus] = useState(getRowValue(row.data, headers, 'الحالة'));
  const [reason, setReason] = useState(getRowValue(row.data, headers, 'السبب'));
  const [interviewConfirmed, setInterviewConfirmed] = useState(
    getRowBool(row.data, headers, 'تأكيد المقابلة')
  );
  const [decisionConfirm, setDecisionConfirm] = useState(getRowValue(row.data, headers, 'تأكيد القرار'));
  const [department, setDepartment] = useState(getRowValue(row.data, headers, 'الادارة التابع لها'));
  const [governorate, setGovernorate] = useState(() =>
    normalizeSelectGovernorate(getVolunteerGovernorate(row.data, headers))
  );
  const [sendToDept, setSendToDept] = useState(
    getRowBool(row.data, headers, 'ارسال الى أدارة التطوع')
  );

  const [saving, setSaving] = useState(false);
  const [transferring, setTransferring] = useState(false);

  const isArchive = sheetName === 'سجل ادارة التطوع';
  const isAcceptedSheet = sheetName === 'قبول';
  const canTransferToVolunteerMgmt = isAcceptedSheet && canExportToDept;

  const name = getRowValue(row.data, headers, 'الاسم') || 'متطوع';
  const phone = getRowValue(row.data, headers, 'رقم الهاتف');
  const whatsapp = getRowValue(row.data, headers, 'رقم الواتساب');
  const email = getRowValue(row.data, headers, 'عنوان البريد الإلكتروني');
  const gov = governorate || getVolunteerGovernorate(row.data, headers);
  const code = getRowValue(row.data, headers, 'الكود');

  // استخراج جميع إجابات الاستمارة للعرض الواضح
  const formAnswers = useMemo(() => {
    const excluded = new Set([
      ...FOLLOWUP_FIELD_NAMES.map(normalizeArabic),
      ...GOVERNORATE_HEADER_ALIASES.map(normalizeArabic),
      normalizeArabic('تم'),
      normalizeArabic('الاسم'),
      normalizeArabic('رقم الهاتف'),
      normalizeArabic('رقم الواتساب'),
      normalizeArabic('عنوان البريد الإلكتروني'),
      normalizeArabic('الكود')
    ]);
    return headers
      .filter((h) => h && !excluded.has(normalizeArabic(h)))
      .map((h) => ({
        label: h,
        value: row.data[h] === true ? 'نعم' : row.data[h] === false ? 'لا' : String(row.data[h] ?? '').trim()
      }));
  }, [headers, row]);

  const toggleDayChip = (day: string) => {
    const current = availableDays
      .split(/[،,]+/)
      .map((d) => d.trim())
      .filter(Boolean);
    const exists = current.includes(day);
    const next = exists ? current.filter((d) => d !== day) : [...current, day];
    setAvailableDays(next.join('، '));
  };

  const buildUpdatesPayload = () => {
    const base: Record<string, unknown> = {
      'تاريخ التواصل الاول': contact1Date,
      'الرد 1': reply1,
      'تاريخ التواصل الثانى': contact2Date,
      'الرد 2': reply2,
      'الأيام المتاحة للتطوع': availableDays,
      'الوقت من': cleanTimeDisplay(timeFrom),
      'الوقت الى': cleanTimeDisplay(timeTo),
      'تأكيد المقابلة': interviewConfirmed
    };

    if (canEditDecision) {
      base['الحالة'] = status;
      base['السبب'] = reason;
      base['تأكيد القرار'] = decisionConfirm;
      base['الادارة التابع لها'] = department;
      base['المحافظة'] = governorate;
    }

    if (isAcceptedSheet && canExportToDept) {
      base['ارسال الى أدارة التطوع'] = sendToDept ? 'نعم' : 'لا';
    }

    return base;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(row.rowIndex, buildUpdatesPayload());
    } finally {
      setSaving(false);
    }
  };

  const handleTransferToDepartment = async () => {
    setTransferring(true);
    try {
      await onTransferToDepartment(row.rowIndex, buildUpdatesPayload());
    } finally {
      setTransferring(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl border border-gold-400/30 flex flex-col overflow-hidden">
        {/* رأس البطاقة */}
        <div className="bg-emerald-950 text-white px-6 py-4 flex items-start justify-between gap-4 border-b border-emerald-800">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-extrabold">{name}</h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-800 text-gold-300 border border-gold-400/30 font-bold">
                صفحة: {sheetName}
              </span>
              {code && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-gold-500 text-emerald-950 font-mono font-extrabold">
                  الكود: {code}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-emerald-100/90">
              {phone && (
                <span className="inline-flex items-center gap-1" dir="ltr">
                  <Phone className="w-3.5 h-3.5 text-gold-400" />
                  {phone}
                </span>
              )}
              {whatsapp && (
                <span className="inline-flex items-center gap-1" dir="ltr">
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                  واتساب: {whatsapp}
                </span>
              )}
              {email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-gold-400" />
                  {email}
                </span>
              )}
              {gov && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-gold-400" />
                  {gov}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-emerald-200 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* محتوى البطاقة */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-slate-50">
          {/* العمود الأيمن: كافة إجابات الاستمارة */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-950">
              <FileText className="w-4 h-4 text-emerald-700" />
              <span>إجابات استمارة التطوع</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 max-h-[58vh] overflow-y-auto shadow-sm">
              {formAnswers.map((item) => (
                <div key={item.label} className="border-b border-slate-100 last:border-0 pb-2.5 last:pb-0">
                  <div className="text-[11px] font-bold text-slate-400">{item.label}</div>
                  <div className="text-sm text-slate-800 mt-0.5 whitespace-pre-line font-medium">
                    {item.value || <span className="text-slate-300">غير مدخل</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* العمود الأيسر: حقول المتابعة والقرار */}
          <div className="lg:col-span-7 space-y-4">
            {/* سجل التواصل */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3.5">
              <div className="text-sm font-extrabold text-emerald-950 flex items-center gap-2 border-b border-slate-100 pb-2">
                <Calendar className="w-4 h-4 text-emerald-700" />
                <span>سجل التواصل والمقابلة</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    تاريخ التواصل الأول (yyyy/MM/dd)
                  </label>
                  <input
                    type="date"
                    value={sheetDateToInput(contact1Date)}
                    disabled={isArchive}
                    onChange={(e) => setContact1Date(inputDateToSheet(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                  />
                  {contact1Date && <div className="text-[11px] text-slate-400 mt-0.5">{contact1Date}</div>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الرد 1</label>
                  <input
                    type="text"
                    value={reply1}
                    disabled={isArchive}
                    onChange={(e) => setReply1(e.target.value)}
                    placeholder="ملخص نتيجة التواصل الأول..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    تاريخ التواصل الثاني (yyyy/MM/dd)
                  </label>
                  <input
                    type="date"
                    value={sheetDateToInput(contact2Date)}
                    disabled={isArchive}
                    onChange={(e) => setContact2Date(inputDateToSheet(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                  />
                  {contact2Date && <div className="text-[11px] text-slate-400 mt-0.5">{contact2Date}</div>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الرد 2</label>
                  <input
                    type="text"
                    value={reply2}
                    disabled={isArchive}
                    onChange={(e) => setReply2(e.target.value)}
                    placeholder="ملخص نتيجة التواصل الثاني..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              {/* الأيام المتاحة */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">الأيام المتاحة للتطوع</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {VOLUNTEER_DAYS.map((day) => {
                    const active = availableDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        disabled={isArchive}
                        onClick={() => toggleDayChip(day)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={availableDays}
                  disabled={isArchive}
                  onChange={(e) => setAvailableDays(e.target.value)}
                  placeholder="أو اكتب الأيام المتاحة مباشرة..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                />
              </div>

              {/* الوقت من / إلى بدون 1899 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <TimePickerClean label="الوقت من" value={timeFrom} onChange={setTimeFrom} />
                <TimePickerClean label="الوقت إلى" value={timeTo} onChange={setTimeTo} />
              </div>
            </div>

            {/* القرار والإدارة */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-sm font-extrabold text-emerald-950">القرار والتوجيه الإداري</span>
                {!canEditDecision && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    تعديل القرار مقيّد حسب صلاحياتك
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الحالة</label>
                  <select
                    value={status}
                    disabled={!canEditDecision || isArchive}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold focus:border-emerald-700 focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="">-- اختر الحالة --</option>
                    <option value="قبول">قبول</option>
                    <option value="رفض">رفض</option>
                    <option value="تأجيل">تأجيل</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الإدارة التابع لها</label>
                  <select
                    value={department}
                    disabled={!canEditDecision || isArchive}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold focus:border-emerald-700 focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="">-- اختر الإدارة --</option>
                    {department && !COMMON_DEPARTMENTS.includes(department) && (
                      <option value={department}>{department}</option>
                    )}
                    {COMMON_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المحافظة</label>
                  <select
                    value={governorate}
                    disabled={!canEditDecision || isArchive}
                    onChange={(e) => setGovernorate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold focus:border-emerald-700 focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="">-- اختر المحافظة --</option>
                    {governorate &&
                      !GOVERNORATE_OPTIONS.some((opt) => normalizeArabic(opt) === normalizeArabic(governorate)) && (
                        <option value={governorate}>{governorate}</option>
                      )}
                    {GOVERNORATE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">السبب / ملاحظات التقييم</label>
                <textarea
                  rows={2}
                  value={reason}
                  disabled={!canEditDecision || isArchive}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="اكتب سبب القبول أو الرفض أو التأجيل بوضوح..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none disabled:bg-slate-100"
                />
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={interviewConfirmed}
                  disabled={isArchive}
                  onChange={(e) => setInterviewConfirmed(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-700 focus:ring-emerald-600"
                />
                <span className="text-xs font-bold text-slate-800">تأكيد المقابلة (تم حضور / تأكيد المقابلة)</span>
              </label>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">تأكيد القرار</label>
                <input
                  type="text"
                  value={decisionConfirm}
                  disabled={!canEditDecision || isArchive}
                  onChange={(e) => setDecisionConfirm(e.target.value)}
                  placeholder="مثال: معتمد من اللجنة"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none disabled:bg-slate-100"
                />
              </div>

              {isAcceptedSheet && canExportToDept && (
                <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sendToDept}
                    disabled={isArchive}
                    onChange={(e) => setSendToDept(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-700 focus:ring-emerald-600"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    إرسال إلى إدارة التطوع (تجهيز للنقل الجماعي)
                  </span>
                </label>
              )}
            </div>
          </div>
        </form>

        {/* شريط الأزرار السفلي */}
        <div className="bg-white px-6 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            إغلاق
          </button>

          {!isArchive && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || transferring}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white px-5 py-2.5 text-xs font-bold shadow-sm transition cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>حفظ وتأكيد</span>
              </button>

              {canTransferToVolunteerMgmt && (
                <button
                  type="button"
                  onClick={handleTransferToDepartment}
                  disabled={saving || transferring}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0f4c81] hover:bg-[#0b3a63] disabled:opacity-60 text-white border border-[#0a3254] px-5 py-2.5 text-xs font-bold shadow-sm transition cursor-pointer"
                >
                  {transferring ? (
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                  ) : (
                    <ArrowLeftRight className="w-4 h-4 text-white" />
                  )}
                  <span>نقل لإدارة التطوع</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
