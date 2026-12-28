// A pretend scale for testing without one. It sends text in the formats real scales use,
// cut into random pieces like a real cable does, through the same reader as a real scale.

export type SimFormat = 'st-gs-kg' | 'plain-kg' | 'grams' | 'bare-number' | 'reversed';

export const SIM_FORMATS: { value: SimFormat; label: string; example: string; hint?: string }[] = [
  { value: 'st-gs-kg', label: 'With steady flag (kg)', example: 'ST,GS,+001.234kg⟨CR⟩⟨LF⟩' },
  { value: 'plain-kg', label: 'Plain kg', example: '   1.234 kg⟨CR⟩⟨LF⟩' },
  { value: 'grams', label: 'Grams', example: '+  1234 g⟨CR⟩⟨LF⟩' },
  { value: 'bare-number', label: 'Number only', example: '+0001.234⟨CR⟩', hint: 'Set "Unit when none is sent" to kg.' },
  { value: 'reversed', label: 'Reversed digits', example: '=432.1000', hint: 'Set "Reading separator" to = and tick "Digits are reversed".' },
];

const kgText = (grams: number) => `${Math.floor(grams / 1000)}.${String(grams % 1000).padStart(3, '0')}`;

/** One reading as the chosen kind of scale would send it. */
export function simFrame(format: SimFormat, grams: number | 'overload', stable: boolean): string {
  if (grams === 'overload') return format === 'reversed' ? '=OL' : format === 'st-gs-kg' ? 'OL,GS,+ OL   kg\r\n' : '  OL  \r\n';
  const sign = grams < 0 ? '-' : '+';
  const abs = Math.abs(grams);
  switch (format) {
    case 'st-gs-kg':
      return `${stable ? 'ST' : 'US'},GS,${sign}${kgText(abs).padStart(8, '0')}kg\r\n`;
    case 'plain-kg':
      return `${grams < 0 ? '-' : ' '}${kgText(abs).padStart(8, ' ')} kg\r\n`;
    case 'grams':
      return `${sign}${String(abs).padStart(6, ' ')} g\r\n`;
    case 'bare-number':
      return `${sign}${kgText(abs).padStart(8, '0')}\r`;
    case 'reversed':
      return `=${[...kgText(abs).padStart(8, '0')].reverse().join('')}${grams < 0 ? '-' : ''}`;
  }
}

export interface SimulatorControls {
  format: SimFormat;
  /** Weight on the pretend scale. */
  targetGrams: number;
  overload: boolean;
  /** Small changes while settling, like a real scale. */
  wobble: boolean;
}

export class ScaleSimulator {
  controls: SimulatorControls = { format: 'st-gs-kg', targetGrams: 0, overload: false, wobble: true };
  private shown = 0;
  private settledSince = 0;
  private queue = '';
  private frameTimer: ReturnType<typeof setInterval> | null = null;
  private sendTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly emit: (bytes: Uint8Array) => void) {}

  get running() {
    return this.frameTimer !== null;
  }

  start() {
    if (this.running) return;
    // About 10 readings a second, like most scales in continuous mode.
    this.frameTimer = setInterval(() => this.makeFrame(), 100);
    // Bytes leave in random-sized pieces, so readings arrive split and joined.
    this.sendTimer = setInterval(() => this.sendPiece(), 30);
  }

  stop() {
    if (this.frameTimer) clearInterval(this.frameTimer);
    if (this.sendTimer) clearInterval(this.sendTimer);
    this.frameTimer = this.sendTimer = null;
    this.queue = '';
  }

  set(change: Partial<SimulatorControls>) {
    this.controls = { ...this.controls, ...change };
  }

  private makeFrame() {
    const { targetGrams, overload, wobble, format } = this.controls;
    if (overload) {
      this.queue += simFrame(format, 'overload', false);
      return;
    }
    const gap = targetGrams - this.shown;
    if (gap !== 0) {
      // Move most of the way each time, with a little overshoot, then settle.
      const step = Math.abs(gap) <= 3 ? gap : Math.round(gap * 0.6);
      const jitter = wobble && Math.abs(gap) > 20 ? Math.round((Math.random() - 0.5) * 10) : 0;
      this.shown += step + jitter;
      this.settledSince = Date.now();
    }
    const stable = this.shown === targetGrams && Date.now() - this.settledSince >= 300;
    this.queue += simFrame(format, this.shown, stable);
  }

  private sendPiece() {
    if (!this.queue) return;
    const size = 3 + Math.floor(Math.random() * 20);
    const piece = this.queue.slice(0, size);
    this.queue = this.queue.slice(size);
    this.emit(Uint8Array.from([...piece].map((c) => c.charCodeAt(0))));
  }
}
