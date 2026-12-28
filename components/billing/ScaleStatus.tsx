import React from 'react';
import type { ScaleSnapshot } from '../../lib/scale/service';
import { STATUS_TEXT } from '../../lib/scale/stability';
import { formatGrams } from '../../lib/billing/money';

export const UNSUPPORTED_TEXT = 'This browser cannot connect to a scale. Use Chrome or Edge on a computer. You can still type weights.';

export const connectionText = (s: ScaleSnapshot): string => {
  switch (s.connection) {
    case 'unsupported': return UNSUPPORTED_TEXT;
    case 'disconnected': return 'Scale not connected';
    case 'connecting': return 'Connecting…';
    case 'connected': return `Connected${s.portLabel ? ` (${s.portLabel})` : ''}`;
    case 'unplugged':
    case 'error': return s.message ?? 'Scale problem';
  }
};

const STATUS_COLOR: Record<string, string> = {
  stable: 'text-emerald-700',
  moving: 'text-amber-700',
  zero: 'text-slate-500',
  none: 'text-slate-500',
  used: 'text-slate-500',
  negative: 'text-red-700',
  overload: 'text-red-700',
  stale: 'text-red-700',
};

/** The live weight, large, with what it means underneath. */
export const LiveWeight: React.FC<{ snapshot: ScaleSnapshot; size?: 'large' | 'huge' }> = ({ snapshot, size = 'large' }) => {
  const { weight } = snapshot;
  const connected = snapshot.connection === 'connected';
  const showGrams = connected && weight.grams !== null && weight.status !== 'stale';
  return (
    <div aria-live="polite">
      <p className={`${size === 'huge' ? 'text-5xl' : 'text-3xl'} font-bold tabular-nums leading-none ${
        weight.usable ? 'text-slate-900' : 'text-slate-400'}`} data-testid="live-weight">
        {showGrams ? (weight.grams! < 0 ? `−${formatGrams(-weight.grams!)}` : formatGrams(weight.grams!)) : '— g'}
      </p>
      <p className={`text-xs font-semibold mt-1 ${connected ? STATUS_COLOR[weight.status] : 'text-slate-500'}`} data-testid="weight-status">
        {connected ? (weight.status === 'stable' ? '✓ Steady' : STATUS_TEXT[weight.status]) : connectionText(snapshot)}
      </p>
    </div>
  );
};
