// Admin > Rewards: which customer got which discount (and, later, other rewards).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  byCustomer, fetchRewards, formatWhen, matchesSearch, Reward, rewardDetail, RewardsSetupError, rewardTypeLabel,
} from '../../lib/rewards';
import { formatRupeesShort as formatMoney } from '../../lib/billing/money';
import { addDays, isDate, monthStart, todayInIndia } from '../../lib/finance/period';
import { csvRupees, downloadCsv, toCsv } from '../../lib/finance/api';
import { Card, inputClass, Notice, secondaryButton, Stat } from './finance/FinanceUi';

type Range = 'today' | '7days' | 'month' | 'year' | 'custom';
const RANGES: { id: Range; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7days', label: 'Last 7 days' },
  { id: 'month', label: 'This month' },
  { id: 'year', label: 'Last 12 months' },
  { id: 'custom', label: 'Dates' },
];

const RewardsPage: React.FC = () => {
  const today = todayInIndia();
  const [range, setRange] = useState<Range>('month');
  const [customFrom, setCustomFrom] = useState(monthStart(today));
  const [customTo, setCustomTo] = useState(today);
  const [view, setView] = useState<'list' | 'customers'>('list');
  const [search, setSearch] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);
  const [rewards, setRewards] = useState<Reward[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setupMissing, setSetupMissing] = useState(false);
  const [loading, setLoading] = useState(false);

  const [from, to] = useMemo((): [string, string] => {
    switch (range) {
      case 'today': return [today, today];
      case '7days': return [addDays(today, -6), today];
      case 'month': return [monthStart(today), today];
      case 'year': return [addDays(today, -364), today];
      default: return [customFrom, customTo >= customFrom ? customTo : customFrom];
    }
  }, [range, today, customFrom, customTo]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRewards(await fetchRewards(from, to));
    } catch (e) {
      if (e instanceof RewardsSetupError) setSetupMissing(true);
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    document.title = 'Rewards | Prakriti Greens Admin';
    load();
  }, [load]);

  const shown = useMemo(
    () => (rewards ?? []).filter((r) => (showCancelled || r.status !== 'cancelled') && matchesSearch(r, search)),
    [rewards, search, showCancelled],
  );
  const active = shown.filter((r) => r.status !== 'cancelled');
  const customers = useMemo(() => byCustomer(shown), [shown]);
  const totalValue = active.reduce((s, r) => s + r.value_paise, 0);
  const withPhone = active.filter((r) => r.customer_phone).length;
  const knownCustomers = customers.filter((c) => c.phone).length;

  const exportCsv = () => {
    const rows = [
      ['Date', 'Customer name', 'Mobile', 'Reward', 'Details', 'Value (Rs)', 'Bill', 'Bill before (Rs)', 'Bill after (Rs)', 'Given by', 'Status'],
      ...shown.map((r) => [
        formatWhen(r.given_at), r.customer_name, r.customer_phone, rewardTypeLabel(r.reward_type), rewardDetail(r),
        csvRupees(r.value_paise), r.ref, csvRupees(r.before_paise), csvRupees(r.after_paise), r.given_by,
        r.status === 'cancelled' ? `Cancelled: ${r.cancel_reason ?? ''}` : 'Given',
      ]),
    ];
    downloadCsv(`prakriti-greens-rewards-${from}-to-${to}.csv`, toCsv(rows));
  };

  if (setupMissing) {
    return (
      <Card title="Rewards">
        <Notice tone="error">{error}</Notice>
        <p className="text-sm text-slate-600 mt-3">
          Open Supabase → SQL Editor → New query, paste <strong>supabase/08_rewards.sql</strong>, and press Run. Then reload this page.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Rewards</h1>
        <p className="text-sm text-slate-600">
          Every discount given to a customer, with their name and mobile. New kinds of rewards will appear here too.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border border-slate-300 overflow-hidden" role="group" aria-label="Period">
          {RANGES.map((r) => (
            <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => setRange(r.id)}
              className={`px-3 py-1.5 text-sm font-semibold ${range === r.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}>
              {r.label}
            </button>
          ))}
        </div>
        {range === 'custom' && (
          <div className="flex items-center gap-2 text-sm">
            <input type="date" aria-label="From" value={customFrom} max={today}
              onChange={(e) => isDate(e.target.value) && setCustomFrom(e.target.value)} className={`${inputClass} w-auto`} />
            <span>to</span>
            <input type="date" aria-label="To" value={customTo} min={customFrom} max={today}
              onChange={(e) => isDate(e.target.value) && setCustomTo(e.target.value)} className={`${inputClass} w-auto`} />
          </div>
        )}
        <input id="rewards-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search mobile, name or bill no." aria-label="Search rewards" className={`${inputClass} w-64`} />
        <label className="flex items-center gap-1.5 text-sm text-slate-700">
          <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} className="accent-[#15803d]" />
          Show cancelled bills
        </label>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={load} disabled={loading} className={secondaryButton}>{loading ? 'Loading...' : 'Refresh'}</button>
          <button type="button" onClick={exportCsv} disabled={!shown.length} className={secondaryButton}>Download</button>
        </div>
      </div>

      {error && <Notice tone="error">{error} <button type="button" onClick={load} className="underline font-semibold ml-1">Try again</button></Notice>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Rewards given" value={active.length.toLocaleString('en-IN')} />
        <Stat label="Total value" value={formatMoney(totalValue)} sub={active.length ? `Average ${formatMoney(Math.round(totalValue / active.length))}` : undefined} />
        <Stat label="Customers rewarded" value={knownCustomers.toLocaleString('en-IN')} sub="With a mobile number" />
        <Stat label="Without a mobile number" value={(active.length - withPhone).toLocaleString('en-IN')}
          tone={active.length - withPhone > 0 ? 'bad' : undefined}
          sub="Type the mobile on the bill to know who got it" />
      </div>

      <nav className="flex gap-1 border-b border-slate-300" aria-label="Rewards view">
        {([['list', 'All rewards'], ['customers', 'By customer']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setView(id)} aria-current={view === id ? 'page' : undefined}
            className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px ${view === id ? 'border-[#15803d] text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
            {label}
          </button>
        ))}
      </nav>

      {rewards === null && loading && <p className="text-sm text-slate-500">Loading...</p>}

      {rewards !== null && view === 'list' && (
        <Card>
          {shown.length === 0 ? <p className="text-sm text-slate-500 py-6 text-center">No rewards {search ? 'match this search' : 'in this period'}.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-slate-500 text-left">
                  <tr>
                    <th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Customer</th><th className="py-2 pr-3">Mobile</th>
                    <th className="py-2 pr-3">Reward</th><th className="py-2 pr-3 text-right">Value</th><th className="py-2 pr-3">Bill</th>
                    <th className="py-2">Given by</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const cancelled = r.status === 'cancelled';
                    return (
                      <tr key={`${r.reward_type}-${r.bill_id}`} className={`border-t border-slate-100 align-top ${cancelled ? 'text-slate-400' : ''}`}>
                        <td className="py-2 pr-3 whitespace-nowrap">{formatWhen(r.given_at)}</td>
                        <td className="py-2 pr-3">{r.customer_name ?? <span className="text-slate-400">–</span>}</td>
                        <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
                          {r.customer_phone
                            ? <button type="button" onClick={() => setSearch(r.customer_phone!)} className="hover:underline" title="Show only this customer">{r.customer_phone}</button>
                            : <span className="text-xs text-amber-700">Not given</span>}
                        </td>
                        <td className="py-2 pr-3">
                          <span className="font-semibold">{rewardDetail(r)}</span>
                          <span className="block text-xs text-slate-500">{rewardTypeLabel(r.reward_type)}</span>
                          {cancelled && <span className="block text-xs text-red-700">Bill cancelled{r.cancel_reason ? `: ${r.cancel_reason}` : ''}</span>}
                        </td>
                        <td className={`py-2 pr-3 text-right font-bold tabular-nums whitespace-nowrap ${cancelled ? 'line-through' : 'text-emerald-800'}`}>{formatMoney(r.value_paise)}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">
                          {r.ref}
                          <span className="block text-xs text-slate-500 tabular-nums">{formatMoney(r.before_paise)} → {formatMoney(r.after_paise)}</span>
                        </td>
                        <td className="py-2">{r.given_by ?? '–'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {rewards !== null && view === 'customers' && (
        <Card>
          {customers.length === 0 ? <p className="text-sm text-slate-500 py-6 text-center">No rewards in this period.</p> : (
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 text-left">
                <tr>
                  <th className="py-2 pr-3">Customer</th><th className="py-2 pr-3">Mobile</th><th className="py-2 pr-3 text-right">Rewards</th>
                  <th className="py-2 pr-3 text-right">Total value</th><th className="py-2 pr-3 text-right">Share of their bills</th><th className="py-2">Last reward</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {customers.map((c) => (
                  <tr key={c.key} className="border-t border-slate-100">
                    <td className="py-2 pr-3">{c.phone ? (c.name ?? '–') : <span className="text-amber-700">Customers without a mobile number</span>}</td>
                    <td className="py-2 pr-3">
                      {c.phone ? <button type="button" onClick={() => { setSearch(c.phone!); setView('list'); }} className="hover:underline">{c.phone}</button> : '–'}
                    </td>
                    <td className="py-2 pr-3 text-right">{c.count}</td>
                    <td className="py-2 pr-3 text-right font-bold text-emerald-800">{formatMoney(c.totalPaise)}</td>
                    <td className="py-2 pr-3 text-right">{c.billsPaise ? `${((c.totalPaise / c.billsPaise) * 100).toFixed(1)} %` : '–'}</td>
                    <td className="py-2 whitespace-nowrap">{formatWhen(c.last)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="text-xs text-slate-500 mt-3">Click a mobile number to see all of that customer's rewards. Cancelled bills are not counted.</p>
        </Card>
      )}
    </div>
  );
};

export default RewardsPage;
