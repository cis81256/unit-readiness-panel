import type { ReactNode } from 'react';

interface StatCardProps {
  title: string;
  shortTitle?: string;
  value: string | number;
  subtitle?: string;
  shortSubtitle?: string;
  icon?: ReactNode;
  accent?: 'sky' | 'emerald' | 'amber' | 'rose' | 'slate';
  progressPct?: number | null;
  className?: string;
}

const ACCENT_MAP = {
  sky: 'text-sky-400 bg-sky-500/10 border-sky-500/25',
  emerald: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
  amber: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
  rose: 'text-rose-400 bg-rose-500/10 border-rose-500/25',
  slate: 'text-slate-300 bg-slate-800 border-slate-700',
};

const BAR_MAP = {
  sky: 'bg-sky-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  slate: 'bg-slate-500',
};

export function StatCard({
  title,
  shortTitle,
  value,
  subtitle,
  shortSubtitle,
  icon,
  accent = 'sky',
  progressPct,
  className = '',
}: StatCardProps) {
  const clamped =
    progressPct === null || progressPct === undefined
      ? null
      : Math.max(0, Math.min(100, progressPct));

  return (
    <div
      className={`bg-slate-900 border border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-5 flex flex-col justify-between ${className}`}
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <div className="text-[11px] sm:text-xs font-medium text-slate-400 truncate">
            {shortTitle ? (
              <>
                <span className="sm:hidden">{shortTitle}</span>
                <span className="hidden sm:inline">{title}</span>
              </>
            ) : (
              title
            )}
          </div>
          <div className="mt-1 sm:mt-2 text-xl sm:text-3xl font-bold text-white tabular-nums tracking-tight leading-none">
            {value}
          </div>
        </div>
        {icon && (
          <div className={`shrink-0 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border ${ACCENT_MAP[accent]}`}>
            {icon}
          </div>
        )}
      </div>

      {clamped !== null && (
        <div className="mt-2.5 sm:mt-4">
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${BAR_MAP[accent]}`}
              style={{ width: `${clamped}%` }}
            />
          </div>
        </div>
      )}

      {(subtitle || shortSubtitle) && (
        <div className="mt-1.5 sm:mt-2.5 text-[11px] sm:text-xs text-slate-400 leading-snug">
          {shortSubtitle ? (
            <>
              <span className="sm:hidden">{shortSubtitle}</span>
              <span className="hidden sm:inline">{subtitle ?? shortSubtitle}</span>
            </>
          ) : (
            subtitle
          )}
        </div>
      )}
    </div>
  );
}
