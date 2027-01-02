import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { COUNTER_PATTERN, getCounterCode, setCounterCode } from '../../lib/billing/api';

interface ShopSettings {
  shop_name: string;
  address: string;
  phone: string;
  gstin: string | null;
  receipt_footer: string;
  review_url?: string | null; // added by 04_receipt_links.sql
  instagram_url?: string | null;
  fssai_no?: string | null; // added by 06_fssai.sql
}

const LINK_FIELDS = ['review_url', 'instagram_url'] as const;

// newColumn: shown only after the SQL file that adds it has been run.
const FIELDS: { key: keyof ShopSettings; label: string; hint?: string; multiline?: boolean; link?: boolean; newColumn?: boolean }[] = [
  { key: 'shop_name', label: 'Shop name' },
  { key: 'address', label: 'Address', multiline: true },
  { key: 'phone', label: 'Phone' },
  { key: 'fssai_no', label: 'FSSAI registration or licence number', newColumn: true,
    hint: '14 digits. Printed on every bill, as FSSAI requires.' },
  { key: 'gstin', label: 'GSTIN', hint: 'Leave empty if not registered. It is printed on bills only when filled in.' },
  { key: 'receipt_footer', label: 'Line at the bottom of the bill' },
  { key: 'review_url', label: 'Google review link (QR code on the bill)', link: true,
    hint: 'From Google Business Profile → "Ask for reviews". Leave empty to print no review QR code.' },
  { key: 'instagram_url', label: 'Instagram link (QR code on the bill)', link: true,
    hint: 'Leave empty to print no Instagram QR code.' },
];

const isLink = (v: string) => /^https:\/\/\S{4,300}$/.test(v);

const AdminSettings: React.FC = () => {
  const [form, setForm] = useState<ShopSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    supabase!
      .from('shop_settings')
      .select('*')
      .eq('id', 1)
      .single()
      .then(({ data, error }) => {
        if (error) setLoadError(error.message);
        else setForm(data as ShopSettings);
      });
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.shop_name.trim() || !form.address.trim()) {
      setMessage({ ok: false, text: 'Shop name and address are needed on every bill.' });
      return;
    }
    const gstin = form.gstin?.trim().toUpperCase() || null;
    if (gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(gstin)) {
      setMessage({ ok: false, text: 'A GSTIN has 15 letters and digits, starting with 2 digits.' });
      return;
    }
    // The link fields exist only after 04_receipt_links.sql has been run.
    const hasLinks = LINK_FIELDS.every((k) => k in form);
    const links: Partial<ShopSettings> = {};
    if (hasLinks) {
      for (const k of LINK_FIELDS) {
        const v = (form[k] ?? '').trim();
        if (v && !isLink(v)) {
          setMessage({ ok: false, text: 'Links must start with https:// and have no spaces.' });
          return;
        }
        links[k] = v || null;
      }
    }
    // The FSSAI field exists only after 06_fssai.sql has been run.
    if ('fssai_no' in form) {
      const fssai = (form.fssai_no ?? '').replace(/\s/g, '');
      if (fssai && !/^[0-9]{14}$/.test(fssai)) {
        setMessage({ ok: false, text: 'An FSSAI number has 14 digits.' });
        return;
      }
      links.fssai_no = fssai || null;
    }
    // The round off switch exists only after 07_exact_totals.sql has been run.
    const roundOff = 'round_off' in form ? { round_off: Boolean((form as { round_off?: boolean }).round_off) } : {};
    setSaving(true);
    setMessage(null);
    const { error } = await supabase!
      .from('shop_settings')
      .update({
        shop_name: form.shop_name.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        gstin,
        receipt_footer: form.receipt_footer.trim(),
        ...links,
        ...roundOff,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);
    setSaving(false);
    setMessage(error ? { ok: false, text: `Not saved: ${error.message}` } : { ok: true, text: 'Saved. New bills use these details.' });
  };

  if (loadError) return <p className="text-sm text-red-700">Could not load settings: {loadError}</p>;
  if (!form) return <p className="text-sm text-slate-500">Loading settings...</p>;

  return (
    <div className="space-y-4">
    <form onSubmit={save} className="max-w-xl bg-white rounded-xl border border-slate-200 p-5 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Shop details</h1>
        <p className="text-sm text-slate-600">Printed at the top of every shop bill.</p>
      </div>
      {FIELDS.filter((f) => !(f.link || f.newColumn) || f.key in form).map((f) => {
        const props = {
          id: `setting-${f.key}`,
          ...(f.link ? { type: 'url', inputMode: 'url' as const, placeholder: 'https://…' } : {}),
          value: form[f.key] ?? '',
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            setForm({ ...form, [f.key]: e.target.value });
            setMessage(null);
          },
          className: 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm',
        };
        return (
          <div key={f.key}>
            <label htmlFor={props.id} className="block text-xs font-bold text-slate-700 mb-1">{f.label}</label>
            {f.multiline ? <textarea rows={2} {...props} /> : <input {...props} />}
            {f.hint && <p className="text-xs text-slate-500 mt-1">{f.hint}</p>}
          </div>
        );
      })}
      {!LINK_FIELDS.every((k) => k in form) && (
        <p className="text-xs text-amber-800">
          To print Google review and Instagram QR codes on bills, run supabase/04_receipt_links.sql in Supabase.
        </p>
      )}
      {'round_off' in form ? (
        <div>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <input id="setting-round_off" type="checkbox" className="w-4 h-4 accent-[#15803d]"
              checked={Boolean((form as { round_off?: boolean }).round_off)}
              onChange={(e) => { setForm({ ...form, round_off: e.target.checked } as ShopSettings); setMessage(null); }} />
            Round bill totals to whole rupees
          </label>
          <p className="text-xs text-slate-500 mt-1">
            Off: the bill shows the exact total, for example ₹219.80. On: it is rounded to ₹220 with a "Round off" line.
            Reload the billing page after changing this.
          </p>
        </div>
      ) : (
        <p className="text-xs text-amber-800">
          Bills are rounded to whole rupees. To show exact totals, run supabase/07_exact_totals.sql in Supabase.
        </p>
      )}
      {!('fssai_no' in form) && (
        <p className="text-xs text-amber-800">
          Bills print the FSSAI number 21526084013509. To change it here, run supabase/06_fssai.sql in Supabase.
        </p>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={saving}
          className="px-5 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-bold">
          {saving ? 'Saving...' : 'Save'}
        </button>
        {message && <p className={`text-sm ${message.ok ? 'text-emerald-700' : 'text-red-700'}`} role="status">{message.text}</p>}
      </div>
    </form>
    <CounterSettings />
    </div>
  );
};

// Saved on this computer only: each billing computer gets its own code (K1, K2...).
const CounterSettings: React.FC = () => {
  const [code, setCode] = useState(getCounterCode);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (!COUNTER_PATTERN.test(clean)) {
      setMessage({ ok: false, text: 'Use 1 to 6 letters or digits, like K1.' });
      return;
    }
    setCounterCode(clean);
    setCode(clean);
    setMessage({ ok: true, text: `This computer is counter ${clean}.` });
  };

  return (
    <form onSubmit={save} className="max-w-xl bg-white rounded-xl border border-slate-200 p-5 space-y-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">This billing computer</h2>
        <p className="text-sm text-slate-600">
          Give each computer that makes bills its own code, like K1 and K2. It is saved on this computer only,
          and used for offline bill numbers.
        </p>
      </div>
      <div className="flex items-end gap-3">
        <div>
          <label htmlFor="counter-code" className="block text-xs font-bold text-slate-700 mb-1">Counter code</label>
          <input id="counter-code" value={code} maxLength={6}
            onChange={(e) => { setCode(e.target.value.toUpperCase()); setMessage(null); }}
            className="w-28 px-3 py-2 rounded-lg border border-slate-300 text-sm font-bold uppercase" />
        </div>
        <button type="submit" className="px-5 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-sm font-bold">Save</button>
      </div>
      {message && <p className={`text-sm ${message.ok ? 'text-emerald-700' : 'text-red-700'}`} role="status">{message.text}</p>}
    </form>
  );
};

export default AdminSettings;
