import { describe, expect, it } from 'vitest';
import { addMonths, periodFor, shiftAnchor, todayInIndia, weekStart } from '../lib/finance/period';
import type { FinanceReport, FinanceTotals } from '../lib/finance/metrics';
import { formatChange, formatMoney, formatMoneyCompact, formatMonths, payback, unitEconomics } from '../lib/finance/metrics';
import { csvCell, csvRupees, toCsv } from '../lib/finance/api';

describe('periods', () => {
  it('uses the date in India, not the computer clock', () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in India.
    expect(todayInIndia(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01');
  });

  it('starts weeks on Monday', () => {
    expect(weekStart('2026-12-30')).toBe('2026-12-28'); // Wednesday → Monday
    expect(weekStart('2027-01-03')).toBe('2026-12-28'); // Sunday → the Monday before
    expect(weekStart('2026-12-28')).toBe('2026-12-28');
  });

  it('uses the April to March financial year', () => {
    const p = periodFor('year', '2027-02-10', '2027-06-01');
    expect([p.from, p.to, p.label, p.bucket]).toEqual(['2026-04-01', '2027-03-31', 'FY 2026–27', 'month']);
    expect(periodFor('year', '2026-04-01', '2027-06-01').from).toBe('2026-04-01');
    expect(periodFor('year', '2026-03-31', '2027-06-01').from).toBe('2025-04-01');
  });

  it('stops a running period at today and compares with the same days before', () => {
    const p = periodFor('month', '2026-12-30', '2026-12-30');
    expect([p.from, p.to, p.end]).toEqual(['2026-12-01', '2026-12-30', '2026-12-31']);
    expect([p.prevFrom, p.prevTo]).toEqual(['2026-11-01', '2026-11-30']);
    expect(p.prevLabel).toBe('the same days of the month before');

    const mar = periodFor('month', '2027-03-31', '2027-03-31');
    expect([mar.prevFrom, mar.prevTo]).toEqual(['2027-02-01', '2027-02-28']); // February is shorter

    const full = periodFor('month', '2026-11-15', '2026-12-30');
    expect([full.to, full.prevFrom, full.prevTo, full.prevLabel]).toEqual(['2026-11-30', '2026-10-01', '2026-10-30', 'the month before']);
  });

  it('moves between periods', () => {
    expect(shiftAnchor('month', '2026-01-31', 1)).toBe('2026-02-01');
    expect(shiftAnchor('week', '2026-12-30', -1)).toBe('2026-12-23');
    expect(shiftAnchor('year', '2026-12-30', -1)).toBe('2025-04-01');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
  });

  it('picks bigger chart bars for long custom ranges', () => {
    expect(periodFor('custom', '2026-01-01', '2026-12-30', '2026-01-31').bucket).toBe('day');
    expect(periodFor('custom', '2026-01-01', '2026-12-30', '2026-04-30').bucket).toBe('week');
    expect(periodFor('custom', '2025-01-01', '2026-12-30', '2026-06-30').bucket).toBe('month');
  });
});

const zero: FinanceTotals = {
  from: '2026-12-01', to: '2026-12-30', days: 30,
  shop_sales: 0, online_sales: 0, manual_sales: 0, delivery_income: 0, mg_sales: 0,
  stock_cost: 0, mg_stock_cost: 0, expenses: 0, mg_expenses: 0, fixed_expenses: 0, delivery_cost: 0, packaging_cost: 0,
  wastage: 0, mg_wastage: 0, investment: 0, mg_investment: 0, capital: 0,
  shop_bills: 0, online_orders: 0, manual_sale_count: 0, unpaid_sales: 0, unpaid_costs: 0, active_days: 0,
};

const report = (totals: Partial<FinanceTotals>, extra: Partial<FinanceReport> = {}): FinanceReport => ({
  from: '2026-12-01', to: '2026-12-30', bucket: 'day',
  totals: { ...zero, ...totals },
  previous: { ...zero },
  series: [], categories: [],
  payments: { shop_cash: 0, shop_upi: 0, shop_discount: 0, online_paid: 0, online_unpaid: 0, manual: {} },
  customers: { with_phone: 0, repeat: 0, new: 0, purchases_with_phone: 0, shop_bills_without_phone: 0 },
  top_products: [],
  since_start: { first_day: null, totals: null, last_90_days: { ...zero, days: 90 }, last_365_days: { ...zero, days: 365 } },
  outstanding: { customers_owe: 0, customers_owe_count: 0, online_unpaid: 0, online_unpaid_count: 0, we_owe: 0, we_owe_count: 0 },
  monthly_fixed: 0,
  ...extra,
});

describe('unit economics', () => {
  // ₹1,00,000 shop sales in 400 bills, ₹20,000 online in 40 orders with ₹2,000 delivery charges.
  // Stock ₹72,000, expenses ₹30,000 of which rent ₹20,000 (fixed), delivery ₹1,600, packaging ₹880.
  const r = report({
    shop_sales: 10000000, shop_bills: 400, online_sales: 2000000, online_orders: 40, delivery_income: 200000,
    stock_cost: 7200000, expenses: 3000000, fixed_expenses: 2000000, delivery_cost: 160000, packaging_cost: 88000, wastage: 360000,
  });
  const u = unitEconomics(r);

  it('works out profit and margins', () => {
    expect(u.productSales).toBe(12000000);
    expect(u.revenue).toBe(12200000);
    expect(u.grossProfit).toBe(4800000);
    expect(u.grossMargin).toBeCloseTo(0.4);
    expect(u.netProfit).toBe(2000000);
    expect(u.netMargin).toBeCloseTo(2000000 / 12200000);
    expect(u.wastageRate).toBeCloseTo(0.05);
  });

  it('works out figures per sale', () => {
    expect(u.transactions).toBe(440);
    expect(u.shopBill).toBe(25000); // ₹250
    expect(u.onlineOrder).toBe(55000); // ₹550 with delivery
    expect(u.deliveryFeePerOrder).toBe(5000);
    expect(u.deliveryCostPerOrder).toBe(4000);
    expect(u.packagingPerSale).toBe(200);
    // ₹250 × 40 % − ₹2 packaging = ₹98
    expect(u.contributionShopBill).toBe(9800);
    // ₹500 × 40 % + ₹50 charged − ₹40 delivery − ₹2 packaging = ₹208
    expect(u.contributionOnlineOrder).toBe(20800);
  });

  it('works out break-even sales from fixed costs and the margin', () => {
    expect(u.breakEvenSales).toBe(5000000); // ₹20,000 ÷ 40 %
    expect(u.breakEvenPerDay).toBe(166667);
    expect(u.breakEvenReached).toBe(true);
  });

  it('shows no margin when nothing was sold', () => {
    const empty = unitEconomics(report({ expenses: 50000 }));
    expect(empty.grossMargin).toBeNull();
    expect(empty.breakEvenSales).toBeNull();
    expect(empty.avgSale).toBeNull();
    expect(empty.netProfit).toBe(-50000);
  });
});

describe('payback and ROI', () => {
  it('shows how much of the investment has been earned back', () => {
    const r = report({}, {
      since_start: {
        first_day: '2026-01-01',
        totals: { ...zero, days: 364, shop_sales: 50000000, stock_cost: 30000000, expenses: 10000000, investment: 20000000 },
        last_90_days: { ...zero, days: 90, shop_sales: 15000000, stock_cost: 9000000, expenses: 3000000 },
        last_365_days: { ...zero, days: 364, shop_sales: 50000000, stock_cost: 30000000, expenses: 10000000 },
      },
    });
    const pb = payback(r);
    expect(pb.profitSoFar).toBe(10000000);
    expect(pb.earnedBack).toBeCloseTo(0.5);
    expect(pb.remaining).toBe(10000000);
    expect(pb.monthlyProfit).toBe(1014583); // ₹30,000 in 90 days ≈ ₹10,146 a month
    expect(pb.monthsToPayback).toBeCloseTo(10000000 / 1014583);
    expect(pb.roiYear).toBeCloseTo((10000000 / 364) * 365 / 20000000);
  });

  it("can't say when it pays back if there is no profit", () => {
    const r = report({}, {
      since_start: {
        first_day: '2026-01-01',
        totals: { ...zero, investment: 100000, expenses: 5000 },
        last_90_days: { ...zero, days: 90, expenses: 5000 },
        last_365_days: { ...zero, days: 365 },
      },
    });
    expect(payback(r).monthsToPayback).toBeNull();
    expect(formatMonths(null)).toMatch(/Not yet/);
  });
});

describe('display', () => {
  it('formats money and changes', () => {
    expect(formatMoney(1234567)).toBe('₹12,346');
    expect(formatMoney(-50000)).toBe('−₹500');
    expect(formatMoneyCompact(125000000)).toBe('₹12.5L');
    expect(formatMoneyCompact(450000)).toBe('₹4.5k');
    expect(formatChange(0.12)).toBe('▲ 12 %');
    expect(formatChange(-0.05)).toBe('▼ 5 %');
    expect(formatChange(null)).toBe('');
  });

  it('writes spreadsheet cells safely', () => {
    expect(csvRupees(123450)).toBe('1234.50');
    expect(csvRupees(-5)).toBe('-0.05');
    expect(csvCell('-0.05')).toBe('-0.05');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('Tomato, 20 kg')).toBe('"Tomato, 20 kg"');
    expect(toCsv([['a', 1], ['b', null]])).toBe('a,1\r\nb,');
  });
});
