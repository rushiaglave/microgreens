import { describe, expect, it } from 'vitest';
import { bytesToHex, FrameSplitter, MAX_FRAME_LENGTH, parseFrame, ParserOptions, visibleText } from '../lib/scale/parser';
import { WeightTracker } from '../lib/scale/stability';
import { simFrame, SIM_FORMATS } from '../lib/scale/simulator';
import { checkScaleSettings, DEFAULT_SCALE_SETTINGS } from '../lib/scale/settings';

const KG: ParserOptions = { frameEnd: 'auto', defaultUnit: 'kg', reverse: false };
const bytes = (s: string) => Uint8Array.from([...s].map((c) => c.charCodeAt(0)));
const grams = (frame: string, o: ParserOptions = KG) => {
  const r = parseFrame(frame, o);
  return r.kind === 'weight' ? r.grams : r.kind;
};

describe('splitting data into readings', () => {
  it('joins a reading that arrives in pieces', () => {
    const s = new FrameSplitter('auto');
    expect(s.push(bytes('ST,GS,+00'))).toEqual([]);
    expect(s.push(bytes('1.23'))).toEqual([]);
    expect(s.push(bytes('4kg\r'))).toEqual(['ST,GS,+001.234kg']);
    expect(s.push(bytes('\n'))).toEqual([]);
  });

  it('separates readings that arrive together', () => {
    const s = new FrameSplitter('auto');
    expect(s.push('1.000 kg\r\n2.000 kg\r\n3.0')).toEqual(['1.000 kg', '2.000 kg']);
    expect(s.push('00 kg\r\n')).toEqual(['3.000 kg']);
  });

  it('handles STX/ETX framing and a custom separator', () => {
    expect(new FrameSplitter('auto').push('\x02  0.500kg\x03\x02  0.600kg\x03')).toEqual(['  0.500kg', '  0.600kg']);
    expect(new FrameSplitter('=').push('=432.1000=432.1000=')).toEqual(['432.1000', '432.1000']);
  });

  it('drops endless data with no separator', () => {
    const s = new FrameSplitter('auto');
    expect(s.push('9'.repeat(MAX_FRAME_LENGTH + 5))).toEqual([]);
    // Text stuck to the junk belongs to the same broken reading and is dropped too.
    expect(s.push('1.000kg\r\n')).toEqual([]);
    expect(s.push('2.000kg\r\n')).toEqual(['2.000kg']);
  });

  it('shows raw text and hex for the test page', () => {
    expect(visibleText('1.2kg\r\n')).toBe('1.2kg⟨CR⟩⟨LF⟩');
    expect(bytesToHex(bytes('A\r'))).toBe('41 0D');
  });
});

describe('reading a weight', () => {
  it('reads kg in whole grams without rounding errors', () => {
    expect(grams('ST,GS,+001.234kg')).toBe(1234);
    expect(grams('   0.750 kg')).toBe(750);
    expect(grams('2.2kg')).toBe(2200);
    expect(grams('1.150 KG')).toBe(1150);
    expect(grams('0.0005kg')).toBe(1); // half a gram rounds up
    expect(grams('wn0001.234kg')).toBe(1234);
  });

  it('reads grams', () => {
    expect(grams('+   320 g')).toBe(320);
    expect(grams('1234G')).toBe(1234);
    expect(grams('12.5 g')).toBe(13);
  });

  it('uses the default unit for bare numbers', () => {
    expect(grams('+0001.234')).toBe(1234);
    expect(grams('750', { ...KG, defaultUnit: 'g' })).toBe(750);
  });

  it('reads negative weights', () => {
    expect(grams('US,GS,-000.120kg')).toBe(-120);
    expect(grams('-  0.050 kg')).toBe(-50);
  });

  it('reads the steady flag when the scale sends one', () => {
    expect(parseFrame('ST,GS,+001.234kg', KG)).toEqual({ kind: 'weight', grams: 1234, stable: true });
    expect(parseFrame('US,GS,+001.234kg', KG)).toEqual({ kind: 'weight', grams: 1234, stable: false });
    expect(parseFrame('1.234kg', KG)).toEqual({ kind: 'weight', grams: 1234, stable: null });
  });

  it('recognises overload', () => {
    expect(grams('OL,GS,+ OL   kg')).toBe('overload');
    expect(grams('  OL  ')).toBe('overload');
  });

  it('reads reversed digits', () => {
    const rev = { frameEnd: '=', defaultUnit: 'kg' as const, reverse: true };
    expect(grams('432.1000', rev)).toBe(1234);
    expect(grams('021.0000-', rev)).toBe(-120);
  });

  it('refuses invalid data', () => {
    expect(grams('')).toBe('invalid');
    expect(grams('ERR')).toBe('invalid');
    expect(grams('ST,GS,')).toBe('invalid');
    expect(grams('2.5 lb')).toBe('invalid');
    expect(grams('99999999 kg')).toBe('invalid');
  });
});

describe('steady weight', () => {
  const opts = { mode: 'auto' as const, settleMs: 700, toleranceG: 5, staleMs: 2000 };
  const w = (g: number, stable: boolean | null = null) => ({ kind: 'weight' as const, grams: g, stable });

  it('becomes usable only after staying the same', () => {
    const t = new WeightTracker(opts);
    t.feed(w(750), 0);
    expect(t.state(100).status).toBe('moving');
    t.feed(w(752), 400); // within tolerance
    expect(t.state(500).usable).toBe(false);
    t.feed(w(751), 800);
    expect(t.state(800)).toEqual({ status: 'stable', grams: 751, usable: true, sameAsLast: false });
    t.feed(w(900), 900);
    expect(t.state(900).status).toBe('moving');
  });

  it('trusts the scale steady flag', () => {
    const t = new WeightTracker(opts);
    t.feed(w(500, true), 0);
    expect(t.state(0).usable).toBe(true);
    t.feed(w(500, false), 100);
    expect(t.state(100).status).toBe('moving');
  });

  it('never uses zero, negative, overload or old readings', () => {
    const t = new WeightTracker(opts);
    t.feed(w(3, true), 0);
    expect(t.state(0).status).toBe('zero');
    t.feed(w(-120, true), 100);
    expect(t.state(100).status).toBe('negative');
    t.feed({ kind: 'overload' }, 200);
    expect(t.state(200).status).toBe('overload');
    t.feed(w(500, true), 300);
    expect(t.state(300).usable).toBe(true);
    expect(t.state(2400)).toMatchObject({ status: 'stale', usable: false });
  });

  it('ignores invalid data and keeps the last good reading', () => {
    const t = new WeightTracker(opts);
    t.feed(w(500, true), 0);
    t.feed({ kind: 'invalid', reason: 'noise' }, 50);
    expect(t.state(100).grams).toBe(500);
  });

  it('warns when the scale did not change or go back to zero since the last item', () => {
    const t = new WeightTracker(opts);
    t.feed(w(500, true), 0);
    t.markUsed(500, 10);
    t.feed(w(500, true), 100);
    expect(t.state(100).sameAsLast).toBe(true);
    t.feed(w(800, true), 200);
    expect(t.state(200).sameAsLast).toBe(false); // weight changed
    t.markUsed(800, 210);
    t.feed(w(0, true), 300);
    t.feed(w(800, true), 400);
    expect(t.state(400).sameAsLast).toBe(false); // went back to zero in between
  });

  it('uses each reading once for scales that send on Print', () => {
    const t = new WeightTracker({ ...opts, mode: 'every' });
    t.feed(w(640), 0);
    expect(t.state(60000).usable).toBe(true); // not "old" in this mode
    t.markUsed(640, 61000);
    expect(t.state(61000).status).toBe('used');
    t.feed(w(300), 62000);
    expect(t.state(62000).usable).toBe(true);
  });
});

describe('simulator', () => {
  it('sends every format in a way the reader understands', () => {
    for (const { value } of SIM_FORMATS) {
      const options: ParserOptions = value === 'reversed' ? { frameEnd: '=', defaultUnit: 'kg', reverse: true } : KG;
      const s = new FrameSplitter(options.frameEnd);
      for (const g of [1234, 750, -120, 0, 29999]) {
        const text = simFrame(value, g, true) + (value === 'reversed' ? '=' : '');
        // send it one character at a time, the hardest case for the splitter
        const frames = [...text].flatMap((c) => s.push(c));
        expect(frames.length, `${value} ${g}`).toBe(1);
        expect(grams(frames[0], options), `${value} ${g}`).toBe(g);
      }
      const over = new FrameSplitter(options.frameEnd).push(simFrame(value, 'overload', false) + (value === 'reversed' ? '=' : ''));
      expect(grams(over[0], options), `${value} overload`).toBe('overload');
    }
  });

  it('marks unsteady readings in the flagged format', () => {
    expect(simFrame('st-gs-kg', 750, false)).toBe('US,GS,+0000.750kg\r\n');
  });
});

describe('settings', () => {
  it('accepts the defaults and refuses bad values', () => {
    expect(DEFAULT_SCALE_SETTINGS).toMatchObject({ baudRate: 2400, dataBits: 8, stopBits: 1, parity: 'none' });
    expect(checkScaleSettings(DEFAULT_SCALE_SETTINGS)).toBeNull();
    expect(checkScaleSettings({ ...DEFAULT_SCALE_SETTINGS, frameEnd: '==' })).toMatch(/separator/);
    expect(checkScaleSettings({ ...DEFAULT_SCALE_SETTINGS, baudRate: 0 })).toMatch(/baud/);
  });
});
