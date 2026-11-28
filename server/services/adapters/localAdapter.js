import fs from 'node:fs';
import path from 'node:path';
import { CONFIG, ROOT_DIR } from '../../config.js';
import {
  buildDetailsText,
  findGovernorateHeader,
  findMatchingHeader,
  formatCellForRead,
  formatCleanDate,
  formatCleanTime,
  getField,
  getGovernorateCode,
  getGovernorateValue,
  hasDecisionConfirmation,
  isApprovedGovernorate,
  isValidStatus,
  normalizeArabic,
  prepareCellForWrite,
  setField,
  toBool
} from '../../utils/formatters.js';

const DB_DIR = path.join(ROOT_DIR, 'server', 'data');
const DB_PATH = path.join(DB_DIR, 'sandbox-db.json');

const FORM_HEADERS = [
  'طابع زمني',
  'الاسم',
  'رقم الهاتف',
  'رقم الواتساب',
  'عنوان البريد الإلكتروني',
  'المحافظة',
  'المركز / الحي',
  'السن',
  'النوع',
  'المؤهل الدراسي',
  'الوظيفة / التخصص',
  'هل سبق لك التطوع؟',
  'المجالات المفضلة للتطوع',
  'المهارات والخبرات',
  'سبب الرغبة في التطوع',
  'كيف تعرفت على المؤسسة؟',
  'ملاحظات إضافية',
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
  'ارسال الى أدارة التطوع',
  'تم'
];

const ARCHIVE_HEADERS = [...FORM_HEADERS.filter((h) => h !== 'تم'), 'الكود', 'تاريخ الترحيل', 'تفاصيل'];

const EXTERNAL_HEADERS = [
  'الكود',
  'الاسم',
  'رقم الهاتف',
  'رقم الواتساب',
  'عنوان البريد الإلكتروني',
  'الادارة التابع لها',
  'الحالة',
  'السبب',
  'الأيام المتاحة للتطوع',
  'الوقت من',
  'الوقت الى',
  'تفاصيل'
];

function createSeedDatabase() {
  return {
    primary: {
      [CONFIG.SHEETS.FORM]: {
        headers: FORM_HEADERS,
        rows: [
          {
            'طابع زمني': '2026/11/20',
            'الاسم': 'أحمد محمود عبد الرحمن',
            'رقم الهاتف': '01012345678',
            'رقم الواتساب': '01012345678',
            'عنوان البريد الإلكتروني': 'ahmed.mahmoud@example.com',
            'المحافظة': 'القاهرة',
            'المركز / الحي': 'مدينة نصر',
            'السن': '24',
            'النوع': 'ذكر',
            'المؤهل الدراسي': 'بكالوريوس خدمة اجتماعية',
            'الوظيفة / التخصص': 'أخصائي اجتماعي',
            'هل سبق لك التطوع؟': 'نعم، عامين في القوافل',
            'المجالات المفضلة للتطوع': 'البحث الميداني وتوزيع المساعدات',
            'المهارات والخبرات': 'إدارة فرق ميدانية وإعداد تقارير الحالات',
            'سبب الرغبة في التطوع': 'المساهمة الفعالة في خدمة الأسر الأكثر احتياجاً',
            'كيف تعرفت على المؤسسة؟': 'صفحة المؤسسة الرسمية',
            'ملاحظات إضافية': 'متاح للعمل الميداني يومي الجمعة والسبت',
            'تاريخ التواصل الاول': '2026/11/21',
            'الرد 1': 'تم الرد وتحديد موعد مبدئي للمقابلة',
            'تاريخ التواصل الثانى': '2026/11/23',
            'الرد 2': 'تم تأكيد حضور المقابلة الشخصية',
            'الأيام المتاحة للتطوع': 'الجمعة، السبت',
            'الوقت من': '02:00 م',
            'الوقت الى': '06:00 م',
            'الحالة': 'قبول',
            'السبب': 'اجتاز المقابلة بتقدير ممتاز ولديه خبرة ميدانية',
            'تأكيد المقابلة': true,
            'تأكيد القرار': 'معتمد من لجنة المقابلات',
            'الادارة التابع لها': 'الأبحاث',
            'ارسال الى أدارة التطوع': false,
            'تم': false
          },
          {
            'طابع زمني': '2026/11/21',
            'الاسم': 'سارة علي حسن',
            'رقم الهاتف': '01123456789',
            'رقم الواتساب': '01123456789',
            'عنوان البريد الإلكتروني': 'sara.ali@example.com',
            'المحافظة': 'الدقهلية',
            'المركز / الحي': 'المنصورة',
            'السن': '22',
            'النوع': 'أنثى',
            'المؤهل الدراسي': 'كلية الصيدلة - الفرقة الخامسة',
            'الوظيفة / التخصص': 'صيدلة إكلينيكية',
            'هل سبق لك التطوع؟': 'نعم، في القوافل الطبية',
            'المجالات المفضلة للتطوع': 'القوافل الطبية والتوعية الصحية',
            'المهارات والخبرات': 'تنظيم الصيدلية المجانية وصرف الأدوية',
            'سبب الرغبة في التطوع': 'دعم القوافل الطبية بالقرى',
            'كيف تعرفت على المؤسسة؟': 'ترشيح من متطوع حالي',
            'ملاحظات إضافية': '',
            'تاريخ التواصل الاول': '2026/11/22',
            'الرد 1': 'رحبت بالانضمام وتفضل التواصل مساءً',
            'تاريخ التواصل الثانى': '',
            'الرد 2': '',
            'الأيام المتاحة للتطوع': 'الخميس، الجمعة',
            'الوقت من': '10:00 ص',
            'الوقت الى': '03:00 م',
            'الحالة': '',
            'السبب': '',
            'تأكيد المقابلة': false,
            'تأكيد القرار': '',
            'الادارة التابع لها': 'الطبية',
            'ارسال الى أدارة التطوع': false,
            'تم': false
          },
          {
            'طابع زمني': '2026/11/22',
            'الاسم': 'محمد طارق إبراهيم',
            'رقم الهاتف': '01234567890',
            'رقم الواتساب': '01234567890',
            'عنوان البريد الإلكتروني': 'm.tarek@example.com',
            'المحافظة': 'المنيا',
            'المركز / الحي': 'ملوي',
            'السن': '27',
            'النوع': 'ذكر',
            'المؤهل الدراسي': 'بكالوريوس إعلام',
            'الوظيفة / التخصص': 'مونتاج وتصوير فوتوغرافي',
            'هل سبق لك التطوع؟': 'لا، أول مرة',
            'المجالات المفضلة للتطوع': 'التوثيق الإعلامي والعلاقات العامة',
            'المهارات والخبرات': 'تصوير الفيديو والمونتاج وإدارة الحملات',
            'سبب الرغبة في التطوع': 'توثيق الأنشطة الخيرية وإبراز أثرها',
            'كيف تعرفت على المؤسسة؟': 'فيسبوك',
            'ملاحظات إضافية': 'يمتلك معدات تصوير شخصية',
            'تاريخ التواصل الاول': '2026/11/23',
            'الرد 1': 'تم التنسيق لموعد مقابلة أونلاين',
            'تاريخ التواصل الثانى': '2026/11/24',
            'الرد 2': 'طلب تأجيل المقابلة للأسبوع القادم لظروف السفر',
            'الأيام المتاحة للتطوع': 'الإثنين، الأربعاء',
            'الوقت من': '04:00 م',
            'الوقت الى': '08:00 م',
            'الحالة': 'تأجيل',
            'السبب': 'مسافر حالياً وطلب إعادة الجدولة الأسبوع القادم',
            'تأكيد المقابلة': true,
            'تأكيد القرار': 'مؤجل أسبوع',
            'الادارة التابع لها': 'العلاقات العامة',
            'ارسال الى أدارة التطوع': false,
            'تم': false
          }
        ]
      },
      [CONFIG.SHEETS.ACCEPTED]: {
        headers: FORM_HEADERS,
        rows: [
          {
            'طابع زمني': '2026/11/15',
            'الاسم': 'ياسمين خالد مصطفى',
            'رقم الهاتف': '01555112233',
            'رقم الواتساب': '01555112233',
            'عنوان البريد الإلكتروني': 'yasmin.khaled@example.com',
            'المحافظة': 'القاهرة',
            'المركز / الحي': 'المعادي',
            'السن': '25',
            'النوع': 'أنثى',
            'المؤهل الدراسي': 'بكالوريوس طب بشري',
            'الوظيفة / التخصص': 'طبيب امتياز',
            'هل سبق لك التطوع؟': 'نعم، 3 سنوات',
            'المجالات المفضلة للتطوع': 'القوافل الطبية',
            'المهارات والخبرات': 'الفرز الطبي والتثقيف الصحي',
            'سبب الرغبة في التطوع': 'خدمة المرضى غير القادرين',
            'كيف تعرفت على المؤسسة؟': 'فعالية جامعية',
            'ملاحظات إضافية': 'جاهزة للنزول الفوري',
            'تاريخ التواصل الاول': '2026/11/16',
            'الرد 1': 'متحمسة جداً وتم تحديد المقابلة',
            'تاريخ التواصل الثانى': '2026/11/18',
            'الرد 2': 'حضرت المقابلة في الموعد',
            'الأيام المتاحة للتطوع': 'الجمعة',
            'الوقت من': '09:00 ص',
            'الوقت الى': '04:00 م',
            'الحالة': 'قبول',
            'السبب': 'كفاءة طبية متميزة والتزام بالمواعيد',
            'تأكيد المقابلة': true,
            'تأكيد القرار': 'معتمد',
            'الادارة التابع لها': 'الطبية',
            'ارسال الى أدارة التطوع': true,
            'تم': false
          },
          {
            'طابع زمني': '2026/11/16',
            'الاسم': 'عمر حسن الدسوقي',
            'رقم الهاتف': '01099887766',
            'رقم الواتساب': '01099887766',
            'عنوان البريد الإلكتروني': 'omar.desouky@example.com',
            'المحافظة': 'الدقهلية',
            'المركز / الحي': 'طلخا',
            'السن': '26',
            'النوع': 'ذكر',
            'المؤهل الدراسي': 'ليسانس حقوق',
            'الوظيفة / التخصص': 'باحث اجتماعي',
            'هل سبق لك التطوع؟': 'نعم، عام واحد',
            'المجالات المفضلة للتطوع': 'الأبحاث الاجتماعية',
            'المهارات والخبرات': 'دراسة الحالات والتحقق الميداني',
            'سبب الرغبة في التطوع': 'توصيل الدعم لمستحقيه بدقة',
            'كيف تعرفت على المؤسسة؟': 'موقع المؤسسة',
            'ملاحظات إضافية': '',
            'تاريخ التواصل الاول': '2026/11/17',
            'الرد 1': 'تم الرد وتأكيد الموعد',
            'تاريخ التواصل الثانى': '2026/11/19',
            'الرد 2': 'اجتاز المقابلة بنجاح',
            'الأيام المتاحة للتطوع': 'السبت، الثلاثاء',
            'الوقت من': '01:00 م',
            'الوقت الى': '05:00 م',
            'الحالة': 'قبول',
            'السبب': 'مناسب تماماً لفريق الأبحاث بالدقهلية',
            'تأكيد المقابلة': true,
            'تأكيد القرار': 'معتمد',
            'الادارة التابع لها': 'الأبحاث',
            'ارسال الى أدارة التطوع': true,
            'تم': false
          }
        ]
      },
      [CONFIG.SHEETS.REJECTED]: {
        headers: FORM_HEADERS,
        rows: [
          {
            'طابع زمني': '2026/11/10',
            'الاسم': 'كريم سامي فؤاد',
            'رقم الهاتف': '01144556677',
            'رقم الواتساب': '01144556677',
            'عنوان البريد الإلكتروني': 'karim.sami@example.com',
            'المحافظة': 'الجيزة',
            'المركز / الحي': 'الهرم',
            'السن': '17',
            'النوع': 'ذكر',
            'المؤهل الدراسي': 'طالب ثانوي',
            'الوظيفة / التخصص': 'طالب',
            'هل سبق لك التطوع؟': 'لا',
            'المجالات المفضلة للتطوع': 'التنظيم اللوجستي',
            'المهارات والخبرات': 'العمل الجماعي',
            'سبب الرغبة في التطوع': 'اكتساب خبرة',
            'كيف تعرفت على المؤسسة؟': 'انستجرام',
            'ملاحظات إضافية': '',
            'تاريخ التواصل الاول': '2026/11/11',
            'الرد 1': 'تم التواصل وإبلاغه بالشروط العمرية',
            'تاريخ التواصل الثانى': '',
            'الرد 2': '',
            'الأيام المتاحة للتطوع': 'الجمعة',
            'الوقت من': '03:00 م',
            'الوقت الى': '06:00 م',
            'الحالة': 'رفض',
            'السبب': 'أقل من السن القانوني المعتمد للعمل الميداني',
            'تأكيد المقابلة': true,
            'تأكيد القرار': 'مرفوض حالياً',
            'الادارة التابع لها': 'الخدمات',
            'ارسال الى أدارة التطوع': false,
            'تم': false
          }
        ]
      },
      [CONFIG.SHEETS.POSTPONED]: {
        headers: FORM_HEADERS,
        rows: [
          {
            'طابع زمني': '2026/11/12',
            'الاسم': 'نورهان أشرف نبيل',
            'رقم الهاتف': '01288776655',
            'رقم الواتساب': '01288776655',
            'عنوان البريد الإلكتروني': 'nourhan.ashraf@example.com',
            'المحافظة': 'المنيا',
            'المركز / الحي': 'بني مزار',
            'السن': '23',
            'النوع': 'أنثى',
            'المؤهل الدراسي': 'بكالوريوس تربية',
            'الوظيفة / التخصص': 'معلمة',
            'هل سبق لك التطوع؟': 'نعم',
            'المجالات المفضلة للتطوع': 'التدريب والتعليم',
            'المهارات والخبرات': 'إعداد حقائب تدريبية للأطفال',
            'سبب الرغبة في التطوع': 'دعم برامج محو الأمية والتعليم',
            'كيف تعرفت على المؤسسة؟': 'صديقة',
            'ملاحظات إضافية': '',
            'تاريخ التواصل الاول': '2026/11/13',
            'الرد 1': 'مشغولة بامتحانات الدراسات العليا حتى ديسمبر',
            'تاريخ التواصل الثانى': '2026/11/14',
            'الرد 2': 'تم الاتفاق على تأجيل المقابلة للشهر القادم',
            'الأيام المتاحة للتطوع': 'السبت',
            'الوقت من': '11:00 ص',
            'الوقت الى': '02:00 م',
            'الحالة': 'تأجيل',
            'السبب': 'فترة امتحانات حالية وسيتم التواصل الشهر القادم',
            'تأكيد المقابلة': true,
            'تأكيد القرار': 'مؤجل',
            'الادارة التابع لها': 'المشروعات الصغيرة',
            'ارسال الى أدارة التطوع': false,
            'تم': false
          }
        ]
      },
      [CONFIG.SHEETS.ARCHIVE]: {
        headers: ARCHIVE_HEADERS,
        rows: [
          {
            'طابع زمني': '2026/11/01',
            'الاسم': 'مصطفى عبد الله زكي',
            'رقم الهاتف': '01022334455',
            'رقم الواتساب': '01022334455',
            'عنوان البريد الإلكتروني': 'mostafa.zaki@example.com',
            'المحافظة': 'القاهرة',
            'المركز / الحي': 'شبرا',
            'السن': '29',
            'النوع': 'ذكر',
            'المؤهل الدراسي': 'بكالوريوس تجارة',
            'الوظيفة / التخصص': 'محاسب',
            'هل سبق لك التطوع؟': 'نعم، 4 سنوات',
            'المجالات المفضلة للتطوع': 'الأبحاث الميدانية',
            'المهارات والخبرات': 'التحليل المالي ودراسة الاحتياجات',
            'سبب الرغبة في التطوع': 'المشاركة المجتمعية المستدامة',
            'كيف تعرفت على المؤسسة؟': 'ترشيح داخلي',
            'ملاحظات إضافية': '',
            'تاريخ التواصل الاول': '2026/11/02',
            'الرد 1': 'جاهز للمقابلة',
            'تاريخ التواصل الثانى': '2026/11/04',
            'الرد 2': 'تم القبول النهائي',
            'الأيام المتاحة للتطوع': 'الجمعة، السبت',
            'الوقت من': '02:00 م',
            'الوقت الى': '07:00 م',
            'الحالة': 'قبول',
            'السبب': 'خبرة متميزة في الأبحاث والتنظيم',
            'تأكيد المقابلة': true,
            'تأكيد القرار': 'معتمد',
            'الادارة التابع لها': 'الأبحاث',
            'ارسال الى أدارة التطوع': true,
            'الكود': '1.1',
            'تاريخ الترحيل': '2026/11/05',
            'تفاصيل': 'المحافظة: القاهرة\nالمركز / الحي: شبرا\nتاريخ التواصل الاول: 2026/11/02\nالرد 1: جاهز للمقابلة'
          }
        ]
      },
      [CONFIG.SHEETS.PERMISSIONS]: {
        headers: CONFIG.PERMISSION_HEADERS,
        rows: [
          {
            'الاسم': CONFIG.DEFAULT_OWNER.name,
            'اسم المستخدم': CONFIG.DEFAULT_OWNER.username,
            'كلمة المرور': CONFIG.DEFAULT_OWNER.password,
            'الدور الوظيفي': CONFIG.DEFAULT_OWNER.role,
            'الإدارة المحددة': 'الكل',
            'صلاحية استمارة تطوع': true,
            'صلاحية قبول': true,
            'صلاحية رفض': true,
            'صلاحية تأجيل': true,
            'صلاحية سجل ادارة التطوع': true,
            'صلاحية تعديل القرار والحالة': true,
            'صلاحية النقل الجماعي': true,
            'صلاحية الترحيل للإدارة': true,
            'حالة الحساب': 'نشط'
          }
        ]
      }
    },
    external: {
      [CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING]: {
        headers: EXTERNAL_HEADERS,
        rows: [
          {
            'الكود': '1.1',
            'الاسم': 'مصطفى عبد الله زكي',
            'رقم الهاتف': '01022334455',
            'رقم الواتساب': '01022334455',
            'عنوان البريد الإلكتروني': 'mostafa.zaki@example.com',
            'الادارة التابع لها': 'الأبحاث',
            'الحالة': 'قبول',
            'السبب': 'خبرة متميزة في الأبحاث والتنظيم',
            'الأيام المتاحة للتطوع': 'الجمعة، السبت',
            'الوقت من': '02:00 م',
            'الوقت الى': '07:00 م',
            'تفاصيل': 'طابع زمني: 2026/11/01\nالمحافظة: القاهرة\nالمركز / الحي: شبرا\nالسن: 29\nالمؤهل الدراسي: بكالوريوس تجارة\nتاريخ التواصل الاول: 2026/11/02\nالرد 1: جاهز للمقابلة\nتاريخ التواصل الثانى: 2026/11/04\nالرد 2: تم القبول النهائي'
          }
        ]
      }
    }
  };
}

function loadDb() {
  fs.mkdirSync(DB_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    const seed = createSeedDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  return JSON.parse(raw);
}

function saveDb(db) {
  fs.mkdirSync(DB_DIR, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

function formatSheetRows(sheetObj) {
  const headers = sheetObj.headers || [];
  const rows = (sheetObj.rows || []).map((row, idx) => {
    const formatted = {};
    for (const h of headers) {
      formatted[h] = formatCellForRead(h, row[h] ?? '');
    }
    return {
      rowIndex: idx + 2, // 1-based sheet row matching Google Sheets (row 1 is header)
      data: formatted
    };
  });
  return { headers, rows };
}

function mapRowForTarget(targetHeaders, sourceObj, sourceHeaders) {
  const newRow = {};
  for (const h of targetHeaders) {
    let val = Object.prototype.hasOwnProperty.call(sourceObj, h)
      ? sourceObj[h]
      : getField(sourceObj, sourceHeaders, h);
    if (
      (val === '' || val === null || val === undefined) &&
      (normalizeArabic(h) === normalizeArabic('المحافظة') ||
        normalizeArabic(h) === normalizeArabic('المحافظة التي ترغب للتطوع بها'))
    ) {
      val = getGovernorateValue(sourceObj, sourceHeaders);
    }
    newRow[h] = prepareCellForWrite(h, val);
  }
  return newRow;
}

function ensurePermissionsInDb(db) {
  if (!db.primary[CONFIG.SHEETS.PERMISSIONS]) {
    const seed = createSeedDatabase();
    db.primary[CONFIG.SHEETS.PERMISSIONS] = seed.primary[CONFIG.SHEETS.PERMISSIONS];
    saveDb(db);
  }
  return db.primary[CONFIG.SHEETS.PERMISSIONS];
}

function getPermField(rowObj, headers, names) {
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(rowObj, name)) return rowObj[name];
    if (headers) {
      const matched = findMatchingHeader(headers, name);
      if (matched && Object.prototype.hasOwnProperty.call(rowObj, matched)) return rowObj[matched];
    }
  }
  return '';
}

function parseUserRow(rowObj, rowIndex, headers) {
  const role = String(getPermField(rowObj, headers, ['الدور الوظيفي']) || '').trim();
  const rawEditDecision = getPermField(rowObj, headers, [
    'صلاحية تعديل القرار والحالة',
    'صلاحية تعديل القرار والحالة والنقل (نقل / تم)',
    'صلاحية تعديل القرار والحالة والنقل'
  ]);
  const isCoord = normalizeArabic(role) === normalizeArabic('منسق التطوع');
  const editDecision =
    rawEditDecision === '' || rawEditDecision === null || rawEditDecision === undefined
      ? isCoord
      : toBool(rawEditDecision);

  return {
    rowIndex,
    name: String(getPermField(rowObj, headers, ['الاسم']) || '').trim(),
    username: String(getPermField(rowObj, headers, ['اسم المستخدم']) || '').trim(),
    password: String(getPermField(rowObj, headers, ['كلمة المرور']) || '').trim(),
    role,
    department: String(getPermField(rowObj, headers, ['الإدارة المحددة', 'الادارة المحددة']) || '').trim(),
    permissions: {
      form: toBool(getPermField(rowObj, headers, ['صلاحية استمارة تطوع'])),
      accepted: toBool(getPermField(rowObj, headers, ['صلاحية قبول'])),
      rejected: toBool(getPermField(rowObj, headers, ['صلاحية رفض'])),
      postponed: toBool(getPermField(rowObj, headers, ['صلاحية تأجيل'])),
      archive: toBool(getPermField(rowObj, headers, ['صلاحية سجل ادارة التطوع', 'صلاحية سجل إدارة التطوع'])),
      editDecision,
      batchTransfer: toBool(getPermField(rowObj, headers, ['صلاحية النقل الجماعي'])),
      exportToDept: toBool(getPermField(rowObj, headers, ['صلاحية الترحيل للإدارة', 'صلاحية الترحيل للادارة']))
    },
    status: String(getPermField(rowObj, headers, ['حالة الحساب']) || 'نشط').trim()
  };
}

export const localAdapter = {
  mode: 'local',

  async listUsers() {
    const db = loadDb();
    const permSheet = ensurePermissionsInDb(db);
    return permSheet.rows.map((r, idx) => parseUserRow(r, idx + 2, permSheet.headers));
  },

  async authenticate(username, password) {
    const u = String(username || '').trim();
    const p = String(password || '').trim();
    if (!u || !p) return { ok: false, message: 'يرجى إدخال اسم المستخدم وكلمة المرور.' };

    const users = await this.listUsers();
    const found = users.find((x) => x.username.toLowerCase() === u.toLowerCase());

    if (!found && u.toLowerCase() === CONFIG.DEFAULT_OWNER.username && p === CONFIG.DEFAULT_OWNER.password) {
      return {
        ok: true,
        user: {
          name: CONFIG.DEFAULT_OWNER.name,
          username: CONFIG.DEFAULT_OWNER.username,
          role: CONFIG.DEFAULT_OWNER.role,
          department: 'الكل',
          permissions: {
            form: true,
            accepted: true,
            rejected: true,
            postponed: true,
            archive: true,
            editDecision: true,
            batchTransfer: true,
            exportToDept: true
          },
          status: 'نشط'
        }
      };
    }

    if (!found || found.password !== p) {
      return { ok: false, message: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
    }

    const normStatus = normalizeArabic(found.status);
    if (normStatus === 'معطل' || normStatus === 'موقوف' || normStatus === 'false') {
      return { ok: false, message: 'هذا الحساب معطل حالياً.' };
    }

    const { password: _pw, ...safeUser } = found;
    if (normalizeArabic(safeUser.role) === normalizeArabic('مالك النظام')) {
      safeUser.permissions = {
        form: true,
        accepted: true,
        rejected: true,
        postponed: true,
        archive: true,
        editDecision: true,
        batchTransfer: true,
        exportToDept: true
      };
    }
    return { ok: true, user: safeUser };
  },

  async upsertUser(payload, actorRole) {
    const db = loadDb();
    const permSheet = ensurePermissionsInDb(db);
    const targetUsername = String(payload.username || '').trim();
    if (!targetUsername) throw new Error('اسم المستخدم مطلوب.');

    const normActor = normalizeArabic(actorRole);
    const normTarget = normalizeArabic(payload.role);
    if (normActor === normalizeArabic('مسؤول التطوع')) {
      if (normTarget !== normalizeArabic('منسق التطوع') && normTarget !== normalizeArabic('مسؤول إدارة')) {
        throw new Error('صلاحيتك تتيح إدارة منسق التطوع ومسؤول الإدارة فقط.');
      }
    }

    const idx = permSheet.rows.findIndex(
      (r) => String(r['اسم المستخدم'] || '').trim().toLowerCase() === targetUsername.toLowerCase()
    );

    const existing = idx !== -1 ? permSheet.rows[idx] : null;
    const perms = payload.permissions || {};
    const record = {
      'الاسم': String(payload.name || '').trim(),
      'اسم المستخدم': targetUsername,
      'كلمة المرور': String(payload.password || (existing ? existing['كلمة المرور'] : '')).trim(),
      'الدور الوظيفي': String(payload.role || '').trim(),
      'الإدارة المحددة': String(payload.department || '').trim(),
      'صلاحية استمارة تطوع': Boolean(perms.form),
      'صلاحية قبول': Boolean(perms.accepted),
      'صلاحية رفض': Boolean(perms.rejected),
      'صلاحية تأجيل': Boolean(perms.postponed),
      'صلاحية سجل ادارة التطوع': Boolean(perms.archive),
      'صلاحية تعديل القرار والحالة': Boolean(perms.editDecision),
      'صلاحية النقل الجماعي': Boolean(perms.batchTransfer),
      'صلاحية الترحيل للإدارة': Boolean(perms.exportToDept),
      'حالة الحساب': String(payload.status || 'نشط').trim()
    };

    if (!record['كلمة المرور']) throw new Error('كلمة المرور مطلوبة للمستخدم الجديد.');

    if (idx !== -1) {
      if (
        normActor === normalizeArabic('مسؤول التطوع') &&
        normalizeArabic(existing['الدور الوظيفي']) !== normalizeArabic('منسق التطوع') &&
        normalizeArabic(existing['الدور الوظيفي']) !== normalizeArabic('مسؤول إدارة')
      ) {
        throw new Error('لا يمكنك تعديل هذا الحساب.');
      }
      permSheet.rows[idx] = record;
      saveDb(db);
      return { ok: true, action: 'updated', username: targetUsername };
    }

    permSheet.rows.push(record);
    saveDb(db);
    return { ok: true, action: 'created', username: targetUsername };
  },

  async deleteUser(targetUsername, actorRole) {
    const db = loadDb();
    const permSheet = ensurePermissionsInDb(db);
    const idx = permSheet.rows.findIndex(
      (r) => String(r['اسم المستخدم'] || '').trim().toLowerCase() === String(targetUsername).trim().toLowerCase()
    );
    if (idx === -1) throw new Error('المستخدم غير موجود.');
    const targetRole = normalizeArabic(permSheet.rows[idx]['الدور الوظيفي']);
    if (targetRole === normalizeArabic('مالك النظام')) throw new Error('لا يمكن حذف مالك النظام.');
    if (
      normalizeArabic(actorRole) === normalizeArabic('مسؤول التطوع') &&
      targetRole !== normalizeArabic('منسق التطوع') &&
      targetRole !== normalizeArabic('مسؤول إدارة')
    ) {
      throw new Error('صلاحيتك لا تسمح بحذف هذا المستخدم.');
    }
    permSheet.rows.splice(idx, 1);
    saveDb(db);
    return { ok: true, deleted: targetUsername };
  },

  async getSheet(sheetName) {
    const db = loadDb();
    const sheetObj = db.primary[sheetName];
    if (!sheetObj) throw new Error(`الصفحة غير موجودة: ${sheetName}`);
    return { sheetName, ...formatSheetRows(sheetObj) };
  },

  async updateRow(sheetName, rowIndex, updates) {
    const db = loadDb();
    const sheetObj = db.primary[sheetName];
    if (!sheetObj) throw new Error(`الصفحة غير موجودة: ${sheetName}`);
    const arrIdx = Number(rowIndex) - 2;
    if (arrIdx < 0 || arrIdx >= sheetObj.rows.length) {
      throw new Error('الصف غير موجود.');
    }
    const row = sheetObj.rows[arrIdx];
    for (const [k, v] of Object.entries(updates || {})) {
      let matched = findMatchingHeader(sheetObj.headers, k);
      if (!matched && normalizeArabic(k) === normalizeArabic('المحافظة')) {
        matched = findGovernorateHeader(sheetObj.headers);
      }
      if (matched) {
        row[matched] = prepareCellForWrite(matched, v);
      }
    }
    saveDb(db);
    return { ok: true, rowIndex: Number(rowIndex) };
  },

  async singleTransfer(sheetName, rowIndex) {
    const db = loadDb();
    const sourceSheet = db.primary[sheetName];
    if (!sourceSheet) throw new Error(`الصفحة غير موجودة: ${sheetName}`);
    const arrIdx = Number(rowIndex) - 2;
    if (arrIdx < 0 || arrIdx >= sourceSheet.rows.length) {
      throw new Error('الصف غير موجود أو تم نقله بالفعل.');
    }

    const row = sourceSheet.rows[arrIdx];
    const status = isValidStatus(getField(row, sourceSheet.headers, 'الحالة'));
    const reason = String(getField(row, sourceSheet.headers, 'السبب') || '').trim();

    if (!status || !reason) {
      setField(row, sourceSheet.headers, 'تم', false);
      saveDb(db);
      throw new Error('يجب تحديد الحالة (قبول / رفض / تأجيل) وكتابة السبب قبل النقل.');
    }
    if (normalizeArabic(status) === normalizeArabic(sheetName)) {
      setField(row, sourceSheet.headers, 'تم', false);
      saveDb(db);
      throw new Error(`المتطوع موجود بالفعل في صفحة "${status}".`);
    }

    const targetSheet = db.primary[status];
    const copy = { ...row };
    setField(copy, sourceSheet.headers, 'تم', false);

    targetSheet.rows.push(mapRowForTarget(targetSheet.headers, copy, sourceSheet.headers));
    sourceSheet.rows.splice(arrIdx, 1);
    saveDb(db);

    return {
      ok: true,
      movedCount: 1,
      from: sheetName,
      to: status,
      volunteerName: getField(row, sourceSheet.headers, 'الاسم')
    };
  },

  async batchTransferForm() {
    const db = loadDb();
    const sourceSheet = db.primary[CONFIG.SHEETS.FORM];
    const remaining = [];
    const breakdown = { 'قبول': 0, 'رفض': 0, 'تأجيل': 0 };
    let skipped = 0;

    for (const row of sourceSheet.rows) {
      const status = isValidStatus(getField(row, sourceSheet.headers, 'الحالة'));
      const reason = String(getField(row, sourceSheet.headers, 'السبب') || '').trim();
      const interviewConfirmed = toBool(getField(row, sourceSheet.headers, 'تأكيد المقابلة'));
      const decisionConfirmed = hasDecisionConfirmation(getField(row, sourceSheet.headers, 'تأكيد القرار'));

      if (!status || !reason || !interviewConfirmed || !decisionConfirmed) {
        skipped++;
        remaining.push(row);
        continue;
      }

      const copy = { ...row };
      setField(copy, sourceSheet.headers, 'تم', false);
      const targetSheet = db.primary[status];
      targetSheet.rows.push(mapRowForTarget(targetSheet.headers, copy, sourceSheet.headers));
      breakdown[status]++;
    }

    const totalMoved = sourceSheet.rows.length - remaining.length;
    sourceSheet.rows = remaining;
    saveDb(db);
    return { ok: true, totalMoved, skipped, breakdown };
  },

  async batchTransferStatus() {
    const db = loadDb();
    const statusSheets = [CONFIG.SHEETS.ACCEPTED, CONFIG.SHEETS.REJECTED, CONFIG.SHEETS.POSTPONED];
    let totalMoved = 0;
    const movements = [];

    for (const currentSheetName of statusSheets) {
      const sourceSheet = db.primary[currentSheetName];
      const remaining = [];

      for (const row of sourceSheet.rows) {
        const newStatus = isValidStatus(getField(row, sourceSheet.headers, 'الحالة'));
        const reason = String(getField(row, sourceSheet.headers, 'السبب') || '').trim();
        const interviewConfirmed = toBool(getField(row, sourceSheet.headers, 'تأكيد المقابلة'));
        const decisionConfirmed = hasDecisionConfirmation(getField(row, sourceSheet.headers, 'تأكيد القرار'));

        if (
          !newStatus ||
          normalizeArabic(newStatus) === normalizeArabic(currentSheetName) ||
          !reason ||
          !interviewConfirmed ||
          !decisionConfirmed
        ) {
          remaining.push(row);
          continue;
        }

        const copy = { ...row };
        setField(copy, sourceSheet.headers, 'تم', false);
        const targetSheet = db.primary[newStatus];
        targetSheet.rows.push(mapRowForTarget(targetSheet.headers, copy, sourceSheet.headers));
        totalMoved++;
        movements.push({
          name: getField(row, sourceSheet.headers, 'الاسم'),
          from: currentSheetName,
          to: newStatus
        });
      }

      sourceSheet.rows = remaining;
    }

    saveDb(db);
    return { ok: true, totalMoved, movements };
  },

  async transferAccepted() {
    const db = loadDb();
    const acceptedSheet = db.primary[CONFIG.SHEETS.ACCEPTED];
    const archiveSheet = db.primary[CONFIG.SHEETS.ARCHIVE];
    const externalMain = db.external[CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING];

    // مسح جميع صفحات الشيت الخارجي لحساب أعلى رقم تسلسلي فعلي
    const maxSeqMap = {};
    for (const extSheet of Object.values(db.external)) {
      for (const r of extSheet.rows) {
        const code = String(getField(r, extSheet.headers, 'الكود') || '').trim();
        const match = code.match(/^(\d+)\.(\d+)$/);
        if (match) {
          const prefix = match[1];
          const seq = parseInt(match[2], 10);
          if (!maxSeqMap[prefix] || seq > maxSeqMap[prefix]) maxSeqMap[prefix] = seq;
        }
      }
    }

    const remaining = [];
    const transferred = [];
    let skippedCount = 0;

    for (const row of acceptedSheet.rows) {
      const dept = String(getField(row, acceptedSheet.headers, 'الادارة التابع لها') || '').trim();
      const sendFlag = toBool(getField(row, acceptedSheet.headers, 'ارسال الى أدارة التطوع'));
      const status = isValidStatus(getField(row, acceptedSheet.headers, 'الحالة'));
      const reason = String(getField(row, acceptedSheet.headers, 'السبب') || '').trim();
      const interviewConfirmed = toBool(getField(row, acceptedSheet.headers, 'تأكيد المقابلة'));
      const decisionConfirmed = hasDecisionConfirmation(getField(row, acceptedSheet.headers, 'تأكيد القرار'));
      const governorate = getGovernorateValue(row, acceptedSheet.headers);

      if (
        !dept ||
        !sendFlag ||
        normalizeArabic(status) !== normalizeArabic('قبول') ||
        !interviewConfirmed ||
        !decisionConfirmed ||
        !isApprovedGovernorate(governorate)
      ) {
        skippedCount++;
        remaining.push(row);
        continue;
      }

      const govCode = getGovernorateCode(governorate);
      if (!govCode) {
        skippedCount++;
        remaining.push(row);
        continue;
      }

      const nextSeq = (maxSeqMap[govCode] || 0) + 1;
      maxSeqMap[govCode] = nextSeq;
      const generatedCode = `${govCode}.${nextSeq}`;
      setField(row, acceptedSheet.headers, 'ارسال الى أدارة التطوع', 'نعم');
      const detailsText = buildDetailsText(row, acceptedSheet.headers);

      const externalRowObj = {
        'الاسم': getField(row, acceptedSheet.headers, 'الاسم'),
        'رقم الهاتف': getField(row, acceptedSheet.headers, 'رقم الهاتف'),
        'رقم الواتساب': getField(row, acceptedSheet.headers, 'رقم الواتساب'),
        'عنوان البريد الإلكتروني': getField(row, acceptedSheet.headers, 'عنوان البريد الإلكتروني'),
        'الكود': generatedCode,
        'الحالة': 'قبول',
        'السبب': reason,
        'الادارة التابع لها': dept,
        'الأيام المتاحة للتطوع': getField(row, acceptedSheet.headers, 'الأيام المتاحة للتطوع'),
        'الوقت من': formatCleanTime(getField(row, acceptedSheet.headers, 'الوقت من')),
        'الوقت الى': formatCleanTime(getField(row, acceptedSheet.headers, 'الوقت الى')),
        'تفاصيل': detailsText
      };

      externalMain.rows.push(
        mapRowForTarget(externalMain.headers, externalRowObj, Object.keys(externalRowObj))
      );

      const archiveRowObj = {
        ...row,
        'الكود': generatedCode,
        'تفاصيل': detailsText,
        'تاريخ الترحيل': formatCleanDate(new Date())
      };
      archiveSheet.rows.push(
        mapRowForTarget(archiveSheet.headers, archiveRowObj, [...acceptedSheet.headers, 'الكود', 'تفاصيل', 'تاريخ الترحيل'])
      );

      transferred.push({
        name: externalRowObj['الاسم'],
        code: generatedCode,
        department: dept,
        governorate
      });
    }

    acceptedSheet.rows = remaining;
    saveDb(db);
    return { ok: true, transferredCount: transferred.length, skippedCount, transferred };
  },

  async transferSingleAccepted(rowIndex) {
    const db = loadDb();
    const acceptedSheet = db.primary[CONFIG.SHEETS.ACCEPTED];
    const archiveSheet = db.primary[CONFIG.SHEETS.ARCHIVE];
    const externalMain = db.external[CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING];

    const arrIdx = Number(rowIndex) - 2;
    if (arrIdx < 0 || arrIdx >= acceptedSheet.rows.length) {
      throw new Error('السجل غير موجود في صفحة "قبول" أو تم نقله بالفعل.');
    }

    const row = acceptedSheet.rows[arrIdx];
    const dept = String(getField(row, acceptedSheet.headers, 'الادارة التابع لها') || '').trim();
    const status = isValidStatus(getField(row, acceptedSheet.headers, 'الحالة'));
    const reason = String(getField(row, acceptedSheet.headers, 'السبب') || '').trim();
    const interviewConfirmed = toBool(getField(row, acceptedSheet.headers, 'تأكيد المقابلة'));
    const governorate = getGovernorateValue(row, acceptedSheet.headers);

    if (normalizeArabic(status) !== normalizeArabic('قبول')) {
      throw new Error('يجب أن تكون حالة المتطوع "قبول" للنقل إلى إدارة التطوع.');
    }
    if (!dept) throw new Error('يرجى تحديد الإدارة التابع لها قبل النقل لإدارة التطوع.');
    if (!reason) throw new Error('يرجى كتابة السبب قبل النقل لإدارة التطوع.');
    if (!interviewConfirmed) throw new Error('يجب تفعيل "تأكيد المقابلة" قبل النقل لإدارة التطوع.');
    if (!isApprovedGovernorate(governorate)) {
      throw new Error('المحافظة غير مدرجة ضمن المحافظات المعتمدة (القاهرة، الدقهلية، المنيا).');
    }

    const govCode = getGovernorateCode(governorate);
    if (!govCode) throw new Error('تعذر استخراج كود المحافظة.');

    const maxSeqMap = {};
    for (const extSheet of Object.values(db.external)) {
      for (const r of extSheet.rows) {
        const code = String(getField(r, extSheet.headers, 'الكود') || '').trim();
        const match = code.match(/^(\d+)\.(\d+)$/);
        if (match) {
          const prefix = match[1];
          const seq = parseInt(match[2], 10);
          if (!maxSeqMap[prefix] || seq > maxSeqMap[prefix]) maxSeqMap[prefix] = seq;
        }
      }
    }

    const nextSeq = (maxSeqMap[govCode] || 0) + 1;
    const generatedCode = `${govCode}.${nextSeq}`;
    setField(row, acceptedSheet.headers, 'ارسال الى أدارة التطوع', 'نعم');
    const detailsText = buildDetailsText(row, acceptedSheet.headers);

    const externalRowObj = {
      'الاسم': getField(row, acceptedSheet.headers, 'الاسم'),
      'رقم الهاتف': getField(row, acceptedSheet.headers, 'رقم الهاتف'),
      'رقم الواتساب': getField(row, acceptedSheet.headers, 'رقم الواتساب'),
      'عنوان البريد الإلكتروني': getField(row, acceptedSheet.headers, 'عنوان البريد الإلكتروني'),
      'الكود': generatedCode,
      'الحالة': 'قبول',
      'السبب': reason,
      'الادارة التابع لها': dept,
      'الأيام المتاحة للتطوع': getField(row, acceptedSheet.headers, 'الأيام المتاحة للتطوع'),
      'الوقت من': formatCleanTime(getField(row, acceptedSheet.headers, 'الوقت من')),
      'الوقت الى': formatCleanTime(getField(row, acceptedSheet.headers, 'الوقت الى')),
      'تفاصيل': detailsText
    };

    externalMain.rows.push(
      mapRowForTarget(externalMain.headers, externalRowObj, Object.keys(externalRowObj))
    );

    const archiveRowObj = {
      ...row,
      'الكود': generatedCode,
      'تفاصيل': detailsText,
      'تاريخ الترحيل': formatCleanDate(new Date())
    };
    archiveSheet.rows.push(
      mapRowForTarget(archiveSheet.headers, archiveRowObj, [...acceptedSheet.headers, 'الكود', 'تفاصيل', 'تاريخ الترحيل'])
    );

    acceptedSheet.rows.splice(arrIdx, 1);
    saveDb(db);

    return {
      ok: true,
      name: externalRowObj['الاسم'],
      code: generatedCode,
      department: dept,
      governorate
    };
  },

  async listExternalModules() {
    return [
      {
        id: 'main_volunteering',
        title: 'إدارة التطوع (الصفحة الرئيسية)',
        sheetName: CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING,
        phase: 1,
        enabled: true
      }
    ];
  },

  async getExternalSheet(moduleId) {
    const modules = await this.listExternalModules();
    const mod = modules.find((m) => m.id === (moduleId || 'main_volunteering'));
    if (!mod) throw new Error('الوحدة غير موجودة.');
    const db = loadDb();
    const sheetObj = db.external[mod.sheetName];
    if (!sheetObj) throw new Error(`الصفحة غير موجودة: ${mod.sheetName}`);
    return { module: mod, ...formatSheetRows(sheetObj) };
  }
};
