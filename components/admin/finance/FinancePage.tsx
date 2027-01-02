// Admin > Finance (owner only): sales, costs, profit and unit economics by day, week, month or year.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { EntryKind, FinanceReport } from '../../../lib/finance/metrics';
import { formatShare, payback, summarise, unitEconomics } from '../../../lib/finance/metrics';
import {
  csvRupees, downloadCsv, fetchCategories, fetchEntries, fetchRecurring, fetchReport, fetchUnpaidEntries,
  FinanceSetupError, kindLabel, modeLabel, postRecurringCosts, toCsv,
} from '../../../lib/finance/api';
import type { FinanceCategory, FinanceEntry, RecurringCost } from '../../../lib/finance/api';
import type { PeriodType } from '../../../lib/finance/period';
import { formatDay, isDate, periodFor, shiftAnchor, todayInIndia } from '../../../lib/finance/period';
import FinanceOverview from './FinanceOverview';
import { CancelEntryDialog, EntriesList, EntryForm, HistoryDialog, MarkPaidDialog } from './FinanceEntries';
import { CategoriesManager, RecurringCosts } from './FinanceSetup';
import { Card, inputClass, Notice, primaryButton, secondaryButton } from './FinanceUi';

type Tab = 'overview' | 'entries' | 'unpaid' | 'fixed' | 'categories';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'entries', label: 'Entries' },
  { id: 'unpaid', label: 'Not paid yet' },
  { id: 'fixed', label: 'Monthly fixed costs' },
  { id: 'categories', label: 'Categories' },
];
const PERIOD_TYPES: { id: PeriodType; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
  { id: 'custom', label: 'Dates' },
];

type Dialog =
  | { type: 'add'; kind: EntryKind }
  | { type: 'edit'; entry: FinanceEntry }
  | { type: 'cancel'; entry: FinanceEntry }
  | { type: 'history'; entry: FinanceEntry }
  | { type: 'paid'; entry: FinanceEntry }
  | null;

const FinancePage: React.FC = () => {
  const today = todayInIndia();
  const [periodType, setPeriodType] = useState<PeriodType>('month');
  const [anchor, setAnchor] = useState(today);
  const [customTo, setCustomTo] = useState(today);
  const [tab, setTab] = useState<Tab>('overview');
  const [report, setReport] = useState<FinanceReport | null>(null);
  const [categories, setCategories] = useState<FinanceCategory[]>([]);
  const [entries, setEntries] = useState<FinanceEntry[]>([]);
  const [unpaid, setUnpaid] = useState<FinanceEntry[]>([]);
  const [recurring, setRecurring] = useState<RecurringCost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [setupMissing, setSetupMissing] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [posted, setPosted] = useState(false);

  const period = useMemo(() => periodFor(periodType, anchor, today, customTo), [periodType, anchor, today, customTo]);
  const categoryName = useCallback((id: string) => categories.find((c) => c.id === id)?.name ?? id, [categories]);

  const fail = (e: unknown) => {
    if (e instanceof FinanceSetupError) setSetupMissing(true);
    setError((e as Error).message);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [r, c, e, u, rc] = await Promise.all([
        fetchReport(period), fetchCategories(), fetchEntries(period.from, period.end), fetchUnpaidEntries(), fetchRecurring(),
      ]);
      setReport(r);
      setCategories(c);
      setEntries(e);
      setUnpaid(u);
      setRecurring(rc);
      setSetupMissing(false);
    } catch (err) {
      fail(err);
    } finally {
      setLoading(false);
    }
  }, [period]);

  // Rent and other monthly costs are added when the owner opens the page.
  useEffect(() => {
    postRecurringCosts().catch(() => undefined).finally(() => setPosted(true));
  }, []);

  useEffect(() => {
    document.title = 'Finance | Prakriti Greens Admin';
    if (posted) load();
  }, [load, posted]);

  const afterRecurringChange = async () => {
    try {
      await postRecurringCosts();
    } catch (err) {
      fail(err);
    }
    load();
  };

  const exportSummary = () => {
    if (!report) return;
    const u = unitEconomics(report);
    const pb = payback(report);
    const t = report.totals;
    const s = summarise(t);
    const rows: (string | number | null)[][] = [
      ['Prakriti Greens finance summary'],
      ['Period', period.label, `${period.from} to ${period.to}`],
      [],
      ['Figure', 'Rupees'],
      ['Shop sales', csvRupees(t.shop_sales)],
      ['Online sales (delivered)', csvRupees(t.online_sales)],
      ['Delivery charges', csvRupees(t.delivery_income)],
      ['Other sales', csvRupees(t.manual_sales)],
      ['Total sales', csvRupees(s.revenue)],
      ['Stock bought', csvRupees(t.stock_cost)],
      ['Gross profit', csvRupees(s.grossProfit)],
      ['Expenses', csvRupees(t.expenses)],
      ['Net profit', csvRupees(s.netProfit)],
      ['Wastage (included in stock bought)', csvRupees(t.wastage)],
      ['Investments', csvRupees(t.investment)],
      ['Money put in', csvRupees(t.capital)],
      ['Microgreens sales', csvRupees(t.mg_sales)],
      ['Microgreens costs', csvRupees(u.microgreens.costs)],
      [],
      ['Unit economics', 'Value'],
      ['Number of sales', s.transactions],
      ['Shop bills', t.shop_bills],
      ['Online orders', t.online_orders],
      ['Average sale', u.avgSale === null ? '' : csvRupees(u.avgSale)],
      ['Average shop bill', u.shopBill === null ? '' : csvRupees(u.shopBill)],
      ['Average online order', u.onlineOrder === null ? '' : csvRupees(u.onlineOrder)],
      ['Profit per sale', u.profitPerSale === null ? '' : csvRupees(u.profitPerSale)],
      ['Gross margin', formatShare(u.grossMargin)],
      ['Net margin', formatShare(u.netMargin)],
      ['Wastage rate', formatShare(u.wastageRate)],
      ['Break-even sales', u.breakEvenSales === null ? '' : csvRupees(u.breakEvenSales)],
      ['Total invested (since start)', csvRupees(pb.investment)],
      ['Profit since start', csvRupees(pb.profitSoFar)],
      ['Earned back', formatShare(pb.earnedBack)],
      ['Yearly ROI', formatShare(pb.roiYear)],
      [],
      ['Date', 'Sales', 'Stock bought', 'Expenses', 'Profit'],
      ...report.series.map((r) => [r.start, csvRupees(r.sales), csvRupees(r.stock_cost), csvRupees(r.expenses), csvRupees(r.sales - r.stock_cost - r.expenses)]),
      [],
      ['Top products', 'Shop', 'Online', 'Total'],
      ...report.top_products.map((p) => [p.name, csvRupees(p.shop_paise), csvRupees(p.online_paise), csvRupees(p.amount_paise)]),
    ];
    downloadCsv(`prakriti-greens-summary-${period.from}-to-${period.to}.csv`, toCsv(rows));
  };

  const exportEntries = () => {
    const rows: (string | number | null)[][] = [
      ['Date', 'Type', 'Category', 'Microgreens', 'Amount (Rs)', 'Paid', 'Paid by', 'Name', 'Note', 'Status', 'Cancel reason'],
      ...entries.map((e) => [
        e.entry_date, kindLabel(e.kind), categoryName(e.category_id), e.segment === 'microgreens' ? 'Yes' : 'No',
        csvRupees(e.amount_paise), e.is_paid ? 'Yes' : 'No', e.is_paid ? modeLabel(e.payment_mode) : '', e.party, e.note,
        e.status === 'active' ? 'Active' : 'Cancelled', e.cancel_reason,
      ]),
    ];
    downloadCsv(`prakriti-greens-entries-${period.from}-to-${period.end}.csv`, toCsv(rows));
  };

  if (setupMissing) {
    return (
      <Card title="Finance">
        <Notice tone="error">{error}</Notice>
        <p className="text-sm text-slate-600 mt-3">
          Open Supabase → SQL Editor → New query, paste <strong>supabase/05_finance.sql</strong>, and press Run. Then reload this page.
        </p>
      </Card>
    );
  }

  const canGoForward = period.end < today && periodType !== 'custom';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Finance</h1>
          <p className="text-sm text-slate-600">Only owners can see this page.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setDialog({ type: 'add', kind: 'purchase' })} className={secondaryButton}>+ Stock bought</button>
          <button type="button" onClick={() => setDialog({ type: 'add', kind: 'expense' })} className={secondaryButton}>+ Expense</button>
          <button type="button" onClick={() => setDialog({ type: 'add', kind: 'sale' })} className={secondaryButton}>+ Sale</button>
          <button type="button" onClick={() => setDialog({ type: 'add', kind: 'purchase' })} className={primaryButton}>+ Add entry</button>
        </div>
      </div>

      {/* Period */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border border-slate-300 overflow-hidden" role="group" aria-label="Period">
          {PERIOD_TYPES.map((p) => (
            <button key={p.id} type="button" aria-pressed={periodType === p.id}
              onClick={() => {
                setPeriodType(p.id);
                if (p.id === 'custom') {
                  setAnchor(period.from);
                  setCustomTo(period.to);
                }
              }}
              className={`px-3 py-1.5 text-sm font-semibold ${periodType === p.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}>
              {p.label}
            </button>
          ))}
        </div>
        {periodType === 'custom' ? (
          <div className="flex items-center gap-2 text-sm">
            <input type="date" aria-label="From" value={anchor} max={today}
              onChange={(e) => isDate(e.target.value) && setAnchor(e.target.value)} className={`${inputClass} w-auto`} />
            <span>to</span>
            <input type="date" aria-label="To" value={customTo} min={anchor} max={today}
              onChange={(e) => isDate(e.target.value) && setCustomTo(e.target.value)} className={`${inputClass} w-auto`} />
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setAnchor(shiftAnchor(periodType, anchor, -1))} className={secondaryButton} aria-label="Previous">‹</button>
            <p className="px-2 min-w-40 text-center font-bold text-slate-900">{period.label}</p>
            <button type="button" disabled={!canGoForward} onClick={() => setAnchor(shiftAnchor(periodType, anchor, 1))} className={secondaryButton} aria-label="Next">›</button>
            {period.from > today || period.end < today ? (
              <button type="button" onClick={() => setAnchor(today)} className="ml-1 text-sm font-semibold text-[#15803d] underline underline-offset-4">Today</button>
            ) : null}
          </div>
        )}
        <p className="text-xs text-slate-500">
          {formatDay(period.from)} – {formatDay(period.to)}{period.to < period.end ? ' (so far)' : ''}
        </p>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={exportSummary} disabled={!report} className={secondaryButton}>Download summary</button>
          <button type="button" onClick={exportEntries} className={secondaryButton}>Download entries</button>
        </div>
      </div>

      {/* Sections */}
      <nav className="flex gap-1 border-b border-slate-300 overflow-x-auto" aria-label="Finance sections">
        {TABS.map((t) => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
            className={`px-4 py-2 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px ${tab === t.id
              ? 'border-[#15803d] text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
            {t.label}{t.id === 'unpaid' && unpaid.length > 0 ? ` (${unpaid.length})` : ''}
          </button>
        ))}
      </nav>

      {error && <Notice tone="error">{error} <button type="button" onClick={load} className="underline font-semibold ml-1">Try again</button></Notice>}
      {loading && !report && <p className="text-sm text-slate-500">Loading...</p>}

      {tab === 'overview' && report && (
        <div className={loading ? 'opacity-60' : ''}>
          <FinanceOverview report={report} vs={period.prevLabel} onShowUnpaid={() => setTab('unpaid')} />
        </div>
      )}

      {tab === 'entries' && (
        <Card>
          <p className="text-sm text-slate-600 mb-3">
            Entries you added for {period.label.toLowerCase().startsWith('week') ? 'this week' : period.label}. Shop bills and online orders are counted by themselves and are not listed here.
          </p>
          <EntriesList entries={entries} categoryName={categoryName} title="for this period"
            onEdit={(entry) => setDialog({ type: 'edit', entry })}
            onCancel={(entry) => setDialog({ type: 'cancel', entry })}
            onHistory={(entry) => setDialog({ type: 'history', entry })}
            onMarkPaid={(entry) => setDialog({ type: 'paid', entry })} />
        </Card>
      )}

      {tab === 'unpaid' && (
        <Card>
          <p className="text-sm text-slate-600 mb-3">
            Other sales that customers haven't paid for yet, and stock or expenses you haven't paid for yet, from any date.
            Unpaid online orders are in <strong>Online orders</strong>.
          </p>
          <EntriesList entries={unpaid} categoryName={categoryName} title="waiting for payment"
            onEdit={(entry) => setDialog({ type: 'edit', entry })}
            onCancel={(entry) => setDialog({ type: 'cancel', entry })}
            onHistory={(entry) => setDialog({ type: 'history', entry })}
            onMarkPaid={(entry) => setDialog({ type: 'paid', entry })} />
        </Card>
      )}

      {tab === 'fixed' && <RecurringCosts costs={recurring} categories={categories} today={today} onChanged={afterRecurringChange} />}
      {tab === 'categories' && <CategoriesManager categories={categories} onChanged={load} />}

      {(dialog?.type === 'add' || dialog?.type === 'edit') && (
        <EntryForm
          entry={dialog.type === 'edit' ? dialog.entry : null}
          startKind={dialog.type === 'add' ? dialog.kind : dialog.entry.kind}
          categories={categories}
          today={today}
          onSaved={(keepOpen) => {
            if (!keepOpen) setDialog(null);
            load();
          }}
          onCategoryAdded={(c) => setCategories((list) => [...list, c])}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'cancel' && (
        <CancelEntryDialog entry={dialog.entry} category={categoryName(dialog.entry.category_id)}
          onDone={() => { setDialog(null); load(); }} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === 'history' && <HistoryDialog entry={dialog.entry} categoryName={categoryName} onClose={() => setDialog(null)} />}
      {dialog?.type === 'paid' && <MarkPaidDialog entry={dialog.entry} onDone={() => { setDialog(null); load(); }} onClose={() => setDialog(null)} />}
    </div>
  );
};

export default FinancePage;
