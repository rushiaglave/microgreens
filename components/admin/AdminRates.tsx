import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { formatRupees, parseRupees, Unit, UNITS, unitShort } from '../../lib/billing/money';

interface RateRow {
  id: string;
  name: string;
  category: string;
  unit: Unit;
  rate_paise: number | null;
  is_available: boolean;
  sold_in_shop: boolean;
  sold_online: boolean;
  sort_order: number;
}

interface Draft {
  unit: Unit;
  rate: string; // rupees as typed
  is_available: boolean;
  sold_in_shop: boolean;
  sold_online: boolean;
}

const COLUMNS = 'id, name, category, unit, rate_paise, is_available, sold_in_shop, sold_online, sort_order';

const CATEGORY_NAMES: Record<string, string> = {
  vegetables: 'Vegetables',
  fruits: 'Fruits',
  dryfruits: 'Dry fruits',
  microgreens: 'Microgreens',
};

const rateText = (paise: number | null) =>
  paise === null ? '' : paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);

const toDraft = (row: RateRow): Draft => ({
  unit: row.unit,
  rate: rateText(row.rate_paise),
  is_available: row.is_available,
  sold_in_shop: row.sold_in_shop,
  sold_online: row.sold_online,
});

const sameDraft = (a: Draft, b: Draft) =>
  a.unit === b.unit && a.rate.trim() === b.rate.trim() && a.is_available === b.is_available &&
  a.sold_in_shop === b.sold_in_shop && a.sold_online === b.sold_online;

const AdminRates: React.FC = () => {
  const [rows, setRows] = useState<RateRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const rateInputs = useRef<Map<string, HTMLInputElement>>(new Map());

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await supabase!.from('products').select(COLUMNS).order('sort_order');
    if (error) {
      setLoadError(error.message);
    } else {
      const list = data as RateRow[];
      setRows(list);
      setDrafts(Object.fromEntries(list.map((r) => [r.id, toDraft(r)])));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => !q || r.name.toLowerCase().includes(q) || r.id.includes(q));
  }, [rows, search]);

  const changedIds = rows.filter((r) => drafts[r.id] && !sameDraft(drafts[r.id], toDraft(r))).map((r) => r.id);

  const update = (id: string, change: Partial<Draft>) => {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...change } }));
    setMessage(null);
  };

  // Enter in a rate box jumps to the next product's rate, for quick morning updates.
  const focusNext = (id: string) => {
    const index = visible.findIndex((r) => r.id === id);
    const next = visible[index + 1];
    if (next) {
      const input = rateInputs.current.get(next.id);
      input?.focus();
      input?.select();
    }
  };

  const saveAll = async () => {
    const updates: { id: string; values: Partial<RateRow> }[] = [];
    for (const id of changedIds) {
      const d = drafts[id];
      const name = rows.find((r) => r.id === id)!.name;
      let rate: number | null = null;
      if (d.rate.trim()) {
        rate = parseRupees(d.rate);
        if (rate === null || rate <= 0 || rate >= 10000000) {
          setMessage({ ok: false, text: `Rate for ${name} must be a number above 0, like 40 or 42.50.` });
          rateInputs.current.get(id)?.focus();
          return;
        }
      } else if (d.sold_in_shop) {
        setMessage({ ok: false, text: `Enter a rate for ${name}, or untick "Shop".` });
        rateInputs.current.get(id)?.focus();
        return;
      }
      updates.push({
        id,
        values: { unit: d.unit, rate_paise: rate, is_available: d.is_available, sold_in_shop: d.sold_in_shop, sold_online: d.sold_online },
      });
    }

    setSaving(true);
    setMessage(null);
    const results = await Promise.all(
      updates.map((u) => supabase!.from('products').update(u.values).eq('id', u.id).select(COLUMNS).single())
    );
    const failed = results.filter((r) => r.error);
    const saved = results.filter((r) => !r.error && r.data).map((r) => r.data as RateRow);
    if (saved.length) {
      setRows((prev) => prev.map((r) => saved.find((s) => s.id === r.id) ?? r));
      setDrafts((prev) => ({ ...prev, ...Object.fromEntries(saved.map((s) => [s.id, toDraft(s)])) }));
    }
    setMessage(
      failed.length
        ? { ok: false, text: `${saved.length} saved, ${failed.length} not saved: ${failed[0].error!.message}` }
        : { ok: true, text: `Saved ${saved.length} ${saved.length === 1 ? 'product' : 'products'}. The shop and the billing counter use the new rates now.` }
    );
    setSaving(false);
  };

  const undoAll = () => {
    setDrafts(Object.fromEntries(rows.map((r) => [r.id, toDraft(r)])));
    setMessage(null);
  };

  if (loading) return <p className="text-sm text-slate-500">Loading rates...</p>;
  if (loadError) {
    return (
      <div className="bg-white rounded-xl border border-red-200 p-4 text-sm text-red-800">
        Could not load rates: {loadError}{' '}
        <button type="button" onClick={load} className="font-bold underline">Try again</button>
      </div>
    );
  }

  return (
    <div className="pb-24">
      <div className="flex flex-wrap items-end gap-3 mb-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Today's rates</h1>
          <p className="text-sm text-slate-600">
            One rate per product, used at the counter and online. Press Enter to jump to the next rate.
          </p>
        </div>
        <div className="flex-1" />
        <input
          type="search"
          aria-label="Search products"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search"
          className="w-48 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
        />
        <button
          type="button"
          onClick={() => setAdding((a) => !a)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
        >
          {adding ? 'Close' : '+ New product'}
        </button>
      </div>

      {adding && (
        <NewProductForm
          nextSortOrder={Math.max(0, ...rows.map((r) => r.sort_order)) + 10}
          onAdded={(row) => {
            setRows((prev) => [...prev, row]);
            setDrafts((prev) => ({ ...prev, [row.id]: toDraft(row) }));
            setAdding(false);
            setMessage({ ok: true, text: `Added ${row.name}. Add a photo and online sizes on the Products page if you sell it online.` });
          }}
        />
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="font-semibold px-3 py-2">Product</th>
              <th className="font-semibold px-2 py-2">Sold</th>
              <th className="font-semibold px-2 py-2">Rate (₹)</th>
              <th className="font-semibold px-2 py-2 text-center">Shop</th>
              <th className="font-semibold px-2 py-2 text-center">Online</th>
              <th className="font-semibold px-2 py-2 text-center">In stock</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const d = drafts[row.id];
              const changed = changedIds.includes(row.id);
              const unitChanged = d.unit !== row.unit;
              return (
                <tr key={row.id} className={`border-t border-slate-100 ${changed ? 'bg-amber-50' : ''}`}>
                  <td className="px-3 py-1.5">
                    <p className="font-semibold text-slate-900 leading-tight">{row.name}</p>
                    <p className="text-xs text-slate-500">
                      {CATEGORY_NAMES[row.category] ?? row.category}
                      {changed && row.rate_paise !== null && d.rate.trim() !== rateText(row.rate_paise) &&
                        <> · was {formatRupees(row.rate_paise)}</>}
                    </p>
                    {unitChanged && (
                      <p className="text-xs text-amber-800">Check this product's online sizes after changing the unit.</p>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <select
                      aria-label={`How ${row.name} is sold`}
                      value={d.unit}
                      onChange={(e) => update(row.id, { unit: e.target.value as Unit })}
                      className="px-2 py-1.5 rounded-md border border-slate-300 bg-white"
                    >
                      {UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center gap-1">
                      <input
                        ref={(el) => { if (el) rateInputs.current.set(row.id, el); else rateInputs.current.delete(row.id); }}
                        aria-label={`Rate for ${row.name} in rupees per ${unitShort(d.unit)}`}
                        inputMode="decimal"
                        value={d.rate}
                        onChange={(e) => update(row.id, { rate: e.target.value.replace(/[^\d.]/g, '') })}
                        onFocus={(e) => e.target.select()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            focusNext(row.id);
                          }
                        }}
                        placeholder="—"
                        className="w-24 px-2 py-1.5 rounded-md border border-slate-300 text-right tabular-nums font-semibold"
                      />
                      <span className="text-xs text-slate-500">/ {unitShort(d.unit)}</span>
                    </div>
                  </td>
                  <Toggle label={`${row.name} sold in shop`} checked={d.sold_in_shop} onChange={(v) => update(row.id, { sold_in_shop: v })} />
                  <Toggle label={`${row.name} sold online`} checked={d.sold_online} onChange={(v) => update(row.id, { sold_online: v })} />
                  <Toggle label={`${row.name} in stock`} checked={d.is_available} onChange={(v) => update(row.id, { is_available: v })} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="fixed bottom-0 inset-x-0 z-10 bg-white border-t border-slate-200 shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
          {message ? (
            <p className={`text-sm ${message.ok ? 'text-emerald-700' : 'text-red-700'}`} role="status">{message.text}</p>
          ) : (
            <p className="text-sm text-slate-500">
              {changedIds.length ? `${changedIds.length} unsaved ${changedIds.length === 1 ? 'change' : 'changes'}` : 'No changes'}
            </p>
          )}
          <div className="flex-1" />
          <button
            type="button"
            onClick={undoAll}
            disabled={saving || !changedIds.length}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold disabled:opacity-40"
          >
            Undo all
          </button>
          <button
            type="button"
            onClick={saveAll}
            disabled={saving || !changedIds.length}
            className="px-5 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] disabled:opacity-40 text-white text-sm font-bold"
          >
            {saving ? 'Saving...' : `Save all${changedIds.length ? ` (${changedIds.length})` : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
};

const Toggle: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <td className="px-2 py-1.5 text-center">
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="w-4 h-4 accent-[#15803d]"
    />
  </td>
);

const slugify = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

const NewProductForm: React.FC<{ nextSortOrder: number; onAdded: (row: RateRow) => void }> = ({ nextSortOrder, onAdded }) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('vegetables');
  const [unit, setUnit] = useState<Unit>('kg');
  const [rate, setRate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const ratePaise = parseRupees(rate);
    const id = slugify(cleanName);
    if (cleanName.length < 2 || id.length < 2) return setError('Enter the product name.');
    if (ratePaise === null || ratePaise <= 0) return setError('Enter a rate above 0, like 40.');
    setBusy(true);
    setError(null);
    const { data, error: insertError } = await supabase!
      .from('products')
      .insert({
        id, name: cleanName, category, unit, rate_paise: ratePaise,
        sold_in_shop: true, sold_online: false, sort_order: nextSortOrder,
      })
      .select(COLUMNS)
      .single();
    setBusy(false);
    if (insertError) {
      setError(insertError.code === '23505' ? `A product called "${cleanName}" already exists.` : insertError.message);
      return;
    }
    onAdded(data as RateRow);
  };

  return (
    <form onSubmit={submit} className="bg-white rounded-xl border border-slate-200 p-4 mb-4 flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor="new-name" className="block text-xs font-bold text-slate-600 mb-1">Name</label>
        <input id="new-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus
          className="w-52 px-3 py-2 rounded-lg border border-slate-300 text-sm" placeholder="e.g. Methi" />
      </div>
      <div>
        <label htmlFor="new-category" className="block text-xs font-bold text-slate-600 mb-1">Category</label>
        <select id="new-category" value={category} onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
          {Object.entries(CATEGORY_NAMES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="new-unit" className="block text-xs font-bold text-slate-600 mb-1">Sold</label>
        <select id="new-unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
          {UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="new-rate" className="block text-xs font-bold text-slate-600 mb-1">Rate (₹ / {unitShort(unit)})</label>
        <input id="new-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, ''))}
          className="w-28 px-3 py-2 rounded-lg border border-slate-300 text-sm text-right" placeholder="40" />
      </div>
      <button type="submit" disabled={busy}
        className="px-4 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-bold">
        {busy ? 'Adding...' : 'Add product'}
      </button>
      {error && <p className="w-full text-sm text-red-700" role="alert">{error}</p>}
      <p className="w-full text-xs text-slate-500">New products start as shop-only. Tick "Online" once it has a photo and sizes.</p>
    </form>
  );
};

export default AdminRates;
