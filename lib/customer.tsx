import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { formatOrderNumber } from './shop';

// Customers have no password. Their first order creates a silent (anonymous) account
// on that phone; "Continue with Google" keeps it on any phone.

export interface CustomerProfile {
  name: string;
  phone: string;
  address: string;
  pincode: string;
}

export interface PastOrderItem {
  variantId: string | null;
  productName: string;
  variantLabel: string;
  quantity: number;
}

export interface PastOrder {
  id: number;
  orderNumber: string;
  createdAt: string;
  status: string;
  total: number;
  items: PastOrderItem[];
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  new: 'Received',
  confirmed: 'Confirmed',
  packed: 'Packed',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

interface CustomerState {
  ready: boolean;
  session: Session | null;
  isGuest: boolean; // remembered on this phone only
  email: string | null; // set when signed in with Google
  profile: CustomerProfile | null;
  orders: PastOrder[];
  refresh: () => Promise<void>;
  saveProfile: (profile: CustomerProfile) => Promise<string | null>;
  continueWithGoogle: () => Promise<string | null>;
  signOut: () => Promise<void>;
}

const CustomerContext = createContext<CustomerState | null>(null);

export const useCustomer = () => {
  const value = useContext(CustomerContext);
  if (!value) throw new Error('useCustomer must be used inside CustomerProvider');
  return value;
};

export const CustomerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(!supabase);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [orders, setOrders] = useState<PastOrder[]>([]);

  const userId = session?.user.id;

  const load = useCallback(async (uid: string | undefined) => {
    if (!supabase || !uid) {
      setProfile(null);
      setOrders([]);
      return;
    }
    const [profileResult, ordersResult] = await Promise.all([
      supabase.from('customers').select('name, phone, address, pincode').eq('id', uid).maybeSingle(),
      supabase
        .from('orders')
        .select('id, created_at, status, total, order_items (id, variant_id, product_name, variant_label, quantity)')
        .eq('customer_id', uid)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);
    setProfile((profileResult.data as CustomerProfile | null) ?? null);
    setOrders(
      ((ordersResult.data ?? []) as {
        id: number;
        created_at: string;
        status: string;
        total: number;
        order_items: { id: number; variant_id: string | null; product_name: string; variant_label: string; quantity: number }[];
      }[]).map((o) => ({
        id: o.id,
        orderNumber: formatOrderNumber(o.id),
        createdAt: o.created_at,
        status: o.status,
        total: Number(o.total),
        items: [...o.order_items]
          .sort((a, b) => a.id - b.id)
          .map((i) => ({ variantId: i.variant_id, productName: i.product_name, variantLabel: i.variant_label, quantity: i.quantity })),
      }))
    );
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => setSession(newSession));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    load(userId);
  }, [userId, load]);

  const refresh = useCallback(() => load(userId), [load, userId]);

  const saveProfile = async (next: CustomerProfile): Promise<string | null> => {
    if (!supabase || !userId) return 'Please place an order first.';
    const { error } = await supabase
      .from('customers')
      .upsert({ id: userId, ...next, updated_at: new Date().toISOString() });
    if (error) return 'Could not save. Please check the mobile number, address and PIN code.';
    setProfile(next);
    return null;
  };

  const continueWithGoogle = async (): Promise<string | null> => {
    if (!supabase) return 'Login is not available right now.';
    const redirectTo = `${window.location.origin}/account`;
    const current = (await supabase.auth.getSession()).data.session;
    if (current?.user.is_anonymous) {
      // Keep this phone's details and orders by attaching Google to the same account.
      const { error } = await supabase.auth.linkIdentity({ provider: 'google', options: { redirectTo } });
      if (!error) return null;
      // This Google account was already used on another phone: switch to it instead.
      if (!/already|exists|linked/i.test(error.message)) return 'Could not connect Google. Please try again.';
    }
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    return error ? 'Could not connect Google. Please try again.' : null;
  };

  const signOut = async () => {
    await supabase?.auth.signOut();
  };

  const user = session?.user;
  const value: CustomerState = {
    ready,
    session,
    isGuest: !!user?.is_anonymous,
    email: user && !user.is_anonymous ? user.email ?? null : null,
    profile,
    orders,
    refresh,
    saveProfile,
    continueWithGoogle,
    signOut,
  };

  return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>;
};
