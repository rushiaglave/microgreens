import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCustomer, PastOrder, CustomerProfile, ORDER_STATUS_LABELS } from '../lib/customer';
import GoogleButton from './GoogleButton';

interface AccountPageProps {
  onOrderAgain: (order: PastOrder) => void;
}

const inputClass =
  'w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#15803d]';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export const AccountPage: React.FC<AccountPageProps> = ({ onOrderAgain }) => {
  const { ready, session, isGuest, email, profile, orders, signOut } = useCustomer();

  if (!ready) {
    return <p className="py-16 text-center text-sm text-slate-500">Loading...</p>;
  }

  const hasHistory = !!profile || orders.length > 0;

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 text-left">
      <h1 className="text-2xl font-serif font-bold text-slate-900 mb-1">Your account</h1>

      {!hasHistory ? (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 mt-4">
          <p className="text-sm text-slate-700">
            No password needed. When you place your first order, your details and orders are saved here
            automatically, so next time you can order in one tap.
          </p>
          <Link
            to="/shop"
            className="mt-4 inline-block px-5 py-2.5 bg-[#15803d] hover:bg-[#166534] text-white rounded-xl text-sm font-bold font-[Outfit]"
          >
            Start shopping
          </Link>
          {!email && (
            <div className="mt-6 pt-5 border-t border-slate-100">
              <p className="text-sm text-slate-600 mb-2">Ordered before on another phone?</p>
              <GoogleButton className="max-w-xs" />
            </div>
          )}
        </section>
      ) : (
        <>
          <p className="text-sm text-slate-500">
            {email ? (
              <>Signed in with Google as <strong className="text-slate-700">{email}</strong></>
            ) : (
              'Saved on this phone.'
            )}
          </p>

          {profile && <ProfileCard profile={profile} />}

          <section className="mt-6">
            <h2 className="text-lg font-bold text-slate-900 mb-3 font-[Outfit]">Your orders</h2>
            {orders.length === 0 ? (
              <p className="text-sm text-slate-500">No orders yet.</p>
            ) : (
              <div className="space-y-3">
                {orders.map((order) => (
                  <article key={order.id} className="bg-white rounded-2xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900 font-[Outfit]">
                          {order.orderNumber} · ₹{order.total}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {formatDate(order.createdAt)} · {ORDER_STATUS_LABELS[order.status] ?? order.status}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOrderAgain(order)}
                        className="px-4 py-2 bg-[#15803d] hover:bg-[#166534] text-white rounded-lg text-xs font-bold font-[Outfit]"
                      >
                        Order again
                      </button>
                    </div>
                    <p className="text-sm text-slate-600 mt-2">
                      {order.items.map((i) => `${i.productName} (${i.variantLabel}) × ${i.quantity}`).join(', ')}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="mt-8 pt-6 border-t border-slate-200">
            {isGuest ? (
              <>
                <p className="text-sm text-slate-600 mb-2">
                  Your details are saved on this phone only. To keep them on any phone:
                </p>
                <GoogleButton className="max-w-xs" />
              </>
            ) : session ? (
              <button
                type="button"
                onClick={signOut}
                className="text-sm font-semibold text-slate-600 underline underline-offset-4"
              >
                Sign out
              </button>
            ) : null}
          </section>
        </>
      )}

      <p className="mt-8 text-xs text-slate-400">We use your details only to deliver your orders.</p>
    </main>
  );
};

const ProfileCard: React.FC<{ profile: CustomerProfile }> = ({ profile }) => {
  const { saveProfile } = useCustomer();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(profile);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (draft.name.trim().length < 2) return setError('Please enter your name.');
    if (!/^[6-9]\d{9}$/.test(draft.phone)) return setError('Please enter a valid 10-digit mobile number.');
    if (draft.address.trim().length < 10) return setError('Please enter your full delivery address.');
    if (!/^[1-9]\d{5}$/.test(draft.pincode)) return setError('Please enter a valid 6-digit PIN code.');
    setSaving(true);
    const problem = await saveProfile({ ...draft, name: draft.name.trim(), address: draft.address.trim() });
    setSaving(false);
    if (problem) setError(problem);
    else setEditing(false);
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-4 mt-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-bold text-slate-900 font-[Outfit]">Delivery details</h2>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setDraft(profile);
              setError(null);
              setEditing(true);
            }}
            className="text-sm font-bold text-[#15803d] underline underline-offset-4"
          >
            Change
          </button>
        )}
      </div>

      {!editing ? (
        <div className="text-sm text-slate-600">
          <p className="font-semibold text-slate-900">{profile.name}</p>
          <p>{profile.phone}</p>
          <p className="whitespace-pre-line">{profile.address}</p>
          <p>PIN {profile.pincode}</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label htmlFor="acc-name" className="block text-xs font-bold text-slate-700 mb-1">Name</label>
            <input id="acc-name" autoComplete="name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="acc-phone" className="block text-xs font-bold text-slate-700 mb-1">Mobile</label>
              <input
                id="acc-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="acc-pincode" className="block text-xs font-bold text-slate-700 mb-1">PIN code</label>
              <input
                id="acc-pincode"
                inputMode="numeric"
                autoComplete="postal-code"
                value={draft.pincode}
                onChange={(e) => setDraft({ ...draft, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label htmlFor="acc-address" className="block text-xs font-bold text-slate-700 mb-1">Delivery address</label>
            <textarea id="acc-address" rows={2} autoComplete="street-address" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} className={inputClass} />
          </div>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="px-4 py-2 bg-[#15803d] hover:bg-[#166534] disabled:opacity-60 text-white rounded-lg text-sm font-bold"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold">
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default AccountPage;
