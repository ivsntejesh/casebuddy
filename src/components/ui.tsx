// Shared look for every screen: case tags, page headers, cards and date formatting.
// Change a style here and it changes everywhere.
import { ReactNode } from 'react';

export const formatDate = (date: any) => {
  if (!date) return '';
  try {
    const d = new Date(date?.toDate ? date.toDate() : date);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return '';
  }
};

export const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

export const difficultyStyle: Record<string, string> = {
  easy: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  medium: 'bg-amber-50 text-amber-700 ring-amber-200',
  hard: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export const typeStyle: Record<string, string> = {
  consulting: 'bg-blue-50 text-blue-700 ring-blue-200',
  product: 'bg-purple-50 text-purple-700 ring-purple-200',
};

/** The white surface every section sits on. */
export const card = 'rounded-xl border border-gray-100 bg-white shadow-sm';

export function Tag({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${className ?? ''}`}>
      {children}
    </span>
  );
}

/** Type and difficulty chips, same colours on every screen. */
export function CaseTags({ type, difficulty }: { type?: string; difficulty?: string }) {
  return (
    <>
      {type && <Tag className={typeStyle[type] || 'bg-gray-50 text-gray-700 ring-gray-200'}>{capitalize(type)}</Tag>}
      {difficulty && (
        <Tag className={difficultyStyle[difficulty] || 'bg-gray-50 text-gray-700 ring-gray-200'}>{capitalize(difficulty)}</Tag>
      )}
    </>
  );
}

export function TodayBadge() {
  return (
    <span className="rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
      Today
    </span>
  );
}

/** Page title block used at the top of each page. */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">{title}</h1>
        {subtitle && <p className="mt-1 text-gray-600">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}
