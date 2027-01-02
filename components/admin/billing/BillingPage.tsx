import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  BillLine, checkDraft, DraftBill, draftTotals, lineAmount, makeLine, newDraft, parseDiscount, PaymentInput,
  PHONE_PATTERN, planPayment, SavedBill, ShopProduct, billPayload,
} from '../../../lib/billing/bill';
import {
  BillSaveError, DEFAULT_SETTINGS, fetchShopProducts, fetchShopSettings, findCustomerName, getAutoPrint,
  getCounterCode, getCurrentDraft, getHeldBills, getRememberedRoundOff, HeldBill, saveBill, setAutoPrint, setCurrentDraft, setHeldBills,
  ShopSettings,
} from '../../../lib/billing/api';
import {
  formatGrams, formatRupees, formatRupeesShort, isWeighed, lineAmountPaise, parseRupees, parseWeightToGrams,
  targetGramsForAmount, unitShort,
} from '../../../lib/billing/money';
import { PrintArea, Receipt } from '../../billing/Receipt';
import { scale } from '../../../lib/scale/service';
import { useScale } from '../../../lib/scale/useScale';
import type { WeightStatus } from '../../../lib/scale/stability';
import { LiveWeight } from '../../billing/ScaleStatus';

const CATEGORY_NAMES: Record<string, string> = {
  all: 'All',
  vegetables: 'Vegetables',
  fruits: 'Fruits',
  dryfruits: 'Dry fruits',
  microgreens: 'Microgreens',
};

const MAX_GRAMS = 1_000_000;
const MAX_QUANTITY = 10_000;

const gramsToText = (grams: number, unit: 'g' | 'kg') =>
  unit === 'g' ? String(grams) : `${Math.floor(grams / 1000)}.${String(grams % 1000).padStart(3, '0')}`;

// What to do when Enter is pressed but the scale weight can't be used yet.
const SCALE_WAIT: Record<WeightStatus, string> = {
  none: 'No reading from the scale yet. Check the cable, or type the weight.',
  stale: 'No new reading from the scale. Check the cable, or type the weight.',
  moving: 'The scale is still moving. Wait for ✓ Steady, or type the weight.',
  zero: 'Put the item on the scale, or type the weight.',
  negative: 'The scale is below zero. Press Zero/Tare on the scale.',
  overload: 'Too heavy for the scale.',
  used: 'Press Print on the scale for this item, or type the weight.',
  stable: '',
};

const lineDetail = (line: { unit: BillLine['unit']; ratePaise: number; grams?: number; quantity?: number; fromScale?: boolean }) =>
  isWeighed(line.unit)
    ? `${formatGrams(line.grams ?? 0)}${line.fromScale ? ' ⚖' : ''} × ${formatRupees(line.ratePaise)}/kg`
    : `${line.quantity} × ${formatRupees(line.ratePaise)}/${unitShort(line.unit)}`;

const emptyPayment = (): PaymentInput => ({ mode: 'cash', cashReceived: '', splitCash: '' });

const BillingPage: React.FC = () => {
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(() => ({ ...DEFAULT_SETTINGS, round_off: getRememberedRoundOff() }));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [draft, setDraft] = useState<DraftBill>(() => getCurrentDraft() ?? newDraft());
  const [held, setHeld] = useState<HeldBill[]>(() => getHeldBills());
  const [showHeld, setShowHeld] = useState(false);

  // Product search
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [highlight, setHighlight] = useState(0);

  // Item being added (or a line being changed)
  const [entryProduct, setEntryProduct] = useState<ShopProduct | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [weightText, setWeightText] = useState('');
  const [weightUnit, setWeightUnit] = useState<'g' | 'kg'>('g');
  const [qtyText, setQtyText] = useState('1');
  const [byAmountText, setByAmountText] = useState('');
  const [entryError, setEntryError] = useState<string | null>(null);

  // Payment and saving
  const [payment, setPayment] = useState<PaymentInput>(emptyPayment);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedBill, setSavedBill] = useState<SavedBill | null>(null);
  const [autoPrint, setAutoPrintState] = useState(getAutoPrint);
  const [printRequest, setPrintRequest] = useState(0);
  const [knownCustomer, setKnownCustomer] = useState(false);

  // Scale: connected scale weight is used when the weight box is left empty.
  const sc = useScale();
  const scaleOn = sc.connection === 'connected';
  const [confirmSame, setConfirmSame] = useState(false);
  useEffect(() => {
    scale.autoConnect(); // a scale allowed before reconnects without asking
  }, []);
  useEffect(() => setConfirmSame(false), [sc.weight.grams]);

  const searchRef = useRef<HTMLInputElement>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  const discountRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [list, shop] = await Promise.all([fetchShopProducts(), fetchShopSettings().catch(() => DEFAULT_SETTINGS)]);
      setProducts(list);
      setSettings(shop);
    } catch (e) {
      setLoadError((e as Error).message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Keep the bill on screen safe from a page refresh.
  useEffect(() => setCurrentDraft(draft), [draft]);
  useEffect(() => setHeldBills(held), [held]);

  // Print once the new receipt is on the page.
  useEffect(() => {
    if (printRequest === 0) return;
    const t = setTimeout(() => window.print(), 50);
    return () => clearTimeout(t);
  }, [printRequest]);

  const totals = useMemo(() => draftTotals(draft, settings.round_off), [draft, settings.round_off]);
  const discountProblem = typeof parseDiscount(draft.discount) === 'string' ? (parseDiscount(draft.discount) as string) : null;
  const plan = planPayment(totals.totalPaise, payment);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => (category === 'all' || p.category === category) && (!q || p.name.toLowerCase().includes(q)));
  }, [products, search, category]);

  useEffect(() => setHighlight(0), [search, category]);

  const updateDraft = (change: Partial<DraftBill>) => {
    setDraft((d) => ({ ...d, ...change }));
    setSaveError(null);
  };

  // ── Choosing and adding items ──

  const clearEntry = () => {
    setConfirmSame(false);
    setEntryProduct(null);
    setEditingKey(null);
    setWeightText('');
    setQtyText('1');
    setByAmountText('');
    setEntryError(null);
  };

  const focusSearch = () => {
    searchRef.current?.focus();
    searchRef.current?.select();
  };

  // Focus moves at once (not a moment later), so a fast cashier's next keys land in the right box.
  const focusEntryInput = (unit: ShopProduct['unit']) => {
    const input = isWeighed(unit) ? weightRef.current : qtyRef.current;
    input?.focus();
    input?.select();
  };

  const chooseProduct = (product: ShopProduct) => {
    flushSync(() => {
      setEntryProduct(product);
      setEditingKey(null);
      setByAmountText('');
      setEntryError(null);
      setWeightText('');
      setQtyText('1');
    });
    focusEntryInput(product.unit);
  };

  const editLine = (line: BillLine) => {
    const product = products.find((p) => p.id === line.productId);
    flushSync(() => {
      // Keep the rate the line was billed at, even if today's rate changed since.
      setEntryProduct({
        id: line.productId, name: line.name, unit: line.unit, ratePaise: line.ratePaise,
        category: product?.category ?? '', inStock: true, image: product?.image ?? '',
      });
      setEditingKey(line.key);
      setByAmountText('');
      setEntryError(null);
      if (isWeighed(line.unit)) setWeightText(gramsToText(line.grams ?? 0, weightUnit));
      else setQtyText(String(line.quantity ?? 1));
    });
    focusEntryInput(line.unit);
  };

  const entryGrams = parseWeightToGrams(weightText, weightUnit);
  const entryQty = /^\d{1,5}$/.test(qtyText.trim()) ? Number(qtyText.trim()) : null;
  const usingScale = scaleOn && weightText.trim() === '';
  const shownGrams = usingScale ? (sc.weight.usable ? sc.weight.grams : null) : entryGrams;
  const byAmountPaise = parseRupees(byAmountText);
  const targetGrams = entryProduct && byAmountPaise ? targetGramsForAmount(byAmountPaise, entryProduct.ratePaise) : null;
  const entryAmount = entryProduct
    ? isWeighed(entryProduct.unit)
      ? shownGrams !== null && shownGrams > 0 && shownGrams <= MAX_GRAMS ? lineAmountPaise('kg', entryProduct.ratePaise, { grams: shownGrams }) : null
      : entryQty !== null && entryQty > 0 && entryQty <= MAX_QUANTITY ? lineAmountPaise(entryProduct.unit, entryProduct.ratePaise, { quantity: entryQty }) : null
    : null;

  const addEntry = () => {
    if (!entryProduct) return;
    let line: BillLine;
    if (isWeighed(entryProduct.unit)) {
      let grams = entryGrams;
      if (usingScale) {
        const w = sc.weight;
        if (!w.usable || w.grams === null) {
          setEntryError(SCALE_WAIT[w.status]);
          return;
        }
        if (w.sameAsLast && !confirmSame) {
          setConfirmSame(true);
          setEntryError('The scale shows the same weight as the last item and did not go back to zero. Press Enter again to add it anyway.');
          return;
        }
        grams = w.grams;
      }
      if (grams === null || grams <= 0) {
        setEntryError(weightUnit === 'g' ? 'Enter the weight in grams, like 750.' : 'Enter the weight in kg, like 1.250.');
        weightRef.current?.focus();
        return;
      }
      if (grams > MAX_GRAMS) {
        setEntryError('That weight is too large.');
        return;
      }
      // The weight is copied onto the line now; later scale changes don't touch it.
      line = { ...makeLine(entryProduct, { grams }), ...(usingScale ? { fromScale: true } : {}) };
      if (usingScale) scale.markUsed(grams);
    } else {
      if (entryQty === null || entryQty <= 0 || entryQty > MAX_QUANTITY) {
        setEntryError('Enter how many, like 2.');
        qtyRef.current?.focus();
        return;
      }
      line = makeLine(entryProduct, { quantity: entryQty });
    }
    if (editingKey) {
      updateDraft({ lines: draft.lines.map((l) => (l.key === editingKey ? { ...line, key: editingKey } : l)) });
    } else {
      updateDraft({ lines: [...draft.lines, line] });
    }
    clearEntry();
    setSearch('');
    focusSearch();
  };

  const removeLine = (key: string) => {
    updateDraft({ lines: draft.lines.filter((l) => l.key !== key) });
    if (editingKey === key) clearEntry();
  };

  const changeWeightUnit = (unit: 'g' | 'kg') => {
    if (unit === weightUnit) return;
    if (entryGrams !== null) setWeightText(gramsToText(entryGrams, unit));
    setWeightUnit(unit);
    weightRef.current?.focus();
  };

  const applyByAmount = (text: string) => {
    setByAmountText(text);
    const paise = parseRupees(text);
    // With a scale, the target is shown and the cashier weighs up to it; without one, it fills the weight.
    if (entryProduct && paise !== null && paise > 0 && !scaleOn) {
      setWeightText(gramsToText(targetGramsForAmount(paise, entryProduct.ratePaise), weightUnit));
    }
    setEntryError(null);
  };

  // ── Customer ──

  const phone = draft.customerPhone.trim();
  useEffect(() => {
    setKnownCustomer(false);
    if (!PHONE_PATTERN.test(phone)) return;
    let cancelled = false;
    findCustomerName(phone).then((name) => {
      if (cancelled || !name) return;
      setKnownCustomer(true);
      setDraft((d) => (d.customerPhone.trim() === phone && !d.customerName.trim() ? { ...d, customerName: name } : d));
    });
    return () => {
      cancelled = true;
    };
  }, [phone]);

  // ── Hold and resume ──

  const holdBill = () => {
    if (draft.lines.length === 0) return;
    setHeld((h) => [...h, { heldAt: new Date().toISOString(), draft }]);
    setDraft(newDraft());
    setPayment(emptyPayment());
    clearEntry();
    setSaveError(null);
    setTimeout(focusSearch, 0);
  };

  const resumeBill = (index: number) => {
    const chosen = held[index];
    const rest = held.filter((_, i) => i !== index);
    // The bill on screen is held in its place, so nothing is lost.
    setHeld(draft.lines.length ? [...rest, { heldAt: new Date().toISOString(), draft }] : rest);
    setDraft(chosen.draft);
    setPayment(emptyPayment());
    clearEntry();
    setShowHeld(false);
    setSaveError(null);
  };

  const discardHeld = (index: number) => {
    if (window.confirm('Delete this held bill? It was never saved.')) setHeld((h) => h.filter((_, i) => i !== index));
  };

  const clearBill = () => {
    if (draft.lines.length && !window.confirm('Clear this bill? Its items will be removed.')) return;
    setDraft(newDraft());
    setPayment(emptyPayment());
    clearEntry();
    setSaveError(null);
    focusSearch();
  };

  // ── Saving ──

  const save = async () => {
    if (saving) return;
    const problem = checkDraft(draft);
    if (problem) return setSaveError(problem);
    if (typeof plan === 'string') return setSaveError(plan);
    setSaving(true);
    setSaveError(null);
    try {
      // The same client id is sent on every try, so a retry can never make a second bill.
      const bill = await saveBill(billPayload(draft, plan, getCounterCode()));
      setSavedBill(bill);
      setDraft(newDraft());
      setPayment(emptyPayment());
      clearEntry();
      if (autoPrint) setPrintRequest((n) => n + 1);
    } catch (e) {
      setSaveError(e instanceof BillSaveError ? e.message : 'Could not save the bill. Try again.');
    }
    setSaving(false);
  };

  const closeSaved = () => {
    setSavedBill(null);
    setTimeout(focusSearch, 0);
  };

  // ── Keyboard ──

  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    if (savedBill) {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        closeSaved();
      } else if (e.key.toLowerCase() === 'p' && !e.ctrlKey) {
        e.preventDefault();
        setPrintRequest((n) => n + 1);
      }
      return;
    }
    if (e.key === 'F2') {
      e.preventDefault();
      focusSearch();
    } else if (e.key === 'F4') {
      e.preventDefault();
      (entryProduct && !isWeighed(entryProduct.unit) ? qtyRef.current : weightRef.current)?.focus();
    } else if (e.key === 'F6') {
      e.preventDefault();
      discountRef.current?.focus();
      discountRef.current?.select();
    } else if (e.key === 'F8') {
      e.preventDefault();
      holdBill();
    } else if (e.key === 'F9' || (e.key === 'Enter' && e.ctrlKey)) {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape' && entryProduct) {
      e.preventDefault();
      clearEntry();
      focusSearch();
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Enter' && !e.ctrlKey && filtered[highlight]) {
      e.preventDefault();
      chooseProduct(filtered[highlight]);
    }
  };

  // ── Screen ──

  if (loading && products.length === 0) return <p className="text-sm text-slate-500">Loading products and rates...</p>;
  if (loadError && products.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-red-200 p-4 text-sm text-red-800">
        Could not load products: {loadError}{' '}
        <button type="button" onClick={load} className="font-bold underline">Try again</button>
      </div>
    );
  }

  const weighedEntry = entryProduct ? isWeighed(entryProduct.unit) : true;
  const cashChange = payment.mode === 'cash' && typeof plan !== 'string' ? plan.changePaise : 0;
  const quickCash = [10000, 20000, 50000, 200000].filter((n) => n > totals.totalPaise).slice(0, 3);

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100vh-8.5rem)]">
      <PrintArea bill={savedBill} settings={settings} />

      {/* ── Top: weight and the item being added ── */}
      <section aria-label="Add item" className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-end gap-3">
        <div className="min-w-[180px] flex-1">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">{editingKey ? 'Changing line' : 'Item'}</p>
          {entryProduct ? (
            <>
              <p className="text-lg font-bold text-slate-900 leading-tight">{entryProduct.name}</p>
              <p className="text-sm text-slate-600">{formatRupees(entryProduct.ratePaise)} / {unitShort(entryProduct.unit)}</p>
            </>
          ) : (
            <p className="text-sm text-slate-500 py-1">Choose a product (F2 to search)</p>
          )}
        </div>

        <div className="min-w-[170px] px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200" aria-label="Scale">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">Scale</p>
            {sc.source === 'none' || sc.connection === 'error' ? (
              <button type="button" onClick={() => scale.connectSerial()} disabled={!sc.supported}
                title={sc.supported ? 'Connect the weighing scale' : 'Needs Chrome or Edge'}
                className="text-xs font-bold text-[#15803d] hover:underline disabled:text-slate-400 disabled:no-underline">
                Connect
              </button>
            ) : (
              <button type="button" onClick={() => scale.disconnect()} className="text-xs font-semibold text-slate-500 hover:underline">
                Disconnect
              </button>
            )}
          </div>
          {sc.source === 'none' && sc.connection !== 'error' ? (
            <p className="text-xs text-slate-500 max-w-[200px]">{sc.supported ? 'Not connected: type weights.' : 'Needs Chrome or Edge.'}</p>
          ) : (
            <LiveWeight snapshot={sc} />
          )}
        </div>

        {weighedEntry ? (
          <>
            <div>
              <label htmlFor="bill-weight" className="block text-xs font-bold text-slate-500 uppercase tracking-wide">
                {scaleOn ? 'Or type weight' : 'Weight'}
              </label>
              <div className="flex items-stretch">
                <input
                  id="bill-weight"
                  ref={weightRef}
                  inputMode="decimal"
                  autoComplete="off"
                  disabled={!entryProduct}
                  value={weightText}
                  onChange={(e) => { setWeightText(e.target.value.replace(weightUnit === 'g' ? /[^\d]/g : /[^\d.]/g, '')); setByAmountText(''); setEntryError(null); }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); addEntry(); } }}
                  placeholder={scaleOn ? 'scale' : weightUnit === 'g' ? '750' : '0.750'}
                  className="w-36 px-3 py-2 rounded-l-lg border border-slate-300 text-2xl font-bold text-right tabular-nums disabled:bg-slate-50"
                />
                <div className="flex rounded-r-lg border border-l-0 border-slate-300 overflow-hidden" role="group" aria-label="Weight unit">
                  {(['g', 'kg'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => changeWeightUnit(u)}
                      aria-pressed={weightUnit === u}
                      className={`px-3 text-sm font-bold ${weightUnit === u ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div>
              <label htmlFor="bill-by-amount" className="block text-xs font-bold text-slate-500 uppercase tracking-wide">By amount ₹</label>
              <input
                id="bill-by-amount"
                inputMode="decimal"
                autoComplete="off"
                disabled={!entryProduct}
                value={byAmountText}
                onChange={(e) => applyByAmount(e.target.value.replace(/[^\d.]/g, ''))}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); addEntry(); } }}
                placeholder="20"
                className="w-24 px-3 py-2 rounded-lg border border-slate-300 text-lg text-right tabular-nums disabled:bg-slate-50"
              />
              {scaleOn && targetGrams !== null && (
                <p className="text-xs font-semibold text-amber-800 mt-0.5" data-testid="weigh-target">Weigh about {formatGrams(targetGrams)}</p>
              )}
            </div>
          </>
        ) : (
          <div>
            <label htmlFor="bill-qty" className="block text-xs font-bold text-slate-500 uppercase tracking-wide">
              How many ({unitShort(entryProduct!.unit)})
            </label>
            <div className="flex items-stretch">
              <button type="button" aria-label="One less" onClick={() => setQtyText(String(Math.max(1, (entryQty ?? 1) - 1)))}
                className="px-3 rounded-l-lg border border-slate-300 text-xl font-bold bg-white">−</button>
              <input
                id="bill-qty"
                ref={qtyRef}
                inputMode="numeric"
                autoComplete="off"
                value={qtyText}
                onChange={(e) => { setQtyText(e.target.value.replace(/[^\d]/g, '')); setEntryError(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); addEntry(); } }}
                className="w-20 px-2 py-2 border-y border-slate-300 text-2xl font-bold text-center tabular-nums"
              />
              <button type="button" aria-label="One more" onClick={() => setQtyText(String(Math.min(MAX_QUANTITY, (entryQty ?? 0) + 1)))}
                className="px-3 rounded-r-lg border border-slate-300 text-xl font-bold bg-white">+</button>
            </div>
          </div>
        )}

        <div className="text-right min-w-[110px]">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">Amount</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900" aria-live="polite">
            {entryAmount === null ? '—' : formatRupees(entryAmount)}
          </p>
        </div>
        <div className="flex gap-2">
          {entryProduct && (
            <button type="button" onClick={() => { clearEntry(); focusSearch(); }}
              className="px-3 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold">
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={addEntry}
            disabled={!entryProduct}
            className="px-5 py-2.5 rounded-lg bg-[#15803d] hover:bg-[#166534] disabled:opacity-40 text-white font-bold"
          >
            {editingKey ? 'Update' : 'Add'} <span className="text-xs font-normal opacity-80">(Enter)</span>
          </button>
        </div>
        {entryError && <p className="w-full text-sm text-red-700" role="alert">{entryError}</p>}
      </section>

      <div className="flex-1 min-h-0 grid gap-3 lg:grid-cols-[minmax(0,1fr)_420px]">
        {/* ── Left: products ── */}
        <section aria-label="Products" className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col min-h-0">
          <div className="flex flex-wrap gap-2 mb-2">
            <input
              ref={searchRef}
              type="search"
              aria-label="Search products"
              autoComplete="off"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={onSearchKey}
              placeholder="Search product (F2)…  ↑ ↓ then Enter"
              className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 text-base"
            />
            <button type="button" onClick={load} disabled={loading}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold disabled:opacity-50"
              title="Load the latest rates">
              {loading ? 'Loading…' : 'Refresh rates'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 mb-2" role="group" aria-label="Category">
            {Object.entries(CATEGORY_NAMES).map(([value, name]) => (
              <button
                key={value}
                type="button"
                onClick={() => setCategory(value)}
                aria-pressed={category === value}
                className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                  category === value ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2 content-start pr-1">
            {filtered.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => chooseProduct(p)}
                className={`text-left p-2.5 rounded-lg border transition-colors ${
                  entryProduct?.id === p.id && !editingKey ? 'border-[#15803d] bg-emerald-50 ring-2 ring-[#15803d]'
                  : i === highlight && search ? 'border-slate-900 bg-slate-50'
                  : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                <p className="font-semibold text-sm text-slate-900 leading-tight">{p.name}</p>
                <p className="text-sm font-bold text-[#15803d] mt-0.5">
                  {formatRupeesShort(p.ratePaise)}<span className="text-xs font-normal text-slate-500">/{unitShort(p.unit)}</span>
                </p>
                {!p.inStock && <p className="text-[11px] text-amber-700">Marked out of stock</p>}
              </button>
            ))}
            {filtered.length === 0 && <p className="col-span-full text-sm text-slate-500 p-2">No product matches “{search}”.</p>}
          </div>
        </section>

        {/* ── Right: the bill ── */}
        <section aria-label="Bill" className="bg-white rounded-xl border border-slate-200 flex flex-col min-h-0">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100">
            <h2 className="font-bold text-slate-900" style={{ fontFamily: 'inherit' }}>Bill</h2>
            <span className="text-xs text-slate-500">{draft.lines.length} {draft.lines.length === 1 ? 'item' : 'items'}</span>
            <div className="flex-1" />
            <div className="relative">
              <button type="button" onClick={() => setShowHeld((s) => !s)} disabled={held.length === 0}
                className="px-2.5 py-1 rounded-md border border-slate-300 text-xs font-semibold disabled:opacity-40">
                Held ({held.length})
              </button>
              {showHeld && held.length > 0 && (
                <HeldList held={held} roundOff={settings.round_off} onResume={resumeBill} onDiscard={discardHeld} onClose={() => setShowHeld(false)} />
              )}
            </div>
            <button type="button" onClick={holdBill} disabled={draft.lines.length === 0}
              className="px-2.5 py-1 rounded-md border border-slate-300 text-xs font-semibold disabled:opacity-40">
              Hold (F8)
            </button>
            <button type="button" onClick={clearBill} disabled={draft.lines.length === 0}
              className="px-2.5 py-1 rounded-md text-xs font-semibold text-red-700 disabled:opacity-40">
              Clear
            </button>
          </div>

          <ol className="flex-1 min-h-[120px] overflow-y-auto divide-y divide-slate-100">
            {draft.lines.length === 0 && <li className="p-4 text-sm text-slate-500">No items yet.</li>}
            {draft.lines.map((line, i) => (
              <li key={line.key} className={`flex items-center gap-2 px-3 py-2 ${editingKey === line.key ? 'bg-amber-50' : ''}`}>
                <span className="text-xs text-slate-400 w-5">{i + 1}</span>
                <button type="button" onClick={() => editLine(line)} className="flex-1 text-left min-w-0" title="Change this line">
                  <p className="text-sm font-semibold text-slate-900 truncate">{line.name}</p>
                  <p className="text-xs text-slate-500 tabular-nums">{lineDetail(line)}</p>
                </button>
                <span className="text-sm font-bold tabular-nums">{formatRupees(lineAmount(line))}</span>
                <button type="button" onClick={() => removeLine(line.key)} aria-label={`Remove ${line.name}`}
                  className="w-7 h-7 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 text-lg leading-none">×</button>
              </li>
            ))}
          </ol>

          <div className="border-t border-slate-200 px-3 py-2 space-y-1.5 text-sm">
            <div className="flex justify-between"><span>Items total</span><span className="tabular-nums">{formatRupees(totals.subtotalPaise)}</span></div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="bill-discount" className="font-semibold">Discount <span className="text-xs font-normal text-slate-500">(F6)</span></label>
              <div className="flex items-center gap-1.5">
                <div className="flex items-center rounded-lg border-2 border-slate-300 focus-within:border-[#15803d] bg-white">
                  {draft.discount.mode === 'amount' && <span className="pl-2 text-lg font-bold text-slate-500">₹</span>}
                  {/* Type an amount (50) or a percent (10%): typing % switches to percent. */}
                  <input id="bill-discount" ref={discountRef} inputMode="decimal" autoComplete="off" value={draft.discount.text}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const mode = raw.includes('%') ? 'percent' : draft.discount.mode;
                      updateDraft({ discount: { mode, text: raw.replace(/[^\d.]/g, '') } });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.ctrlKey) {
                        e.preventDefault();
                        document.getElementById(payment.mode === 'split' ? 'bill-split-cash' : 'bill-cash')?.focus();
                      }
                    }}
                    placeholder="0" aria-describedby="bill-discount-help"
                    className="w-24 px-2 py-1.5 rounded-lg text-xl font-bold text-right tabular-nums focus:outline-none" />
                  {draft.discount.mode === 'percent' && <span className="pr-2 text-lg font-bold text-slate-500">%</span>}
                </div>
                <div className="flex rounded-md border border-slate-300 overflow-hidden text-xs" role="group" aria-label="Discount in rupees or percent">
                  {(['amount', 'percent'] as const).map((m) => (
                    <button key={m} type="button" aria-pressed={draft.discount.mode === m}
                      onClick={() => updateDraft({ discount: { ...draft.discount, mode: m } })}
                      className={`px-2 py-1.5 font-bold ${draft.discount.mode === m ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}>
                      {m === 'amount' ? '₹' : '%'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-between text-xs text-slate-500" id="bill-discount-help">
              <span>Type the discount in ₹, or add % for a percent (10%).</span>
              {totals.discountPaise > 0 && <span className="text-sm font-semibold text-emerald-800 tabular-nums">−{formatRupees(totals.discountPaise)}</span>}
            </div>
            {discountProblem && <p className="text-xs text-red-700">{discountProblem}</p>}
            {settings.round_off && (
              <div className="flex justify-between text-slate-600"><span>Round off</span><span className="tabular-nums">{formatRupees(totals.roundOffPaise)}</span></div>
            )}
            <div className="flex justify-between items-baseline pt-1 border-t border-slate-100">
              <span className="font-bold text-base">Total</span>
              <span className="font-bold text-3xl tabular-nums text-slate-900" data-testid="bill-total">{formatRupees(totals.totalPaise)}</span>
            </div>
          </div>

          <div className="border-t border-slate-200 px-3 py-2 grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="bill-phone" className="block text-xs font-bold text-slate-500">Mobile (optional)</label>
              <input id="bill-phone" inputMode="numeric" autoComplete="off" value={draft.customerPhone}
                onChange={(e) => updateDraft({ customerPhone: e.target.value.replace(/[^\d]/g, '').slice(0, 10) })}
                className="w-full px-2 py-1.5 rounded-md border border-slate-300 text-sm tabular-nums" />
            </div>
            <div>
              <label htmlFor="bill-name" className="block text-xs font-bold text-slate-500">
                Name (optional){knownCustomer && <span className="text-emerald-700 font-semibold"> · returning</span>}
              </label>
              <input id="bill-name" autoComplete="off" value={draft.customerName} maxLength={80}
                onChange={(e) => updateDraft({ customerName: e.target.value })}
                className="w-full px-2 py-1.5 rounded-md border border-slate-300 text-sm" />
            </div>
          </div>

          <div className="border-t border-slate-200 px-3 py-2 space-y-2">
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Payment">
              {(['cash', 'upi', 'split'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={payment.mode === m}
                  onClick={() => { setPayment({ ...payment, mode: m }); setSaveError(null); }}
                  className={`py-2 rounded-lg text-sm font-bold border ${payment.mode === m ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'}`}>
                  {m === 'cash' ? 'Cash' : m === 'upi' ? 'UPI' : 'Split'}
                </button>
              ))}
            </div>
            {payment.mode === 'cash' && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label htmlFor="bill-cash">Cash received ₹</label>
                <input id="bill-cash" inputMode="decimal" autoComplete="off" value={payment.cashReceived}
                  onChange={(e) => { setPayment({ ...payment, cashReceived: e.target.value.replace(/[^\d.]/g, '') }); setSaveError(null); }}
                  placeholder={(totals.totalPaise / 100).toFixed(2)} className="w-24 px-2 py-1 rounded-md border border-slate-300 text-right tabular-nums" />
                {quickCash.map((n) => (
                  <button key={n} type="button" onClick={() => setPayment({ ...payment, cashReceived: String(n / 100) })}
                    className="px-2 py-1 rounded-md border border-slate-300 text-xs font-semibold">₹{n / 100}</button>
                ))}
                {cashChange > 0 && (
                  <p className="w-full text-lg font-bold text-amber-800" aria-live="polite">Return {formatRupees(cashChange)}</p>
                )}
              </div>
            )}
            {payment.mode === 'split' && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label htmlFor="bill-split-cash">Cash part ₹</label>
                <input id="bill-split-cash" inputMode="decimal" autoComplete="off" value={payment.splitCash}
                  onChange={(e) => { setPayment({ ...payment, splitCash: e.target.value.replace(/[^\d.]/g, '') }); setSaveError(null); }}
                  className="w-24 px-2 py-1 rounded-md border border-slate-300 text-right tabular-nums" />
                <span>UPI: <strong className="tabular-nums">
                  {typeof plan !== 'string' && plan.payments[1] ? formatRupees(plan.payments[1].amount_paise) : '—'}
                </strong></span>
              </div>
            )}
            {saveError && <p className="text-sm text-red-700 font-semibold" role="alert">{saveError}</p>}
            <button type="button" onClick={save} disabled={saving || draft.lines.length === 0}
              className="w-full py-3 rounded-xl bg-[#15803d] hover:bg-[#166534] disabled:opacity-40 text-white text-lg font-bold">
              {saving ? 'Saving…' : `Save${autoPrint ? ' & print' : ''} ${formatRupees(totals.totalPaise)}`}
              <span className="text-xs font-normal opacity-80"> (F9)</span>
            </button>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={autoPrint} className="accent-[#15803d]"
                onChange={(e) => { setAutoPrintState(e.target.checked); setAutoPrint(e.target.checked); }} />
              Print the bill automatically after saving
            </label>
          </div>
        </section>
      </div>

      {savedBill && (
        <SavedDialog bill={savedBill} settings={settings} onPrint={() => setPrintRequest((n) => n + 1)} onClose={closeSaved} />
      )}
    </div>
  );
};

const HeldList: React.FC<{
  held: HeldBill[];
  roundOff: boolean;
  onResume: (i: number) => void;
  onDiscard: (i: number) => void;
  onClose: () => void;
}> = ({ held, roundOff, onResume, onDiscard, onClose }) => (
  <div className="absolute right-0 top-full mt-1 z-30 w-72 bg-white rounded-lg border border-slate-200 shadow-lg p-2">
    <div className="flex justify-between items-center mb-1 px-1">
      <p className="text-xs font-bold text-slate-500">Held bills</p>
      <button type="button" onClick={onClose} className="text-xs text-slate-500">Close</button>
    </div>
    <ul className="space-y-1">
      {held.map((h, i) => (
        <li key={h.draft.clientId} className="flex items-center gap-2 p-1.5 rounded-md hover:bg-slate-50">
          <button type="button" onClick={() => onResume(i)} className="flex-1 text-left">
            <p className="text-sm font-semibold">
              {formatRupees(draftTotals(h.draft, roundOff).totalPaise)} · {h.draft.lines.length} items
            </p>
            <p className="text-xs text-slate-500">
              {new Date(h.heldAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              {h.draft.customerName && ` · ${h.draft.customerName}`}
            </p>
          </button>
          <button type="button" onClick={() => onDiscard(i)} aria-label="Delete held bill" className="text-slate-400 hover:text-red-700 px-1">×</button>
        </li>
      ))}
    </ul>
  </div>
);

const SavedDialog: React.FC<{ bill: SavedBill; settings: ShopSettings; onPrint: () => void; onClose: () => void }> = ({
  bill, settings, onPrint, onClose,
}) => (
  <div className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Bill saved">
    <div className="bg-white rounded-2xl shadow-xl max-h-full overflow-hidden flex flex-col sm:flex-row max-w-2xl w-full">
      <div className="p-5 sm:w-64 flex flex-col gap-3">
        <div>
          <p className="text-sm font-semibold text-emerald-700">{bill.duplicate ? 'This bill was already saved' : 'Bill saved'}</p>
          <p className="text-3xl font-bold text-slate-900">{bill.display_number}</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{formatRupees(bill.total_paise)}</p>
        </div>
        {bill.change_paise !== null && bill.change_paise > 0 && (
          <p className="rounded-lg bg-amber-100 text-amber-900 p-3 text-lg font-bold">Return {formatRupees(bill.change_paise)}</p>
        )}
        <div className="flex-1" />
        <button type="button" onClick={onPrint} className="w-full py-2.5 rounded-lg border border-slate-300 font-semibold">
          Print <span className="text-xs font-normal text-slate-500">(P)</span>
        </button>
        <button type="button" onClick={onClose} autoFocus
          className="w-full py-2.5 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white font-bold">
          Next bill <span className="text-xs font-normal opacity-80">(Enter)</span>
        </button>
      </div>
      <div className="bg-slate-100 p-4 overflow-y-auto flex justify-center">
        <div className="bg-white shadow-sm px-2">
          <Receipt bill={bill} settings={settings} />
        </div>
      </div>
    </div>
  </div>
);

export default BillingPage;
