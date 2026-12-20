import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { WHATSAPP_NUMBER } from '../constants';

interface NavbarProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  pincode: string;
  setPincode: (pincode: string) => void;
  showAnnouncement?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  searchQuery,
  setSearchQuery,
  cartCount,
  onOpenCart,
  pincode,
  setPincode,
  showAnnouncement = false,
}) => {
  const [isPincodeModalOpen, setIsPincodeModalOpen] = useState(false);
  const [tempPincode, setTempPincode] = useState(pincode || '');
  const [pincodeMessage, setPincodeMessage] = useState<string | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginPhone, setLoginPhone] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userNumber, setUserNumber] = useState('');
  const { pathname } = useLocation();

  // Pre-configured delivery validation (Pune, PCMC, Mumbai & Maharashtra)
  const handlePincodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tempPincode.trim();
    if (!/^\d{6}$/.test(clean)) {
      setPincodeMessage('Please enter a valid 6-digit Indian PIN code.');
      return;
    }
    setPincode(clean);
    const prefix = clean.substring(0, 3);
    if (prefix === '411' || prefix === '412') {
      setPincodeMessage('✅ Verified! Daily 24-hr farm-direct dispatch available in Pune / PCMC.');
    } else if (prefix === '400' || prefix === '401') {
      setPincodeMessage('✅ Verified! Express morning dispatch available in Mumbai / MMR.');
    } else if (clean.startsWith('4')) {
      setPincodeMessage('✅ Verified! Standard 24–48 hour chilled dispatch across Maharashtra.');
    } else {
      setPincodeMessage('ℹ️ Pan-India dispatch for Living Trays & Kits via express courier.');
    }
    setTimeout(() => {
      setIsPincodeModalOpen(false);
      setPincodeMessage(null);
    }, 1500);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (loginPhone.length >= 10) {
      setIsLoggedIn(true);
      setUserNumber(loginPhone);
      setIsLoginModalOpen(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200/90 shadow-2xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          {/* Desktop Navigation (>= 768px) */}
          <div className="hidden md:flex items-center justify-between gap-4 py-3">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
              <img
                src="/logo.png"
                alt="Prakriti Greens Logo"
                className="w-10 h-10 object-contain rounded-full border border-slate-200 bg-[#faf9f5] p-0.5"
              />
              <div className="flex flex-col">
                <span className="font-serif text-xl font-bold tracking-tight text-[#0b2b1e] group-hover:text-[#15803d] transition-colors">
                  Prakriti
                </span>
                <span className="text-[9px] uppercase tracking-[0.25em] text-[#15803d] font-bold -mt-1 font-[Outfit]">
                  Greens & Naturals
                </span>
              </div>
            </Link>

            {/* Delivery Pincode Check Button */}
            {/* <button
              type="button"
              onClick={() => setIsPincodeModalOpen(true)}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs text-slate-700 transition-colors shrink-0"
              title="Check Delivery Pincode"
            >
              <i className="fa-solid fa-location-dot text-[#15803d] text-sm" />
              <div className="text-left font-[Outfit]">
                <span className="block text-[10px] text-slate-400 uppercase font-bold leading-none">Deliver to</span>
                <span className="font-semibold text-slate-800 text-xs">
                  {pincode ? `${pincode}` : 'enter pincode'}
                </span>
              </div>
            </button> */}

            {/* Flexible Search Bar */}
            <div className="flex-1 max-w-2xl relative">
              <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search vegetables, fruits, microgreens..."
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803d]/20 focus:border-[#15803d] transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              )}
            </div>

            {/* Log in & Cart button */}
            <div className="flex items-center gap-4 shrink-0">
              {isLoggedIn ? (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 font-[Outfit]">
                  <i className="fa-solid fa-user-check text-[#15803d]" />
                  <span>+91 {userNumber.slice(-4)}</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen(true)}
                  className="text-xs font-bold text-slate-700 hover:text-[#15803d] font-[Outfit] tracking-wide px-2 py-1"
                >
                  Log in
                </button>
              )}

              {/* Cart Button with Count */}
              <button
                type="button"
                onClick={onOpenCart}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold transition-all shadow-xs hover:shadow-md font-[Outfit]"
                aria-label="View shopping cart"
              >
                <i className="fa-solid fa-cart-shopping text-sm" />
                <span>Cart ({cartCount})</span>
              </button>
            </div>
          </div>

          {/* Mobile Header Layout (about 390px) */}
          <div className="md:hidden py-2.5 space-y-2">
            {/* Row 1: Logo (left) + Cart (right) */}
            <div className="flex items-center justify-between">
              <Link to="/" className="flex items-center gap-2">
                <img
                  src="/logo.png"
                  alt="Prakriti Greens Logo"
                  className="w-8 h-8 object-contain rounded-full border border-slate-200 bg-[#faf9f5] p-0.5"
                />
                <span className="font-serif text-lg font-bold tracking-tight text-[#0b2b1e]">
                  Prakriti <span className="text-[#15803d] font-normal italic">Greens</span>
                </span>
              </Link>

              <button
                type="button"
                onClick={onOpenCart}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-800 text-xs font-bold font-[Outfit] bg-white shadow-2xs"
              >
                <i className="fa-solid fa-cart-shopping text-[#15803d]" />
                <span>{cartCount}</span>
              </button>
            </div>

            {/* Row 2: Deliver to pincode button */}
            {/* <button
              type="button"
              onClick={() => setIsPincodeModalOpen(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 text-left"
            >
              <i className="fa-solid fa-location-dot text-[#15803d] text-xs" />
              <span className="text-slate-600 font-[Outfit]">
                Deliver to: <span className="font-semibold text-slate-900">{pincode || 'enter pincode'}</span>
              </span>
            </button> */}

            {/* Row 3: Full-width search */}
            <div className="relative">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search vegetables, fruits, microgreens..."
                className="w-full pl-9 pr-8 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#15803d]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ── Pincode Modal ────────────────────────────────────── */}
      {/* {isPincodeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 border border-slate-200 shadow-xl relative animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setIsPincodeModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 w-8 h-8 flex items-center justify-center rounded-full"
            >
              <i className="fa-solid fa-xmark" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#15803d] flex items-center justify-center text-xl mb-4">
              <i className="fa-solid fa-location-dot" />
            </div>

            <h3 className="font-serif text-xl font-bold text-slate-900 mb-1">
              Check Delivery Area
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Enter your 6-digit PIN code to check harvest dispatch availability.
            </p>

            <form onSubmit={handlePincodeSubmit} className="space-y-3">
              <input
                type="text"
                maxLength={6}
                value={tempPincode}
                onChange={(e) => setTempPincode(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 411001, 400001"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold tracking-wider text-slate-900 focus:outline-none focus:border-[#15803d]"
                autoFocus
              />

              {pincodeMessage && (
                <p className="text-xs font-medium text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                  {pincodeMessage}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-2.5 bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs"
              >
                Apply Pincode
              </button>
            </form>
          </div>
        </div>
      )} */}

      {/* ── Login Modal ──────────────────────────────────────── */}
      {isLoginModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 border border-slate-200 shadow-xl relative animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setIsLoginModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 w-8 h-8 flex items-center justify-center rounded-full"
            >
              <i className="fa-solid fa-xmark" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#15803d] flex items-center justify-center text-xl mb-4">
              <i className="fa-solid fa-user" />
            </div>

            <h3 className="font-serif text-xl font-bold text-slate-900 mb-1">
              Customer Log in
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Enter your mobile number to view past orders and quick WhatsApp checkout.
            </p>

            <form onSubmit={handleLoginSubmit} className="space-y-3">
              <div className="flex rounded-xl border border-slate-200 overflow-hidden focus-within:border-[#15803d]">
                <span className="px-3 py-2.5 bg-slate-50 text-slate-500 text-xs font-bold border-r border-slate-200 flex items-center">
                  +91
                </span>
                <input
                  type="tel"
                  maxLength={10}
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="90965 22819"
                  className="flex-1 px-3 py-2.5 text-sm text-slate-900 focus:outline-none"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs"
              >
                Continue
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default Navbar;