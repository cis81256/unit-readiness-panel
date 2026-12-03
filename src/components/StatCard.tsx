import type { ReactNode } from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  accent?: 'sky' | 'emerald' | 'amber' | 'rose' | 'slate';
  progressPct?: number | null;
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
  value,
  subtitle,
  icon,
  accent = 'sky',
  progressPct,
}: StatCardProps) {
  const clamped =
    progressPct === null || progressPct === undefined
      ? null
      : Math.max(0, Math.min(100, progressPct));

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-400">{title}</div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-white tabular-nums tracking-tight">
            {value}
          </div>
        </div>
        {icon && (
          <div className={`p-2.5 rounded-xl border ${ACCENT_MAP[accent]}`}>
            {icon}
          </div>
        )}
      </div>

      {clamped !== null && (
        <div className="mt-4">
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${BAR_MAP[accent]}`}
              style={{ width: `${clamped}%` }}
            />
          </div>
        </div>
      )}

      {subtitle && <div className="mt-2.5 text-xs text-slate-400">{subtitle}</div>}
    </div>
  );
}
