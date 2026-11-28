import React, { useState } from 'react';

interface LogoProps {
  className?: string;
  compact?: boolean;
}

const BASE_URL = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');

const FALLBACK_SOURCES = [
  `${BASE_URL}assets/elislah_logo.png`,
  `${BASE_URL}assets/elislah_logo.jpg`,
  `${BASE_URL}assets/elislah_logo.webp`
];

export const Logo: React.FC<LogoProps> = ({ className = '', compact = false }) => {
  const [srcIdx, setSrcIdx] = useState(0);

  if (srcIdx >= FALLBACK_SOURCES.length) {
    return (
      <div className={`flex items-center gap-2.5 ${className}`}>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-800 text-gold-400 font-bold text-lg shadow-sm border border-gold-400/40">
          إ
        </div>
        <div className="text-right">
          <div className="font-bold text-emerald-950 leading-tight">مؤسسة الإصلاح الخيرية</div>
          {!compact && <div className="text-xs text-emerald-700">رسالتنا.. رحمة الناس ونفعهم</div>}
        </div>
      </div>
    );
  }

  return (
    <img
      src={FALLBACK_SOURCES[srcIdx]}
      alt="شعار مؤسسة الإصلاح الخيرية"
      onError={() => setSrcIdx((i) => i + 1)}
      className={`object-contain select-none ${compact ? 'max-h-12' : 'max-h-20'} w-auto ${className}`}
    />
  );
};
