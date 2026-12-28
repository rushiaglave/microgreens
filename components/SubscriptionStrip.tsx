import React, { useState } from 'react';
import { WHATSAPP_NUMBER } from '../constants';

export const SubscriptionStrip: React.FC = () => {
  const [isSubscribeModalOpen, setIsSubscribeModalOpen] = useState(false);

  const waSubscriptionMessage = encodeURIComponent(
    'Hi Prakriti Greens! I would like to subscribe to the Weekly Microgreens & Fresh Veggie Harvest Box (₹499/week). Please share subscription options!'
  );

  return (
    <section id="subscription" className="py-4 my-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-2xl border border-slate-300/80 p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          
          <div className="flex-1 text-left">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <h3 className="text-base sm:text-lg font-bold text-slate-900 font-[Outfit]">
                Weekly microgreens box
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              2 Living Trays + 1 Fresh-Cut Deli Pack delivered every week | <strong className="text-slate-900 font-bold">₹499 per week</strong> — pause or cancel anytime
            </p>
          </div>

          <div className="w-full sm:w-auto shrink-0 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsSubscribeModalOpen(true)}
              className="w-full sm:w-auto px-6 py-2.5 bg-[#262626] hover:bg-[#171717] text-white text-xs font-bold rounded-xl transition-all duration-200 font-[Outfit] tracking-wider uppercase shadow-xs text-center"
            >
              Subscribe
            </button>
          </div>

        </div>
      </div>

      {/* ── Subscription Modal ─────────────────────────────── */}
      {isSubscribeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-2xl relative text-left">
            <button
              onClick={() => setIsSubscribeModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 w-8 h-8 flex items-center justify-center rounded-full"
            >
              <i className="fa-solid fa-xmark" />
            </button>

            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#15803d] flex items-center justify-center text-lg mb-3">
              <i className="fa-solid fa-calendar-check" />
            </div>

            <h3 className="font-serif text-xl font-bold text-slate-900 mb-1">
              Weekly Living Harvest Box
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Regular farm-fresh living microgreens delivered to your doorstep every week.
            </p>

            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 mb-4 space-y-2 text-xs text-slate-700">
              <div className="flex justify-between font-bold text-slate-900">
                <span>Box Plan</span>
                <span>₹499 / week</span>
              </div>
              <ul className="space-y-1 text-slate-600 list-disc list-inside">
                <li>1 Living Broccoli or Radish Microgreen Tray</li>
                <li>1 Living Pea Shoot or Sunflower Green Tray</li>
                <li>1 Fresh-Cut Deli Container (Rinse-free)</li>
                <li>Free home delivery on your preferred day</li>
              </ul>
            </div>

            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}?text=${waSubscriptionMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 font-[Outfit]"
            >
              <i className="fa-brands fa-whatsapp text-sm" />
              <span>Confirm on WhatsApp (Instant Setup)</span>
            </a>
          </div>
        </div>
      )}
    </section>
  );
};

export default SubscriptionStrip;
