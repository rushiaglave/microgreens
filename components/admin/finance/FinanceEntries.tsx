// Finance > Entries: adding, editing and cancelling entries, and the list for the period.
import React, { useEffect, useMemo, useState } from 'react';
import type { EntryKind } from '../../../lib/finance/metrics';
import { formatMoney } from '../../../lib/finance/metrics';
import {
  addCategory, cancelEntry, fetchEntryChanges, KINDS, kindLabel, modeLabel, PAYMENT_MODES, saveEntry,
} from '../../../lib/finance/api';
import type { EntryChange, EntryInput, FinanceCategory, FinanceEntry, PaymentMode } from '../../../lib/finance/api';
import { formatDay } from '../../../lib/finance/period';
import { formatRupees, parseRupees } from '../../../lib/billing/money';
import { Field, inputClass, Modal, Notice, primaryButton, secondaryButton } from './FinanceUi';

const PARTY_LABEL: Record<EntryKind, string> = {
  sale: 'Customer',
  purchase: 'Bought from',
  expense: 'Paid to',
  wastage: 'Items',
  investment: 'Bought from',
  capital: 'From whom',
};

const paise = (n: number) => formatRupees(n).replace('.00', '');

const newClientId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

// ── Add / edit ──────────────────────────────────────────────────

export const EntryForm: React.FC<{
  entry: FinanceEntry | null; // null: a new entry
  startKind: EntryKind;
  categories: FinanceCategory[];
  today: string;
  onSaved: (keepOpen: boolean) => void;
  onCategoryAdded: (c: FinanceCategory) => void;
  onClose: () => void;
}> = ({ entry, startKind, categories, today, onSaved, onCategoryAdded, onClose }) => {
  const [clientId, setClientId] = useState(newClientId);
  const [kind, setKind] = useState<EntryKind>(entry?.kind ?? startKind);
  const [date, setDate] = useState(entry?.entry_date ?? today);
  const [amount, setAmount] = useState(entry ? (entry.amount_paise / 100).toString() : '');
  const [categoryId, setCategoryId] = useState(entry?.category_id ?? '');
  const [microgreens, setMicrogreens] = useState(entry?.segment === 'microgreens');
  const [paid, setPaid] = useState(entry?.is_paid ?? true);
  const [mode, setMode] = useState<PaymentMode>(entry?.payment_mode ?? 'cash');
  const [party, setParty] = useState(entry?.party ?? '');
  const [note, setNote] = useState(entry?.note ?? '');
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedText, setSavedText] = useState<string | null>(null);

  const options = useMemo(
    () => categories.filter((c) => c.kind === kind && (c.is_active || c.id === entry?.category_id)),
    [categories, kind, entry],
  );

  // Pick the first category of the type, and follow the category's microgreens setting.
  useEffect(() => {
    if (!options.some((c) => c.id === categoryId)) {
      const first = options[0];
      setCategoryId(first?.id ?? '');
      if (!entry) setMicrogreens(first?.segment === 'microgreens');
    }
  }, [options, categoryId, entry]);

  const pickCategory = (id: string) => {
    setCategoryId(id);
    const c = categories.find((x) => x.id === id);
    if (c) setMicrogreens(c.segment === 'microgreens');
  };

  const canBeUnpaid = kind === 'sale' || kind === 'purchase' || kind === 'expense' || kind === 'investment';
  const help = KINDS.find((k) => k.value === kind)?.help;

  const submit = async (keepOpen: boolean) => {
    setError(null);
    setSavedText(null);
    const amountPaise = parseRupees(amount);
    if (!amountPaise) return setError('Enter the amount in rupees, for example 4500 or 4500.50.');
    if (!categoryId) return setError('Pick a category.');
    if (!date || date > today) return setError('Pick a date that is not in the future.');
    const input: EntryInput = {
      kind,
      category_id: categoryId,
      entry_date: date,
      amount_paise: amountPaise,
      segment: microgreens ? 'microgreens' : 'general',
      payment_mode: kind === 'wastage' ? null : canBeUnpaid && !paid ? null : mode,
      is_paid: kind === 'wastage' || !canBeUnpaid ? true : paid,
      party: party.trim() || null,
      note: note.trim() || null,
      ...(entry ? { id: entry.id } : { client_id: clientId }),
    };
    setBusy(true);
    try {
      await saveEntry(input);
      if (keepOpen) {
        setSavedText(`Saved: ${kindLabel(kind)} ${paise(amountPaise)}. Add the next one.`);
        setClientId(newClientId());
        setAmount('');
        setParty('');
        setNote('');
        document.getElementById('fin-amount')?.focus();
      }
      onSaved(keepOpen);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const createCategory = async () => {
    if (!newCategory?.trim()) return;
    setError(null);
    try {
      const c = await addCategory(kind, newCategory.trim(), microgreens ? 'microgreens' : 'general', false);
      onCategoryAdded(c);
      setCategoryId(c.id);
      setNewCategory(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal title={entry ? 'Edit entry' : 'Add entry'} onClose={onClose} wide>
      <form onSubmit={(e) => { e.preventDefault(); submit(false); }} className="space-y-4">
        <div>
          <p className="text-xs font-bold text-slate-700 mb-1.5">Type</p>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5" role="radiogroup" aria-label="Type">
            {KINDS.map((k) => (
              <button key={k.value} type="button" role="radio" aria-checked={kind === k.value}
                onClick={() => { if (k.value !== kind) setPaid(true); setKind(k.value); }}
                className={`px-2 py-2 rounded-lg text-xs font-bold border ${kind === k.value
                  ? 'bg-[#15803d] border-[#15803d] text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                {k.label}
              </button>
            ))}
          </div>
          {help && <p className="text-xs text-slate-500 mt-1.5">{help}</p>}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Amount (₹)" htmlFor="fin-amount">
            <input id="fin-amount" data-autofocus inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)}
              placeholder="4500" className={`${inputClass} text-lg font-bold tabular-nums`} />
          </Field>
          <Field label="Date" htmlFor="fin-date">
            <input id="fin-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
        </div>

        <Field label="Category" htmlFor="fin-category">
          {newCategory === null ? (
            <div className="flex gap-2">
              <select id="fin-category" value={categoryId} onChange={(e) => pickCategory(e.target.value)} className={inputClass}>
                {options.map((c) => <option key={c.id} value={c.id}>{c.name}{c.is_fixed ? ' (fixed)' : ''}</option>)}
              </select>
              <button type="button" onClick={() => setNewCategory('')} className={`${secondaryButton} whitespace-nowrap`}>+ New</button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input id="fin-category" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="Name of the new category"
                maxLength={60} className={inputClass}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); createCategory(); } }} />
              <button type="button" onClick={createCategory} className={secondaryButton}>Add</button>
              <button type="button" onClick={() => setNewCategory(null)} className={secondaryButton}>Back</button>
            </div>
          )}
        </Field>

        {kind !== 'capital' && (
          <label className="flex items-center gap-2 text-sm text-slate-800">
            <input type="checkbox" checked={microgreens} onChange={(e) => setMicrogreens(e.target.checked)} className="w-4 h-4 accent-[#15803d]" />
            For the microgreens business
          </label>
        )}

        {kind !== 'wastage' && (
          <div className="grid sm:grid-cols-2 gap-3">
            {canBeUnpaid && (
              <Field label={kind === 'sale' ? 'Has the customer paid?' : 'Have you paid?'}>
                <div className="flex gap-1.5">
                  {[true, false].map((v) => (
                    <button key={String(v)} type="button" aria-pressed={paid === v} onClick={() => setPaid(v)}
                      className={`flex-1 px-2 py-2 rounded-lg text-sm font-semibold border ${paid === v
                        ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                      {v ? 'Paid' : 'Not paid yet'}
                    </button>
                  ))}
                </div>
              </Field>
            )}
            {(!canBeUnpaid || paid) && (
              <Field label="Paid by" htmlFor="fin-mode">
                <select id="fin-mode" value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)} className={inputClass}>
                  {PAYMENT_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </Field>
            )}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={`${PARTY_LABEL[kind]} (optional)`} htmlFor="fin-party">
            <input id="fin-party" value={party} onChange={(e) => setParty(e.target.value)} maxLength={120} className={inputClass}
              placeholder={kind === 'sale' ? 'Cafe name or person' : kind === 'wastage' ? 'Tomato 3 kg' : ''} />
          </Field>
          <Field label="Note (optional)" htmlFor="fin-note">
            <input id="fin-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={inputClass}
              placeholder={kind === 'purchase' ? 'Tomato 20 kg, onion 10 kg' : ''} />
          </Field>
        </div>

        {error && <Notice tone="error">{error}</Notice>}
        {savedText && <Notice tone="good">{savedText}</Notice>}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={secondaryButton}>Close</button>
          {!entry && (
            <button type="button" disabled={busy} onClick={() => submit(true)} className={secondaryButton}>Save & add another</button>
          )}
          <button type="submit" disabled={busy} className={primaryButton}>{busy ? 'Saving...' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
};

// ── Cancel ──────────────────────────────────────────────────────

export const CancelEntryDialog: React.FC<{ entry: FinanceEntry; category: string; onDone: () => void; onClose: () => void }> = ({
  entry, category, onDone, onClose,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await cancelEntry(entry.id, reason);
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal title="Cancel entry" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-700">
          {kindLabel(entry.kind)} · {category} · <strong>{formatMoney(entry.amount_paise)}</strong> on {formatDay(entry.entry_date)}.
          It stays in the list as cancelled and no longer counts in the figures.
        </p>
        <Field label="Reason" htmlFor="fin-cancel-reason">
          <input id="fin-cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300}
            placeholder="Entered twice" className={inputClass} />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>Keep it</button>
          <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white text-sm font-bold">
            Cancel entry
          </button>
        </div>
      </form>
    </Modal>
  );
};

// ── Edit history ────────────────────────────────────────────────

const FIELDS: { key: keyof FinanceEntry; label: string }[] = [
  { key: 'kind', label: 'Type' },
  { key: 'category_id', label: 'Category' },
  { key: 'entry_date', label: 'Date' },
  { key: 'amount_paise', label: 'Amount' },
  { key: 'segment', label: 'Microgreens' },
  { key: 'payment_mode', label: 'Paid by' },
  { key: 'is_paid', label: 'Paid' },
  { key: 'party', label: 'Name' },
  { key: 'note', label: 'Note' },
  { key: 'status', label: 'Status' },
  { key: 'cancel_reason', label: 'Reason' },
];

export const HistoryDialog: React.FC<{ entry: FinanceEntry; categoryName: (id: string) => string; onClose: () => void }> = ({
  entry, categoryName, onClose,
}) => {
  const [changes, setChanges] = useState<EntryChange[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchEntryChanges(entry.id).then(setChanges, (e: Error) => setError(e.message));
  }, [entry.id]);

  const show = (key: keyof FinanceEntry, value: unknown) => {
    if (value === null || value === undefined || value === '') return '–';
    if (key === 'amount_paise') return formatMoney(Number(value));
    if (key === 'category_id') return categoryName(String(value));
    if (key === 'kind') return kindLabel(value as EntryKind);
    if (key === 'payment_mode') return modeLabel(String(value));
    if (key === 'segment') return value === 'microgreens' ? 'Yes' : 'No';
    if (key === 'is_paid') return value ? 'Yes' : 'No';
    if (key === 'entry_date') return formatDay(String(value));
    return String(value);
  };

  return (
    <Modal title="Changes to this entry" onClose={onClose}>
      <p className="text-xs text-slate-500 mb-3">Added {new Date(entry.created_at).toLocaleString('en-IN')}</p>
      {error && <Notice tone="error">{error}</Notice>}
      {changes === null && !error && <p className="text-sm text-slate-500">Loading...</p>}
      {changes?.length === 0 && <p className="text-sm text-slate-600">Not changed since it was added.</p>}
      <ol className="space-y-3">
        {changes?.map((c) => (
          <li key={c.id} className="border border-slate-200 rounded-lg p-3">
            <p className="text-xs font-bold text-slate-700 mb-1">{new Date(c.changed_at).toLocaleString('en-IN')}</p>
            <ul className="text-sm space-y-0.5">
              {FIELDS.filter((f) => JSON.stringify(c.old_row[f.key] ?? null) !== JSON.stringify(c.new_row[f.key] ?? null)).map((f) => (
                <li key={f.key}>
                  <span className="text-slate-500">{f.label}:</span> <s className="text-slate-500">{show(f.key, c.old_row[f.key])}</s> → {show(f.key, c.new_row[f.key])}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </Modal>
  );
};

// ── List ────────────────────────────────────────────────────────

export const EntriesList: React.FC<{
  entries: FinanceEntry[];
  categoryName: (id: string) => string;
  title: string;
  onEdit: (e: FinanceEntry) => void;
  onCancel: (e: FinanceEntry) => void;
  onHistory: (e: FinanceEntry) => void;
  onMarkPaid: (e: FinanceEntry) => void;
}> = ({ entries, categoryName, title, onEdit, onCancel, onHistory, onMarkPaid }) => {
  const [kind, setKind] = useState<EntryKind | 'all' | 'unpaid'>('all');
  const [search, setSearch] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);

  const shown = entries.filter((e) =>
    (showCancelled || e.status === 'active')
    && (kind === 'all' || (kind === 'unpaid' ? !e.is_paid && e.status === 'active' : e.kind === kind))
    && (!search.trim() || `${categoryName(e.category_id)} ${e.party ?? ''} ${e.note ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())));
  const total = shown.filter((e) => e.status === 'active').reduce((sum, e) => sum + e.amount_paise, 0);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={`${inputClass} w-auto`} aria-label="Show">
          <option value="all">All types</option>
          {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          <option value="unpaid">Not paid yet</option>
        </select>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, note, category"
          className={`${inputClass} w-56`} aria-label="Search entries" />
        <label className="flex items-center gap-1.5 text-sm text-slate-700">
          <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} className="accent-[#15803d]" />
          Show cancelled
        </label>
        <p className="ml-auto text-sm text-slate-600">{shown.length} entries{kind !== 'all' ? ` · ${formatMoney(total)}` : ''}</p>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-slate-500 py-6 text-center">No entries {title}.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 text-left">
              <tr>
                <th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Name / note</th><th className="py-2 pr-3">Payment</th><th className="py-2 pr-3 text-right">Amount</th><th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => {
                const cancelled = e.status === 'cancelled';
                return (
                  <tr key={e.id} className={`border-t border-slate-100 align-top ${cancelled ? 'text-slate-400' : ''}`}>
                    <td className="py-2 pr-3 whitespace-nowrap">{formatDay(e.entry_date)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{kindLabel(e.kind)}{e.segment === 'microgreens' && <span className="ml-1 text-xs text-emerald-700">· microgreens</span>}</td>
                    <td className="py-2 pr-3">{categoryName(e.category_id)}{e.recurring_id && <span className="block text-xs text-slate-500">monthly, added automatically</span>}</td>
                    <td className="py-2 pr-3 max-w-xs">
                      {e.party && <span className="block">{e.party}</span>}
                      {e.note && <span className="block text-xs text-slate-500">{e.note}</span>}
                      {cancelled && <span className="block text-xs text-red-700">Cancelled: {e.cancel_reason}</span>}
                      {e.updated_at && !cancelled && <span className="block text-xs text-slate-500">edited</span>}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {e.kind === 'wastage' ? '–' : e.is_paid ? modeLabel(e.payment_mode)
                        : <span className="font-semibold text-red-700">{e.kind === 'sale' ? 'Customer owes' : 'You owe'}</span>}
                    </td>
                    <td className={`py-2 pr-3 text-right font-semibold tabular-nums whitespace-nowrap ${cancelled ? 'line-through' : ''}`}>{formatMoney(e.amount_paise)}</td>
                    <td className="py-2 whitespace-nowrap text-right">
                      {!cancelled && !e.is_paid && (
                        <button type="button" onClick={() => onMarkPaid(e)} className="text-xs font-semibold text-[#15803d] hover:underline mr-3">
                          {e.kind === 'sale' ? 'Received' : 'Paid'}
                        </button>
                      )}
                      {!cancelled && <button type="button" onClick={() => onEdit(e)} className="text-xs font-semibold text-slate-700 hover:underline mr-3">Edit</button>}
                      {(e.updated_at || cancelled) && <button type="button" onClick={() => onHistory(e)} className="text-xs font-semibold text-slate-700 hover:underline mr-3">History</button>}
                      {!cancelled && <button type="button" onClick={() => onCancel(e)} className="text-xs font-semibold text-red-700 hover:underline">Cancel</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

/** "Received" / "Paid" for an unpaid entry: asks how it was paid. */
export const MarkPaidDialog: React.FC<{ entry: FinanceEntry; onDone: () => void; onClose: () => void }> = ({ entry, onDone, onClose }) => {
  const [mode, setMode] = useState<PaymentMode>('cash');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveEntry({
        id: entry.id, kind: entry.kind, category_id: entry.category_id, entry_date: entry.entry_date,
        amount_paise: entry.amount_paise, segment: entry.segment, payment_mode: mode, is_paid: true,
        party: entry.party, note: entry.note,
      });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal title={entry.kind === 'sale' ? 'Money received' : 'Mark as paid'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-700">{entry.party ?? kindLabel(entry.kind)} · <strong>{formatMoney(entry.amount_paise)}</strong> from {formatDay(entry.entry_date)}</p>
        <p className="text-xs text-slate-500">The sale or cost stays on its first date. Only the payment is updated.</p>
        <Field label="Paid by" htmlFor="fin-paid-mode">
          <select id="fin-paid-mode" value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)} className={inputClass}>
            {PAYMENT_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>Close</button>
          <button type="submit" disabled={busy} className={primaryButton}>Save</button>
        </div>
      </form>
    </Modal>
  );
};
