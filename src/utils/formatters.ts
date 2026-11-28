export function normalizeArabic(text: unknown): string {
  if (text === null || text === undefined) return '';
  return String(text)
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

export function toBool(val: unknown): boolean {
  if (val === true) return true;
  if (val === false || val === null || val === undefined) return false;
  const s = normalizeArabic(String(val)).toLowerCase();
  return s === 'true' || s === 'نعم' || s === 'تم' || s === '1' || s === 'yes' || s === '✓' || s === 'مفعل' || s === 'نشط';
}

export function getRowValue(row: Record<string, unknown>, headers: string[], fieldName: string): string {
  if (Object.prototype.hasOwnProperty.call(row, fieldName)) {
    const v = row[fieldName];
    return v === null || v === undefined ? '' : String(v);
  }
  const norm = normalizeArabic(fieldName);
  const matched = headers.find((h) => normalizeArabic(h) === norm);
  if (matched && Object.prototype.hasOwnProperty.call(row, matched)) {
    const v = row[matched];
    return v === null || v === undefined ? '' : String(v);
  }
  return '';
}

export function getRowBool(row: Record<string, unknown>, headers: string[], fieldName: string): boolean {
  if (Object.prototype.hasOwnProperty.call(row, fieldName)) {
    return toBool(row[fieldName]);
  }
  const norm = normalizeArabic(fieldName);
  const matched = headers.find((h) => normalizeArabic(h) === norm);
  if (matched) return toBool(row[matched]);
  return false;
}

/**
 * تحويل yyyy/MM/dd إلى YYYY-MM-DD لاستخدامه في input[type=date]
 */
export function sheetDateToInput(val: string): string {
  if (!val) return '';
  const m = String(val).trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!m) return '';
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

/**
 * تحويل YYYY-MM-DD إلى yyyy/MM/dd للحفظ في الشيت
 */
export function inputDateToSheet(val: string): string {
  if (!val) return '';
  const m = String(val).trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!m) return val;
  return `${m[1]}/${m[2].padStart(2, '0')}/${m[3].padStart(2, '0')}`;
}

/**
 * تنسيق الوقت كنص عربي نظيف بدون 1899
 */
export function cleanTimeDisplay(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  const str = String(val).trim();
  if (!str) return '';
  if (str.includes('1899') || /^\d{4}-\d{2}-\d{2}T/.test(str)) {
    const d = new Date(str);
    if (!Number.isNaN(d.getTime())) {
      const h24 = d.getHours();
      const mins = String(d.getMinutes()).padStart(2, '0');
      const period = h24 >= 12 ? 'م' : 'ص';
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      return `${String(h12).padStart(2, '0')}:${mins} ${period}`;
    }
  }
  return str;
}

export function parseTimeParts(val: string): { hour: string; minute: string; period: 'ص' | 'م' } {
  const clean = cleanTimeDisplay(val);
  const m = clean.match(/^(\d{1,2}):(\d{2})\s*(ص|م|AM|PM|am|pm)?$/i);
  if (!m) return { hour: '', minute: '00', period: 'م' };
  let h = parseInt(m[1], 10);
  const min = m[2];
  let period: 'ص' | 'م' = 'م';
  if (m[3]) {
    const p = m[3].toUpperCase();
    period = p === 'ص' || p === 'AM' ? 'ص' : 'م';
  } else if (h >= 12) {
    period = 'م';
    if (h > 12) h -= 12;
  } else {
    period = 'ص';
    if (h === 0) h = 12;
  }
  return {
    hour: String(h).padStart(2, '0'),
    minute: min,
    period
  };
}

export function buildTimeText(hour: string, minute: string, period: 'ص' | 'م'): string {
  if (!hour) return '';
  return `${hour.padStart(2, '0')}:${(minute || '00').padStart(2, '0')} ${period}`;
}

export function isApprovedGov(gov: string): boolean {
  const norm = normalizeArabic(gov);
  return ['القاهرة', 'الدقهلية', 'المنيا'].some((g) => normalizeArabic(g) === norm);
}

export const GOVERNORATE_HEADER_ALIASES = ['المحافظة', 'المحافظة التي ترغب للتطوع بها'];

export const GOVERNORATE_OPTIONS = ['القاهرة', 'الدقهلية', 'المنيا', 'أخرى'];

export function getVolunteerGovernorate(row: Record<string, unknown>, headers: string[]): string {
  for (const alias of GOVERNORATE_HEADER_ALIASES) {
    const val = getRowValue(row, headers, alias).trim();
    if (val) return val;
  }
  return '';
}

export const FOLLOWUP_FIELD_NAMES = [
  'تاريخ التواصل الاول',
  'الرد 1',
  'تاريخ التواصل الثانى',
  'الرد 2',
  'الأيام المتاحة للتطوع',
  'الوقت من',
  'الوقت الى',
  'الحالة',
  'السبب',
  'تأكيد المقابلة',
  'تأكيد القرار',
  'الادارة التابع لها',
  'ارسال الى أدارة التطوع'
];

export const COMMON_DEPARTMENTS = [
  'الأبحاث',
  'الطبية',
  'المركبات',
  'العلاقات العامة',
  'التسويق',
  'المشتريات',
  'المشروعات الصغيرة',
  'الخدمات'
];

export const VOLUNTEER_DAYS = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
