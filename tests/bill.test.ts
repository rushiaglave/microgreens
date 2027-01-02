import { describe, expect, it } from 'vitest';
import {
  billPayload, checkDraft, DraftBill, draftTotals, lineAmount, makeLine, newDraft, parseDiscount, planPayment, ShopProduct,
} from '../lib/billing/bill';
import { formatPercent, parsePercent } from '../lib/billing/money';

const tomato: ShopProduct = { id: 'veg-tomato', name: 'Tomato', category: 'vegetables', unit: 'kg', ratePaise: 4000, inStock: true, image: '' };
const coriander: ShopProduct = { id: 'veg-kothambir', name: 'Coriander', category: 'vegetables', unit: 'bunch', ratePaise: 1500, inStock: true, image: '' };

const draftWith = (lines: DraftBill['lines'], change: Partial<DraftBill> = {}): DraftBill => ({ ...newDraft(), lines, ...change });

describe('bill lines', () => {
  it('weighs kg products and counts the rest', () => {
    const a = makeLine(tomato, { grams: 750 });
    const b = makeLine(coriander, { quantity: 2 });
    expect(a.grams).toBe(750);
    expect(a.quantity).toBeUndefined();
    expect(b.quantity).toBe(2);
    expect(b.grams).toBeUndefined();
    expect(lineAmount(a)).toBe(3000);
    expect(lineAmount(b)).toBe(3000);
  });

  it('keeps the rate a line was added at', () => {
    const line = makeLine(tomato, { grams: 1000 });
    const later = { ...tomato, ratePaise: 9000 };
    expect(later.ratePaise).toBe(9000);
    expect(lineAmount(line)).toBe(4000);
  });

  it('gives each new bill its own id', () => {
    expect(newDraft().clientId).not.toBe(newDraft().clientId);
  });
});

describe('totals and discount', () => {
  it('shows the exact total', () => {
    const d = draftWith([makeLine(tomato, { grams: 320 }), makeLine({ ...tomato, ratePaise: 18000 }, { grams: 1150 })]);
    expect(draftTotals(d)).toEqual({ subtotalPaise: 21980, discountPaise: 0, roundOffPaise: 0, totalPaise: 21980 });
  });

  it('rounds the total only when round off is switched on', () => {
    const d = draftWith([makeLine(tomato, { grams: 320 }), makeLine({ ...tomato, ratePaise: 18000 }, { grams: 1150 })]);
    expect(draftTotals(d, true)).toEqual({ subtotalPaise: 21980, discountPaise: 0, roundOffPaise: 20, totalPaise: 22000 });
  });

  it('takes a typed ₹ discount off the exact total', () => {
    const d = draftWith([makeLine(tomato, { grams: 320 }), makeLine({ ...tomato, ratePaise: 18000 }, { grams: 1150 })],
      { discount: { mode: 'amount', text: '9.80' } });
    expect(draftTotals(d)).toEqual({ subtotalPaise: 21980, discountPaise: 980, roundOffPaise: 0, totalPaise: 21000 });
  });

  it('parses ₹ and % discounts', () => {
    expect(parseDiscount({ mode: 'amount', text: '' })).toEqual({ type: 'none' });
    expect(parseDiscount({ mode: 'amount', text: '10.50' })).toEqual({ type: 'amount', paise: 1050 });
    expect(parseDiscount({ mode: 'percent', text: '2.5' })).toEqual({ type: 'percent', basisPoints: 250 });
    expect(typeof parseDiscount({ mode: 'percent', text: '120' })).toBe('string');
    expect(typeof parseDiscount({ mode: 'amount', text: '1.2.3' })).toBe('string');
  });

  it('applies a percent discount before rounding', () => {
    const d = draftWith([makeLine(tomato, { grams: 1000 })], { discount: { mode: 'percent', text: '10' } });
    expect(draftTotals(d)).toEqual({ subtotalPaise: 4000, discountPaise: 400, roundOffPaise: 0, totalPaise: 3600 });
  });

  it('parses and formats percents', () => {
    expect(parsePercent('10')).toBe(1000);
    expect(parsePercent('100')).toBe(10000);
    expect(parsePercent('100.01')).toBeNull();
    expect(formatPercent(250)).toBe('2.5');
    expect(formatPercent(1000)).toBe('10');
  });
});

describe('payment', () => {
  it('works out change for cash', () => {
    expect(planPayment(31600, { mode: 'cash', cashReceived: '500', splitCash: '' })).toEqual({
      payments: [{ mode: 'cash', amount_paise: 31600 }], cashReceivedPaise: 50000, changePaise: 18400,
    });
    expect(planPayment(31600, { mode: 'cash', cashReceived: '', splitCash: '' })).toEqual({
      payments: [{ mode: 'cash', amount_paise: 31600 }], cashReceivedPaise: null, changePaise: 0,
    });
    expect(planPayment(31600, { mode: 'cash', cashReceived: '300', splitCash: '' })).toBe('Cash received is less than the total.');
  });

  it('splits cash and UPI', () => {
    expect(planPayment(22000, { mode: 'split', cashReceived: '', splitCash: '100' })).toEqual({
      payments: [{ mode: 'cash', amount_paise: 10000 }, { mode: 'upi', amount_paise: 12000 }], cashReceivedPaise: null, changePaise: 0,
    });
    expect(typeof planPayment(22000, { mode: 'split', cashReceived: '', splitCash: '220' })).toBe('string');
  });

  it('needs no payment for a zero total', () => {
    expect(planPayment(0, { mode: 'upi', cashReceived: '', splitCash: '' })).toEqual({ payments: [], cashReceivedPaise: null, changePaise: 0 });
  });
});

describe('checking and sending', () => {
  it('refuses empty bills and bad mobile numbers', () => {
    expect(checkDraft(newDraft())).toBe('Add at least one item.');
    expect(checkDraft(draftWith([makeLine(tomato, { grams: 500 })], { customerPhone: '12345' }))).toMatch(/Mobile/);
    expect(checkDraft(draftWith([makeLine(tomato, { grams: 500 })], { customerPhone: '9876543210' }))).toBeNull();
  });

  it('builds the payload for create_bill', () => {
    const d = draftWith([makeLine(tomato, { grams: 750 }), makeLine(coriander, { quantity: 2 })], {
      discount: { mode: 'amount', text: '5' }, customerName: ' Asha ',
    });
    const plan = planPayment(draftTotals(d).totalPaise, { mode: 'upi', cashReceived: '', splitCash: '' });
    if (typeof plan === 'string') throw new Error(plan);
    const p = billPayload(d, plan, 'K1');
    expect(p.client_id).toBe(d.clientId);
    expect(p.items).toEqual([
      { product_id: 'veg-tomato', rate_paise: 4000, weight_grams: 750 },
      { product_id: 'veg-kothambir', rate_paise: 1500, quantity: 2 },
    ]);
    expect(p.discount).toEqual({ type: 'amount', value: 500 });
    expect(p.customer).toEqual({ name: 'Asha', phone: null });
    expect(p.payments).toEqual([{ mode: 'upi', amount_paise: 5500 }]);
  });
});
