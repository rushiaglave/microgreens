import { describe, expect, it } from 'vitest';
import { byCustomer, matchesSearch, Reward, rewardDetail } from '../lib/rewards';

const reward = (over: Partial<Reward>): Reward => ({
  reward_type: 'bill_discount', given_at: '2027-01-02T10:00:00Z', customer_name: null, customer_phone: null,
  value_type: 'amount', discount_value: 5000, value_paise: 5000, before_paise: 50000, after_paise: 45000,
  ref: 'S-1001', bill_id: 1, given_by: 'Rushikesh', status: 'paid', cancel_reason: null, ...over,
});

describe('rewards', () => {
  it('describes the discount', () => {
    expect(rewardDetail(reward({}))).toBe('₹50.00 off');
    expect(rewardDetail(reward({ value_type: 'percent', discount_value: 1000, value_paise: 400 }))).toBe('10 % off');
  });

  it('adds up rewards per customer, leaving out cancelled bills', () => {
    const list = [
      reward({ bill_id: 1, customer_phone: '9822000001', customer_name: 'Meena', value_paise: 5000, given_at: '2027-01-01T10:00:00Z' }),
      reward({ bill_id: 2, customer_phone: '9822000001', customer_name: 'Meena', value_paise: 2000, given_at: '2027-01-02T10:00:00Z' }),
      reward({ bill_id: 3, customer_phone: '9822000001', value_paise: 9900, status: 'cancelled' }),
      reward({ bill_id: 4, value_paise: 1000 }),
    ];
    const rows = byCustomer(list);
    expect(rows[0]).toMatchObject({ phone: '9822000001', name: 'Meena', count: 2, totalPaise: 7000, last: '2027-01-02T10:00:00Z' });
    expect(rows[1]).toMatchObject({ phone: null, count: 1, totalPaise: 1000 }); // no mobile: listed last
  });

  it('searches by mobile, name or bill number', () => {
    const r = reward({ customer_phone: '9822000001', customer_name: 'Meena Joshi', ref: 'S-1042' });
    expect(matchesSearch(r, '98220')).toBe(true);
    expect(matchesSearch(r, 'meena')).toBe(true);
    expect(matchesSearch(r, 's-1042')).toBe(true);
    expect(matchesSearch(r, 'ramesh')).toBe(false);
  });
});
