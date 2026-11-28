import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 left-5 z-50 flex flex-col gap-2.5 max-w-md w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => {
        const styles = {
          success: 'bg-emerald-900 text-white border-emerald-700',
          error: 'bg-rose-900 text-white border-rose-700',
          warning: 'bg-amber-800 text-white border-amber-600',
          info: 'bg-slate-800 text-white border-slate-700'
        }[t.type];

        const Icon = {
          success: CheckCircle2,
          error: AlertCircle,
          warning: AlertTriangle,
          info: Info
        }[t.type];

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-xl transition-all ${styles}`}
          >
            <Icon className="w-5 h-5 mt-0.5 shrink-0 text-gold-400" />
            <div className="flex-1 text-sm">
              <div className="font-bold">{t.title}</div>
              {t.details && <div className="text-xs opacity-90 mt-0.5 whitespace-pre-line">{t.details}</div>}
            </div>
            <button
              onClick={() => onDismiss(t.id)}
              className="opacity-70 hover:opacity-100 p-0.5 rounded"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
