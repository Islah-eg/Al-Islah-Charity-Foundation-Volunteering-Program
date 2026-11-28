import { CONFIG } from '../config.js';

export function normalizeArabic(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

export function toBool(val) {
  if (val === true) return true;
  if (val === false || val === null || val === undefined) return false;
  const s = normalizeArabic(String(val)).toLowerCase();
  return s === 'true' || s === 'نعم' || s === 'تم' || s === '1' || s === 'yes' || s === '✓' || s === 'مفعل' || s === 'نشط';
}

export function formatCleanTime(val) {
  if (val === null || val === undefined || val === '') return '';

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Cairo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).formatToParts(val);
    const hour = parts.find((p) => p.type === 'hour')?.value || '12';
    const minute = parts.find((p) => p.type === 'minute')?.value || '00';
    const dayPeriod = parts.find((p) => p.type === 'dayPeriod')?.value || 'AM';
    return `${hour}:${minute} ${dayPeriod === 'PM' ? 'م' : 'ص'}`;
  }

  const str = String(val).trim();
  if (!str) return '';

  if (str.includes('1899') || /^\d{4}-\d{2}-\d{2}T/.test(str)) {
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
      return formatCleanTime(parsed);
    }
  }

  const m24 = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m24) {
    const h = parseInt(m24[1], 10);
    const m = m24[2];
    const period = h >= 12 ? 'م' : 'ص';
    let hh = h % 12;
    if (hh === 0) hh = 12;
    return `${String(hh).padStart(2, '0')}:${m} ${period}`;
  }

  const m12 = str.match(/^(\d{1,2}):(\d{2})\s*(ص|م|AM|PM|am|pm)$/i);
  if (m12) {
    let hr = parseInt(m12[1], 10);
    const mn = m12[2];
    const rawP = m12[3].toUpperCase();
    const arP = rawP === 'PM' || rawP === 'م' ? 'م' : 'ص';
    if (hr === 0) hr = 12;
    if (hr > 12) hr = hr % 12;
    return `${String(hr).padStart(2, '0')}:${mn} ${arP}`;
  }

  return str;
}

export function formatCleanDate(val) {
  if (val === null || val === undefined || val === '') return '';

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    if (val.getFullYear() <= 1900) return '';
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}/${m}/${d}`;
  }

  const str = String(val).trim();
  if (!str) return '';

  const mIso = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (mIso) {
    return `${mIso[1]}/${String(parseInt(mIso[2], 10)).padStart(2, '0')}/${String(parseInt(mIso[3], 10)).padStart(2, '0')}`;
  }

  const mDmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (mDmy) {
    return `${mDmy[3]}/${String(parseInt(mDmy[2], 10)).padStart(2, '0')}/${String(parseInt(mDmy[1], 10)).padStart(2, '0')}`;
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() > 1900) {
    return formatCleanDate(parsed);
  }

  return str;
}

export function findMatchingHeader(headers, targetName) {
  for (const h of headers) {
    if (String(h).trim() === String(targetName).trim()) return h;
  }
  const normTarget = normalizeArabic(targetName);
  for (const h of headers) {
    if (normalizeArabic(h) === normTarget) return h;
  }
  return null;
}

export function getField(rowObj, headers, fieldName) {
  if (Object.prototype.hasOwnProperty.call(rowObj, fieldName)) {
    return rowObj[fieldName];
  }
  const matched = findMatchingHeader(headers, fieldName);
  if (matched && Object.prototype.hasOwnProperty.call(rowObj, matched)) {
    return rowObj[matched];
  }
  return '';
}

export function setField(rowObj, headers, fieldName, value) {
  const matched = findMatchingHeader(headers, fieldName);
  if (matched) {
    rowObj[matched] = value;
    return true;
  }
  rowObj[fieldName] = value;
  return false;
}

export function formatCellForRead(headerName, val) {
  const norm = normalizeArabic(headerName);
  if (norm === normalizeArabic('الوقت من') || norm === normalizeArabic('الوقت الى')) {
    return formatCleanTime(val);
  }
  if (
    norm === normalizeArabic('تاريخ التواصل الاول') ||
    norm === normalizeArabic('تاريخ التواصل الثانى') ||
    norm === normalizeArabic('تاريخ التواصل الثاني') ||
    norm === normalizeArabic('طابع زمني') ||
    norm === normalizeArabic('تاريخ الترحيل')
  ) {
    return formatCleanDate(val);
  }
  if (
    norm === normalizeArabic('تأكيد المقابلة') ||
    norm === normalizeArabic('تم') ||
    norm === normalizeArabic('ارسال الى أدارة التطوع') ||
    norm === normalizeArabic('ارسال الى ادارة التطوع')
  ) {
    return toBool(val);
  }
  return val === null || val === undefined ? '' : val;
}

export function prepareCellForWrite(headerName, val) {
  const norm = normalizeArabic(headerName);
  if (norm === normalizeArabic('الوقت من') || norm === normalizeArabic('الوقت الى')) {
    return formatCleanTime(val);
  }
  if (
    norm === normalizeArabic('تاريخ التواصل الاول') ||
    norm === normalizeArabic('تاريخ التواصل الثانى') ||
    norm === normalizeArabic('تاريخ التواصل الثاني')
  ) {
    return formatCleanDate(val);
  }
  if (
    norm === normalizeArabic('ارسال الى أدارة التطوع') ||
    norm === normalizeArabic('ارسال الى ادارة التطوع')
  ) {
    return toBool(val) ? 'نعم' : 'لا';
  }
  if (
    norm === normalizeArabic('تأكيد المقابلة') ||
    norm === normalizeArabic('تم')
  ) {
    return toBool(val);
  }
  return val === null || val === undefined ? '' : val;
}

export function findGovernorateHeader(headers) {
  const aliases = CONFIG.GOVERNORATE_HEADERS || ['المحافظة', 'المحافظة التي ترغب للتطوع بها'];
  for (const alias of aliases) {
    const matched = findMatchingHeader(headers || [], alias);
    if (matched) return matched;
  }
  return null;
}

export function getGovernorateValue(rowObj, headers) {
  const aliases = CONFIG.GOVERNORATE_HEADERS || ['المحافظة', 'المحافظة التي ترغب للتطوع بها'];
  const hdrs = headers || Object.keys(rowObj || {});
  for (const alias of aliases) {
    const val = String(getField(rowObj || {}, hdrs, alias) || '').trim();
    if (val) return val;
  }
  return '';
}

export function getGovernorateCode(govName) {
  const norm = normalizeArabic(govName);
  if (!norm) return '';
  for (const [k, code] of Object.entries(CONFIG.GOVERNORATE_CODES)) {
    if (normalizeArabic(k) === norm) return code;
  }
  return '';
}

export function isApprovedGovernorate(govName) {
  const norm = normalizeArabic(govName);
  if (!norm) return false;
  return CONFIG.APPROVED_GOVERNORATES.some((g) => normalizeArabic(g) === norm);
}

export function isValidStatus(status) {
  const norm = normalizeArabic(status);
  return CONFIG.VALID_STATUSES.find((s) => normalizeArabic(s) === norm) || '';
}

export function hasDecisionConfirmation(val) {
  if (val === true) return true;
  if (val === false || val === null || val === undefined) return false;
  return String(val).trim() !== '';
}

export function buildDetailsText(rowObj, headers) {
  const excludedNorms = new Set([
    ...CONFIG.EXTERNAL_DIRECT_FIELDS.map(normalizeArabic),
    normalizeArabic('تم'),
    normalizeArabic('ارسال الى أدارة التطوع'),
    normalizeArabic('ارسال الى ادارة التطوع'),
    normalizeArabic('تفاصيل')
  ]);

  const lines = [];
  for (const h of headers) {
    if (!h || excludedNorms.has(normalizeArabic(h))) continue;
    let val = rowObj[h];
    if (val === true) val = 'نعم';
    if (val === false) val = 'لا';
    const strVal = val === null || val === undefined ? '' : String(val).trim();
    if (strVal !== '') {
      lines.push(`${h}: ${strVal}`);
    }
  }
  return lines.join('\n');
}
