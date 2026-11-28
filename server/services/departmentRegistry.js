import { CONFIG } from '../config.js';

/**
 * سجل الوحدات التخصصية للشيت الثاني (شيت إدارة التطوع الخارجي)
 * تصميم معماري بنظام الوحدات (Modular Architecture)
 * لتسهيل إضافة صفحات الإدارات التخصصية في المرحلة الثانية دون المساس بالبيانات الحالية
 */
export const EXTERNAL_DEPARTMENT_REGISTRY = [
  {
    id: 'main_volunteering',
    title: 'إدارة التطوع',
    description: 'الصفحة الرئيسية لاستقبال المتطوعين المقبولين والمرحّلين وتوليد الأكواد الرسمية',
    sheetName: CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING,
    phase: 1,
    enabled: true
  },
  {
    id: 'research_dept',
    title: 'الأبحاث',
    description: 'وحدة المرحلة الثانية لمتطوعي إدارة الأبحاث',
    sheetName: 'الأبحاث',
    phase: 2,
    enabled: false
  },
  {
    id: 'medical_dept',
    title: 'الطبية',
    description: 'وحدة المرحلة الثانية لمتطوعي الإدارة الطبية',
    sheetName: 'الطبية',
    phase: 2,
    enabled: false
  },
  {
    id: 'vehicles_dept',
    title: 'المركبات',
    description: 'وحدة المرحلة الثانية لمتطوعي إدارة المركبات',
    sheetName: 'المركبات',
    phase: 2,
    enabled: false
  },
  {
    id: 'pr_dept',
    title: 'العلاقات العامة',
    description: 'وحدة المرحلة الثانية لمتطوعي إدارة العلاقات العامة',
    sheetName: 'العلاقات العامة',
    phase: 2,
    enabled: false
  },
  {
    id: 'marketing_dept',
    title: 'التسويق',
    description: 'وحدة المرحلة الثانية لمتطوعي إدارة التسويق',
    sheetName: 'التسويق',
    phase: 2,
    enabled: false
  },
  {
    id: 'procurement_dept',
    title: 'المشتريات',
    description: 'وحدة المرحلة الثانية لمتطوعي إدارة المشتريات',
    sheetName: 'المشتريات',
    phase: 2,
    enabled: false
  },
  {
    id: 'small_projects_dept',
    title: 'المشروعات الصغيرة',
    description: 'وحدة المرحلة الثانية لمتطوعي إدارة المشروعات الصغيرة',
    sheetName: 'المشروعات الصغيرة',
    phase: 2,
    enabled: false
  },
  {
    id: 'services_dept',
    title: 'الخدمات',
    description: 'وحدة المرحلة الثانية لمتطوعي إدارة الخدمات',
    sheetName: 'الخدمات',
    phase: 2,
    enabled: false
  }
];

export function getRegisteredDepartmentModules() {
  return EXTERNAL_DEPARTMENT_REGISTRY;
}
