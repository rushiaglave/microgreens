// Decides when a scale reading can be put on a bill.
// A weight is usable only when it is steady, above zero, not negative, not overloaded and fresh.
import type { ParseResult } from './parser';

export interface StabilityOptions {
  /** 'auto': trust the scale's ST/US flag, otherwise steady = unchanged for settleMs.
   *  'every': every reading is final (scales that send only when Print is pressed). */
  mode: 'auto' | 'every';
  settleMs: number;
  /** Changes this small are ignored, and weights this small count as zero. */
  toleranceG: number;
  /** In 'auto' mode, a reading older than this is ignored (the scale stopped sending). */
  staleMs: number;
}

export type WeightStatus = 'none' | 'stable' | 'moving' | 'zero' | 'negative' | 'overload' | 'stale' | 'used';

export interface WeightState {
  status: WeightStatus;
  grams: number | null;
  /** status 'stable' and above zero: safe to put on a bill. */
  usable: boolean;
  /** Same weight as the last item, and the scale never went back to zero in between. */
  sameAsLast: boolean;
}

interface LastReading {
  grams: number | null; // null = overload
  stable: boolean | null;
  at: number;
}

export class WeightTracker {
  private last: LastReading | null = null;
  private runGrams: number | null = null;
  private runStart = 0;
  private runCount = 0;
  private usedGrams: number | null = null;
  private usedAt = -Infinity;
  private zeroSinceUse = true;

  constructor(private options: StabilityOptions) {}

  setOptions(options: StabilityOptions) {
    this.options = options;
  }

  feed(result: ParseResult, now: number) {
    if (result.kind === 'invalid') return; // noise is ignored, the last good reading stays
    if (result.kind === 'overload') {
      this.last = { grams: null, stable: null, at: now };
      this.runGrams = null;
      return;
    }
    const tol = this.options.toleranceG;
    if (this.runGrams === null || Math.abs(result.grams - this.runGrams) > tol) {
      this.runGrams = result.grams;
      this.runStart = now;
      this.runCount = 0;
    }
    this.runCount++;
    if (Math.abs(result.grams) <= tol) this.zeroSinceUse = true;
    this.last = { grams: result.grams, stable: result.stable, at: now };
  }

  state(now: number): WeightState {
    const none = (status: WeightStatus, grams: number | null = null): WeightState => ({ status, grams, usable: false, sameAsLast: false });
    const last = this.last;
    if (!last) return none('none');
    const { mode, settleMs, toleranceG, staleMs } = this.options;
    if (mode === 'auto' && now - last.at > staleMs) return none('stale', last.grams);
    if (last.grams === null) return none('overload');
    if (last.grams < -toleranceG) return none('negative', last.grams);
    if (Math.abs(last.grams) <= toleranceG) return none('zero', 0);
    // A Print-key reading can be used once; then wait for the next one.
    if (mode === 'every' && last.at <= this.usedAt) return none('used', last.grams);

    const stable =
      mode === 'every' ? true
      : last.stable !== null ? last.stable
      : this.runCount >= 2 && now - this.runStart >= settleMs;
    if (!stable) return none('moving', last.grams);

    const sameAsLast = this.usedGrams !== null && !this.zeroSinceUse && Math.abs(last.grams - this.usedGrams) <= toleranceG;
    return { status: 'stable', grams: last.grams, usable: true, sameAsLast };
  }

  /** Call when a scale weight is put on the bill. */
  markUsed(grams: number, now: number) {
    this.usedGrams = grams;
    this.usedAt = now;
    this.zeroSinceUse = false;
  }

  reset() {
    this.last = null;
    this.runGrams = null;
    this.runCount = 0;
  }
}

export const STATUS_TEXT: Record<WeightStatus, string> = {
  none: 'No reading yet',
  stable: 'Steady',
  moving: 'Moving…',
  zero: 'Empty (zero)',
  negative: 'Below zero: press Zero/Tare on the scale',
  overload: 'Overload: too heavy',
  stale: 'No new reading: check the cable',
  used: 'Press Print on the scale for the next weight',
};
