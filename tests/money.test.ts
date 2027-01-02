import { describe, expect, it } from 'vitest';
import {
  billTotals,
  discountPaise,
  formatGrams,
  formatRupees,
  packPricePaise,
  parseMilli,
  parseRupees,
  parseWeightToGrams,
  quantityAmountPaise,
  roundToRupee,
  targetGramsForAmount,
  weightAmountPaise,
} from '../lib/billing/money';

const rs = (rupees: number) => Math.round(rupees * 100);

describe('weighed lines (your test cases)', () => {
  it('750 g at Rs 40/kg = Rs 30.00', () => expect(weightAmountPaise(750, rs(40))).toBe(rs(30)));
  it('2.200 kg at Rs 30/kg = Rs 66.00', () => expect(weightAmountPaise(2200, rs(30))).toBe(rs(66)));
  it('320 g at Rs 40/kg = Rs 12.80', () => expect(weightAmountPaise(320, rs(40))).toBe(rs(12.8)));
  it('1.150 kg at Rs 180/kg = Rs 207.00', () => expect(weightAmountPaise(1150, rs(180))).toBe(rs(207)));
  it('rounds half a paisa up', () => {
    expect(weightAmountPaise(1, 500)).toBe(1); // 0.5 paise → 1
    expect(weightAmountPaise(1, 499)).toBe(0);
  });
  it('rejects decimals and negatives', () => {
    expect(() => weightAmountPaise(1.5, 100)).toThrow();
    expect(() => weightAmountPaise(-1, 100)).toThrow();
  });
});

describe('totals', () => {
  it('keeps the exact total: Rs 219.80 stays Rs 219.80', () => {
    expect(billTotals([21980], { type: 'none' })).toEqual({ subtotalPaise: 21980, discountPaise: 0, roundOffPaise: 0, totalPaise: 21980 });
  });
  it('with round off on, Rs 219.80 rounds to Rs 220 with a round off of Rs 0.20', () => {
    expect(roundToRupee(21980)).toBe(22000);
    expect(billTotals([21980], { type: 'none' }, true)).toEqual({ subtotalPaise: 21980, discountPaise: 0, roundOffPaise: 20, totalPaise: 22000 });
    expect(billTotals([22030], { type: 'none' }, true)).toMatchObject({ roundOffPaise: -30, totalPaise: 22000 });
    expect(roundToRupee(22050)).toBe(22100);
  });
  it('discount in rupees and percent', () => {
    expect(discountPaise(10000, { type: 'amount', paise: 1500 })).toBe(1500);
    expect(discountPaise(10000, { type: 'amount', paise: 99999 })).toBe(10000);
    expect(discountPaise(21980, { type: 'percent', basisPoints: 500 })).toBe(1099); // 5 % of 219.80 = 10.99
    expect(billTotals([3000, 6600, 1280], { type: 'percent', basisPoints: 1000 })).toEqual({
      subtotalPaise: 10880, discountPaise: 1088, roundOffPaise: 0, totalPaise: 9792,
    });
  });
  it('quantity lines', () => expect(quantityAmountPaise(3, rs(20))).toBe(rs(60)));
});

describe('online pack prices come from the rate', () => {
  it('500 g at Rs 70/kg = Rs 35', () => expect(packPricePaise(500, rs(70))).toBe(rs(35)));
  it('half a dozen at Rs 550/dozen = Rs 275', () => expect(packPricePaise(500, rs(550))).toBe(rs(275)));
  it('rounds to whole rupees', () => expect(packPricePaise(350, 111111)).toBe(rs(389)));
});

describe('by amount helper', () => {
  it('Rs 20 at Rs 40/kg → 500 g', () => expect(targetGramsForAmount(rs(20), rs(40))).toBe(500));
  it('Rs 50 at Rs 30/kg → 1667 g', () => expect(targetGramsForAmount(rs(50), rs(30))).toBe(1667));
});

describe('reading typed values without decimals errors', () => {
  it('rupees', () => {
    expect(parseRupees('40')).toBe(4000);
    expect(parseRupees('40.5')).toBe(4050);
    expect(parseRupees('₹ 1,180.05')).toBe(118005);
    expect(parseRupees('0.1')).toBe(10);
    expect(parseRupees('abc')).toBeNull();
    expect(parseRupees('1.234')).toBeNull();
  });
  it('weights', () => {
    expect(parseWeightToGrams('750', 'g')).toBe(750);
    expect(parseWeightToGrams('2.2', 'kg')).toBe(2200);
    expect(parseWeightToGrams('1.15', 'kg')).toBe(1150);
    expect(parseWeightToGrams('0.320', 'kg')).toBe(320);
    expect(parseWeightToGrams('1.2345', 'kg')).toBeNull();
    expect(parseWeightToGrams('-5', 'g')).toBeNull();
    expect(parseMilli('0.5')).toBe(500);
  });
  it('formatting', () => {
    expect(formatRupees(3000)).toBe('₹30.00');
    expect(formatRupees(-20)).toBe('−₹0.20');
    expect(formatRupees(12345678)).toBe('₹1,23,456.78');
    expect(formatGrams(750)).toBe('750 g');
    expect(formatGrams(2200)).toBe('2.200 kg');
  });
});
