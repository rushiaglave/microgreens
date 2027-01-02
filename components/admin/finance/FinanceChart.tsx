// Sales and costs for each day, week or month of the period, as paired columns.
// Colours are the validated default categorical slots 1 and 2 (blue, orange).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { FinanceReport } from '../../../lib/finance/metrics';
import { formatMoney, formatMoneyCompact } from '../../../lib/finance/metrics';
import { bucketLabel, formatDay, formatMonth } from '../../../lib/finance/period';

const SALES = '#257de0';
const COSTS = '#f47230';
const HEIGHT = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 56 };

function niceMax(value: number): number {
  if (value <= 0) return 100000; // ₹1,000
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const m = value / exp;
  const step = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10;
  return step * exp;
}

const FinanceChart: React.FC<{ report: FinanceReport }> = ({ report }) => {
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [width, setWidth] = useState(640);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [showTable]);

  const rows = useMemo(() => report.series.map((s) => {
    const costs = s.stock_cost + s.expenses;
    return { ...s, costs, profit: s.sales - costs };
  }), [report.series]);

  const max = niceMax(Math.max(0, ...rows.map((r) => Math.max(r.sales, r.costs))));
  const plotW = Math.max(width - PAD.left - PAD.right, 50);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = plotW / Math.max(rows.length, 1);
  const barW = Math.max(2, Math.min(24, (band - 6) / 2 - 1));
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const labelEvery = Math.ceil(rows.length / Math.max(1, Math.floor(plotW / 34)));

  const title = (start: string) =>
    report.bucket === 'month' ? formatMonth(start) : report.bucket === 'week' ? `Week of ${formatDay(start)}` : formatDay(start);

  const columnPath = (x: number, top: number, w: number) => {
    const bottom = y(0);
    const h = bottom - top;
    if (h <= 0) return '';
    const r = Math.min(4, h, w / 2);
    return `M${x},${bottom} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${bottom} Z`;
  };

  const active = hover !== null ? rows[hover] : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-4 text-xs text-slate-700" aria-hidden="true">
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: SALES }} />Sales</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: COSTS }} />Costs (stock + expenses)</span>
        </div>
        <button type="button" onClick={() => setShowTable((v) => !v)} className="text-xs font-semibold text-[#15803d] underline underline-offset-4">
          {showTable ? 'Show chart' : 'Show as table'}
        </button>
      </div>

      {showTable ? (
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 text-left sticky top-0 bg-white">
              <tr><th className="py-1.5 pr-3">Period</th><th className="py-1.5 pr-3 text-right">Sales</th><th className="py-1.5 pr-3 text-right">Stock</th>
                <th className="py-1.5 pr-3 text-right">Expenses</th><th className="py-1.5 text-right">Profit</th></tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((r) => (
                <tr key={r.start} className="border-t border-slate-100">
                  <td className="py-1.5 pr-3">{title(r.start)}</td>
                  <td className="py-1.5 pr-3 text-right">{formatMoney(r.sales)}</td>
                  <td className="py-1.5 pr-3 text-right">{formatMoney(r.stock_cost)}</td>
                  <td className="py-1.5 pr-3 text-right">{formatMoney(r.expenses)}</td>
                  <td className={`py-1.5 text-right font-semibold ${r.profit < 0 ? 'text-red-700' : ''}`}>{formatMoney(r.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative" ref={box}>
          <svg width={width} height={HEIGHT} role="img" aria-label={`Sales and costs by ${report.bucket}. Use "Show as table" for the numbers.`}
            onMouseLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#94a3b8' : '#e2e8f0'} strokeWidth={1} />
                <text x={PAD.left - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="#64748b">{formatMoneyCompact(t)}</text>
              </g>
            ))}
            {rows.map((r, i) => {
              const cx = PAD.left + band * i + band / 2;
              const salesX = cx - barW - 1;
              const costsX = cx + 1;
              return (
                <g key={r.start}>
                  {hover === i && <rect x={PAD.left + band * i} y={PAD.top} width={band} height={plotH} fill="#f1f5f9" />}
                  <path d={columnPath(salesX, y(r.sales), barW)} fill={SALES} />
                  <path d={columnPath(costsX, y(r.costs), barW)} fill={COSTS} />
                  {i % labelEvery === 0 && (
                    <text x={cx} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill="#64748b">{bucketLabel(report.bucket, r.start)}</text>
                  )}
                  {/* Hover area: the whole column of the band, bigger than the bars. */}
                  <rect x={PAD.left + band * i} y={PAD.top} width={band} height={plotH + PAD.bottom} fill="transparent"
                    onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}
                    aria-label={`${title(r.start)}: sales ${formatMoney(r.sales)}, costs ${formatMoney(r.costs)}, profit ${formatMoney(r.profit)}`} />
                </g>
              );
            })}
          </svg>
          {active && hover !== null && (
            <div className="absolute z-10 pointer-events-none bg-white border border-slate-200 shadow-lg rounded-lg px-3 py-2 text-xs w-48"
              style={{ left: Math.min(Math.max(PAD.left + band * hover + band / 2 - 96, 0), Math.max(width - 192, 0)), top: 0 }}>
              <p className="font-bold text-slate-900 mb-1">{title(active.start)}</p>
              <p className="flex justify-between"><span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ background: SALES }} />Sales</span><span className="tabular-nums">{formatMoney(active.sales)}</span></p>
              <p className="flex justify-between"><span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ background: COSTS }} />Costs</span><span className="tabular-nums">{formatMoney(active.costs)}</span></p>
              <p className="flex justify-between text-slate-500 pl-3.5"><span>Stock</span><span className="tabular-nums">{formatMoney(active.stock_cost)}</span></p>
              <p className="flex justify-between text-slate-500 pl-3.5"><span>Expenses</span><span className="tabular-nums">{formatMoney(active.expenses)}</span></p>
              <p className="flex justify-between font-semibold border-t border-slate-100 mt-1 pt-1"><span>{active.profit < 0 ? 'Loss' : 'Profit'}</span><span className="tabular-nums">{formatMoney(active.profit)}</span></p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default FinanceChart;
