import React, { useState, useEffect } from 'react';
import { CartItem, AdminUser } from '../types';
import { WHATSAPP_NUMBER, AUTHORIZED_ADMINS, verifyAdminCredentials } from '../constants';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQuantity: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  pincode: string;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  onUpdateQuantity,
  onRemoveItem,
  pincode,
}) => {
  // Tab state: 'user' or 'admin'
  const [orderTab, setOrderTab] = useState<'user' | 'admin'>('user');

  // User Tab Form State
  const [userName, setUserName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [userAddress, setUserAddress] = useState('');
  const [userPincode, setUserPincode] = useState(pincode || '');

  // Admin Verification & State
  const [adminIdentifier, setAdminIdentifier] = useState(() => {
    try {
      return localStorage.getItem('pg_admin_name') || AUTHORIZED_ADMINS[0].name;
    } catch {
      return AUTHORIZED_ADMINS[0].name;
    }
  });
  const [adminPin, setAdminPin] = useState('');
  const [showAdminPin, setShowAdminPin] = useState(false);
  const [verifiedAdmin, setVerifiedAdmin] = useState<AdminUser | null>(() => {
    try {
      const saved = sessionStorage.getItem('pg_verified_admin');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);

  // Beneficiary Customer State (For whom Admin places order)
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [clientPincode, setClientPincode] = useState(pincode || '');
  const [adminNotes, setAdminNotes] = useState('');

  // Validation Error State
  const [validationError, setValidationError] = useState<string | null>(null);

  // Sync default pincode if prop updates
  useEffect(() => {
    if (pincode) {
      if (!userPincode) setUserPincode(pincode);
      if (!clientPincode) setClientPincode(pincode);
    }
  }, [pincode]);

  // Admin Verification Handler
  const handleVerifyAdmin = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAdminAuthError(null);

    if (!adminPin.trim()) {
      setAdminAuthError('Please enter your 4-digit Admin PIN.');
      return;
    }

    const matched = verifyAdminCredentials(adminIdentifier, adminPin);
    if (matched) {
      setVerifiedAdmin(matched);
      setAdminPin('');
      setAdminAuthError(null);
      try {
        localStorage.setItem('pg_admin_name', matched.name);
        sessionStorage.setItem('pg_verified_admin', JSON.stringify(matched));
      } catch {
        // ignore
      }
    } else {
      setAdminAuthError('Invalid Admin PIN or Unauthorized Name. Please check credentials.');
    }
  };

  const handleLogoutAdmin = () => {
    setVerifiedAdmin(null);
    setAdminPin('');
    try {
      sessionStorage.removeItem('pg_verified_admin');
    } catch {
      // ignore
    }
  };

  if (!isOpen) return null;

  const totalItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const freeDeliveryThreshold = 499;
  const isFreeDelivery = subtotal >= freeDeliveryThreshold;
  const deliveryFee = isFreeDelivery || subtotal === 0 ? 0 : 50;
  const grandTotal = subtotal + deliveryFee;

  // Build WhatsApp URL with formatted order details
  const buildWhatsAppMessage = () => {
    if (orderTab === 'user') {
      let msg = `*🛒 NEW ORDER - PRAKRITI GREENS*\n`;
      msg += `━━━━━━━━━━━━━━━━━━━━━\n\n`;
      msg += `*👤 CUSTOMER DETAILS:*\n`;
      msg += `• *Name:* ${userName.trim()}\n`;
      if (userPhone.trim()) {
        msg += `• *Phone / Mobile:* ${userPhone.trim()}\n`;
      }
      msg += `• *Delivery Address:* ${userAddress.trim()}\n`;
      msg += `• *PIN Code:* ${userPincode.trim() || pincode || 'N/A'}\n\n`;

      msg += `*📦 PRODUCTS ORDERED (${totalItemCount} items):*\n`;
      cart.forEach((item, idx) => {
        const weight = item.selectedWeight || item.product.weight || 'Standard Pack';
        msg += `${idx + 1}. *${item.product.name}* (${weight})\n`;
        msg += `   Qty: ${item.quantity} × ₹${item.product.price} = ₹${item.product.price * item.quantity}\n`;
      });

      msg += `\n*💰 PRICING BREAKDOWN:*\n`;
      msg += `• *Subtotal:* ₹${subtotal}\n`;
      msg += `• *Delivery:* ${isFreeDelivery ? 'FREE (Farm Direct)' : '₹' + deliveryFee}\n`;
      msg += `• *Total Amount:* ₹${grandTotal}\n\n`;
      msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
      msg += `Please confirm order availability and dispatch time. Thank you! 🌱`;
      return encodeURIComponent(msg);
    } else {
      let msg = `*👑 ADMIN ASSISTED ORDER - PRAKRITI GREENS*\n`;
      msg += `━━━━━━━━━━━━━━━━━━━━━\n\n`;
      msg += `*🛡️ VERIFIED ADMIN AUTHENTICATION:*\n`;
      msg += `• *Admin Name:* ${verifiedAdmin ? verifiedAdmin.name : adminIdentifier.trim()}\n`;
      if (verifiedAdmin) {
        msg += `• *Role:* ${verifiedAdmin.role}\n`;
        msg += `• *Admin ID:* ${verifiedAdmin.id}\n`;
        msg += `• *Security Stamp:* ✅ 4-DIGIT PIN AUTHENTICATED\n`;
      }
      msg += `• *Order Placed At:* ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}\n\n`;

      msg += `*👥 ON BEHALF OF CUSTOMER:*\n`;
      msg += `• *Customer Name:* ${clientName.trim()}\n`;
      msg += `• *Customer Mobile No:* ${clientPhone.trim()}\n`;
      if (clientAddress.trim()) {
        msg += `• *Delivery Address:* ${clientAddress.trim()}\n`;
      }
      msg += `• *PIN Code:* ${clientPincode.trim() || pincode || 'N/A'}\n\n`;

      msg += `*📦 PRODUCTS ORDERED (${totalItemCount} items):*\n`;
      cart.forEach((item, idx) => {
        const weight = item.selectedWeight || item.product.weight || 'Standard Pack';
        msg += `${idx + 1}. *${item.product.name}* (${weight})\n`;
        msg += `   Qty: ${item.quantity} × ₹${item.product.price} = ₹${item.product.price * item.quantity}\n`;
      });

      msg += `\n*💰 PRICING BREAKDOWN:*\n`;
      msg += `• *Subtotal:* ₹${subtotal}\n`;
      msg += `• *Delivery:* ${isFreeDelivery ? 'FREE (Farm Direct)' : '₹' + deliveryFee}\n`;
      msg += `• *Total Amount:* ₹${grandTotal}\n`;

      if (adminNotes.trim()) {
        msg += `\n*📝 Admin Note:* ${adminNotes.trim()}\n`;
      }
      msg += `\n━━━━━━━━━━━━━━━━━━━━━\n`;
      msg += `Verified Admin booking on behalf of customer. Please initiate fulfillment & notify customer! 🚀`;
      return encodeURIComponent(msg);
    }
  };

  const handleProceedToWhatsApp = () => {
    // Validate current tab requirements
    if (orderTab === 'user') {
      if (!userName.trim()) {
        setValidationError('Please enter your Name before placing the order.');
        return;
      }
      if (!userAddress.trim()) {
        setValidationError('Please enter your Delivery Address so we know where to deliver.');
        return;
      }
    } else {
      if (!verifiedAdmin) {
        setValidationError('Please enter your 4-digit Admin PIN and click "Verify Admin" first.');
        return;
      }
      if (!clientName.trim()) {
        setValidationError('Please enter the Customer Name for whom you are placing this order.');
        return;
      }
      if (!clientPhone.trim()) {
        setValidationError('Please enter the Customer Contact / Mobile Number.');
        return;
      }
      if (!clientAddress.trim()) {
        setValidationError('Please enter the Delivery Address for the customer.');
        return;
      }
    }

    setValidationError(null);
    const encoded = buildWhatsAppMessage();
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encoded}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      {/* Click outside to close */}
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative w-full max-w-lg bg-white h-full shadow-2xl flex flex-col justify-between z-10 text-left">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-[#15803d]">
              <i className="fa-solid fa-cart-shopping text-sm" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-slate-900">
                Your Harvest Box
              </h3>
              <p className="text-[11px] text-slate-500 font-[Outfit]">
                {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'} ready for fresh dispatch
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
            title="Close Cart"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        {/* Free Delivery Bar */}
        <div className="bg-emerald-50 px-4 py-2 border-b border-emerald-100 text-xs text-emerald-900 flex items-center justify-between font-[Outfit]">
          <span className="flex items-center gap-1.5 font-medium">
            <i className="fa-solid fa-truck-fast text-emerald-600" />
            {isFreeDelivery
              ? '🎉 You unlocked FREE Farm Delivery!'
              : `Add ₹${freeDeliveryThreshold - subtotal} more for FREE Delivery!`}
          </span>
          <span className="font-bold text-emerald-800">₹{freeDeliveryThreshold}</span>
        </div>

        {/* Main Scrollable Content */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {cart.length === 0 ? (
            <div className="h-96 flex flex-col items-center justify-center text-center text-slate-400 p-6">
              <div className="w-20 h-20 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                <i className="fa-solid fa-basket-shopping text-3xl" />
              </div>
              <p className="text-base font-bold text-slate-800 font-[Outfit]">Your harvest box is empty</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Explore our living trays, crisp microgreens, and ozone pre-washed fresh-cut vegetables!
              </p>
              <button
                onClick={onClose}
                className="mt-5 px-5 py-2.5 bg-[#15803d] text-white rounded-xl text-xs font-bold tracking-wide uppercase shadow-sm hover:bg-[#166534] transition-all font-[Outfit]"
              >
                Browse Fresh Produce
              </button>
            </div>
          ) : (
            <>
              {/* 1. Items in Cart */}
              <div className="p-4 space-y-3 bg-white">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 font-[Outfit]">
                    Items in Your Box
                  </span>
                  <span className="text-xs text-slate-400 font-[Outfit]">
                    {totalItemCount} {totalItemCount === 1 ? 'pack' : 'packs'}
                  </span>
                </div>

                {cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="bg-slate-50/70 hover:bg-slate-50 rounded-xl p-3 border border-slate-200/80 shadow-2xs flex items-center gap-3 transition-colors"
                  >
                    <div className="w-14 h-14 rounded-lg bg-white border border-slate-200 shrink-0 p-1 flex items-center justify-center">
                      <img
                        src={item.product.image}
                        alt={item.product.name}
                        className="w-full h-full object-contain"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-bold text-slate-900 truncate font-[Outfit]">
                        {item.product.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.selectedWeight || item.product.weight || 'Standard Pack'}
                      </p>
                      <p className="text-xs font-bold text-[#15803d] mt-0.5">
                        ₹{item.product.price}
                        <span className="text-[10px] font-normal text-slate-400 ml-1">
                          (₹{item.product.price * item.quantity})
                        </span>
                      </p>
                    </div>

                    {/* Quantity Controls */}
                    <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs">
                      <button
                        onClick={() => onUpdateQuantity(item.product.id, -1)}
                        className="w-6 h-6 flex items-center justify-center rounded text-slate-600 hover:bg-slate-100 text-xs font-bold transition-colors"
                        title="Decrease quantity"
                      >
                        -
                      </button>
                      <span className="w-5 text-center text-xs font-bold text-slate-900 font-[Outfit]">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => onUpdateQuantity(item.product.id, 1)}
                        className="w-6 h-6 flex items-center justify-center rounded text-slate-600 hover:bg-slate-100 text-xs font-bold transition-colors"
                        title="Increase quantity"
                      >
                        +
                      </button>
                    </div>

                    {/* Delete button */}
                    <button
                      onClick={() => onRemoveItem(item.product.id)}
                      className="text-slate-300 hover:text-red-500 p-1.5 rounded-lg transition-colors"
                      title="Remove item"
                    >
                      <i className="fa-solid fa-trash-can text-xs" />
                    </button>
                  </div>
                ))}
              </div>

              {/* 2. Order Details & Mode Tabs */}
              <div className="p-4 bg-slate-50/50 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 font-[Outfit] flex items-center gap-1.5">
                    <i className="fa-solid fa-clipboard-check text-[#15803d]" />
                    Order Details & Mode
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full font-[Outfit]">
                    {orderTab === 'user' ? 'Direct Self-Order' : 'Assisted Admin Order'}
                  </span>
                </div>

                {/* Two Tabs: User & Admin */}
                <div className="grid grid-cols-2 p-1 bg-slate-200/70 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderTab('user');
                      setValidationError(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold font-[Outfit] flex items-center justify-center gap-2 transition-all ${
                      orderTab === 'user'
                        ? 'bg-white text-[#15803d] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                    }`}
                  >
                    <i className="fa-solid fa-user text-xs" />
                    <span>Customer / User</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOrderTab('admin');
                      setValidationError(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold font-[Outfit] flex items-center justify-center gap-2 transition-all ${
                      orderTab === 'admin'
                        ? 'bg-[#0b2b1e] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                    }`}
                  >
                    <i className="fa-solid fa-user-shield text-xs" />
                    <span>Admin Mode</span>
                  </button>
                </div>

                {/* ── TAB 1: USER ORDER FORM ─────────────────────── */}
                {orderTab === 'user' && (
                  <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs space-y-3">
                    {/* <div className="flex items-center gap-2 text-xs text-slate-600 bg-emerald-50/60 p-2 rounded-lg border border-emerald-100 font-[Outfit]">
                      <i className="fa-solid fa-house-chimney text-emerald-700" />
                      <span>
                        Ordering for yourself? Enter your name & delivery address below.
                      </span>
                    </div> */}

                    {/* Customer Name */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1 font-[Outfit]">
                        Customer Name <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <i className="fa-solid fa-user absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                        <input
                          type="text"
                          value={userName}
                          onChange={(e) => {
                            setUserName(e.target.value);
                            if (validationError) setValidationError(null);
                          }}
                          placeholder="Your Full Name (e.g. Sneha Patel)"
                          className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#15803d] focus:ring-1 focus:ring-[#15803d]"
                        />
                      </div>
                    </div>

                    {/* Delivery Address */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1 font-[Outfit]">
                        Delivery Address <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <i className="fa-solid fa-location-dot absolute left-3 top-3 text-slate-400 text-xs" />
                        <textarea
                          rows={2}
                          value={userAddress}
                          onChange={(e) => {
                            setUserAddress(e.target.value);
                            if (validationError) setValidationError(null);
                          }}
                          placeholder="Complete House / Flat No, Society Name, Street & Landmark"
                          className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#15803d] focus:ring-1 focus:ring-[#15803d]"
                        />
                      </div>
                    </div>

                    {/* Contact Number & PIN Code Grid */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1 font-[Outfit]">
                          Contact No. (Optional)
                        </label>
                        <input
                          type="tel"
                          value={userPhone}
                          onChange={(e) => setUserPhone(e.target.value)}
                          placeholder="10-digit Mobile"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#15803d]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1 font-[Outfit]">
                          Delivery PIN Code
                        </label>
                        <input
                          type="text"
                          value={userPincode}
                          onChange={(e) => setUserPincode(e.target.value)}
                          placeholder="e.g. 411001"
                          maxLength={6}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#15803d]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 2: ADMIN ORDER FORM ────────────────────── */}
                {orderTab === 'admin' && (
                  <div className="space-y-3">
                    {/* Security Authentication Gate (If not verified) */}
                    {!verifiedAdmin ? (
                      <div className="bg-[#0b2b1e] text-white rounded-xl p-4 shadow-lg border border-emerald-900/40 space-y-3 font-[Outfit]">
                        <div className="flex items-center gap-2.5 pb-2 border-b border-emerald-800/40">
                          <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                            <i className="fa-solid fa-user-shield text-sm" />
                          </div>
                          <div>
                            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                              Admin Security Verification
                            </h4>
                            <p className="text-[10px] text-emerald-200/70">
                              Verify your identity using your assigned Admin PIN
                            </p>
                          </div>
                        </div>

                        {/* Admin Identity Selection / Input */}
                        <div>
                          <label className="block text-[11px] font-bold text-emerald-100 mb-1">
                            Select Administrator Profile
                          </label>
                          <select
                            value={adminIdentifier}
                            onChange={(e) => {
                              setAdminIdentifier(e.target.value);
                              setAdminAuthError(null);
                            }}
                            className="w-full px-3 py-2 bg-[#061c14] border border-emerald-700/50 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-400"
                          >
                            {AUTHORIZED_ADMINS.map((adm) => (
                              <option key={adm.id} value={adm.name}>
                                {adm.name} — {adm.role} ({adm.id})
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* 4-Digit Security PIN */}
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <label className="text-[11px] font-bold text-emerald-100">
                              4-Digit Security PIN <span className="text-red-400">*</span>
                            </label>
                            <span className="text-[10px] text-emerald-300/60 font-mono">
                              PIN Required
                            </span>
                          </div>
                          <div className="relative">
                            <i className="fa-solid fa-key absolute left-3 top-1/2 -translate-y-1/2 text-emerald-400 text-xs" />
                            <input
                              type={showAdminPin ? 'text' : 'password'}
                              value={adminPin}
                              onChange={(e) => {
                                setAdminPin(e.target.value);
                                setAdminAuthError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleVerifyAdmin();
                              }}
                              placeholder="Enter 4-digit PIN"
                              maxLength={8}
                              className="w-full pl-9 pr-10 py-2 bg-[#061c14] border border-emerald-700/50 rounded-lg text-xs text-white tracking-widest focus:outline-none focus:border-emerald-400 font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => setShowAdminPin(!showAdminPin)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-400/70 hover:text-white text-xs cursor-pointer"
                              title={showAdminPin ? 'Hide PIN' : 'Show PIN'}
                            >
                              <i className={`fa-solid ${showAdminPin ? 'fa-eye-slash' : 'fa-eye'}`} />
                            </button>
                          </div>
                        </div>

                        {/* Authentication Error */}
                        {adminAuthError && (
                          <div className="bg-red-500/20 border border-red-500/40 rounded-lg p-2 text-red-200 text-xs flex items-center gap-2">
                            <i className="fa-solid fa-circle-exclamation text-red-400 shrink-0" />
                            <span>{adminAuthError}</span>
                          </div>
                        )}

                        {/* Verify Button */}
                        <button
                          type="button"
                          onClick={handleVerifyAdmin}
                          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                        >
                          <i className="fa-solid fa-shield-check text-xs" />
                          <span>Verify & Unlock Admin Mode</span>
                        </button>
                      </div>
                    ) : (
                      /* Authenticated Admin State + Customer Details Form */
                      <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs space-y-3 font-[Outfit]">
                        {/* Verified Status Ribbon */}
                        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-[#15803d] text-white flex items-center justify-center text-[10px]">
                              <i className="fa-solid fa-check" />
                            </div>
                            <div>
                              <p className="font-bold text-slate-900 leading-tight">
                                {verifiedAdmin.name}
                                <span className="text-[10px] font-normal text-slate-500 ml-1.5">
                                  ({verifiedAdmin.role})
                                </span>
                              </p>
                              <p className="text-[10px] text-emerald-700 font-medium">
                                <i className="fa-solid fa-lock text-[9px] mr-1" />
                                Authenticated • ID: {verifiedAdmin.id}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleLogoutAdmin}
                            className="text-[10px] font-bold text-slate-500 hover:text-red-600 bg-white border border-slate-200 px-2 py-1 rounded transition-colors"
                            title="Lock Admin session"
                          >
                            <i className="fa-solid fa-arrow-right-from-bracket mr-1" />
                            Lock
                          </button>
                        </div>

                        {/* Customer Name & Mobile for whom admin is ordering */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Customer Name (For Whom) <span className="text-red-500">*</span>
                            </label>
                            <div className="relative">
                              <i className="fa-solid fa-user-tag absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                              <input
                                type="text"
                                value={clientName}
                                onChange={(e) => {
                                  setClientName(e.target.value);
                                  if (validationError) setValidationError(null);
                                }}
                                placeholder="Recipient Full Name"
                                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#0b2b1e]"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Customer Mobile No. <span className="text-red-500">*</span>
                            </label>
                            <div className="relative">
                              <i className="fa-solid fa-phone absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                              <input
                                type="tel"
                                value={clientPhone}
                                onChange={(e) => {
                                  setClientPhone(e.target.value);
                                  if (validationError) setValidationError(null);
                                }}
                                placeholder="10-digit Mobile No."
                                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#0b2b1e]"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Customer Delivery Address */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Customer Delivery Address <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <i className="fa-solid fa-map-location-dot absolute left-3 top-3 text-slate-400 text-xs" />
                            <textarea
                              rows={2}
                              value={clientAddress}
                              onChange={(e) => {
                                setClientAddress(e.target.value);
                                if (validationError) setValidationError(null);
                              }}
                              placeholder="House / Flat No, Society, Street, Landmark"
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#0b2b1e]"
                            />
                          </div>
                        </div>

                        {/* PIN Code & Admin Notes Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Customer PIN Code
                            </label>
                            <input
                              type="text"
                              value={clientPincode}
                              onChange={(e) => setClientPincode(e.target.value)}
                              placeholder="e.g. 411001"
                              maxLength={6}
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#0b2b1e]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Internal Admin Note (Optional)
                            </label>
                            <input
                              type="text"
                              value={adminNotes}
                              onChange={(e) => setAdminNotes(e.target.value)}
                              placeholder="e.g. VIP client, dispatch morning"
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#0b2b1e]"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Pricing Summary Breakdown */}
                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs space-y-2 font-[Outfit]">
                  <div className="flex justify-between items-center text-xs text-slate-600">
                    <span>Products Subtotal ({totalItemCount} items)</span>
                    <span className="font-semibold text-slate-900">₹{subtotal}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs text-slate-600">
                    <span>Farm Delivery Charge</span>
                    <span className={isFreeDelivery ? 'text-emerald-700 font-bold' : 'font-semibold text-slate-900'}>
                      {isFreeDelivery ? 'FREE (Unlocked)' : `₹${deliveryFee}`}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm font-bold text-slate-900 border-t border-slate-100 pt-2">
                    <span className="flex items-center gap-1.5">
                      <i className="fa-solid fa-receipt text-emerald-600 text-xs" />
                      Grand Total Amount
                    </span>
                    <span className="text-base text-[#15803d]">₹{grandTotal}</span>
                  </div>
                </div>

                {/* Validation Error Alert */}
                {validationError && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2.5 text-red-800 text-xs font-[Outfit] animate-shake">
                    <i className="fa-solid fa-circle-exclamation text-red-500 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-bold">Required Information Missing</p>
                      <p className="text-[11px] text-red-700 mt-0.5">{validationError}</p>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Sticky Checkout Bottom Bar */}
        {cart.length > 0 && (
          <div className="p-4 border-t border-slate-200 bg-white shadow-lg space-y-2.5">
            <div className="flex items-center justify-between text-xs font-[Outfit]">
              <div>
                <span className="text-[11px] text-slate-400 block uppercase font-bold">Payable Amount</span>
                <span className="text-lg font-black text-slate-900 font-serif">₹{grandTotal}</span>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <i className="fa-solid fa-shield-halved" /> 100% Farm Fresh
                </span>
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  Mode:{' '}
                  <strong className="text-slate-800">
                    {orderTab === 'user'
                      ? 'Customer Order'
                      : verifiedAdmin
                      ? `Verified (${verifiedAdmin.name})`
                      : 'Admin (Locked)'}
                  </strong>
                </span>
              </div>
            </div>

            {/* 1-Tap WhatsApp Checkout Button */}
            <button
              type="button"
              onClick={handleProceedToWhatsApp}
              className={`w-full py-3.5 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-md flex items-center justify-center gap-2 font-[Outfit] cursor-pointer active:scale-[0.99] ${
                orderTab === 'user'
                  ? 'bg-[#15803d] hover:bg-[#166534] shadow-emerald-700/20 hover:shadow-lg'
                  : verifiedAdmin
                  ? 'bg-[#0b2b1e] hover:bg-slate-900 shadow-slate-900/20 hover:shadow-lg'
                  : 'bg-amber-800 hover:bg-amber-900 shadow-amber-900/20 hover:shadow-lg'
              }`}
            >
              <i
                className={`${
                  orderTab === 'admin' && !verifiedAdmin
                    ? 'fa-solid fa-lock text-sm text-amber-200'
                    : 'fa-brands fa-whatsapp text-lg'
                }`}
              />
              <span>
                {orderTab === 'user'
                  ? 'Proceed to Order on WhatsApp'
                  : verifiedAdmin
                  ? `Place Verified Admin Order (${verifiedAdmin.name})`
                  : 'Verify Admin PIN to Order'}
              </span>
              <i className="fa-solid fa-arrow-right text-xs" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default CartDrawer;

