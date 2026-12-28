import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { formatOrderNumber } from '../../lib/shop';

interface OrderRow {
  id: number;
  customer_name: string;
  phone: string;
  address: string;
  pincode: string;
  note: string | null;
  subtotal: number;
  delivery_fee: number;
  total: number;
  status: string;
  payment_status: string;
  created_at: string;
  order_items: { id: number; product_name: string; variant_label: string; unit_price: number; quantity: number; line_total: number }[];
}

const STATUSES: { value: string; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'packed', label: 'Packed' },
  { value: 'out_for_delivery', label: 'Out for delivery' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];
const OPEN_STATUSES = ['new', 'confirmed', 'packed', 'out_for_delivery'];

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const AdminOrders: React.FC = () => {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    let query = supabase!
      .from('orders')
      .select('*, order_items (id, product_name, variant_label, unit_price, quantity, line_total)')
      .order('created_at', { ascending: false })
      .limit(100);
    if (!showAll) query = query.in('status', OPEN_STATUSES);
    const { data, error: loadError } = await query;
    if (loadError) setError(loadError.message);
    else setOrders(data as OrderRow[]);
    setLoading(false);
  }, [showAll]);

  useEffect(() => {
    load();
  }, [load]);

  const updateOrder = async (id: number, change: Partial<Pick<OrderRow, 'status' | 'payment_status'>>) => {
    const { error: saveError } = await supabase!.from('orders').update(change).eq('id', id);
    if (saveError) {
      setError(`Could not update ${formatOrderNumber(id)}: ${saveError.message}`);
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, ...change } : o)));
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setShowAll(false)}
            aria-pressed={!showAll}
            className={`px-3 py-1.5 rounded-md ${!showAll ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
          >
            To deliver
          </button>
          <button
            type="button"
            onClick={() => setShowAll(true)}
            aria-pressed={showAll}
            className={`px-3 py-1.5 rounded-md ${showAll ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
          >
            All (last 100)
          </button>
        </div>
        <button type="button" onClick={load} className="text-sm font-semibold text-[#15803d] hover:underline">
          Refresh
        </button>
      </div>

      {error && <p className="mb-3 text-sm text-red-700" role="alert">{error}</p>}
      {loading ? (
        <p className="text-sm text-slate-500">Loading orders...</p>
      ) : orders.length === 0 ? (
        <p className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
          {showAll ? 'No orders yet.' : 'No orders waiting for delivery.'}
        </p>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <article key={order.id} className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900">
                    {formatOrderNumber(order.id)} · ₹{Number(order.total)}
                  </h2>
                  <p className="text-xs text-slate-500">{formatDate(order.created_at)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label={`Status of ${formatOrderNumber(order.id)}`}
                    value={order.status}
                    onChange={(e) => updateOrder(order.id, { status: e.target.value })}
                    className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
                  >
                    {STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => updateOrder(order.id, { payment_status: order.payment_status === 'paid' ? 'unpaid' : 'paid' })}
                    className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${
                      order.payment_status === 'paid'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-amber-50 border-amber-300 text-amber-800'
                    }`}
                  >
                    {order.payment_status === 'paid' ? 'Paid' : 'Not paid'}
                  </button>
                </div>
              </div>

              <div className="mt-3 grid sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="font-semibold">{order.customer_name}</p>
                  <p>
                    <a href={`tel:+91${order.phone}`} className="text-[#15803d] underline">{order.phone}</a>
                    {' · '}
                    <a
                      href={`https://wa.me/91${order.phone}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#15803d] underline"
                    >
                      WhatsApp
                    </a>
                  </p>
                  <p className="text-slate-600 whitespace-pre-line">{order.address}</p>
                  <p className="text-slate-600">PIN {order.pincode}</p>
                  {order.note && <p className="text-slate-600 mt-1">Note: {order.note}</p>}
                </div>
                <div>
                  <ul className="space-y-0.5">
                    {order.order_items.map((item) => (
                      <li key={item.id} className="flex justify-between gap-2">
                        <span>{item.product_name} ({item.variant_label}) × {item.quantity}</span>
                        <span className="text-slate-600">₹{Number(item.line_total)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 pt-1 border-t border-slate-100 flex justify-between text-slate-600">
                    <span>Delivery</span>
                    <span>{Number(order.delivery_fee) === 0 ? 'Free' : `₹${Number(order.delivery_fee)}`}</span>
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminOrders;
