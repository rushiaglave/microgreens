// Finance > Fixed costs and Categories.
import React, { useState } from 'react';
import type { EntryKind } from '../../../lib/finance/metrics';
import { formatMoney } from '../../../lib/finance/metrics';
import {
  addCategory, KINDS, modeLabel, PAYMENT_MODES, saveRecurring, setCategoryActive, stopRecurring,
} from '../../../lib/finance/api';
import type { FinanceCategory, PaymentMode, RecurringCost } from '../../../lib/finance/api';
import { formatDay, monthStart } from '../../../lib/finance/period';
import { parseRupees } from '../../../lib/billing/money';
import { Card, Field, inputClass, Notice, primaryButton, secondaryButton } from './FinanceUi';

// ── Monthly fixed costs ─────────────────────────────────────────

export const RecurringCosts: React.FC<{
  costs: RecurringCost[];
  categories: FinanceCategory[];
  today: string;
  onChanged: () => void;
}> = ({ costs, categories, today, onChanged }) => {
  const expenseCategories = categories.filter((c) => c.kind === 'expense' && c.is_active);
  const [editing, setEditing] = useState<RecurringCost | null>(null);
  const [categoryId, setCategoryId] = useState('rent');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('1');
  const [mode, setMode] = useState<PaymentMode>('bank');
  const [party, setParty] = useState('');
  const [startsOn, setStartsOn] = useState(monthStart(today));
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = (id: string) => categories.find((c) => c.id === id)?.name ?? id;

  const reset = () => {
    setEditing(null);
    setAmount('');
    setParty('');
    setDay('1');
    setStartsOn(monthStart(today));
  };

  const startEdit = (c: RecurringCost) => {
    setEditing(c);
    setCategoryId(c.category_id);
    setAmount((c.amount_paise / 100).toString());
    setDay(String(c.day_of_month));
    setMode(c.payment_mode ?? 'bank');
    setParty(c.party ?? '');
    setMessage(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const amountPaise = parseRupees(amount);
    if (!amountPaise) return setError('Enter the monthly amount in rupees.');
    const dayNumber = Number(day);
    if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 28) return setError('Pick a day from 1 to 28.');
    setBusy(true);
    try {
      await saveRecurring({
        ...(editing ? { id: editing.id } : { starts_on: startsOn }),
        category_id: categoryId, amount_paise: amountPaise, day_of_month: dayNumber, payment_mode: mode,
        party: party.trim() || null, note: null,
      });
      setMessage(editing ? 'Saved. Months already added keep their old amount.' : 'Added. Months that have come due are added as expenses now.');
      reset();
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const stop = async (c: RecurringCost) => {
    if (!window.confirm(`Stop adding ${name(c.category_id)} (${formatMoney(c.amount_paise)}) every month? Months already added stay.`)) return;
    try {
      await stopRecurring(c.id);
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="grid lg:grid-cols-[1fr_360px] gap-4 items-start">
      <Card title="Monthly fixed costs">
        <p className="text-sm text-slate-600 mb-3">
          Costs that are the same every month, like rent. Each one is added as an expense on its day every month, by itself.
          Costs that change (electricity, fuel, packaging) are added by hand as expenses when you pay them.
        </p>
        {costs.length === 0 ? <p className="text-sm text-slate-500">None yet.</p> : (
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 text-left">
              <tr><th className="py-2 pr-3">Cost</th><th className="py-2 pr-3">Every month on</th><th className="py-2 pr-3">Paid by</th><th className="py-2 pr-3 text-right">Amount</th><th /></tr>
            </thead>
            <tbody>
              {costs.map((c) => (
                <tr key={c.id} className={`border-t border-slate-100 ${c.is_active ? '' : 'text-slate-400'}`}>
                  <td className="py-2 pr-3">{name(c.category_id)}{c.party && <span className="block text-xs text-slate-500">{c.party}</span>}
                    <span className="block text-xs text-slate-500">From {formatDay(c.starts_on)}{c.ends_on ? `, stopped ${formatDay(c.ends_on)}` : ''}</span></td>
                  <td className="py-2 pr-3">Day {c.day_of_month}</td>
                  <td className="py-2 pr-3">{modeLabel(c.payment_mode)}</td>
                  <td className="py-2 pr-3 text-right font-semibold tabular-nums">{formatMoney(c.amount_paise)}</td>
                  <td className="py-2 text-right whitespace-nowrap">
                    {c.is_active ? (
                      <>
                        <button type="button" onClick={() => startEdit(c)} className="text-xs font-semibold text-slate-700 hover:underline mr-3">Edit</button>
                        <button type="button" onClick={() => stop(c)} className="text-xs font-semibold text-red-700 hover:underline">Stop</button>
                      </>
                    ) : <span className="text-xs">Stopped</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title={editing ? `Edit ${name(editing.category_id)}` : 'Add a monthly cost'}>
        <form onSubmit={submit} className="space-y-3">
          <Field label="Category" htmlFor="rc-category">
            <select id="rc-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
              {expenseCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount per month (₹)" htmlFor="rc-amount">
              <input id="rc-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="25000" className={inputClass} />
            </Field>
            <Field label="Day of the month" htmlFor="rc-day">
              <input id="rc-day" type="number" min={1} max={28} value={day} onChange={(e) => setDay(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Paid by" htmlFor="rc-mode">
              <select id="rc-mode" value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)} className={inputClass}>
                {PAYMENT_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </Field>
            {!editing && (
              <Field label="Starting from" htmlFor="rc-start">
                <input id="rc-start" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} className={inputClass} />
              </Field>
            )}
          </div>
          <Field label="Paid to (optional)" htmlFor="rc-party">
            <input id="rc-party" value={party} onChange={(e) => setParty(e.target.value)} maxLength={120} placeholder="Landlord" className={inputClass} />
          </Field>
          {!editing && <p className="text-xs text-slate-500">If the start is in an earlier month, those months are added too. Check the Entries list afterwards.</p>}
          {error && <Notice tone="error">{error}</Notice>}
          {message && <Notice tone="good">{message}</Notice>}
          <div className="flex justify-end gap-2">
            {editing && <button type="button" onClick={reset} className={secondaryButton}>Back</button>}
            <button type="submit" disabled={busy} className={primaryButton}>{editing ? 'Save' : 'Add'}</button>
          </div>
        </form>
      </Card>
    </div>
  );
};

// ── Categories ──────────────────────────────────────────────────

export const CategoriesManager: React.FC<{ categories: FinanceCategory[]; onChanged: () => void }> = ({ categories, onChanged }) => {
  const [kind, setKind] = useState<EntryKind>('expense');
  const [name, setName] = useState('');
  const [microgreens, setMicrogreens] = useState(false);
  const [fixed, setFixed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await addCategory(kind, name, microgreens ? 'microgreens' : 'general', fixed);
      setName('');
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toggle = async (c: FinanceCategory) => {
    try {
      await setCategoryActive(c.id, !c.is_active);
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <Card title="Add a category">
        <form onSubmit={add} className="flex flex-wrap items-end gap-3">
          <Field label="Type" htmlFor="cat-kind">
            <select id="cat-kind" value={kind} onChange={(e) => setKind(e.target.value as EntryKind)} className={inputClass}>
              {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </Field>
          <div className="flex-1 min-w-48">
            <Field label="Name" htmlFor="cat-name">
              <input id="cat-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Cleaning" className={inputClass} />
            </Field>
          </div>
          <label className="flex items-center gap-1.5 text-sm text-slate-700 pb-2">
            <input type="checkbox" checked={microgreens} onChange={(e) => setMicrogreens(e.target.checked)} className="accent-[#15803d]" /> Microgreens
          </label>
          {kind === 'expense' && (
            <label className="flex items-center gap-1.5 text-sm text-slate-700 pb-2" title="Same every month whatever you sell (used for break-even)">
              <input type="checkbox" checked={fixed} onChange={(e) => setFixed(e.target.checked)} className="accent-[#15803d]" /> Fixed cost
            </label>
          )}
          <button type="submit" className={primaryButton}>Add</button>
        </form>
        {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
      </Card>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {KINDS.map((k) => (
          <Card key={k.value} title={k.label}>
            <ul className="text-sm">
              {categories.filter((c) => c.kind === k.value).map((c) => (
                <li key={c.id} className={`flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 last:border-0 ${c.is_active ? '' : 'text-slate-400'}`}>
                  <span>
                    {c.name}
                    {c.segment === 'microgreens' && <span className="ml-1 text-xs text-emerald-700">· microgreens</span>}
                    {c.is_fixed && <span className="ml-1 text-xs text-slate-500">· fixed</span>}
                  </span>
                  <button type="button" onClick={() => toggle(c)} className="text-xs font-semibold text-slate-600 hover:underline">
                    {c.is_active ? 'Hide' : 'Show'}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <p className="text-xs text-slate-500">Hidden categories are left out of the list when adding entries. Old entries keep them.</p>
    </div>
  );
};
