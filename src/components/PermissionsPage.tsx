import React, { useCallback, useEffect, useState } from 'react';
import {
  UserPlus,
  Edit3,
  Trash2,
  ShieldCheck,
  RefreshCw,
  X,
  Save,
  Loader2,
  Check,
  Ban,
  Lock,
  Eye,
  EyeOff
} from 'lucide-react';
import { api } from '../api/client';
import type { AuthUser, ManagedUser, UserPermissions } from '../types';
import { COMMON_DEPARTMENTS, normalizeArabic } from '../utils/formatters';

interface PermissionsPageProps {
  currentUser: AuthUser;
  onNotify: (type: 'success' | 'error' | 'info', title: string, details?: string) => void;
}

const DEFAULT_PERMS: UserPermissions = {
  form: true,
  accepted: false,
  rejected: false,
  postponed: false,
  archive: false,
  editDecision: true,
  batchTransfer: false,
  exportToDept: false
};

const PERMISSION_LABELS: Array<{ key: keyof UserPermissions; label: string }> = [
  { key: 'form', label: 'صلاحية استمارة تطوع' },
  { key: 'accepted', label: 'صلاحية قبول' },
  { key: 'rejected', label: 'صلاحية رفض' },
  { key: 'postponed', label: 'صلاحية تأجيل' },
  { key: 'archive', label: 'صلاحية سجل إدارة التطوع' },
  { key: 'editDecision', label: 'صلاحية تعديل القرار والحالة والنقل (نقل / تم)' },
  { key: 'batchTransfer', label: 'صلاحية النقل الجماعي' },
  { key: 'exportToDept', label: 'صلاحية الترحيل للإدارة' }
];

export const PermissionsPage: React.FC<PermissionsPageProps> = ({ currentUser, onNotify }) => {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hiddenPasswords, setHiddenPasswords] = useState<Record<string, boolean>>({});

  const [editingUsername, setEditingUsername] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<string>('منسق التطوع');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('نشط');
  const [perms, setPerms] = useState<UserPermissions>({ ...DEFAULT_PERMS });

  const isOwner = normalizeArabic(currentUser.role) === normalizeArabic('مالك النظام');

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listUsers();
      setUsers(res.users);
    } catch (err) {
      onNotify('error', 'تعذر تحميل المستخدمين', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const applyRolePreset = (selectedRole: string) => {
    setRole(selectedRole);
    const norm = normalizeArabic(selectedRole);
    if (norm === normalizeArabic('مسؤول التطوع')) {
      setDepartment('الكل');
      setPerms({
        form: true,
        accepted: true,
        rejected: true,
        postponed: true,
        archive: true,
        editDecision: true,
        batchTransfer: true,
        exportToDept: true
      });
    } else if (norm === normalizeArabic('منسق التطوع')) {
      setDepartment('');
      setPerms({
        form: true,
        accepted: false,
        rejected: false,
        postponed: true,
        archive: false,
        editDecision: true,
        batchTransfer: false,
        exportToDept: false
      });
    } else if (norm === normalizeArabic('مسؤول إدارة')) {
      setPerms({
        form: false,
        accepted: true,
        rejected: false,
        postponed: false,
        archive: true,
        editDecision: false,
        batchTransfer: false,
        exportToDept: false
      });
    }
  };

  const openCreateModal = () => {
    setEditingUsername(null);
    setName('');
    setUsername('');
    setPassword('');
    setStatus('نشط');
    applyRolePreset('منسق التطوع');
    setModalOpen(true);
  };

  const openEditModal = (u: ManagedUser) => {
    if (u.canEdit === false) return;
    setEditingUsername(u.username);
    setName(u.name);
    setUsername(u.username);
    setPassword(u.passwordMasked ? '' : u.password || '');
    setRole(u.role);
    setDepartment(u.department || '');
    setStatus(u.status || 'نشط');
    setPerms({ ...u.permissions });
    setModalOpen(true);
  };

  const togglePasswordVisibility = (targetUsername: string) => {
    setHiddenPasswords((prev) => ({
      ...prev,
      [targetUsername]: !prev[targetUsername]
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !username.trim()) {
      onNotify('error', 'يرجى إدخال الاسم واسم المستخدم');
      return;
    }
    if (!editingUsername && !password.trim()) {
      onNotify('error', 'يرجى إدخال كلمة المرور للمستخدم الجديد');
      return;
    }
    if (normalizeArabic(role) === normalizeArabic('مسؤول إدارة') && !department.trim()) {
      onNotify('error', 'يرجى تحديد الإدارة التابع لها لمسؤول الإدارة');
      return;
    }

    setSaving(true);
    try {
      await api.upsertUser({
        name: name.trim(),
        username: username.trim(),
        ...(password.trim() ? { password: password.trim() } : {}),
        role,
        department: department.trim() || (normalizeArabic(role) === normalizeArabic('مسؤول إدارة') ? '' : 'الكل'),
        permissions: perms,
        status
      });
      onNotify('success', editingUsername ? 'تم تحديث صلاحيات المستخدم بنجاح' : 'تمت إضافة المستخدم وحفظه في الشيت');
      setModalOpen(false);
      await fetchUsers();
    } catch (err) {
      onNotify('error', 'تعذر حفظ بيانات المستخدم', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: AuthUser) => {
    if (!window.confirm(`هل أنت متأكد من حذف حساب "${u.name}" (@${u.username})؟`)) return;
    try {
      await api.deleteUser(u.username);
      onNotify('success', `تم حذف المستخدم @${u.username}`);
      await fetchUsers();
    } catch (err) {
      onNotify('error', 'تعذر حذف المستخدم', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-emerald-950 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-gold-600" />
            <span>إدارة الصلاحيات والمستخدمين</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isOwner
              ? 'صلاحيات المالك الكاملة: يمكنك عرض كافة المستخدمين وكلمات مرورهم وتعديل صلاحياتهم أو حذفهم وحفظها مباشرة في ورقة المستخدمين والصلاحيات.'
              : 'صلاحيات مسؤول التطوع: يمكنك إدارة حسابات وصلاحيات منسق التطوع ومسؤول الإدارة وحفظها فوراً في الشيت، مع حماية حسابات زملائك من نفس الرتبة.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchUsers}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-2 text-xs font-bold shadow-sm cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-gold-400" />
            <span>إضافة مستخدم جديد</span>
          </button>
        </div>
      </div>

      {/* جدول المستخدمين */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-emerald-950 text-white text-xs font-bold">
                <th className="py-3.5 px-4">الاسم</th>
                <th className="py-3.5 px-4">اسم المستخدم</th>
                <th className="py-3.5 px-4">كلمة المرور</th>
                <th className="py-3.5 px-4">الدور الوظيفي</th>
                <th className="py-3.5 px-4">الإدارة المحددة</th>
                <th className="py-3.5 px-4">صلاحيات الصفحات والعمليات</th>
                <th className="py-3.5 px-4">الحالة</th>
                <th className="py-3.5 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-700" />
                    جاري تحميل قائمة المستخدمين...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    لا توجد حسابات مسجلة في هذا النطاق بعد. اضغط على "إضافة مستخدم جديد".
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const targetIsOwner = normalizeArabic(u.role) === normalizeArabic('مالك النظام');
                  const activePerms = PERMISSION_LABELS.filter((p) => u.permissions[p.key]);
                  const disabled = normalizeArabic(u.status) === normalizeArabic('معطل');
                  const isHidden = Boolean(hiddenPasswords[u.username]);
                  const canEditRow = u.canEdit !== false;
                  const canDeleteRow = u.canDelete !== false && !targetIsOwner;

                  return (
                    <tr key={u.username} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <span>{u.name}</span>
                          {u.isSelf && (
                            <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                              أنت
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600">@{u.username}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {u.passwordMasked ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 font-mono text-xs border border-slate-200">
                            <Lock className="w-3 h-3 text-slate-400" />
                            <span>••••••••</span>
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-mono text-xs text-slate-800">
                            <span>{isHidden ? '••••••••' : u.password || '—'}</span>
                            {u.password && (
                              <button
                                type="button"
                                onClick={() => togglePasswordVisibility(u.username)}
                                className="text-slate-400 hover:text-emerald-700 cursor-pointer"
                                title={isHidden ? 'إظهار كلمة المرور' : 'إخفاء كلمة المرور'}
                              >
                                {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            targetIsOwner
                              ? 'bg-gold-100 text-gold-700 border border-gold-200'
                              : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-700">
                        {u.department || '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1 max-w-md">
                          {activePerms.length === 0 ? (
                            <span className="text-xs text-slate-400">لا توجد صلاحيات مفعّلة</span>
                          ) : (
                            activePerms.map((p) => (
                              <span
                                key={p.key}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium"
                              >
                                <Check className="w-3 h-3 text-emerald-600" />
                                {p.label.replace('صلاحية ', '')}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {disabled ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full">
                            <Ban className="w-3 h-3" /> معطّل
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                            نشط
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {!canEditRow && !canDeleteRow ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 bg-slate-100 px-2.5 py-1 rounded-lg">
                            <Lock className="w-3 h-3" />
                            <span>{u.isSelf ? 'حسابك الشخصي' : 'حساب زميل (محمي)'}</span>
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {canEditRow && (
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="p-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition cursor-pointer"
                                title="تعديل الصلاحيات"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                            {canDeleteRow && (
                              <button
                                type="button"
                                onClick={() => handleDelete(u)}
                                className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 transition cursor-pointer"
                                title="حذف المستخدم"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* نافذة إضافة / تعديل مستخدم */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-gold-400/30 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-emerald-950 text-white px-6 py-4 flex items-center justify-between">
              <h3 className="font-extrabold text-base">
                {editingUsername ? `تعديل صلاحيات @${editingUsername}` : 'إضافة مستخدم جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg bg-emerald-900 hover:bg-emerald-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الاسم الكامل</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثال: أحمد محمد"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم المستخدم (للدخول)</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingUsername)}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="مثال: ahmed_coord"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    كلمة المرور {editingUsername && '(اتركها فارغة للإبقاء على الحالية)'}
                  </label>
                  <input
                    type="text"
                    required={!editingUsername}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="أدخل كلمة المرور"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الدور الوظيفي</label>
                  <select
                    value={role}
                    disabled={normalizeArabic(role) === normalizeArabic('مالك النظام')}
                    onChange={(e) => applyRolePreset(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold focus:border-emerald-700 focus:outline-none disabled:bg-slate-100"
                  >
                    {isOwner && normalizeArabic(role) === normalizeArabic('مالك النظام') && (
                      <option value="مالك النظام">مالك النظام</option>
                    )}
                    {isOwner && <option value="مسؤول التطوع">مسؤول التطوع</option>}
                    <option value="منسق التطوع">منسق التطوع</option>
                    <option value="مسؤول إدارة">مسؤول إدارة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    الإدارة المحددة {normalizeArabic(role) === normalizeArabic('مسؤول إدارة') && '*'}
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold focus:border-emerald-700 focus:outline-none"
                  >
                    {normalizeArabic(role) !== normalizeArabic('مسؤول إدارة') ? (
                      <option value="الكل">الكل</option>
                    ) : (
                      <option value="">-- اختر الإدارة --</option>
                    )}
                    {COMMON_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">حالة الحساب</label>
                  <select
                    value={status}
                    disabled={normalizeArabic(role) === normalizeArabic('مالك النظام')}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold focus:border-emerald-700 focus:outline-none"
                  >
                    <option value="نشط">نشط</option>
                    <option value="معطل">معطل</option>
                  </select>
                </div>
              </div>

              {/* مصفوفة الصلاحيات */}
              <div className="pt-2">
                <div className="text-xs font-extrabold text-emerald-950 mb-2.5">
                  صلاحيات الصفحات والأزرار (تُحفظ مباشرة في ورقة المستخدمين والصلاحيات):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PERMISSION_LABELS.map((item) => {
                    const checked = perms[item.key];
                    const isOwnerTarget = normalizeArabic(role) === normalizeArabic('مالك النظام');
                    return (
                      <label
                        key={item.key}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 cursor-pointer transition ${
                          checked
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        <span className="text-xs font-bold">{item.label}</span>
                        <input
                          type="checkbox"
                          checked={isOwnerTarget ? true : checked}
                          disabled={isOwnerTarget}
                          onChange={(e) =>
                            setPerms((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="w-4 h-4 rounded text-emerald-700 focus:ring-emerald-600"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white px-5 py-2 text-xs font-bold shadow-sm cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>حفظ الصلاحيات في الشيت</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
