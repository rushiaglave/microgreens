// Turns the database report (supabase/05_finance.sql, finance_report) into the figures on the Finance page.
// Money is whole paise. Ratios are plain fractions (0.25 = 25 %), or null when they can't be worked out
// (for example a margin when nothing was sold).

export interface FinanceTotals {
  from: string;
  to: string;
  days: number;
  shop_sales: number;
  online_sales: number;
  manual_sales: number;
  delivery_income: number;
  mg_sales: number;
  stock_cost: number;
  mg_stock_cost: number;
  expenses: number;
  mg_expenses: number;
  fixed_expenses: number;
  delivery_cost: number;
  packaging_cost: number;
  wastage: number;
  mg_wastage: number;
  investment: number;
  mg_investment: number;
  capital: number;
  shop_bills: number;
  online_orders: number;
  manual_sale_count: number;
  unpaid_sales: number;
  unpaid_costs: number;
  active_days: number;
}

export interface FinanceReport {
  from: string;
  to: string;
  bucket: 'day' | 'week' | 'month';
  totals: FinanceTotals;
  previous: FinanceTotals;
  series: { start: string; sales: number; stock_cost: number; expenses: number }[];
  categories: { kind: EntryKind; category_id: string; name: string; amount: number; entries: number }[];
  payments: {
    shop_cash: number;
    shop_upi: number;
    shop_discount: number;
    online_paid: number;
    online_unpaid: number;
    manual: Record<string, number>;
  };
  customers: {
    with_phone: number;
    repeat: number;
    new: number;
    purchases_with_phone: number;
    shop_bills_without_phone: number;
  };
  top_products: {
    product_id: string;
    name: string;
    unit: string | null;
    shop_paise: number;
    online_paise: number;
    amount_paise: number;
    shop_grams: number;
    shop_quantity: number;
  }[];
  since_start: {
    first_day: string | null;
    totals: FinanceTotals | null;
    last_90_days: FinanceTotals;
    last_365_days: FinanceTotals;
  };
  outstanding: {
    customers_owe: number;
    customers_owe_count: number;
    online_unpaid: number;
    online_unpaid_count: number;
    we_owe: number;
    we_owe_count: number;
  };
  monthly_fixed: number;
}

export type EntryKind = 'sale' | 'purchase' | 'expense' | 'wastage' | 'investment' | 'capital';

const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null);
const per = (a: number, b: number): number | null => (b > 0 ? Math.round(a / b) : null);
const DAYS_PER_MONTH = 365.25 / 12;

/** The main figures for one period. */
export function summarise(t: FinanceTotals) {
  const productSales = t.shop_sales + t.online_sales + t.manual_sales;
  const revenue = productSales + t.delivery_income;
  const grossProfit = productSales - t.stock_cost;
  const netProfit = revenue - t.stock_cost - t.expenses;
  const transactions = t.shop_bills + t.online_orders + t.manual_sale_count;
  const days = Math.max(t.days, 0);
  return { productSales, revenue, grossProfit, netProfit, transactions, days };
}

/** Change from the previous period as a fraction, or null if there was nothing to compare with. */
export function change(now: number, before: number): number | null {
  if (before === 0) return null;
  return (now - before) / Math.abs(before);
}

export function unitEconomics(r: FinanceReport) {
  const t = r.totals;
  const s = summarise(t);
  const p = summarise(r.previous);
  const grossMargin = ratio(s.grossProfit, s.productSales);
  const onlineProductPerOrder = per(t.online_sales, t.online_orders);
  const deliveryFeePerOrder = per(t.delivery_income, t.online_orders);
  const deliveryCostPerOrder = per(t.delivery_cost, t.online_orders);
  const packagingPerSale = per(t.packaging_cost, s.transactions);
  const shopBill = per(t.shop_sales, t.shop_bills);

  // What one sale leaves after paying for the stock in it (at this period's average margin)
  // and its own packaging and delivery. Rent, salaries and other costs are paid from this.
  const contribution = (productValue: number | null, extraIncome = 0, extraCost = 0) =>
    productValue === null || grossMargin === null
      ? null
      : Math.round(productValue * grossMargin + extraIncome - extraCost - (packagingPerSale ?? 0));

  const fixed = t.fixed_expenses;
  const breakEvenSales = grossMargin !== null && grossMargin > 0 ? Math.round(fixed / grossMargin) : null;

  const mgCosts = t.mg_stock_cost + t.mg_expenses;
  const mgProfit = t.mg_sales - mgCosts;

  return {
    ...s,
    grossMargin,
    netMargin: ratio(s.netProfit, s.revenue),
    stockShare: ratio(t.stock_cost, s.productSales), // cost of stock for every ₹1 of product sales
    expenseShare: ratio(t.expenses, s.revenue),
    wastageRate: ratio(t.wastage, t.stock_cost),
    perHundred: s.revenue > 0
      ? {
          stock: Math.round((t.stock_cost * 10000) / s.revenue),
          expenses: Math.round((t.expenses * 10000) / s.revenue),
          profit: Math.round((s.netProfit * 10000) / s.revenue),
        }
      : null,
    avgDailySales: per(s.revenue, s.days),
    avgSale: per(s.revenue, s.transactions),
    shopBill,
    onlineOrder: per(t.online_sales + t.delivery_income, t.online_orders),
    manualSale: per(t.manual_sales, t.manual_sale_count),
    deliveryFeePerOrder,
    deliveryCostPerOrder,
    packagingPerSale,
    expensesPerSale: per(t.expenses, s.transactions),
    profitPerSale: s.transactions > 0 ? Math.round(s.netProfit / s.transactions) : null,
    contributionShopBill: contribution(shopBill),
    contributionOnlineOrder: contribution(onlineProductPerOrder, deliveryFeePerOrder ?? 0, deliveryCostPerOrder ?? 0),
    fixedCosts: fixed,
    breakEvenSales,
    breakEvenPerDay: breakEvenSales !== null && s.days > 0 ? Math.round(breakEvenSales / s.days) : null,
    breakEvenReached: breakEvenSales !== null ? s.productSales >= breakEvenSales : null,
    channels: {
      shop: ratio(t.shop_sales, s.revenue),
      online: ratio(t.online_sales + t.delivery_income, s.revenue),
      other: ratio(t.manual_sales, s.revenue),
    },
    microgreens: {
      sales: t.mg_sales,
      costs: mgCosts,
      profit: mgProfit,
      margin: ratio(mgProfit, t.mg_sales),
      share: ratio(t.mg_sales, s.productSales),
      wastage: t.mg_wastage,
      investment: t.mg_investment,
    },
    cashFlow: {
      moneyIn: s.revenue - t.unpaid_sales + t.capital,
      moneyOut: t.stock_cost + t.expenses + t.investment - t.unpaid_costs,
    },
    growth: {
      revenue: change(s.revenue, p.revenue),
      netProfit: change(s.netProfit, p.netProfit),
      transactions: change(s.transactions, p.transactions),
      avgSale: change(per(s.revenue, s.transactions) ?? 0, per(p.revenue, p.transactions) ?? 0),
    },
    previous: p,
  };
}

/** How the money put into the business is being earned back. */
export function payback(r: FinanceReport) {
  const all = r.since_start.totals;
  const investment = all?.investment ?? 0;
  const capital = all?.capital ?? 0;
  const profitSoFar = all ? summarise(all).netProfit : 0;
  const recent = r.since_start.last_90_days;
  const recentProfit = summarise(recent).netProfit;
  const monthlyProfit = recent.days > 0 ? Math.round((recentProfit / recent.days) * DAYS_PER_MONTH) : null;
  const year = r.since_start.last_365_days;
  const yearProfit = summarise(year).netProfit;
  const annualProfit = year.days > 0 ? Math.round((yearProfit / year.days) * 365) : null;
  const remaining = Math.max(investment - profitSoFar, 0);
  return {
    firstDay: r.since_start.first_day,
    investment,
    capital,
    profitSoFar,
    earnedBack: ratio(Math.max(profitSoFar, 0), investment), // 1 = all of it
    remaining,
    monthlyProfit,
    monthsToPayback:
      investment === 0 || remaining === 0 ? 0
      : monthlyProfit !== null && monthlyProfit > 0 ? remaining / monthlyProfit
      : null, // not earning yet: can't say
    roiYear: annualProfit !== null ? ratio(annualProfit, investment) : null, // yearly return on what was invested
    roiPeriod: ratio(summarise(r.totals).netProfit, investment),
  };
}

// ── Display ─────────────────────────────────────────────────────

/** 0.256 → "25.6 %"; null → "–". */
export function formatShare(x: number | null, digits = 1): string {
  if (x === null || !Number.isFinite(x)) return '–';
  return `${(x * 100).toFixed(digits)} %`;
}

/** 0.12 → "▲ 12 %", −0.05 → "▼ 5 %". */
export function formatChange(x: number | null): string {
  if (x === null || !Number.isFinite(x)) return '';
  const pct = Math.round(Math.abs(x) * 100);
  if (pct === 0) return 'same';
  return `${x > 0 ? '▲' : '▼'} ${pct} %`;
}

/** Whole rupees for big figures: 1234567 paise → "₹12,346"; negative → "−₹12,346". */
export function formatMoney(paise: number | null): string {
  if (paise === null) return '–';
  const sign = paise < 0 ? '−' : '';
  return `${sign}₹${Math.round(Math.abs(paise) / 100).toLocaleString('en-IN')}`;
}

/** Compact rupees for chart labels: 125000000 → "₹12.5L", 450000 → "₹4.5k". */
export function formatMoneyCompact(paise: number): string {
  const r = Math.abs(paise) / 100;
  const sign = paise < 0 ? '−' : '';
  if (r >= 1e7) return `${sign}₹${trim(r / 1e7)}Cr`;
  if (r >= 1e5) return `${sign}₹${trim(r / 1e5)}L`;
  if (r >= 1e3) return `${sign}₹${trim(r / 1e3)}k`;
  return `${sign}₹${Math.round(r)}`;
}
const trim = (n: number) => (n >= 100 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, ''));

export function formatMonths(months: number | null): string {
  if (months === null) return 'Not yet: no profit in the last 90 days';
  if (months === 0) return 'Done';
  if (months < 1) return 'Under a month';
  if (months < 24) return `About ${Math.ceil(months)} months`;
  return `About ${(months / 12).toFixed(1)} years`;
}
