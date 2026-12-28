import React, { useEffect, useState } from 'react';
import { scale } from '../../lib/scale/service';
import { useScale } from '../../lib/scale/useScale';
import { BAUD_RATES, checkScaleSettings, DEFAULT_SCALE_SETTINGS, ScaleSettings } from '../../lib/scale/settings';
import { SIM_FORMATS, SimFormat } from '../../lib/scale/simulator';
import { ParseResult } from '../../lib/scale/parser';
import { formatGrams } from '../../lib/billing/money';
import { connectionText, LiveWeight } from '../billing/ScaleStatus';

const resultText = (r: ParseResult) =>
  r.kind === 'weight'
    ? `${r.grams < 0 ? '−' + formatGrams(-r.grams) : formatGrams(r.grams)}${r.stable === true ? ' · steady flag' : r.stable === false ? ' · moving flag' : ''}`
    : r.kind === 'overload' ? 'Overload' : `Not understood (${r.reason})`;

const time = (at: number) => new Date(at).toLocaleTimeString('en-IN', { hour12: false }) + '.' + String(at % 1000).padStart(3, '0');

const ScalePage: React.FC = () => {
  const s = useScale();
  const [form, setForm] = useState<ScaleSettings>(s.settings);
  const [formMessage, setFormMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [simGrams, setSimGrams] = useState('750');
  const [paused, setPaused] = useState(false);
  const [view, setView] = useState({ chunks: s.chunks, frames: s.frames });

  useEffect(() => {
    if (!paused) setView({ chunks: s.chunks, frames: s.frames });
  }, [s.chunks, s.frames, paused]);

  const field = <K extends keyof ScaleSettings>(key: K, value: ScaleSettings[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFormMessage(null);
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = checkScaleSettings(form);
    if (problem) return setFormMessage({ ok: false, text: problem });
    await scale.applySettings(form);
    setFormMessage({ ok: true, text: 'Saved on this computer and applied.' });
  };

  const putOnScale = (grams: number) => {
    scale.setSimulator({ targetGrams: grams, overload: false });
  };

  const copyLog = async () => {
    const lines = [
      `Settings: ${JSON.stringify(s.settings)}`,
      'Pieces received (newest first):',
      ...view.chunks.map((c) => `${time(c.at)}  ${c.text}  [${c.hex}]`),
      'Readings understood (newest first):',
      ...view.frames.map((f) => `${time(f.at)}  ${f.text}  →  ${resultText(f.result)}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setFormMessage({ ok: true, text: 'Log copied. Paste it in WhatsApp or email to whoever set up the app.' });
    } catch {
      setFormMessage({ ok: false, text: 'Could not copy. Take a screenshot instead.' });
    }
  };

  const connected = s.connection === 'connected';
  const simFormat = SIM_FORMATS.find((f) => f.value === s.simulator.format)!;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Scale</h1>
        <p className="text-sm text-slate-600">
          Connect the weighing scale, check what it sends, and adjust the settings until the weight shows correctly.
          Settings are saved on this computer.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Connection and live weight */}
        <section aria-label="Connection" className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-1 text-sm font-semibold text-slate-700" data-testid="connection-text">{connectionText(s)}</p>
            {s.source === 'none' || s.connection === 'error' ? (
              <>
                <button type="button" onClick={() => scale.connectSerial()} disabled={!s.supported}
                  className="px-4 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] disabled:opacity-40 text-white text-sm font-bold">
                  Connect scale
                </button>
                <button type="button" onClick={() => scale.startSimulator()}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold">
                  Use simulator
                </button>
              </>
            ) : (
              <button type="button" onClick={() => scale.disconnect()}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold">
                Disconnect
              </button>
            )}
          </div>
          {s.message && s.connection === 'connected' && <p className="text-sm text-amber-800">{s.message}</p>}
          <LiveWeight snapshot={s} size="huge" />

          {s.source === 'simulator' && (
            <div className="border-t border-slate-100 pt-3 space-y-3" aria-label="Simulator">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">Simulator</p>
              <div>
                <label htmlFor="sim-format" className="block text-xs font-bold text-slate-600 mb-1">Pretend to be a scale that sends</label>
                <select id="sim-format" value={s.simulator.format}
                  onChange={(e) => scale.setSimulator({ format: e.target.value as SimFormat })}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
                  {SIM_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}: {f.example}</option>)}
                </select>
                {simFormat.hint && <p className="text-xs text-amber-800 mt-1">{simFormat.hint}</p>}
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label htmlFor="sim-grams" className="block text-xs font-bold text-slate-600 mb-1">Weight (g)</label>
                  <input id="sim-grams" inputMode="numeric" value={simGrams}
                    onChange={(e) => setSimGrams(e.target.value.replace(/[^\d-]/g, ''))}
                    className="w-24 px-2 py-2 rounded-lg border border-slate-300 text-sm text-right" />
                </div>
                <button type="button" onClick={() => putOnScale(Number(simGrams) || 0)}
                  className="px-3 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold">Put on scale</button>
                {[750, 2200, 320, 1150].map((g) => (
                  <button key={g} type="button" onClick={() => { setSimGrams(String(g)); putOnScale(g); }}
                    className="px-2 py-2 rounded-lg border border-slate-300 text-xs font-semibold">{formatGrams(g)}</button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => putOnScale(0)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">Empty the scale</button>
                <button type="button" onClick={() => putOnScale(-120)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">Below zero</button>
                <button type="button" onClick={() => scale.setSimulator({ overload: true })} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">Overload</button>
                <label className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" checked={s.simulator.wobble} onChange={(e) => scale.setSimulator({ wobble: e.target.checked })} />
                  Wobble while settling
                </label>
                {s.connection === 'unplugged' ? (
                  <button type="button" onClick={() => scale.simulateReplug()} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">Plug cable back in</button>
                ) : (
                  <button type="button" onClick={() => scale.simulateUnplug()} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">Pull out cable</button>
                )}
              </div>
            </div>
          )}

          {!s.supported && (
            <p className="text-sm text-red-700">The simulator still works here, so you can try the billing screen.</p>
          )}
          <details className="text-sm text-slate-600">
            <summary className="cursor-pointer font-semibold">First time with a real scale?</summary>
            <ol className="list-decimal pl-5 mt-2 space-y-1">
              <li>Plug the USB-to-RS232 cable into the computer and the scale, and switch the scale on.</li>
              <li>Click <strong>Connect scale</strong> and pick the port (for example “USB-SERIAL CH340 (COM3)”).</li>
              <li>Put something on the scale. Pieces should appear under <strong>Raw data</strong>.</li>
              <li>Nothing appears: try another speed (9600 is common), check the scale is set to send continuously or press its Print key, or try a null-modem cable.</li>
              <li>Pieces appear but look like junk (⟨F8⟩⟨80⟩…): the speed, parity or data bits are wrong.</li>
              <li>Readable text but the weight is wrong: change the unit, separator or reversed digits below.</li>
            </ol>
          </details>
        </section>

        {/* Settings */}
        <form onSubmit={saveSettings} aria-label="Scale settings" className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-sm">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">Connection settings</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Select id="baud" label="Speed (baud)" value={String(form.baudRate)} onChange={(v) => field('baudRate', Number(v))}
              options={BAUD_RATES.map((b) => [String(b), String(b)])} />
            <Select id="databits" label="Data bits" value={String(form.dataBits)} onChange={(v) => field('dataBits', Number(v) as 7 | 8)}
              options={[['8', '8'], ['7', '7']]} />
            <Select id="parity" label="Parity" value={form.parity} onChange={(v) => field('parity', v as ScaleSettings['parity'])}
              options={[['none', 'None'], ['even', 'Even'], ['odd', 'Odd']]} />
            <Select id="stopbits" label="Stop bits" value={String(form.stopBits)} onChange={(v) => field('stopBits', Number(v) as 1 | 2)}
              options={[['1', '1'], ['2', '2']]} />
          </div>

          <p className="text-xs font-bold text-slate-500 uppercase tracking-wide pt-2">Reading the data</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="frame-end" className="block text-xs font-bold text-slate-600 mb-1">Reading separator</label>
              <div className="flex gap-2">
                <select id="frame-end" value={form.frameEnd === 'auto' ? 'auto' : 'custom'}
                  onChange={(e) => field('frameEnd', e.target.value === 'auto' ? 'auto' : '=')}
                  className="px-2 py-2 rounded-lg border border-slate-300 bg-white">
                  <option value="auto">Auto (new line)</option>
                  <option value="custom">Character…</option>
                </select>
                {form.frameEnd !== 'auto' && (
                  <input aria-label="Separator character" value={form.frameEnd} maxLength={1}
                    onChange={(e) => field('frameEnd', e.target.value)}
                    className="w-12 px-2 py-2 rounded-lg border border-slate-300 text-center font-mono" />
                )}
              </div>
            </div>
            <Select id="default-unit" label="Unit when none is sent" value={form.defaultUnit}
              onChange={(v) => field('defaultUnit', v as 'kg' | 'g')} options={[['kg', 'kg'], ['g', 'g']]} />
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.reverse} onChange={(e) => field('reverse', e.target.checked)} className="accent-[#15803d]" />
            Digits are reversed (some scales send 1.234 as 432.1)
          </label>

          <p className="text-xs font-bold text-slate-500 uppercase tracking-wide pt-2">When is a weight steady?</p>
          <Select id="mode" label="Scale sends" value={form.mode} onChange={(v) => field('mode', v as 'auto' | 'every')}
            options={[['auto', 'All the time (most scales)'], ['every', 'Only when Print is pressed']]} />
          <div className="grid grid-cols-3 gap-3">
            <NumberField id="settle" label="Steady after (ms)" value={form.settleMs} onChange={(v) => field('settleMs', v)} disabled={form.mode === 'every'} />
            <NumberField id="tolerance" label="Ignore changes up to (g)" value={form.toleranceG} onChange={(v) => field('toleranceG', v)} />
            <NumberField id="stale" label="Reading too old after (ms)" value={form.staleMs} onChange={(v) => field('staleMs', v)} disabled={form.mode === 'every'} />
          </div>
          <p className="text-xs text-slate-500">
            If the scale sends a steady flag (ST/US), it is used. Otherwise a weight is steady when it stays within the tolerance for the steady time.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white font-bold">Save and apply</button>
            <button type="button" onClick={() => { setForm(DEFAULT_SCALE_SETTINGS); setFormMessage(null); }}
              className="px-3 py-2 rounded-lg border border-slate-300 font-semibold">Back to defaults</button>
            {formMessage && <p className={formMessage.ok ? 'text-emerald-700' : 'text-red-700'} role="status">{formMessage.text}</p>}
          </div>
        </form>
      </div>

      {/* Raw data */}
      <section aria-label="Raw data" className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <h2 className="font-bold text-slate-900" style={{ fontFamily: 'inherit' }}>Raw data</h2>
          <p className="text-xs text-slate-500">Newest first · {connected ? 'live' : 'not connected'}</p>
          <div className="flex-1" />
          <button type="button" onClick={() => setPaused((p) => !p)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button type="button" onClick={() => scale.clearLog()} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">Clear</button>
          <button type="button" onClick={copyLog} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">Copy log</button>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <p className="text-xs font-bold text-slate-500 mb-1">Pieces as they arrive (text and hex)</p>
            <div className="h-72 overflow-y-auto rounded-lg bg-slate-950 text-emerald-200 font-mono text-xs p-2 space-y-1" data-testid="raw-chunks">
              {view.chunks.length === 0 && <p className="text-slate-500">Nothing received yet.</p>}
              {view.chunks.map((c) => (
                <div key={c.id}>
                  <span className="text-slate-500">{time(c.at)} </span>
                  <span className="whitespace-pre">{c.text}</span>
                  <div className="text-slate-400 pl-[7.5rem] break-all">{c.hex}</div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 mb-1">Complete readings and what they mean</p>
            <div className="h-72 overflow-y-auto rounded-lg border border-slate-200 text-xs" data-testid="parsed-frames">
              {view.frames.length === 0 && <p className="text-slate-500 p-2">No complete reading yet.</p>}
              <table className="w-full">
                <tbody>
                  {view.frames.map((f) => (
                    <tr key={f.id} className="border-b border-slate-100">
                      <td className="px-2 py-1 text-slate-400 whitespace-nowrap">{time(f.at)}</td>
                      <td className="px-2 py-1 font-mono whitespace-pre">{f.text}</td>
                      <td className={`px-2 py-1 font-semibold ${f.result.kind === 'invalid' ? 'text-red-700' : 'text-slate-900'}`}>{resultText(f.result)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

const Select: React.FC<{ id: string; label: string; value: string; onChange: (v: string) => void; options: [string, string][] }> = ({
  id, label, value, onChange, options,
}) => (
  <div>
    <label htmlFor={id} className="block text-xs font-bold text-slate-600 mb-1">{label}</label>
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="w-full px-2 py-2 rounded-lg border border-slate-300 bg-white">
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  </div>
);

const NumberField: React.FC<{ id: string; label: string; value: number; onChange: (v: number) => void; disabled?: boolean }> = ({
  id, label, value, onChange, disabled,
}) => (
  <div>
    <label htmlFor={id} className="block text-xs font-bold text-slate-600 mb-1">{label}</label>
    <input id={id} inputMode="numeric" value={String(value)} disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value.replace(/[^\d]/g, '') || '0'))}
      className="w-full px-2 py-2 rounded-lg border border-slate-300 text-right disabled:bg-slate-50 disabled:text-slate-400" />
  </div>
);

export default ScalePage;
