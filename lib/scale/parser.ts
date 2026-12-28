// Turns the text a weighing scale sends into whole grams.
// Scales differ, so nothing here assumes one format: the options come from the Scale page,
// and the Scale test page shows the raw data next to what was understood.
// No floating-point arithmetic: digits are converted to grams as text.

export interface ParserOptions {
  /** 'auto' = a reading ends at CR, LF or ETX (STX starts one). Otherwise the one character that separates readings, e.g. "=". */
  frameEnd: string;
  /** Unit to assume when the scale sends a bare number. */
  defaultUnit: 'kg' | 'g';
  /** Some scales send the digits backwards ("=432.1000" means 1.234). */
  reverse: boolean;
}

export const MAX_FRAME_LENGTH = 120;
const MAX_GRAMS = 10_000_000;

export type ParseResult =
  | { kind: 'weight'; grams: number; stable: boolean | null }
  | { kind: 'overload' }
  | { kind: 'invalid'; reason: string };

/** Bytes as text, one character per byte, so nothing is lost or changed. */
export const bytesToText = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return s;
};

export const bytesToHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');

const CONTROL_NAMES: Record<number, string> = { 0: 'NUL', 2: 'STX', 3: 'ETX', 9: 'TAB', 10: 'LF', 13: 'CR', 27: 'ESC' };

/** Shows control characters, e.g. "1.234kg⟨CR⟩⟨LF⟩". */
export const visibleText = (text: string) =>
  [...text].map((c) => {
    const code = c.charCodeAt(0);
    if (code < 32 || code === 127) return `⟨${CONTROL_NAMES[code] ?? code.toString(16).padStart(2, '0').toUpperCase()}⟩`;
    return c;
  }).join('');

/**
 * Collects pieces of data into complete readings. The cable delivers data in pieces of any size,
 * so one reading can arrive split in two, or two readings can arrive together.
 */
export class FrameSplitter {
  private buffer = '';
  private skipping = false; // after junk, wait for the next separator before collecting again

  constructor(private readonly frameEnd: string) {}

  push(chunk: Uint8Array | string): string[] {
    const text = typeof chunk === 'string' ? chunk : bytesToText(chunk);
    const auto = this.frameEnd === 'auto' || this.frameEnd === '';
    const frames: string[] = [];
    for (const ch of text) {
      const isEnd = auto ? ch === '\r' || ch === '\n' || ch === '\x03' : ch === this.frameEnd;
      if (isEnd) {
        if (this.buffer.trim() && !this.skipping) frames.push(this.buffer);
        this.buffer = '';
        this.skipping = false;
      } else if (auto && ch === '\x02') {
        this.buffer = ''; // STX: a new reading starts here
        this.skipping = false;
      } else if (!this.skipping) {
        this.buffer += ch;
        // Data with no separator (wrong settings or noise): drop it instead of growing forever.
        if (this.buffer.length > MAX_FRAME_LENGTH) {
          this.buffer = '';
          this.skipping = true;
        }
      }
    }
    return frames;
  }

  reset() {
    this.buffer = '';
    this.skipping = false;
  }
}

/** "1.2345" kg → 1235 g; "750" g → 750 g. Half a gram or more rounds up. */
function digitsToGrams(digits: string, unit: 'kg' | 'g'): number {
  const [whole, frac = ''] = digits.replace(',', '.').split('.');
  const wholeNumber = Number(whole || '0');
  if (unit === 'g') return wholeNumber + (frac !== '' && Number(frac[0]) >= 5 ? 1 : 0);
  const grams = wholeNumber * 1000 + Number((frac + '000').slice(0, 3));
  return grams + (frac.length > 3 && Number(frac[3]) >= 5 ? 1 : 0);
}

const NUMBER = /([+-]?)\s*(\d+(?:[.,]\d+)?|[.,]\d+)\s*(KG|LBS|LB|OZ|G)?(?![A-Z])/g;

export function parseFrame(frame: string, options: ParserOptions): ParseResult {
  // eslint-disable-next-line no-control-regex -- scales send control bytes (CR, STX…) that must be removed
  const text = frame.replace(/[\x00-\x1f\x7f]/g, ' ').trim().toUpperCase();
  if (!text) return { kind: 'invalid', reason: 'empty' };

  if (/\bOL\b|\bO-L\b|OVER|\bOVLD\b|\bHHHH/.test(text)) return { kind: 'overload' };

  const stable =
    /\bST\b|\bSTABLE\b|\bSTA\b/.test(text) ? true
    : /\bUS\b|\bUN\b|\bUNSTABLE\b|\bMOTION\b|\bMO\b/.test(text) ? false
    : null;

  const matches = [...text.matchAll(NUMBER)];
  if (matches.length === 0) return { kind: 'invalid', reason: 'no number' };
  // A number with a unit after it is the weight; otherwise take the first number.
  const m = matches.find((x) => x[3]) ?? matches[0];
  const [, sign, rawDigits, rawUnit] = m;

  if (rawUnit === 'LB' || rawUnit === 'LBS' || rawUnit === 'OZ') return { kind: 'invalid', reason: 'scale is set to pounds/ounces' };
  const digits = options.reverse ? [...rawDigits].reverse().join('') : rawDigits;
  const unit: 'kg' | 'g' = rawUnit === 'KG' ? 'kg' : rawUnit === 'G' ? 'g' : options.defaultUnit;
  const grams = digitsToGrams(digits, unit);
  if (grams > MAX_GRAMS) return { kind: 'invalid', reason: 'number too large' };
  // A minus sign may also sit at the end with reversed digits.
  const negative = sign === '-' || (options.reverse && /-\s*$/.test(text));
  return { kind: 'weight', grams: negative && grams !== 0 ? -grams : grams, stable };
}
