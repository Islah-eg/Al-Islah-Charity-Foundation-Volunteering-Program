/**
 * 02_Formatters.gs
 * دوال التنسيق النظيف للتوقيت (بدون 1899) والتاريخ (yyyy/MM/dd) وتوحيد النصوص العربية
 */

/**
 * توحيد النص العربي للمقارنة المرنة للعناوين والمحافظات والإدارات
 */
function normalizeArabic_(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '') // إزالة التشكيل
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

/**
 * تحويل القيم المنطقية من الشيت (boolean أو نص)
 */
function toBool_(val) {
  if (val === true) return true;
  if (val === false || val === null || val === undefined) return false;
  var s = normalizeArabic_(String(val)).toLowerCase();
  return s === 'true' || s === 'نعم' || s === 'تم' || s === '1' || s === 'yes' || s === '✓' || s === 'مفعل' || s === 'نشط';
}

/**
 * تنسيق الوقت كنص نظيف (مثل 02:00 م) ومنع ظهور سنة 1899 نهائياً
 */
function formatCleanTime_(val, timeZone) {
  if (val === null || val === undefined || val === '') return '';
  var tz = timeZone || Session.getScriptTimeZone() || 'Africa/Cairo';

  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    var hours = Number(Utilities.formatDate(val, tz, 'H'));
    var mins = Utilities.formatDate(val, tz, 'mm');
    var period = hours >= 12 ? 'م' : 'ص';
    var h12 = hours % 12;
    if (h12 === 0) h12 = 12;
    var hStr = (h12 < 10 ? '0' : '') + h12;
    return hStr + ':' + mins + ' ' + period;
  }

  var str = String(val).trim();
  if (!str) return '';

  // معالجة صيغ ISO أو نصوص تحتوي على 1899
  if (str.indexOf('1899') !== -1 || /^\d{4}-\d{2}-\d{2}T/.test(str)) {
    var parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      return formatCleanTime_(parsed, tz);
    }
  }

  // معالجة صيغة 24 ساعة مثل 14:30 أو 09:05
  var m24 = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m24) {
    var h = parseInt(m24[1], 10);
    var m = m24[2];
    var p = h >= 12 ? 'م' : 'ص';
    var hh = h % 12;
    if (hh === 0) hh = 12;
    return (hh < 10 ? '0' : '') + hh + ':' + m + ' ' + p;
  }

  // معالجة صيغة 12 ساعة مع AM/PM أو ص/م
  var m12 = str.match(/^(\d{1,2}):(\d{2})\s*(ص|م|AM|PM|am|pm)$/i);
  if (m12) {
    var hr = parseInt(m12[1], 10);
    var mn = m12[2];
    var rawP = m12[3].toUpperCase();
    var arP = (rawP === 'PM' || rawP === 'م') ? 'م' : 'ص';
    if (hr === 0) hr = 12;
    if (hr > 12) hr = hr % 12;
    return (hr < 10 ? '0' : '') + hr + ':' + mn + ' ' + arP;
  }

  return str;
}

/**
 * تنسيق التاريخ بصيغة yyyy/MM/dd
 */
function formatCleanDate_(val, timeZone) {
  if (val === null || val === undefined || val === '') return '';
  var tz = timeZone || Session.getScriptTimeZone() || 'Africa/Cairo';

  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    if (val.getFullYear() <= 1900) return '';
    return Utilities.formatDate(val, tz, 'yyyy/MM/dd');
  }

  var str = String(val).trim();
  if (!str) return '';

  // تحويل YYYY-MM-DD إلى yyyy/MM/dd
  var mIso = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (mIso) {
    var y = mIso[1];
    var mo = ('0' + parseInt(mIso[2], 10)).slice(-2);
    var d = ('0' + parseInt(mIso[3], 10)).slice(-2);
    return y + '/' + mo + '/' + d;
  }

  // تحويل DD/MM/YYYY أو DD-MM-YYYY إلى yyyy/MM/dd
  var mDmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (mDmy) {
    var dd = ('0' + parseInt(mDmy[1], 10)).slice(-2);
    var mm = ('0' + parseInt(mDmy[2], 10)).slice(-2);
    var yy = mDmy[3];
    return yy + '/' + mm + '/' + dd;
  }

  var parsed = new Date(str);
  if (!isNaN(parsed.getTime()) && parsed.getFullYear() > 1900) {
    return Utilities.formatDate(parsed, tz, 'yyyy/MM/dd');
  }

  return str;
}

/**
 * تنسيق القيمة حسب نوع العمود عند القراءة
 */
function formatCellForRead_(headerName, val, timeZone) {
  var norm = normalizeArabic_(headerName);
  if (norm === normalizeArabic_('الوقت من') || norm === normalizeArabic_('الوقت الى')) {
    return formatCleanTime_(val, timeZone);
  }
  if (
    norm === normalizeArabic_('تاريخ التواصل الاول') ||
    norm === normalizeArabic_('تاريخ التواصل الثانى') ||
    norm === normalizeArabic_('تاريخ التواصل الثاني') ||
    norm === normalizeArabic_('طابع زمني')
  ) {
    return formatCleanDate_(val, timeZone);
  }
  if (
    norm === normalizeArabic_('تأكيد المقابلة') ||
    norm === normalizeArabic_('تم') ||
    norm === normalizeArabic_('ارسال الى أدارة التطوع') ||
    norm === normalizeArabic_('ارسال الى ادارة التطوع')
  ) {
    return toBool_(val);
  }
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    if (val.getFullYear() <= 1900) {
      return formatCleanTime_(val, timeZone);
    }
    return Utilities.formatDate(val, timeZone || 'Africa/Cairo', 'yyyy/MM/dd');
  }
  return val === null || val === undefined ? '' : val;
}

/**
 * تجهيز القيمة للكتابة في الشيت بحيث يحفظ الوقت كنص نظيف بدون 1899 والتاريخ بصيغة yyyy/MM/dd
 */
function prepareCellForWrite_(headerName, val) {
  var norm = normalizeArabic_(headerName);
  if (norm === normalizeArabic_('الوقت من') || norm === normalizeArabic_('الوقت الى')) {
    var cleanTime = formatCleanTime_(val);
    return cleanTime;
  }
  if (
    norm === normalizeArabic_('تاريخ التواصل الاول') ||
    norm === normalizeArabic_('تاريخ التواصل الثانى') ||
    norm === normalizeArabic_('تاريخ التواصل الثاني')
  ) {
    return formatCleanDate_(val);
  }
  if (
    norm === normalizeArabic_('ارسال الى أدارة التطوع') ||
    norm === normalizeArabic_('ارسال الى ادارة التطوع')
  ) {
    return toBool_(val) ? 'نعم' : 'لا';
  }
  if (
    norm === normalizeArabic_('تأكيد المقابلة') ||
    norm === normalizeArabic_('تم')
  ) {
    return toBool_(val);
  }
  return val === null || val === undefined ? '' : val;
}

/**
 * استخراج اسم المحافظة من عمود "المحافظة" أو "المحافظة التي ترغب للتطوع بها"
 */
function getGovernorateValue_(rowObj, headers) {
  var aliases = CONFIG.GOVERNORATE_HEADERS || ['المحافظة', 'المحافظة التي ترغب للتطوع بها'];
  for (var i = 0; i < aliases.length; i++) {
    var val = String(getField_(rowObj, headers || Object.keys(rowObj), aliases[i]) || '').trim();
    if (val) return val;
  }
  return '';
}

/**
 * استخراج كود المحافظة الرسمي
 */
function getGovernorateCode_(govName) {
  var norm = normalizeArabic_(govName);
  if (!norm) return '';
  var keys = Object.keys(CONFIG.GOVERNORATE_CODES);
  for (var i = 0; i < keys.length; i++) {
    if (normalizeArabic_(keys[i]) === norm) {
      return CONFIG.GOVERNORATE_CODES[keys[i]];
    }
  }
  return '';
}

/**
 * التحقق مما إذا كانت المحافظة ضمن المحافظات المعتمدة للترحيل
 */
function isApprovedGovernorate_(govName) {
  var norm = normalizeArabic_(govName);
  if (!norm) return false;
  for (var i = 0; i < CONFIG.APPROVED_GOVERNORATES.length; i++) {
    if (normalizeArabic_(CONFIG.APPROVED_GOVERNORATES[i]) === norm) {
      return true;
    }
  }
  return false;
}
