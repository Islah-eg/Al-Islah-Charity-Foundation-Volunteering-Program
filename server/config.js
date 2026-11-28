import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

function resolveSyncMode() {
  const explicit = (process.env.SYNC_MODE || '').trim().toLowerCase();
  if (explicit === 'gas' && process.env.GAS_WEBAPP_URL) return 'gas';
  if (
    explicit === 'sheets_api' &&
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
    process.env.GOOGLE_PRIVATE_KEY
  ) {
    return 'sheets_api';
  }
  if (!explicit) {
    if (process.env.GAS_WEBAPP_URL) return 'gas';
    if (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY) {
      return 'sheets_api';
    }
  }
  return 'local';
}

export const CONFIG = {
  PORT: Number(process.env.PORT || 3000),
  SYNC_MODE: resolveSyncMode(),
  GAS_WEBAPP_URL: (process.env.GAS_WEBAPP_URL || '').trim(),
  GAS_API_SECRET: (process.env.GAS_API_SECRET || 'ELISLAH_CHANGE_ME_SECRET_KEY_2026').trim(),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '').trim(),
  GOOGLE_PRIVATE_KEY: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim(),

  // معرفات الشيتات تبقى سرية داخل الخادم فقط ولا تُرسل أبداً إلى المتصفح
  PRIMARY_SPREADSHEET_ID: (
    process.env.PRIMARY_SPREADSHEET_ID || '17V-G4ZKEZb3SnmeqYrD7KZn0mJ2ftNqI28sqyZLjhFk'
  ).trim(),
  EXTERNAL_SPREADSHEET_ID: (
    process.env.EXTERNAL_SPREADSHEET_ID || '1LPAbUBP_IPgGlU8SOYR20-bsKlUV91QmcXGY37WsBWI'
  ).trim(),

  SESSION_SECRET: (
    process.env.SESSION_SECRET || 'elislah-volunteer-session-secret-change-in-prod-2026'
  ).trim(),
  SESSION_COOKIE_NAME: 'elislah_session',
  SESSION_TTL_MS: 12 * 60 * 60 * 1000, // 12 ساعة

  DEFAULT_OWNER: {
    name: 'أيمن (مدير النظام)',
    username: 'ayman',
    password: 'a2322',
    role: 'مالك النظام',
    department: 'الكل'
  },

  SHEETS: {
    FORM: 'استمارة تطوع',
    ACCEPTED: 'قبول',
    REJECTED: 'رفض',
    POSTPONED: 'تأجيل',
    ARCHIVE: 'سجل ادارة التطوع',
    PERMISSIONS: 'المستخدمين والصلاحيات'
  },

  EXTERNAL_SHEETS: {
    MAIN_VOLUNTEERING: 'ادارة التطوع'
  },

  OPERATIONAL_SHEETS: [
    'استمارة تطوع',
    'قبول',
    'رفض',
    'تأجيل',
    'سجل ادارة التطوع'
  ],

  VALID_STATUSES: ['قبول', 'رفض', 'تأجيل'],

  APPROVED_GOVERNORATES: ['القاهرة', 'الدقهلية', 'المنيا'],

  GOVERNORATE_HEADERS: ['المحافظة', 'المحافظة التي ترغب للتطوع بها'],

  APPROVED_DEPARTMENTS: [
    'الأبحاث',
    'الطبية',
    'المركبات',
    'العلاقات العامة',
    'التسويق',
    'المشتريات',
    'المشروعات الصغيرة',
    'الخدمات'
  ],

  GOVERNORATE_CODES: {
    'القاهرة': '1',
    'الاسكندرية': '2',
    'الإسكندرية': '2',
    'بورسعيد': '3',
    'السويس': '4',
    'دمياط': '11',
    'الدقهلية': '12',
    'الشرقية': '13',
    'القليوبية': '14',
    'كفر الشيخ': '15',
    'الغربية': '16',
    'المنوفية': '17',
    'البحيرة': '18',
    'الاسماعيلية': '19',
    'الإسماعيلية': '19',
    'الجيزة': '21',
    'بني سويف': '22',
    'الفيوم': '23',
    'المنيا': '24',
    'اسيوط': '25',
    'أسيوط': '25',
    'سوهاج': '26',
    'قنا': '27',
    'اسوان': '28',
    'أسوان': '28',
    'الاقصر': '29',
    'الأقصر': '29',
    'البحر الاحمر': '31',
    'البحر الأحمر': '31',
    'الوادي الجديد': '32',
    'مطروح': '33',
    'شمال سيناء': '34',
    'جنوب سيناء': '35'
  },

  PERMISSION_HEADERS: [
    'الاسم',
    'اسم المستخدم',
    'كلمة المرور',
    'الدور الوظيفي',
    'الإدارة المحددة',
    'صلاحية استمارة تطوع',
    'صلاحية قبول',
    'صلاحية رفض',
    'صلاحية تأجيل',
    'صلاحية سجل ادارة التطوع',
    'صلاحية تعديل القرار والحالة',
    'صلاحية النقل الجماعي',
    'صلاحية الترحيل للإدارة',
    'حالة الحساب'
  ],

  EXTERNAL_DIRECT_FIELDS: [
    'الاسم',
    'رقم الهاتف',
    'رقم الواتساب',
    'عنوان البريد الإلكتروني',
    'الكود',
    'الحالة',
    'السبب',
    'الادارة التابع لها',
    'الأيام المتاحة للتطوع',
    'الوقت من',
    'الوقت الى'
  ]
};
