// Finance > Overview: the figures for the chosen period.
import React from 'react';
import type { FinanceReport } from '../../../lib/finance/metrics';
import { formatChange, formatMoney, formatMonths, formatShare, payback, unitEconomics } from '../../../lib/finance/metrics';
import { formatDay } from '../../../lib/finance/period';
import { formatGrams } from '../../../lib/billing/money';
import { modeLabel } from '../../../lib/finance/api';
import FinanceChart from './FinanceChart';
import { Card, ChangeBadge, MetricRow, Notice, ShareBar, Stat } from './FinanceUi';

const money = formatMoney;
const pct = (x: number | null) => formatShare(x);
const up = (x: number | null) => (x === null ? null : x > 0 ? true : x < 0 ? false : null);
const tone = (paise: number | null) => (paise === null ? undefined : paise < 0 ? 'bad' as const : 'good' as const);
const profitWord = (paise: number) => (paise < 0 ? 'Loss' : 'Profit');

const FinanceOverview: React.FC<{ report: FinanceReport; vs: string; onShowUnpaid: () => void }> = ({ report, vs, onShowUnpaid }) => {
  const u = unitEconomics(report);
  const pb = payback(report);
  const t = report.totals;
  const o = report.outstanding;
  const empty = u.revenue === 0 && t.stock_cost === 0 && t.expenses === 0 && t.investment === 0 && t.capital === 0;
  const costTotal = t.stock_cost + t.expenses;
  const byKind = (kind: string) => report.categories.filter((c) => c.kind === kind);
  const owed = o.customers_owe + o.online_unpaid;

  return (
    <div className="space-y-4">
      {empty && (
        <Notice>
          Nothing recorded for this period yet. Shop bills and delivered online orders appear here by themselves.
          Use <strong>+ Add entry</strong> for stock bought, expenses and other sales.
        </Notice>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat label="Sales" value={money(u.revenue)}
          sub={<ChangeBadge text={formatChange(u.growth.revenue)} up={up(u.growth.revenue)} vs={vs} />} />
        <Stat label="Gross profit" value={money(u.grossProfit)} tone={tone(u.grossProfit)}
          sub={`Margin ${pct(u.grossMargin)} after stock`} />
        <Stat label="Expenses" value={money(t.expenses)} sub={`${pct(u.expenseShare)} of sales`} />
        <Stat label={`Net ${profitWord(u.netProfit).toLowerCase()}`} value={money(u.netProfit)} tone={tone(u.netProfit)}
          sub={<ChangeBadge text={formatChange(u.growth.netProfit)} up={up(u.growth.netProfit)} vs={vs} />} />
        <Stat label="Sales count" value={u.transactions.toLocaleString('en-IN')}
          sub={`Average ${money(u.avgSale)} each`} />
        <Stat label="Cash flow" value={money(u.cashFlow.moneyIn - u.cashFlow.moneyOut)} tone={tone(u.cashFlow.moneyIn - u.cashFlow.moneyOut)}
          sub={`In ${money(u.cashFlow.moneyIn)} · out ${money(u.cashFlow.moneyOut)}`} />
      </div>

      {report.series.length > 1 && (
        <Card title="Sales and costs">
          <FinanceChart report={report} />
        </Card>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Unit economics">
          <MetricRow name="Average sale" help="Sales ÷ number of sales (shop bills, online orders and other sales)" value={money(u.avgSale)} />
          <MetricRow name="Average shop bill" help={`${t.shop_bills} bills`} value={money(u.shopBill)} />
          <MetricRow name="Average online order" help={`${t.online_orders} delivered orders, with delivery charge`} value={money(u.onlineOrder)} />
          <MetricRow name="Profit per sale" help="Net profit ÷ number of sales" value={money(u.profitPerSale)} tone={tone(u.profitPerSale)} />
          <MetricRow name="Earned per shop bill" help="What a bill leaves after its stock and packaging, before rent and salaries" value={money(u.contributionShopBill)} tone={tone(u.contributionShopBill)} />
          <MetricRow name="Earned per online order" help="After stock, packaging and delivery cost, with the delivery charge" value={money(u.contributionOnlineOrder)} tone={tone(u.contributionOnlineOrder)} />
          <MetricRow name="Delivery: charged vs cost per order" help="Delivery charges and 'Delivery & fuel' expenses ÷ online orders"
            value={`${money(u.deliveryFeePerOrder)} / ${money(u.deliveryCostPerOrder)}`} />
          <MetricRow name="Packaging per sale" value={money(u.packagingPerSale)} />
          <MetricRow name="Expenses per sale" help="How much running costs add to every sale" value={money(u.expensesPerSale)} />
          <MetricRow name="Stock cost" help="Share of product sales spent on buying stock" value={pct(u.stockShare)} />
          <MetricRow name="Gross margin" help="(Product sales − stock bought) ÷ product sales" value={pct(u.grossMargin)} tone={tone(u.grossProfit)} />
          <MetricRow name="Net margin" help="Net profit ÷ sales" value={pct(u.netMargin)} tone={tone(u.netProfit)} />
          <MetricRow name="Wastage" help={`${money(t.wastage)} thrown away, as a share of stock bought`} value={pct(u.wastageRate)} />
          <MetricRow name="Average sales per day" help={`${u.days} days, ${t.active_days} with sales`} value={money(u.avgDailySales)} />
          {u.perHundred && (
            <div className="pt-3">
              <p className="text-sm text-slate-800 mb-1.5">Of every ₹100 of sales</p>
              <div className="flex h-3 rounded-full overflow-hidden gap-0.5 bg-slate-100" role="img"
                aria-label={`Stock ₹${(u.perHundred.stock / 100).toFixed(0)}, expenses ₹${(u.perHundred.expenses / 100).toFixed(0)}, profit ₹${(u.perHundred.profit / 100).toFixed(0)}`}>
                <div style={{ width: `${Math.max(0, Math.min(100, u.perHundred.stock / 100))}%`, background: '#f47230' }} />
                <div style={{ width: `${Math.max(0, Math.min(100, u.perHundred.expenses / 100))}%`, background: '#00b894' }} />
                <div style={{ width: `${Math.max(0, Math.min(100, u.perHundred.profit / 100))}%`, background: '#6a4ce2' }} />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-700">
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: '#f47230' }} />Stock ₹{(u.perHundred.stock / 100).toFixed(0)}</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: '#00b894' }} />Expenses ₹{(u.perHundred.expenses / 100).toFixed(0)}</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: '#6a4ce2' }} />{u.perHundred.profit < 0 ? 'Loss' : 'Profit'} ₹{Math.abs(u.perHundred.profit / 100).toFixed(0)}</span>
              </div>
              {u.perHundred.profit < 0 && (
                <p className="text-xs text-red-700 mt-1">
                  Costs were ₹{((u.perHundred.stock + u.perHundred.expenses) / 100).toFixed(0)} for every ₹100 of sales, so this period made a loss.
                </p>
              )}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card title="Break-even">
            <MetricRow name="Fixed costs in this period" help="Categories marked fixed: rent, salaries, phone & internet" value={money(u.fixedCosts)} />
            <MetricRow name="Sales needed to cover them" help="Fixed costs ÷ gross margin" value={money(u.breakEvenSales)} />
            <MetricRow name="That is, per day" value={money(u.breakEvenPerDay)} />
            <MetricRow name="Product sales so far" value={money(u.productSales)} />
            {u.breakEvenReached !== null && u.fixedCosts > 0 && (
              <p className={`text-sm font-semibold pt-2 ${u.breakEvenReached ? 'text-emerald-800' : 'text-red-700'}`}>
                {u.breakEvenReached ? '✓ Fixed costs are covered in this period.'
                  : `✗ ${money((u.breakEvenSales ?? 0) - u.productSales)} more sales needed to cover fixed costs.`}
              </p>
            )}
            {report.monthly_fixed > 0 && <p className="text-xs text-slate-500 pt-2">Monthly fixed costs added automatically: {money(report.monthly_fixed)}</p>}
          </Card>

          <Card title="Investment and return (ROI)">
            {pb.investment === 0 ? (
              <p className="text-sm text-slate-600">
                No investments recorded yet. Add the scale, fridge, shop setup and other one-time spending as
                <strong> Investment</strong> entries to see how fast the business earns them back.
              </p>
            ) : (
              <>
                <MetricRow name="Total invested" help={pb.firstDay ? `Since ${formatDay(pb.firstDay)}` : undefined} value={money(pb.investment)} />
                <MetricRow name="Profit earned since the start" value={money(pb.profitSoFar)} tone={tone(pb.profitSoFar)} />
                <div className="py-2">
                  <div className="flex justify-between text-sm mb-1"><span>Earned back</span><span className="font-bold tabular-nums">{pct(pb.earnedBack)}</span></div>
                  <ShareBar share={pb.earnedBack} label={`Earned back ${pct(pb.earnedBack)} of the investment`} />
                </div>
                <MetricRow name="Still to earn back" value={money(pb.remaining)} />
                <MetricRow name="Profit per month" help="Average of the last 90 days" value={money(pb.monthlyProfit)} tone={tone(pb.monthlyProfit)} />
                <MetricRow name="Time to earn it all back" help="At the profit of the last 90 days" value={formatMonths(pb.monthsToPayback)} />
                <MetricRow name="Yearly return (ROI)" help="Profit of the last 12 months ÷ total invested" value={pct(pb.roiYear)} tone={pb.roiYear !== null && pb.roiYear < 0 ? 'bad' : undefined} />
                <MetricRow name="Return in this period" value={pct(pb.roiPeriod)} />
              </>
            )}
            {pb.capital > 0 && <MetricRow name="Money put in (owner, partners, loans)" help="Since the start" value={money(pb.capital)} />}
          </Card>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card title="Where sales come from">
          {[
            { name: 'Shop counter', value: t.shop_sales, share: u.channels.shop },
            { name: 'Online orders', value: t.online_sales + t.delivery_income, share: u.channels.online },
            { name: 'Other sales', value: t.manual_sales, share: u.channels.other },
          ].map((c) => (
            <div key={c.name} className="py-1.5">
              <div className="flex justify-between text-sm mb-1"><span>{c.name}</span><span className="tabular-nums font-semibold">{money(c.value)} · {pct(c.share)}</span></div>
              <ShareBar share={c.share} label={`${c.name} ${pct(c.share)}`} />
            </div>
          ))}
          <div className="mt-3 pt-2 border-t border-slate-100">
            <MetricRow name="Shop: cash" value={money(report.payments.shop_cash)} />
            <MetricRow name="Shop: UPI" value={money(report.payments.shop_upi)} />
            <MetricRow name="Shop discounts given" value={money(report.payments.shop_discount)} />
            <MetricRow name="Online: paid / not paid" value={`${money(report.payments.online_paid)} / ${money(report.payments.online_unpaid)}`} />
            <MetricRow name="Delivery charges" value={money(t.delivery_income)} />
            {Object.entries(report.payments.manual).map(([mode, amount]) => (
              <MetricRow key={mode} name={`Other sales: ${modeLabel(mode)}`} value={money(Number(amount))} />
            ))}
          </div>
        </Card>

        <Card title="Microgreens">
          <MetricRow name="Microgreens sales" help={`${pct(u.microgreens.share)} of product sales`} value={money(u.microgreens.sales)} />
          <MetricRow name="Growing costs" help="Seeds, soil, trays and expenses marked microgreens" value={money(u.microgreens.costs)} />
          <MetricRow name={profitWord(u.microgreens.profit)} value={money(u.microgreens.profit)} tone={tone(u.microgreens.profit)} />
          <MetricRow name="Margin" value={pct(u.microgreens.margin)} />
          <MetricRow name="Wastage" value={money(u.microgreens.wastage)} />
          <MetricRow name="Invested in this period" value={money(u.microgreens.investment)} />
          <p className="text-xs text-slate-500 pt-2">Shop discounts are shared across the lines of a bill.</p>
        </Card>

        <Card title="Customers">
          <MetricRow name="Customers with a mobile number" help="Online orders, and shop bills with a mobile" value={report.customers.with_phone.toLocaleString('en-IN')} />
          <MetricRow name="New customers" help="First purchase in this period" value={report.customers.new.toLocaleString('en-IN')} />
          <MetricRow name="Bought more than once" value={`${report.customers.repeat} (${pct(report.customers.with_phone ? report.customers.repeat / report.customers.with_phone : null)})`} />
          <MetricRow name="Purchases per customer" value={report.customers.with_phone ? (report.customers.purchases_with_phone / report.customers.with_phone).toFixed(1) : '–'} />
          <MetricRow name="Shop bills without a mobile" help="Add the mobile at the counter to track repeat customers" value={report.customers.shop_bills_without_phone.toLocaleString('en-IN')} />
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Costs by category">
          {costTotal === 0 && t.wastage === 0 ? <p className="text-sm text-slate-500">No costs in this period.</p> : (
            <div className="space-y-3">
              {(['purchase', 'expense', 'wastage'] as const).map((kind) => byKind(kind).length > 0 && (
                <div key={kind}>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">
                    {kind === 'purchase' ? 'Stock bought' : kind === 'expense' ? 'Expenses' : 'Wastage (not subtracted again)'}
                  </p>
                  {byKind(kind).map((c) => (
                    <div key={c.category_id} className="py-1">
                      <div className="flex justify-between text-sm mb-1">
                        <span>{c.name} <span className="text-xs text-slate-500">· {c.entries}</span></span>
                        <span className="tabular-nums font-semibold">{money(c.amount)}{kind !== 'wastage' && costTotal > 0 ? ` · ${pct(c.amount / costTotal)}` : ''}</span>
                      </div>
                      {kind !== 'wastage' && <ShareBar share={costTotal ? c.amount / costTotal : 0} label={`${c.name} ${pct(c.amount / costTotal)} of costs`} />}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card title="Money not yet received or paid" action={(owed > 0 || o.we_owe > 0) &&
            <button type="button" onClick={onShowUnpaid} className="text-xs font-semibold text-[#15803d] underline underline-offset-4">See the list</button>}>
            <MetricRow name="Customers owe you" help={`${o.customers_owe_count} other sales not paid yet`} value={money(o.customers_owe)} />
            <MetricRow name="Delivered online orders not paid" help={`${o.online_unpaid_count} orders: mark them paid in Online orders`} value={money(o.online_unpaid)} />
            <MetricRow name="You owe suppliers" help={`${o.we_owe_count} entries not paid yet`} value={money(o.we_owe)} />
            <p className="text-xs text-slate-500 pt-2">These are for all dates, not only this period.</p>
          </Card>

          <Card title="Top products">
            {report.top_products.length === 0 ? <p className="text-sm text-slate-500">No product sales in this period.</p> : (
              <table className="w-full text-sm">
                <thead className="text-xs text-slate-500 text-left">
                  <tr><th className="pb-1.5">Product</th><th className="pb-1.5 text-right">Shop</th><th className="pb-1.5 text-right">Online</th><th className="pb-1.5 text-right">Total</th></tr>
                </thead>
                <tbody className="tabular-nums">
                  {report.top_products.map((p) => (
                    <tr key={p.product_id} className="border-t border-slate-100">
                      <td className="py-1.5 pr-2">
                        {p.name}
                        {p.shop_grams > 0 && <span className="block text-xs text-slate-500">{formatGrams(p.shop_grams)} at the shop</span>}
                        {p.shop_quantity > 0 && <span className="block text-xs text-slate-500">{p.shop_quantity} {p.unit ?? ''} at the shop</span>}
                      </td>
                      <td className="py-1.5 text-right">{money(p.shop_paise)}</td>
                      <td className="py-1.5 text-right">{money(p.online_paise)}</td>
                      <td className="py-1.5 text-right font-semibold">{money(p.amount_paise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        How this is worked out: sales are shop bills (not cancelled), online orders on the day they were delivered, and other sales you add.
        Stock bought counts on the day you bought it, so a big purchase can make one day look like a loss: weeks and months give a truer picture.
        Investments and money put in are not costs or income, so they don't change the profit; they are used for ROI and cash flow.
      </p>
    </div>
  );
};

export default FinanceOverview;
