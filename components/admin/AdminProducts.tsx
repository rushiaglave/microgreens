import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { formatMilli, formatRupees, formatRupeesShort, isWeighed, packPricePaise, parseMilli, Unit, unitShort } from '../../lib/billing/money';

interface VariantRow {
  id: string;
  label: string;
  pack_milli: number | null;
  is_available: boolean;
  sort_order: number;
}

interface ProductRow {
  id: string;
  name: string;
  image: string;
  category: string;
  is_available: boolean;
  unit: Unit;
  rate_paise: number | null;
  product_variants: VariantRow[];
}

// A size being edited. id is missing for a size that is not saved yet.
interface DraftSize {
  key: string;
  id?: string;
  label: string;
  amount: string; // grams for weighed products, otherwise how many units ("0.5" dozen)
  onSale: boolean;
}

const CATEGORY_NAMES: Record<string, string> = {
  vegetables: 'Vegetables',
  fruits: 'Fruits',
  dryfruits: 'Dry fruits',
  microgreens: 'Microgreens',
};

const SIZE_COLUMNS = 'id, label, pack_milli, is_available, sort_order';

const amountText = (unit: Unit, packMilli: number | null) =>
  packMilli === null ? '' : isWeighed(unit) ? String(packMilli) : formatMilli(packMilli);

// Thousandths of the unit. For a weighed product that is simply grams.
const parseAmount = (unit: Unit, text: string): number | null => {
  if (isWeighed(unit)) {
    const m = text.trim().match(/^\d{1,7}$/);
    return m ? Number(m[0]) : null;
  }
  return parseMilli(text);
};

const toDraft = (product: ProductRow): DraftSize[] =>
  [...product.product_variants]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((v) => ({
      key: v.id,
      id: v.id,
      label: v.label,
      amount: amountText(product.unit, v.pack_milli),
      onSale: v.is_available,
    }));

const AdminProducts: React.FC = () => {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await supabase!
      .from('products')
      .select(`id, name, image, category, is_available, unit, rate_paise, product_variants (${SIZE_COLUMNS})`)
      .order('sort_order');
    if (error) setLoadError(error.message);
    else setProducts(data as ProductRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) => (category === 'all' || p.category === category) && (!q || p.name.toLowerCase().includes(q))
    );
  }, [products, search, category]);

  const replaceProduct = (updated: ProductRow) =>
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));

  if (loading) return <p className="text-sm text-slate-500">Loading products...</p>;
  if (loadError) {
    return (
      <div className="bg-white rounded-xl border border-red-200 p-4 text-sm text-red-800">
        Could not load products: {loadError}{' '}
        <button type="button" onClick={load} className="font-bold underline">Try again</button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div className="flex-1 min-w-[180px]">
          <label htmlFor="product-search" className="block text-xs font-bold text-slate-600 mb-1">Search</label>
          <input
            id="product-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Product name"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          />
        </div>
        <div>
          <label htmlFor="product-category" className="block text-xs font-bold text-slate-600 mb-1">Category</label>
          <select
            id="product-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="all">All</option>
            {Object.entries(CATEGORY_NAMES).map(([value, name]) => (
              <option key={value} value={value}>{name}</option>
            ))}
          </select>
        </div>
        <p className="text-xs text-slate-500 pb-2">{visible.length} of {products.length} products</p>
      </div>
      <p className="text-sm text-slate-600 mb-4">
        Online sizes here. Prices come from each product's rate, rounded to whole rupees.
        Change rates on <Link to="/admin/rates" className="font-semibold text-[#15803d] underline">Today's rates</Link>.
      </p>

      <div className="space-y-3">
        {visible.map((product) => (
          <ProductEditor key={product.id} product={product} onSaved={replaceProduct} />
        ))}
      </div>
    </div>
  );
};

const ProductEditor: React.FC<{ product: ProductRow; onSaved: (p: ProductRow) => void }> = ({ product, onSaved }) => {
  const [sizes, setSizes] = useState<DraftSize[]>(() => toDraft(product));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [stockSaving, setStockSaving] = useState(false);

  const original = useMemo(() => toDraft(product), [product]);
  const weighed = isWeighed(product.unit);
  const pricePreview = (amount: string) => {
    const milli = parseAmount(product.unit, amount);
    if (milli === null || milli <= 0 || product.rate_paise === null) return '—';
    return formatRupeesShort(packPricePaise(milli, product.rate_paise));
  };
  const isDirty = JSON.stringify(sizes) !== JSON.stringify(original);
  const onSaleCount = product.product_variants.filter((v) => v.is_available).length;

  const updateSize = (key: string, change: Partial<DraftSize>) => {
    setSizes((prev) => prev.map((s) => (s.key === key ? { ...s, ...change } : s)));
    setMessage(null);
  };

  const addSize = () => {
    setSizes((prev) => [...prev, { key: crypto.randomUUID(), label: '', amount: '', onSale: true }]);
    setMessage(null);
  };

  const removeSize = (key: string) => {
    setSizes((prev) => prev.filter((s) => s.key !== key));
    setMessage(null);
  };

  const validate = (): string | null => {
    const labels = new Set<string>();
    for (const s of sizes) {
      const label = s.label.trim();
      if (!label) return 'Every size needs a name, for example 500g.';
      if (label.length > 40) return `"${label}" is too long (40 characters at most).`;
      if (labels.has(label.toLowerCase())) return `"${label}" is listed twice.`;
      labels.add(label.toLowerCase());
      if (s.amount.trim()) {
        const milli = parseAmount(product.unit, s.amount);
        if (milli === null || milli <= 0 || milli > 1000000) {
          return weighed
            ? `Weight for ${label} must be whole grams, for example 500.`
            : `Amount for ${label} must be a number above 0, for example 1 or 0.5.`;
        }
      } else if (s.onSale) {
        return `Set the ${weighed ? 'weight' : 'amount'} for ${label}, or untick "On sale".`;
      }
    }
    return null;
  };

  const save = async () => {
    const problem = validate();
    if (problem) {
      setMessage({ ok: false, text: problem });
      return;
    }
    setSaving(true);
    setMessage(null);

    const rows = sizes.map((s, index) => ({
      product_id: product.id,
      label: s.label.trim(),
      pack_milli: s.amount.trim() ? parseAmount(product.unit, s.amount) : null,
      is_available: s.onSale,
      sort_order: (index + 1) * 10,
      id: s.id,
    }));
    const keptIds = new Set(rows.filter((r) => r.id).map((r) => r.id));
    const removedIds = product.product_variants.map((v) => v.id).filter((id) => !keptIds.has(id));

    // Delete first so a removed size's name can be reused, then update, then add.
    const steps: (() => PromiseLike<{ error: { message: string } | null }>)[] = [];
    if (removedIds.length) steps.push(() => supabase!.from('product_variants').delete().in('id', removedIds));
    const existing = rows.filter((r) => r.id);
    if (existing.length) steps.push(() => supabase!.from('product_variants').upsert(existing));
    const added = rows.filter((r) => !r.id).map(({ id: _id, ...rest }) => rest);
    if (added.length) steps.push(() => supabase!.from('product_variants').insert(added));

    let failure: string | null = null;
    for (const step of steps) {
      const { error } = await step();
      if (error) {
        failure = error.message;
        break;
      }
    }

    // Reload this product's sizes so the screen shows exactly what is saved.
    const { data, error } = await supabase!
      .from('product_variants')
      .select(SIZE_COLUMNS)
      .eq('product_id', product.id);
    if (!error && data) {
      const updated = { ...product, product_variants: data as VariantRow[] };
      onSaved(updated);
      setSizes(toDraft(updated));
    }

    setMessage(failure ? { ok: false, text: `Not saved: ${failure}` } : { ok: true, text: 'Saved. The shop shows the new prices now.' });
    setSaving(false);
  };

  const toggleInStock = async () => {
    setStockSaving(true);
    const { error } = await supabase!
      .from('products')
      .update({ is_available: !product.is_available })
      .eq('id', product.id);
    if (error) setMessage({ ok: false, text: `Not saved: ${error.message}` });
    else onSaved({ ...product, is_available: !product.is_available });
    setStockSaving(false);
  };

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4" aria-label={product.name}>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <img src={product.image} alt="" className="w-12 h-12 rounded-lg object-contain bg-slate-50 border border-slate-100" />
        <div className="flex-1 min-w-[150px]">
          <h2 className="font-bold text-slate-900 leading-tight">{product.name}</h2>
          <p className="text-xs text-slate-500">
            {CATEGORY_NAMES[product.category] ?? product.category} · {onSaleCount} of {product.product_variants.length} sizes on sale
          </p>
          <p className="text-xs font-semibold text-slate-700">
            {product.rate_paise === null
              ? <span className="text-red-700">No rate set: hidden from the shop</span>
              : <>Rate {formatRupees(product.rate_paise)} / {unitShort(product.unit)}</>}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer select-none">
          <input
            type="checkbox"
            checked={product.is_available}
            disabled={stockSaving}
            onChange={toggleInStock}
            className="w-4 h-4 accent-[#15803d]"
          />
          <span className={product.is_available ? 'text-emerald-700' : 'text-red-700'}>
            {product.is_available ? 'In stock' : 'Out of stock'}
          </span>
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full max-w-xl text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="font-semibold pb-1 pr-2">Size</th>
              <th className="font-semibold pb-1 pr-2">{weighed ? 'Weight (g)' : `How many (${unitShort(product.unit)})`}</th>
              <th className="font-semibold pb-1 pr-2">Price</th>
              <th className="font-semibold pb-1 pr-2">On sale</th>
              <th className="pb-1"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {sizes.map((s) => (
              <tr key={s.key} className={s.onSale ? '' : 'text-slate-400'}>
                <td className="py-1 pr-2">
                  <input
                    aria-label="Size name"
                    value={s.label}
                    onChange={(e) => updateSize(s.key, { label: e.target.value })}
                    placeholder="e.g. 500g"
                    className="w-full min-w-[110px] px-2 py-1.5 rounded-md border border-slate-300"
                  />
                </td>
                <td className="py-1 pr-2">
                  <input
                    aria-label={`${weighed ? 'Weight in grams' : 'Amount'} for ${s.label || 'new size'}`}
                    inputMode={weighed ? 'numeric' : 'decimal'}
                    value={s.amount}
                    onChange={(e) => updateSize(s.key, { amount: e.target.value.replace(weighed ? /[^\d]/g : /[^\d.]/g, '') })}
                    placeholder={weighed ? '500' : '1'}
                    className="w-24 px-2 py-1.5 rounded-md border border-slate-300"
                  />
                </td>
                <td className="py-1 pr-2 tabular-nums font-semibold">{pricePreview(s.amount)}</td>
                <td className="py-1 pr-2">
                  <input
                    type="checkbox"
                    aria-label={`${s.label || 'New size'} on sale`}
                    checked={s.onSale}
                    onChange={(e) => updateSize(s.key, { onSale: e.target.checked })}
                    className="w-4 h-4 accent-[#15803d]"
                  />
                </td>
                <td className="py-1 text-right">
                  <button
                    type="button"
                    onClick={() => removeSize(s.key)}
                    className="px-2 py-1 text-xs text-slate-500 hover:text-red-700"
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3 mt-3">
        <button type="button" onClick={addSize} className="text-sm font-semibold text-[#15803d] hover:underline">
          + Add size
        </button>
        <div className="flex-1" />
        {message && (
          <p className={`text-sm ${message.ok ? 'text-emerald-700' : 'text-red-700'}`} role="status">{message.text}</p>
        )}
        {isDirty && (
          <>
            <button
              type="button"
              onClick={() => { setSizes(original); setMessage(null); }}
              disabled={saving}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-[#15803d] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-bold"
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </>
        )}
      </div>
    </section>
  );
};

export default AdminProducts;
