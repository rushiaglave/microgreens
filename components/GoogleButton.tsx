import React, { useState } from 'react';
import { useCustomer } from '../lib/customer';

// "Continue with Google": keeps the customer's details and orders on every phone.
export const GoogleButton: React.FC<{ label?: string; className?: string }> = ({
  label = 'Continue with Google',
  className = '',
}) => {
  const { continueWithGoogle } = useCustomer();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const click = async () => {
    setBusy(true);
    setError(null);
    const problem = await continueWithGoogle(); // on success the browser goes to Google
    if (problem) {
      setError(problem);
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <button
        type="button"
        onClick={click}
        disabled={busy}
        className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-sm font-semibold text-slate-800 flex items-center justify-center gap-2 font-[Outfit]"
      >
        <i className="fa-brands fa-google text-[#4285F4]" />
        {busy ? 'Opening Google...' : label}
      </button>
      {error && <p className="mt-1.5 text-xs text-red-700" role="alert">{error}</p>}
    </div>
  );
};

export default GoogleButton;
