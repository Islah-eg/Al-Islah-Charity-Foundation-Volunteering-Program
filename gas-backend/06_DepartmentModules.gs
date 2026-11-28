/**
 * 06_DepartmentModules.gs
 * معمارية الوحدات (Modular Architecture) لصفحات الشيت الثاني (شيت إدارة التطوع الخارجي)
 * المرحلة الأولى: صفحة "ادارة التطوع"
 * المرحلة الثانية: صفحات الإدارات الثماني المعتمدة دون المساس بالبيانات الحالية
 */

var DEPARTMENT_MODULES = [
  {
    id: 'main_volunteering',
    title: 'إدارة التطوع (الصفحة الرئيسية)',
    sheetName: CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING,
    phase: 1,
    enabled: true
  },
  { id: 'research_dept', title: 'الأبحاث', sheetName: 'الأبحاث', phase: 2, enabled: false },
  { id: 'medical_dept', title: 'الطبية', sheetName: 'الطبية', phase: 2, enabled: false },
  { id: 'vehicles_dept', title: 'المركبات', sheetName: 'المركبات', phase: 2, enabled: false },
  { id: 'pr_dept', title: 'العلاقات العامة', sheetName: 'العلاقات العامة', phase: 2, enabled: false },
  { id: 'marketing_dept', title: 'التسويق', sheetName: 'التسويق', phase: 2, enabled: false },
  { id: 'procurement_dept', title: 'المشتريات', sheetName: 'المشتريات', phase: 2, enabled: false },
  { id: 'small_projects_dept', title: 'المشروعات الصغيرة', sheetName: 'المشروعات الصغيرة', phase: 2, enabled: false },
  { id: 'services_dept', title: 'الخدمات', sheetName: 'الخدمات', phase: 2, enabled: false }
];

function listDepartmentModules_() {
  return DEPARTMENT_MODULES.filter(function (m) { return m.enabled; });
}

function readDepartmentModuleSheet_(moduleId) {
  var mod = null;
  for (var i = 0; i < DEPARTMENT_MODULES.length; i++) {
    if (DEPARTMENT_MODULES[i].id === moduleId && DEPARTMENT_MODULES[i].enabled) {
      mod = DEPARTMENT_MODULES[i];
      break;
    }
  }
  if (!mod) {
    throw new Error('الوحدة غير مفعّلة أو غير موجودة.');
  }
  var ss = getExternalSpreadsheet_();
  var data = readSheetData_(ss, mod.sheetName);
  return {
    module: mod,
    headers: data.headers,
    rows: data.rows
  };
}
