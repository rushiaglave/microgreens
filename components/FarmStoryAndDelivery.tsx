import React, { useState } from 'react';
import { INSTAGRAM_REVIEWS } from '../constants';

export const FarmStoryAndDelivery: React.FC = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);

  const faqs = [
    {
      q: 'Which areas do you deliver to?',
      a: 'We deliver daily across Pune, PCMC, and Mumbai MMR within 24 hours of harvest. We also provide express courier dispatch for living trays and prep kits to major cities across Maharashtra.',
    },
    {
      q: 'How is the produce packed?',
      a: 'All cut vegetables and meal kits are ozone-purified and sealed in 100% airtight, food-grade lock containers. Living microgreens are transported in active hydroponic trays with root systems intact.',
    },
    {
      q: 'How do I store microgreens?',
      a: 'Living trays can be kept right on your dining table or kitchen counter—just give the roots a few drops of water daily. Fresh-cut containers should be refrigerated at 4°C–7°C where they maintain crispness for 5–7 days.',
    },
    {
      q: 'What is your refund policy?',
      a: 'We offer a 100% Freshness Guarantee. If your harvest arrives damaged, wilted, or unsealed, notify us on WhatsApp with a photo within 12 hours for an immediate free replacement or refund.',
    },
  ];

  return (
    <section className="py-10 bg-[#faf9f5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        
        {/* ── 1. OUR FARM STORY ──────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Farm photo */}
            <div className="lg:col-span-6 h-64 sm:h-80 bg-slate-100 overflow-hidden">
              <img
                src="/farm.png"
                alt="Prakriti Greens organic farm"
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>
            {/* Story text */}
            <div className="lg:col-span-6 p-6 sm:p-8 text-left">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#15803d] font-[Outfit] block mb-1">
                Rooted in Purity
              </span>
              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-[#0b2b1e] mb-3">
                Our farm story
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4">
                Prakriti Greens was founded on a simple mission: bringing authentic, live nutrition from soil-free hydroponic nurseries directly to urban households. Grown in climate-controlled micro-farms using pure RO water, our greens and pre-cut vegetables contain zero synthetic sprays or chemical residue.
              </p>
              <button
                type="button"
                onClick={() => setIsStoryModalOpen(true)}
                className="text-xs font-bold text-[#15803d] hover:text-[#166534] underline underline-offset-4 font-[Outfit] inline-flex items-center gap-1.5"
              >
                <span>Read our story</span>
                <i className="fa-solid fa-arrow-right text-[10px]" />
              </button>
            </div>
          </div>
        </div>

        {/* ── 2. HOW DELIVERY WORKS ──────────────────────────── */}
        <div className="text-left">
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 mb-6">
            How delivery works
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                num: '1',
                title: 'Order',
                desc: 'Pick your fresh living trays, pre-cut vegetables & chef kits.',
              },
              {
                num: '2',
                title: 'Harvest and pack',
                desc: 'Harvested at daybreak, ozone-washed, and sealed in airtight containers.',
              },
              {
                num: '3',
                title: 'Delivered fresh',
                desc: 'Dispatched chilled within 24 hours directly to your kitchen.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs flex flex-col justify-between"
              >
                <div>
                  <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs mb-3 font-[Outfit]">
                    {step.num}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mb-1 font-[Outfit]">
                    {step.title}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {step.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── 3. WHAT CUSTOMERS SAY (REVIEWS) ────────────────── */}
        <div className="text-left">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900">
              What customers say
            </h2>
            <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full font-[Outfit]">
              ⭐ 4.9/5 Average Rating
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {INSTAGRAM_REVIEWS.slice(0, 3).map((r, i) => (
              <div
                key={i}
                className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col justify-between text-left"
              >
                <div>
                  <div className="flex items-center gap-1 text-amber-400 text-xs mb-2.5">
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <i key={idx} className="fa-solid fa-star" />
                    ))}
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed italic mb-4">
                    "{r.text}"
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 font-[Outfit]">
                    {r.name}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {r.handle}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── 4. QUESTIONS (FAQ ACCORDION) ───────────────────── */}
        <div className="text-left">
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 mb-6">
            Questions
          </h2>
          <div className="space-y-2.5">
            {faqs.map((faq, i) => {
              const isOpen = openFaq === i;
              return (
                <div
                  key={i}
                  className="bg-white rounded-xl border border-slate-200 overflow-hidden transition-all duration-200"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : i)}
                    className="w-full p-4 flex items-center justify-between text-left text-xs sm:text-sm font-bold text-slate-900 font-[Outfit] hover:text-[#15803d]"
                  >
                    <span>{faq.q}</span>
                    <i
                      className={`fa-solid fa-chevron-down text-xs text-slate-400 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#15803d]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 text-xs text-slate-600 leading-relaxed border-t border-slate-50 pt-2">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* ── Story Modal ─────────────────────────────────────── */}
      {isStoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-slate-200 shadow-2xl relative text-left max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsStoryModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 w-8 h-8 flex items-center justify-center rounded-full"
            >
              <i className="fa-solid fa-xmark" />
            </button>

            <span className="text-[10px] uppercase tracking-widest text-[#15803d] font-bold block mb-1 font-[Outfit]">
              Prakriti Greens Journey
            </span>
            <h3 className="font-serif text-2xl font-bold text-slate-900 mb-4">
              Growing Pure, Living Nutrition in Maharashtra
            </h3>

            <div className="space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
              <p>
                Modern agriculture often relies heavily on chemical pesticides and long supply chains that leave produce sitting in warehouses for days, losing up to 50% of its vitamins before reaching your refrigerator.
              </p>
              <p>
                At <strong>Prakriti Greens</strong>, we transformed the traditional farm model. We harvest microgreens in active living trays with root systems intact. Our vegetables are harvested at daybreak, washed with triple-stage ozone sanitization, precision cut, and sealed in airtight food-grade lock containers.
              </p>
              <p>
                From our farm to your kitchen in 24 hours: no peeling, no chopping, zero chemical residue, and zero food waste.
              </p>
            </div>

            <button
              onClick={() => setIsStoryModalOpen(false)}
              className="mt-6 w-full py-2.5 bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default FarmStoryAndDelivery;
