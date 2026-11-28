import { CONFIG } from '../config.js';
import { getField, normalizeArabic } from './formatters.js';

export const SHEET_TO_PERMISSION_KEY = {
  [CONFIG.SHEETS.FORM]: 'form',
  [CONFIG.SHEETS.ACCEPTED]: 'accepted',
  [CONFIG.SHEETS.REJECTED]: 'rejected',
  [CONFIG.SHEETS.POSTPONED]: 'postponed',
  [CONFIG.SHEETS.ARCHIVE]: 'archive'
};

export function isOwner(user) {
  return normalizeArabic(user?.role) === normalizeArabic('مالك النظام');
}

export function isVolunteerManager(user) {
  return normalizeArabic(user?.role) === normalizeArabic('مسؤول التطوع');
}

export function isDepartmentManager(user) {
  return normalizeArabic(user?.role) === normalizeArabic('مسؤول إدارة');
}

export function canManageUsers(user) {
  return isOwner(user) || isVolunteerManager(user);
}

export function canAccessSheet(user, sheetName) {
  if (!user) return false;
  if (isOwner(user)) return true;
  const key = SHEET_TO_PERMISSION_KEY[sheetName];
  if (!key) return false;
  return Boolean(user.permissions?.[key]);
}

export function canEditDecision(user) {
  if (!user) return false;
  if (isOwner(user)) return true;
  return Boolean(user.permissions?.editDecision);
}

export function canBatchTransfer(user) {
  if (!user) return false;
  if (isOwner(user)) return true;
  return Boolean(user.permissions?.batchTransfer);
}

export function canExportToDept(user) {
  if (!user) return false;
  if (isOwner(user)) return true;
  return Boolean(user.permissions?.exportToDept);
}

/**
 * تصفية الصفوف تلقائياً لمسؤول الإدارة بحيث يرى البيانات التابعة لإدارته فقط
 */
export function filterRowsForUser(user, rows, headers) {
  if (!user || isOwner(user)) return rows;
  if (!isDepartmentManager(user)) return rows;

  const userDept = normalizeArabic(user.department);
  if (!userDept || userDept === normalizeArabic('الكل')) return rows;

  return rows.filter((entry) => {
    const rowDept = normalizeArabic(getField(entry.data, headers, 'الادارة التابع لها'));
    return rowDept === userDept;
  });
}

/**
 * التأكد من أن الصف ينتمي لإدارة مسؤول الإدارة قبل السماح بتعديله
 */
export function assertRowAccessForUser(user, rowData, headers) {
  if (!user || isOwner(user)) return;
  if (!isDepartmentManager(user)) return;
  const userDept = normalizeArabic(user.department);
  if (!userDept || userDept === normalizeArabic('الكل')) return;
  const rowDept = normalizeArabic(getField(rowData, headers, 'الادارة التابع لها'));
  if (rowDept !== userDept) {
    const err = new Error('غير مسموح بالوصول إلى متطوع خارج إدارتك المحددة.');
    err.statusCode = 403;
    throw err;
  }
}

const DECISION_FIELDS_NORM = new Set([
  normalizeArabic('الحالة'),
  normalizeArabic('السبب'),
  normalizeArabic('تأكيد القرار'),
  normalizeArabic('الادارة التابع لها'),
  normalizeArabic('تم')
]);

const EXPORT_FLAG_FIELDS_NORM = new Set([
  normalizeArabic('ارسال الى أدارة التطوع'),
  normalizeArabic('ارسال الى ادارة التطوع')
]);

/**
 * تصفية الحقول المسموح تعديلها حسب صلاحية تعديل القرار وصلاحية الترحيل للإدارة
 */
export function sanitizeUpdatesForUser(user, updates) {
  const allowDecision = canEditDecision(user);
  const allowExport = canExportToDept(user);
  const safe = {};
  for (const [k, v] of Object.entries(updates || {})) {
    const normKey = normalizeArabic(k);
    if (EXPORT_FLAG_FIELDS_NORM.has(normKey)) {
      if (allowExport) safe[k] = v;
      continue;
    }
    if (DECISION_FIELDS_NORM.has(normKey)) {
      if (allowDecision) safe[k] = v;
      continue;
    }
    safe[k] = v;
  }
  return safe;
}
