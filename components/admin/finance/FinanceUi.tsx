// Small building blocks shared by the Finance screens.
import React, { useEffect, useRef } from 'react';

export const Card: React.FC<{ title?: string; action?: React.ReactNode; className?: string; children: React.ReactNode }> = ({
  title, action, className = '', children,
}) => (
  <section className={`bg-white rounded-xl border border-slate-200 p-4 ${className}`}>
    {(title || action) && (
      <div className="flex items-center justify-between gap-3 mb-3">
        {title && <h2 className="text-sm font-bold text-slate-900">{title}</h2>}
        {action}
      </div>
    )}
    {children}
  </section>
);

export const Modal: React.FC<{ title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }> = ({
  title, onClose, wide, children,
}) => {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // Runs once when the dialog opens, so typing is never interrupted by a refresh behind it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    window.addEventListener('keydown', onKey);
    box.current?.querySelector<HTMLElement>('[data-autofocus], input:not([type=hidden]), select, textarea')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="fixed inset-0 z-40 bg-slate-900/40 flex items-start sm:items-center justify-center p-3 overflow-y-auto" onMouseDown={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title}
        className={`w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} bg-white rounded-2xl shadow-xl p-5 my-6`}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 text-xl leading-none" aria-label="Close">×</button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const Field: React.FC<{ label: string; htmlFor?: string; hint?: string; children: React.ReactNode }> = ({ label, htmlFor, hint, children }) => (
  <div>
    <label htmlFor={htmlFor} className="block text-xs font-bold text-slate-700 mb-1">{label}</label>
    {children}
    {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
  </div>
);

export const inputClass =
  'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#15803d] disabled:bg-slate-100';
export const primaryButton =
  'px-4 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-bold';
export const secondaryButton =
  'px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-sm font-semibold text-slate-700';

/** A figure with a label, and an optional line under it. */
export const Stat: React.FC<{ label: string; value: string; sub?: React.ReactNode; tone?: 'good' | 'bad' }> = ({ label, value, sub, tone }) => (
  <div className="bg-white rounded-xl border border-slate-200 p-4 min-w-0">
    <p className="text-xs font-semibold text-slate-500">{label}</p>
    <p className={`mt-1 text-2xl font-bold tabular-nums truncate ${tone === 'bad' ? 'text-red-700' : tone === 'good' ? 'text-emerald-800' : 'text-slate-900'}`}>
      {value}
    </p>
    {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
  </div>
);

/** "▲ 12 %" in green or "▼ 5 %" in red, with words so it doesn't rely on colour. */
export const ChangeBadge: React.FC<{ text: string; up: boolean | null; goodWhenUp?: boolean; vs: string }> = ({ text, up, goodWhenUp = true, vs }) => {
  if (!text) return <span>No figures for {vs} to compare</span>;
  const good = up === null ? null : up === goodWhenUp;
  return (
    <span>
      <span className={`font-semibold ${good === null ? 'text-slate-600' : good ? 'text-emerald-700' : 'text-red-700'}`}>{text}</span> vs {vs}
    </span>
  );
};

/** A row in a list of figures: name, explanation and value. */
export const MetricRow: React.FC<{ name: string; help?: string; value: string; tone?: 'good' | 'bad' }> = ({ name, help, value, tone }) => (
  <div className="flex items-start justify-between gap-4 py-2 border-b border-slate-100 last:border-0">
    <div className="min-w-0">
      <p className="text-sm text-slate-800">{name}</p>
      {help && <p className="text-xs text-slate-500">{help}</p>}
    </div>
    <p className={`text-sm font-bold tabular-nums whitespace-nowrap ${tone === 'bad' ? 'text-red-700' : tone === 'good' ? 'text-emerald-800' : 'text-slate-900'}`}>{value}</p>
  </div>
);

/** A thin bar showing a share of 100 %. */
export const ShareBar: React.FC<{ share: number | null; label: string }> = ({ share, label }) => (
  <div className="h-2 rounded-full bg-slate-100 overflow-hidden" role="img" aria-label={label}>
    <div className="h-full rounded-full bg-[#257de0]" style={{ width: `${Math.max(0, Math.min(1, share ?? 0)) * 100}%` }} />
  </div>
);

export const Notice: React.FC<{ tone?: 'error' | 'info' | 'good'; children: React.ReactNode }> = ({ tone = 'info', children }) => (
  <div role={tone === 'error' ? 'alert' : 'status'}
    className={`rounded-lg px-3 py-2 text-sm ${tone === 'error' ? 'bg-red-50 text-red-800 border border-red-200'
      : tone === 'good' ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'bg-slate-50 text-slate-700 border border-slate-200'}`}>
    {children}
  </div>
);
