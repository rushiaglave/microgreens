// One scale connection for the whole admin area, so it stays connected when moving
// between Billing and the Scale page. Uses the browser's Web Serial API (Chrome and Edge).
import { bytesToHex, bytesToText, FrameSplitter, parseFrame, ParseResult, visibleText } from './parser';
import { WeightState, WeightTracker } from './stability';
import { loadScaleSettings, saveScaleSettings, ScaleSettings } from './settings';
import { ScaleSimulator, SimulatorControls } from './simulator';

export type ScaleSource = 'none' | 'serial' | 'simulator';
export type ConnectionStatus = 'unsupported' | 'disconnected' | 'connecting' | 'connected' | 'unplugged' | 'error';

export interface ChunkLog { id: number; at: number; text: string; hex: string }
export interface FrameLog { id: number; at: number; text: string; result: ParseResult }

export interface ScaleSnapshot {
  supported: boolean;
  source: ScaleSource;
  connection: ConnectionStatus;
  message: string | null;
  portLabel: string | null;
  weight: WeightState;
  chunks: ChunkLog[];
  frames: FrameLog[];
  settings: ScaleSettings;
  simulator: SimulatorControls;
}

const LOG_SIZE = 40;
const AUTO_KEY = 'pg.scale.autoConnect';
const PORT_KEY = 'pg.scale.port';

const serialApi = (): Serial | null =>
  typeof navigator !== 'undefined' && 'serial' in navigator ? (navigator as Navigator & { serial: Serial }).serial : null;

class ScaleService {
  private settings: ScaleSettings = loadScaleSettings();
  private splitter = new FrameSplitter(this.settings.frameEnd);
  private tracker = new WeightTracker(this.settings);
  private simulator = new ScaleSimulator((bytes) => this.handleBytes(bytes));
  private port: SerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private closing = false;
  private source: ScaleSource = 'none';
  private connection: ConnectionStatus = serialApi() ? 'disconnected' : 'unsupported';
  private message: string | null = null;
  private portLabel: string | null = null;
  private chunks: ChunkLog[] = [];
  private frames: FrameLog[] = [];
  private nextId = 1;
  private listeners = new Set<() => void>();
  private snapshot: ScaleSnapshot;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private serialEventsAdded = false;
  private pendingEmit: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.snapshot = this.buildSnapshot();
  }

  // ── For React (useSyncExternalStore) ──
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    if (!this.ticker) this.ticker = setInterval(() => this.refreshWeight(), 200); // notices old readings
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.ticker) {
        clearInterval(this.ticker);
        this.ticker = null;
      }
    };
  };
  getSnapshot = () => this.snapshot;

  private buildSnapshot(): ScaleSnapshot {
    return {
      supported: serialApi() !== null,
      source: this.source,
      connection: this.connection,
      message: this.message,
      portLabel: this.portLabel,
      weight: this.tracker.state(Date.now()),
      chunks: this.chunks,
      frames: this.frames,
      settings: this.settings,
      simulator: this.simulator.controls,
    };
  }

  private emit() {
    if (this.pendingEmit) {
      clearTimeout(this.pendingEmit);
      this.pendingEmit = null;
    }
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  /** Data arrives many times a second; the screen is updated at most 10 times a second. */
  private scheduleEmit() {
    if (!this.pendingEmit) this.pendingEmit = setTimeout(() => this.emit(), 100);
  }

  private refreshWeight() {
    const next = this.tracker.state(Date.now());
    const prev = this.snapshot.weight;
    if (next.status !== prev.status || next.grams !== prev.grams || next.sameAsLast !== prev.sameAsLast) this.emit();
  }

  private setStatus(connection: ConnectionStatus, message: string | null = null) {
    this.connection = connection;
    this.message = message;
    this.emit();
  }

  // ── Data in ──
  private handleBytes(bytes: Uint8Array) {
    const now = Date.now();
    this.chunks = [{ id: this.nextId++, at: now, text: visibleText(bytesToText(bytes)), hex: bytesToHex(bytes) }, ...this.chunks].slice(0, LOG_SIZE);
    for (const frame of this.splitter.push(bytes)) {
      const result = parseFrame(frame, this.settings);
      this.tracker.feed(result, now);
      this.frames = [{ id: this.nextId++, at: now, text: visibleText(frame), result }, ...this.frames].slice(0, LOG_SIZE);
    }
    this.scheduleEmit();
  }

  /** Call when the scale weight is put on a bill: helps warn if the next item shows the same weight. */
  markUsed(grams: number) {
    this.tracker.markUsed(grams, Date.now());
    this.emit();
  }

  clearLog() {
    this.chunks = [];
    this.frames = [];
    this.emit();
  }

  // ── Settings ──
  async applySettings(settings: ScaleSettings) {
    const serialChanged = ['baudRate', 'dataBits', 'stopBits', 'parity'].some(
      (k) => settings[k as keyof ScaleSettings] !== this.settings[k as keyof ScaleSettings]
    );
    this.settings = settings;
    saveScaleSettings(settings);
    this.splitter = new FrameSplitter(settings.frameEnd);
    this.tracker.setOptions(settings);
    this.tracker.reset();
    this.emit();
    // Speed and the like only change when the port is opened again.
    if (serialChanged && this.source === 'serial' && this.port) {
      const port = this.port;
      await this.closeSerial();
      await this.openSerial(port);
    }
  }

  // ── Serial cable ──
  private addSerialEvents(serial: Serial) {
    if (this.serialEventsAdded) return;
    this.serialEventsAdded = true;
    serial.addEventListener('disconnect', (e) => {
      if (this.source === 'serial' && (e.target === this.port || !this.port)) {
        this.port = null;
        this.reader = null;
        this.tracker.reset();
        this.setStatus('unplugged', 'Scale cable removed. Plug it back in: it reconnects by itself. You can type weights meanwhile.');
      }
    });
    serial.addEventListener('connect', (e) => {
      if (this.source === 'serial' && this.connection === 'unplugged') {
        const port = e.target as SerialPort;
        if (this.matchesRemembered(port)) this.openSerial(port);
      }
    });
  }

  private matchesRemembered(port: SerialPort) {
    try {
      const saved = JSON.parse(localStorage.getItem(PORT_KEY) ?? 'null') as SerialPortInfo | null;
      if (!saved) return true;
      const info = port.getInfo();
      return info.usbVendorId === saved.usbVendorId && info.usbProductId === saved.usbProductId;
    } catch {
      return true;
    }
  }

  private labelFor(port: SerialPort) {
    const info = port.getInfo();
    if (info.usbVendorId === undefined) return 'Serial port';
    const chip: Record<number, string> = { 0x1a86: 'CH340', 0x067b: 'Prolific PL2303', 0x0403: 'FTDI', 0x10c4: 'Silicon Labs CP210x' };
    return `${chip[info.usbVendorId] ?? 'USB serial'} cable`;
  }

  /** Asks the person to pick the scale's port (must be started by a click). */
  async connectSerial() {
    const serial = serialApi();
    if (!serial) return this.setStatus('unsupported');
    this.addSerialEvents(serial);
    let port: SerialPort;
    try {
      port = await serial.requestPort();
    } catch {
      return; // the person closed the list without choosing
    }
    try {
      localStorage.setItem(PORT_KEY, JSON.stringify(port.getInfo()));
      localStorage.setItem(AUTO_KEY, 'true');
    } catch {
      // not remembered; connecting still works
    }
    await this.stopSource();
    await this.openSerial(port);
  }

  /** Reconnects to a scale this browser was allowed to use before, without asking. */
  async autoConnect() {
    const serial = serialApi();
    if (!serial || this.source !== 'none' || localStorage.getItem(AUTO_KEY) !== 'true') return;
    this.addSerialEvents(serial);
    const ports = await serial.getPorts();
    const port = ports.find((p) => this.matchesRemembered(p)) ?? null;
    if (port) await this.openSerial(port);
  }

  private async openSerial(port: SerialPort) {
    this.source = 'serial';
    this.portLabel = this.labelFor(port);
    this.setStatus('connecting');
    const { baudRate, dataBits, stopBits, parity } = this.settings;
    try {
      await port.open({ baudRate, dataBits, stopBits, parity, flowControl: 'none', bufferSize: 1024 });
    } catch (e) {
      const name = (e as Error).name;
      this.setStatus('error', name === 'InvalidStateError'
        ? 'This port is already open in another tab. Close the other tab and try again.'
        : 'Could not open the scale port. Another program may be using it. Close it, unplug and replug the cable, and try again.');
      return;
    }
    this.port = port;
    this.closing = false;
    this.splitter.reset();
    this.tracker.reset();
    this.setStatus('connected');
    this.readLoop(port);
  }

  private async readLoop(port: SerialPort) {
    while (port.readable && this.port === port && !this.closing) {
      const reader = port.readable.getReader();
      this.reader = reader;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value?.length) this.handleBytes(value);
        }
      } catch (e) {
        // Framing or parity errors (often wrong speed or settings) are reported, and reading carries on.
        if (!this.closing && port.readable) {
          this.message = `Read problem: ${(e as Error).message}. Check speed, parity and data bits.`;
          this.emit();
        }
      } finally {
        reader.releaseLock();
      }
    }
    if (this.port === port && !this.closing) {
      this.port = null;
      this.setStatus('unplugged', 'Lost the scale. Check the cable: it reconnects by itself when plugged in.');
    }
  }

  private async closeSerial() {
    this.closing = true;
    const port = this.port;
    try {
      await this.reader?.cancel();
    } catch {
      // already closed
    }
    this.reader = null;
    try {
      await port?.close();
    } catch {
      // already closed
    }
    this.port = null;
  }

  // ── Simulator ──
  async startSimulator() {
    await this.stopSource();
    this.source = 'simulator';
    this.portLabel = 'Simulator';
    this.splitter.reset();
    this.tracker.reset();
    this.simulator.start();
    this.setStatus('connected');
  }

  setSimulator(change: Partial<SimulatorControls>) {
    this.simulator.set(change);
    this.emit();
  }

  /** Simulator only: pretend the cable was pulled out and put back. */
  simulateUnplug() {
    if (this.source !== 'simulator') return;
    this.simulator.stop();
    this.tracker.reset();
    this.setStatus('unplugged', 'Scale cable removed (simulated). Plug it back in: it reconnects by itself.');
  }

  simulateReplug() {
    if (this.source !== 'simulator' || this.connection !== 'unplugged') return;
    this.splitter.reset();
    this.simulator.start();
    this.setStatus('connected');
  }

  // ── Disconnect ──
  private async stopSource() {
    if (this.source === 'simulator') this.simulator.stop();
    if (this.source === 'serial') await this.closeSerial();
    this.source = 'none';
    this.portLabel = null;
    this.tracker.reset();
  }

  async disconnect() {
    try {
      localStorage.setItem(AUTO_KEY, 'false');
    } catch {
      // ignore
    }
    await this.stopSource();
    this.setStatus(serialApi() ? 'disconnected' : 'unsupported');
  }
}

export const scale = new ScaleService();
