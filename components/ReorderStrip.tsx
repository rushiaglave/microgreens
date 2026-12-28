import React from 'react';
import { Link } from 'react-router-dom';
import { useCustomer, PastOrder } from '../lib/customer';

// Shown at the top of the shop for returning customers: repeat the last order in one tap.
export const ReorderStrip: React.FC<{ onOrderAgain: (order: PastOrder) => void }> = ({ onOrderAgain }) => {
  const { orders, profile } = useCustomer();
  const last = orders[0];
  if (!last) return null;

  const summary = last.items.map((i) => `${i.productName} (${i.variantLabel}) × ${i.quantity}`).join(', ');
  const firstName = profile?.name.split(' ')[0];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5" aria-label="Order again">
      <div className="bg-white rounded-2xl border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center gap-3 text-left">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-slate-900 font-[Outfit]">
            {firstName ? `Welcome back, ${firstName}!` : 'Welcome back!'} Order again?
          </p>
          <p className="text-xs text-slate-500 truncate">
            Last order {last.orderNumber}: {summary}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link to="/account" className="text-xs font-bold text-slate-600 underline underline-offset-4">
            All orders
          </Link>
          <button
            type="button"
            onClick={() => onOrderAgain(last)}
            className="px-4 py-2 bg-[#15803d] hover:bg-[#166534] text-white rounded-lg text-xs font-bold font-[Outfit]"
          >
            Add to cart
          </button>
        </div>
      </div>
    </section>
  );
};

export default ReorderStrip;
