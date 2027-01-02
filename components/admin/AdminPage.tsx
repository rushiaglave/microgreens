import React, { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { supabase, SUPABASE_MISSING_MESSAGE } from '../../lib/supabase';
import AdminProducts from './AdminProducts';
import AdminOrders from './AdminOrders';
import AdminRates from './AdminRates';
import AdminSettings from './AdminSettings';
import BillingPage from './billing/BillingPage';
import ScalePage from './ScalePage';
import FinancePage from './finance/FinancePage';
import RewardsPage from './RewardsPage';

// Each section has its own address, e.g. /admin/rates, so it can be bookmarked.
// ownerOnly sections are hidden from staff; the database refuses them their data anyway.
const SECTIONS: { path: string; label: string; ownerOnly?: boolean }[] = [
  { path: 'billing', label: 'Billing' },
  { path: 'rates', label: "Today's rates" },
  { path: 'orders', label: 'Online orders' },
  { path: 'products', label: 'Online sizes' },
  { path: 'scale', label: 'Scale' },
  { path: 'finance', label: 'Finance', ownerOnly: true },
  { path: 'rewards', label: 'Rewards' },
  { path: 'settings', label: 'Settings' },
];

const AdminPage: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [adminName, setAdminName] = useState<string | null>(null);
  // 'owner' or 'staff'. Missing until 05_finance.sql is run: then every admin is treated as an owner.
  const [adminRole, setAdminRole] = useState<string | null>(null);
  const userId = session && !session.user.is_anonymous ? session.user.id : null;
  // The billing counter uses the whole screen width.
  const wide = useLocation().pathname.startsWith('/admin/billing');
  const finance = /^\/admin\/(finance|rewards)/.test(useLocation().pathname);
  const width = wide ? 'max-w-none' : finance ? 'max-w-7xl' : 'max-w-6xl';
  const isOwner = adminRole !== 'staff';

  useEffect(() => {
    document.title = 'Admin | Prakriti Greens';
    if (!supabase) {
      setChecking(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => setSession(newSession));
    return () => data.subscription.unsubscribe();
  }, []);

  // A login is only useful if that person is listed in the admins table.
  useEffect(() => {
    if (!supabase) return;
    if (!userId) {
      setAdminName(null);
      setChecking(false);
      return;
    }
    setChecking(true);
    supabase
      .from('admins')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }) => {
        setAdminName(data?.name ?? null);
        setAdminRole(data?.role ?? null);
        setChecking(false);
      });
  }, [userId]);

  if (!supabase) {
    return <Shell><p className="text-sm text-red-700">{SUPABASE_MISSING_MESSAGE}</p></Shell>;
  }
  if (checking) {
    return <Shell><p className="text-sm text-slate-500">Checking your login...</p></Shell>;
  }
  // A shopper's silent (anonymous) account on this browser is not an admin login.
  if (!session || session.user.is_anonymous) {
    return <Shell><LoginForm /></Shell>;
  }
  if (!adminName) {
    return (
      <Shell>
        <p className="text-sm text-slate-700">
          <strong>{session.user.email}</strong> is not an admin account.
        </p>
        <button
          type="button"
          onClick={() => supabase!.auth.signOut()}
          className="mt-4 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold"
        >
          Sign out
        </button>
      </Shell>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-20 bg-[#0b2b1e] text-white">
        <div className={`${width} mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3`}>
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="" className="w-9 h-9 rounded-full bg-white p-0.5" />
            <div>
              <p className="font-bold leading-tight">Prakriti Greens Admin</p>
              <p className="text-xs text-emerald-200">Signed in as {adminName}</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <Link to="/" className="text-emerald-100 hover:text-white underline underline-offset-4">
              View shop
            </Link>
            <button
              type="button"
              onClick={() => supabase!.auth.signOut()}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold"
            >
              Sign out
            </button>
          </div>
        </div>
        <nav className={`${width} mx-auto px-4 flex gap-1 overflow-x-auto`} aria-label="Admin sections">
          {SECTIONS.filter((section) => isOwner || !section.ownerOnly).map((section) => (
            <NavLink
              key={section.path}
              to={`/admin/${section.path}`}
              className={({ isActive }) =>
                `px-4 py-2.5 text-sm font-semibold rounded-t-lg whitespace-nowrap ${
                  isActive ? 'bg-slate-100 text-slate-900' : 'text-emerald-100 hover:text-white'
                }`
              }
            >
              {section.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className={`${width} mx-auto ${wide ? 'px-3 py-3' : 'px-4 py-6'}`}>
        <Routes>
          <Route path="billing" element={<BillingPage />} />
          <Route path="rates" element={<AdminRates />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="products" element={<AdminProducts />} />
          <Route path="scale" element={<ScalePage />} />
          <Route path="finance" element={isOwner ? <FinancePage /> : <Navigate to="/admin/billing" replace />} />
          <Route path="rewards" element={<RewardsPage />} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="*" element={<Navigate to="/admin/billing" replace />} />
        </Routes>
      </main>
    </div>
  );
};

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
    <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
      <div className="flex items-center gap-2.5 mb-5">
        <img src="/logo.png" alt="" className="w-10 h-10 rounded-full border border-slate-200" />
        <h1 className="text-lg font-bold text-slate-900">Prakriti Greens Admin</h1>
      </div>
      {children}
    </div>
  </div>
);

const LoginForm: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) setError('Wrong email or password.');
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label htmlFor="admin-email" className="block text-xs font-bold text-slate-700 mb-1">Email</label>
        <input
          id="admin-email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#15803d]"
        />
      </div>
      <div>
        <label htmlFor="admin-password" className="block text-xs font-bold text-slate-700 mb-1">Password</label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#15803d]"
        />
      </div>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="w-full py-2.5 rounded-lg bg-[#15803d] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-bold"
      >
        {busy ? 'Signing in...' : 'Sign in'}
      </button>
    </form>
  );
};

export default AdminPage;
