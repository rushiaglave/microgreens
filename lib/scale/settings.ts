// Scale settings, saved on this computer (each shop computer may have a different scale).
import type { ParserOptions } from './parser';
import type { StabilityOptions } from './stability';

export interface ScaleSettings extends ParserOptions, StabilityOptions {
  baudRate: number;
  dataBits: 7 | 8;
  stopBits: 1 | 2;
  parity: 'none' | 'even' | 'odd';
}

// Starting values for the shop's iScale i-06-RS232: 2400 baud, 8 data bits, 1 stop bit, no parity.
// Not confirmed against the scale; change them on the Scale page if readings look wrong.
export const DEFAULT_SCALE_SETTINGS: ScaleSettings = {
  baudRate: 2400,
  dataBits: 8,
  stopBits: 1,
  parity: 'none',
  frameEnd: 'auto',
  defaultUnit: 'kg',
  reverse: false,
  mode: 'auto',
  settleMs: 700,
  toleranceG: 5,
  staleMs: 2000,
};

export const BAUD_RATES = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];

const KEY = 'pg.scale.settings';

export function loadScaleSettings(): ScaleSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ScaleSettings> | null;
    return { ...DEFAULT_SCALE_SETTINGS, ...(saved ?? {}) };
  } catch {
    return { ...DEFAULT_SCALE_SETTINGS };
  }
}

export function saveScaleSettings(settings: ScaleSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // not saved; the settings still apply until the page is closed
  }
}

/** Checks settings typed on the Scale page. Returns an error message or null. */
export function checkScaleSettings(s: ScaleSettings): string | null {
  if (!Number.isInteger(s.baudRate) || s.baudRate < 110 || s.baudRate > 921600) return 'Speed (baud rate) is not valid.';
  if (s.frameEnd !== 'auto' && [...s.frameEnd].length !== 1) return 'Reading separator must be one character, or Auto.';
  if (!Number.isInteger(s.settleMs) || s.settleMs < 0 || s.settleMs > 10000) return 'Steady time must be 0 to 10000 ms.';
  if (!Number.isInteger(s.toleranceG) || s.toleranceG < 0 || s.toleranceG > 1000) return 'Tolerance must be 0 to 1000 g.';
  if (!Number.isInteger(s.staleMs) || s.staleMs < 200 || s.staleMs > 600000) return 'Old-reading time must be 200 to 600000 ms.';
  return null;
}
