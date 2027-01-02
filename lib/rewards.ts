// Admin > Rewards: discounts and other rewards given to customers (supabase/08_rewards.sql).
import { supabase } from './supabase';
import { formatPercent, formatRupees } from './billing/money';

export type RewardType = 'bill_discount';

export interface Reward {
  reward_type: RewardType;
  given_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  value_type: 'amount' | 'percent';
  discount_value: number;
  value_paise: number;
  before_paise: number;
  after_paise: number;
  ref: string;
  bill_id: number;
  given_by: string | null;
  status: 'paid' | 'cancelled';
  cancel_reason: string | null;
}

export const REWARD_TYPES: Record<RewardType, string> = {
  bill_discount: 'Bill discount',
};
export const rewardTypeLabel = (t: string) => REWARD_TYPES[t as RewardType] ?? t;

/** "10 % off" or "₹50 off". */
export function rewardDetail(r: Reward): string {
  if (r.reward_type === 'bill_discount') {
    return r.value_type === 'percent' ? `${formatPercent(r.discount_value)} % off` : `${formatRupees(r.value_paise)} off`;
  }
  return '';
}

export class RewardsSetupError extends Error {}

export async function fetchRewards(from: string, to: string): Promise<Reward[]> {
  let result;
  try {
    result = await supabase!.rpc('rewards_list', { p_from: from, p_to: to });
  } catch {
    throw new Error('No internet connection. Try again.');
  }
  const { data, error } = result;
  if (error) {
    if (error.message.includes('NOT_ADMIN')) throw new Error('Only admins can see rewards. Please sign in again.');
    if (error.message.includes('BAD_RANGE')) throw new Error('The dates are not valid.');
    if (error.code === 'PGRST202' || /rewards_list|does not exist|schema cache/.test(error.message)) {
      throw new RewardsSetupError('The rewards list is missing. Run supabase/08_rewards.sql in Supabase (see docs/ADMIN_SETUP.md).');
    }
    throw new Error('Could not reach the server. Check the internet and try again.');
  }
  return (data ?? []) as Reward[];
}

export interface CustomerRewards {
  key: string;
  name: string | null;
  phone: string | null;
  count: number;
  totalPaise: number;
  billsPaise: number;
  last: string;
}

/** Rewards added up per customer (by mobile). Cancelled bills are left out. Rewards without a mobile are one group. */
export function byCustomer(rewards: Reward[]): CustomerRewards[] {
  const map = new Map<string, CustomerRewards>();
  for (const r of rewards) {
    if (r.status === 'cancelled') continue;
    const key = r.customer_phone ?? '';
    const row = map.get(key) ?? { key, name: null, phone: r.customer_phone, count: 0, totalPaise: 0, billsPaise: 0, last: r.given_at };
    row.count += 1;
    row.totalPaise += r.value_paise;
    row.billsPaise += r.before_paise;
    if (r.given_at >= row.last) row.last = r.given_at;
    row.name = row.name ?? r.customer_name;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => (a.phone === null ? 1 : b.phone === null ? -1 : b.totalPaise - a.totalPaise));
}

/** Matches a reward against typed search text: mobile, name or bill number. */
export function matchesSearch(r: Reward, text: string): boolean {
  const q = text.trim().toLowerCase();
  if (!q) return true;
  return [r.customer_phone, r.customer_name, r.ref, r.given_by].some((v) => v?.toLowerCase().includes(q));
}

/** "30 Dec 2026, 4:35 pm" in India time. */
export const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
