import React from 'react';
import {
  ClipboardList,
  CheckCircle,
  XCircle,
  Clock,
  Archive,
  Building2,
  UsersRound,
  LogOut,
  KeyRound,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import type { AuthUser, ConnectionInfo, OperationalSheetName } from '../types';
import { normalizeArabic } from '../utils/formatters';
import { Logo } from './Logo';

export type ActivePage =
  | { kind: 'sheet'; sheetName: OperationalSheetName }
  | { kind: 'external' }
  | { kind: 'permissions' };

interface SidebarProps {
  user: AuthUser;
  connection: ConnectionInfo | null;
  activePage: ActivePage;
  onSelectPage: (page: ActivePage) => void;
  onOpenOwnerPassword: () => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const SHEET_NAV: Array<{
  sheetName: OperationalSheetName;
  label: string;
  permKey: keyof AuthUser['permissions'];
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { sheetName: 'استمارة تطوع', label: 'استمارة تطوع', permKey: 'form', icon: ClipboardList },
  { sheetName: 'قبول', label: 'قبول', permKey: 'accepted', icon: CheckCircle },
  { sheetName: 'رفض', label: 'رفض', permKey: 'rejected', icon: XCircle },
  { sheetName: 'تأجيل', label: 'تأجيل', permKey: 'postponed', icon: Clock },
  { sheetName: 'سجل ادارة التطوع', label: 'سجل إدارة التطوع', permKey: 'archive', icon: Archive }
];

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  connection,
  activePage,
  onSelectPage,
  onOpenOwnerPassword,
  onLogout,
  mobileOpen,
  onCloseMobile
}) => {
  const isOwner = normalizeArabic(user.role) === normalizeArabic('مالك النظام');
  const isVolManager = normalizeArabic(user.role) === normalizeArabic('مسؤول التطوع');
  const canManageUsers = isOwner || isVolManager;
  const canViewExternal =
    isOwner || isVolManager || user.permissions.exportToDept || user.permissions.archive;

  const visibleSheets = SHEET_NAV.filter((item) => isOwner || user.permissions[item.permKey]);

  const handleNav = (page: ActivePage) => {
    onSelectPage(page);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-30 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 right-0 h-screen lg:sticky lg:top-0 lg:h-screen lg:self-start lg:shrink-0 z-40 w-72 bg-emerald-950 text-white flex flex-col border-l border-emerald-800/60 shadow-2xl lg:shadow-none transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        {/* رأس القائمة الجانبية بالشعار */}
        <div className="p-4 border-b border-emerald-800/70">
          <div className="flex items-center justify-between lg:hidden mb-2">
            <span className="text-xs text-gold-400 font-bold">القائمة الرئيسية</span>
            <button onClick={onCloseMobile} className="p-1 text-emerald-200 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="bg-white rounded-xl p-2.5 shadow-sm flex items-center justify-center border border-gold-400/40">
            <Logo compact />
          </div>
          <div className="mt-2.5 text-center">
            <div className="text-xs font-bold text-gold-400 tracking-wide">منظومة إدارة التطوع والمقابلات</div>
          </div>
        </div>

        {/* روابط الصفحات */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1.5">
          <div className="px-3 py-1.5 text-[11px] font-bold text-emerald-300/80 uppercase tracking-wider">
            صفحات التقديم والفرز
          </div>
          {visibleSheets.map((item) => {
            const Icon = item.icon;
            const isActive = activePage.kind === 'sheet' && activePage.sheetName === item.sheetName;
            return (
              <button
                key={item.sheetName}
                onClick={() => handleNav({ kind: 'sheet', sheetName: item.sheetName })}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-emerald-800 text-white border border-gold-400/50 shadow-sm'
                    : 'text-emerald-100/85 hover:bg-emerald-900/80 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-gold-400' : 'text-emerald-300'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          {canViewExternal && (
            <>
              <div className="px-3 pt-4 pb-1.5 text-[11px] font-bold text-emerald-300/80 uppercase tracking-wider">
                الشيت الخارجي والإدارات
              </div>
              <button
                onClick={() => handleNav({ kind: 'external' })}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  activePage.kind === 'external'
                    ? 'bg-emerald-800 text-white border border-gold-400/50 shadow-sm'
                    : 'text-emerald-100/85 hover:bg-emerald-900/80 hover:text-white'
                }`}
              >
                <Building2
                  className={`w-4 h-4 shrink-0 ${
                    activePage.kind === 'external' ? 'text-gold-400' : 'text-emerald-300'
                  }`}
                />
                <span className="truncate">إدارة التطوع (الخارجي)</span>
              </button>
            </>
          )}

          {canManageUsers && (
            <>
              <div className="px-3 pt-4 pb-1.5 text-[11px] font-bold text-emerald-300/80 uppercase tracking-wider">
                الإدارة والأمان
              </div>
              <button
                onClick={() => handleNav({ kind: 'permissions' })}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  activePage.kind === 'permissions'
                    ? 'bg-emerald-800 text-white border border-gold-400/50 shadow-sm'
                    : 'text-emerald-100/85 hover:bg-emerald-900/80 hover:text-white'
                }`}
              >
                <UsersRound
                  className={`w-4 h-4 shrink-0 ${
                    activePage.kind === 'permissions' ? 'text-gold-400' : 'text-emerald-300'
                  }`}
                />
                <span className="truncate">إدارة الصلاحيات والمستخدمين</span>
              </button>
            </>
          )}
        </nav>

        {/* بطاقة المستخدم وحالة الاتصال */}
        <div className="p-3.5 border-t border-emerald-800/70 bg-emerald-950/80 space-y-3">
          {connection && (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-900/70 px-3 py-2 text-xs border border-emerald-800">
              {connection.twoWaySync ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-gold-400 shrink-0" />
              )}
              <span className="text-emerald-100 leading-snug">{connection.label}</span>
            </div>
          )}

          <div className="rounded-xl bg-emerald-900/60 p-3 border border-emerald-800/80">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-sm text-white truncate">{user.name || user.username}</div>
                <div className="text-xs text-gold-400 font-medium mt-0.5">{user.role}</div>
              </div>
              <span className="text-[11px] bg-emerald-800 text-emerald-100 px-2 py-0.5 rounded-full border border-emerald-700 shrink-0">
                @{user.username}
              </span>
            </div>
            {user.department && user.department !== 'الكل' && (
              <div className="mt-2 text-xs text-emerald-200 bg-emerald-950/60 rounded-lg px-2.5 py-1">
                الإدارة: <span className="font-bold text-white">{user.department}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isOwner && (
              <button
                onClick={onOpenOwnerPassword}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 border border-gold-400/30 text-gold-200 py-2 px-2.5 text-xs font-bold transition cursor-pointer"
                title="تغيير كلمة مرور المالك"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>كلمة المرور</span>
              </button>
            )}
            <button
              onClick={onLogout}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-rose-900/70 hover:bg-rose-800 text-rose-100 py-2 px-2.5 text-xs font-bold transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
