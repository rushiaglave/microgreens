import React from 'react';
import { createPortal } from 'react-dom';
import type { SavedBill } from '../../lib/billing/bill';
import type { ShopSettings } from '../../lib/billing/api';
import { formatGrams, formatPercent, formatRupees, unitShort } from '../../lib/billing/money';
import { QrCode } from './QrCode';

const dateTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

export const formatBillTime = (iso: string) => dateTime.format(new Date(iso));

// Plain CSS rather than Tailwind classes, so the printout looks the same on every printer.
const RECEIPT_CSS = `
.rc { width: 72mm; padding: 2mm 0; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.35; color: #000; background: #fff; }
.rc * { margin: 0; padding: 0; box-sizing: border-box; font-family: inherit; }
.rc-center { text-align: center; }
.rc-logo { width: 18mm; height: 18mm; border-radius: 50%; object-fit: cover; margin: 0 auto 1mm; display: block; }
.rc-shop { font-size: 16px; font-weight: 700; }
.rc-small { font-size: 11px; }
.rc-title { font-size: 14px; font-weight: 700; letter-spacing: 2px; margin-top: 2mm; }
.rc-rule { border-top: 1px dashed #000; margin: 2mm 0; }
.rc-row { display: flex; justify-content: space-between; gap: 2mm; }
.rc-row > :last-child { text-align: right; white-space: nowrap; }
.rc-item { margin-bottom: 1.2mm; }
.rc-name { font-weight: 700; }
.rc-total { font-size: 16px; font-weight: 700; }
.rc-qrs { display: flex; justify-content: center; gap: 4mm; margin-top: 2mm; }
.rc-qr { text-align: center; font-size: 10px; font-weight: 700; width: 30mm; }
.rc-qr p { margin-top: 0.5mm; }
.rc-cancelled { border: 2px solid #000; padding: 1mm; font-weight: 700; text-align: center; margin: 2mm 0; }
`;

const PRINT_CSS = `
@media screen { #pg-print-area { display: none; } }
@media print {
  @page { margin: 0; }
  html, body { background: #fff !important; }
  body > *:not(#pg-print-area) { display: none !important; }
  #pg-print-area { display: block; }
}
`;

export const Receipt: React.FC<{ bill: SavedBill; settings: ShopSettings }> = ({ bill, settings }) => (
  <div className="rc">
    <style>{RECEIPT_CSS}</style>
    <div className="rc-center">
      <img src="/logo-round.jpg" alt="" className="rc-logo" />
      <p className="rc-shop">{settings.shop_name}</p>
      <p className="rc-small">{settings.address}</p>
      {settings.phone && <p className="rc-small">Phone: {settings.phone}</p>}
      {settings.fssai_no && <p className="rc-small">FSSAI Reg. No.: {settings.fssai_no}</p>}
      {settings.gstin && <p className="rc-small">GSTIN: {settings.gstin}</p>}
      <p className="rc-title">BILL</p>
    </div>
    <div className="rc-rule" />
    <div className="rc-row"><span>Bill No: <strong>{bill.display_number}</strong></span><span>{formatBillTime(bill.billed_at)}</span></div>
    {bill.offline_number && <p className="rc-small">Offline no: {bill.offline_number}</p>}
    {(bill.customer_name || bill.customer_phone) && (
      <p className="rc-small">Customer: {[bill.customer_name, bill.customer_phone].filter(Boolean).join(', ')}</p>
    )}
    {bill.status === 'cancelled' && (
      <p className="rc-cancelled">CANCELLED{bill.cancel_reason ? `: ${bill.cancel_reason}` : ''}</p>
    )}
    <div className="rc-rule" />
    {bill.items.map((item) => (
      <div key={item.line_no} className="rc-item">
        <p className="rc-name">{item.product_name}</p>
        <div className="rc-row">
          <span>
            {item.weight_grams !== null
              ? `${formatGrams(item.weight_grams)} × ${formatRupees(item.rate_paise)}/kg`
              : `${item.quantity} × ${formatRupees(item.rate_paise)}/${unitShort(item.unit)}`}
          </span>
          <span>{formatRupees(item.amount_paise)}</span>
        </div>
      </div>
    ))}
    <div className="rc-rule" />
    <div className="rc-row"><span>Items total</span><span>{formatRupees(bill.subtotal_paise)}</span></div>
    {bill.discount_paise > 0 && (
      <div className="rc-row">
        <span>Discount{bill.discount_type === 'percent' ? ` (${formatPercent(bill.discount_value)}%)` : ''}</span>
        <span>−{formatRupees(bill.discount_paise)}</span>
      </div>
    )}
    {bill.round_off_paise !== 0 && (
      <div className="rc-row"><span>Round off</span><span>{formatRupees(bill.round_off_paise)}</span></div>
    )}
    <div className="rc-row rc-total" style={{ marginTop: '1mm' }}><span>TOTAL</span><span>{formatRupees(bill.total_paise)}</span></div>
    <div className="rc-rule" />
    {bill.payments.map((p, i) => (
      <div key={i} className="rc-row"><span>Paid by {p.mode === 'cash' ? 'Cash' : 'UPI'}</span><span>{formatRupees(p.amount_paise)}</span></div>
    ))}
    {bill.cash_received_paise !== null && bill.change_paise !== null && bill.change_paise > 0 && (
      <>
        <div className="rc-row rc-small"><span>Cash received</span><span>{formatRupees(bill.cash_received_paise)}</span></div>
        <div className="rc-row rc-small"><span>Change returned</span><span>{formatRupees(bill.change_paise)}</span></div>
      </>
    )}
    {settings.receipt_footer && (
      <>
        <div className="rc-rule" />
        <p className="rc-center rc-small">{settings.receipt_footer}</p>
      </>
    )}
    <ReceiptQrCodes settings={settings} />
  </div>
);

/** Scan-to-review and scan-to-follow codes at the bottom; only the links that are set are printed. */
const ReceiptQrCodes: React.FC<{ settings: ShopSettings }> = ({ settings }) => {
  const codes = [
    settings.review_url && { url: settings.review_url, label: 'Review us on Google' },
    settings.instagram_url && { url: settings.instagram_url, label: 'Follow us on Instagram' },
  ].filter(Boolean) as { url: string; label: string }[];
  if (codes.length === 0) return null;
  const size = codes.length === 1 ? 28 : 24;
  return (
    <div className="rc-qrs">
      {codes.map((c) => (
        <div key={c.label} className="rc-qr">
          <QrCode value={c.url} sizeMm={size} label={c.label} />
          <p>{c.label}</p>
        </div>
      ))}
    </div>
  );
};

/** Puts the receipt where only the printer sees it. Call window.print() to print it. */
export const PrintArea: React.FC<{ bill: SavedBill | null; settings: ShopSettings }> = ({ bill, settings }) =>
  createPortal(
    <div id="pg-print-area">
      <style>{PRINT_CSS}</style>
      {bill && <Receipt bill={bill} settings={settings} />}
    </div>,
    document.body
  );
