import React, { useState } from 'react';
import { KeyRound, X, Loader2, Save } from 'lucide-react';
import { api } from '../api/client';

interface OwnerPasswordModalProps {
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, details?: string) => void;
}

export const OwnerPasswordModal: React.FC<OwnerPasswordModalProps> = ({ onClose, onNotify }) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.trim().length < 4) {
      onNotify('error', 'كلمة المرور يجب أن تكون 4 أحرف على الأقل');
      return;
    }
    if (newPassword !== confirmPassword) {
      onNotify('error', 'كلمتا المرور غير متطابقتين');
      return;
    }
    setSaving(true);
    try {
      const res = await api.changeOwnerPassword(newPassword.trim());
      onNotify('success', res.message);
      onClose();
    } catch (err) {
      onNotify('error', 'تعذر تغيير كلمة المرور', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-gold-400/30 overflow-hidden">
        <div className="bg-emerald-950 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm">
            <KeyRound className="w-4 h-4 text-gold-400" />
            <span>تغيير كلمة مرور مدير النظام الأساسي</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg bg-emerald-900 hover:bg-emerald-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">كلمة المرور الجديدة</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">تأكيد كلمة المرور الجديدة</label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-2 text-xs font-bold cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>حفظ</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
