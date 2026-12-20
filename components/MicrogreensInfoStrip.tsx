import React, { useState } from 'react';
import { BENEFITS } from '../constants';

export const MicrogreensInfoStrip: React.FC = () => {
  const [isLearnMoreOpen, setIsLearnMoreOpen] = useState(false);

  return (
    <section className="py-6 sm:py-8 bg-[#eef6f0] border-y border-emerald-100 my-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          
          {/* Left Text Block (5 columns on desktop) */}
          <div className="lg:col-span-4 text-left">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#15803d] font-[Outfit] block mb-1">
              Superfood Explained
            </span>
            <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#0b2b1e] mb-2 leading-tight">
              What are microgreens?
            </h2>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed mb-3">
              Tender living greens harvested within 10–14 days of germination, clinically proven to hold up to 40× higher concentrated nutrient density than mature vegetables.
            </p>
            <button
              type="button"
              onClick={() => setIsLearnMoreOpen(true)}
              className="text-xs font-bold text-[#15803d] hover:text-[#166534] underline underline-offset-4 font-[Outfit] inline-flex items-center gap-1.5"
            >
              <span>Learn more</span>
              <i className="fa-solid fa-arrow-right text-[10px]" />
            </button>
          </div>

          {/* Right 3 Benefit Boxes (8 columns on desktop, stacked on mobile) */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                title: '40× Nutrient Density',
                desc: 'Concentrated vitamins C, E, K & beta-carotene in every crisp bite.',
                icon: 'fa-solid fa-microscope',
                badge: 'Clinically Proven',
              },
              {
                title: 'Living Active Enzymes',
                desc: 'Delivered growing in roots for peak bioavailability and zero nutrient oxidation.',
                icon: 'fa-solid fa-seedling',
                badge: '100% Bio-Active',
              },
              {
                title: 'Zero Chemical Sprays',
                desc: 'Clean hydroponic nursery cultivation with pure mineral water and zero soil residue.',
                icon: 'fa-solid fa-droplet',
                badge: 'Pure & Clean',
              },
            ].map((b, i) => (
              <div
                key={i}
                className="bg-white rounded-xl p-4 border border-emerald-200/80 shadow-2xs flex flex-col justify-between"
              >
                <div>
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#15803d] flex items-center justify-center text-sm mb-2.5">
                    <i className={b.icon} />
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 mb-1 font-[Outfit]">
                    {b.title}
                  </h3>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    {b.desc}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-emerald-800 font-semibold font-[Outfit]">
                  <span>{b.badge}</span>
                  <i className="fa-solid fa-check text-[#15803d]" />
                </div>
              </div>
            ))}
          </div>

        </div>
      </div>

      {/* ── Learn More Modal ─────────────────────────────────── */}
      {isLearnMoreOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-slate-200 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsLearnMoreOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 w-8 h-8 flex items-center justify-center rounded-full"
            >
              <i className="fa-solid fa-xmark" />
            </button>

            <span className="text-[10px] uppercase tracking-widest text-[#15803d] font-bold block mb-1 font-[Outfit]">
              The Living Science
            </span>
            <h3 className="font-serif text-2xl font-bold text-slate-900 mb-4">
              Microgreens: Nature's Most Concentrated Harvest
            </h3>

            <div className="space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
              <p>
                Microgreens are young vegetable greens that are approximately 1–3 inches tall. They have an intense aromatic flavor and concentrated nutrient content and come in a variety of colors and textures.
              </p>
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-900 font-medium">
                <strong>USDA Research Fact:</strong> Microgreen leaves contain up to 40 times more nutrients like Vitamin C, E, K, lutein, and beta-carotene than mature vegetable leaves of the same plant.
              </div>
              <p>
                At <strong>Prakriti Greens</strong>, our microgreens are delivered in their living hydroponic trays. The root systems remain actively hydrated, so you harvest them seconds before placing them on your salad, soup, or sandwich for 100% enzyme integrity.
              </p>
            </div>

            <button
              onClick={() => setIsLearnMoreOpen(false)}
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

export default MicrogreensInfoStrip;
