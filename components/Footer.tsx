import React from 'react';
import { WHATSAPP_NUMBER, DISPLAY_PHONE, FSSAI_NUMBER } from '../constants';

export const Footer: React.FC = () => {
  const waOrderMessage = encodeURIComponent(
    'Hi Prakriti Greens! I would like to place an order for farm-fresh microgreens, cut vegetables & fruits.'
  );

  return (
    <footer className="bg-[#212121] text-slate-300 py-12 px-4 sm:px-6 lg:px-8 border-t border-neutral-800">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start mb-8 text-left">
          
          {/* Col 1: Logo & One-line description (4 cols) */}
          <div className="md:col-span-4">
            <div className="flex items-center gap-3 mb-3">
              <img
                src="/logo.png"
                alt="Prakriti Greens"
                className="w-10 h-10 object-contain rounded-full border border-neutral-700 bg-white p-0.5"
              />
              <span className="font-serif text-xl font-bold text-white tracking-wide">
                Prakriti Greens
              </span>
            </div>
            <p className="text-xs text-neutral-400 leading-relaxed max-w-sm">
              Pure nutrient-dense living microgreens, ozone pre-washed cut vegetables, and ready-to-cook meal kits delivered direct from farm to table.
            </p>
          </div>

          {/* Col 2: Shop links (2 cols) */}
          <div className="md:col-span-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3 font-[Outfit]">
              Shop
            </h4>
            <ul className="space-y-2 text-xs text-neutral-400 font-medium">
              <li>
                <a href="#vegetables" className="hover:text-emerald-400 transition-colors">
                  Vegetables
                </a>
              </li>
              <li>
                <a href="#microgreens" className="hover:text-emerald-400 transition-colors">
                  Microgreens
                </a>
              </li>
              <li>
                <a href="#fruits" className="hover:text-emerald-400 transition-colors">
                  Fruits
                </a>
              </li>
              <li>
                <a href="#subscription" className="hover:text-emerald-400 transition-colors">
                  Weekly Box
                </a>
              </li>
            </ul>
          </div>

          {/* Col 3: Help links (2 cols) */}
          <div className="md:col-span-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3 font-[Outfit]">
              Help
            </h4>
            <ul className="space-y-2 text-xs text-neutral-400 font-medium">
              <li>
                <a href="#questions" className="hover:text-emerald-400 transition-colors">
                  Delivery area
                </a>
              </li>
              <li>
                <a href="#questions" className="hover:text-emerald-400 transition-colors">
                  Refunds
                </a>
              </li>
              <li>
                <a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noopener noreferrer" className="hover:text-emerald-400 transition-colors">
                  Contact ({DISPLAY_PHONE})
                </a>
              </li>
            </ul>
          </div>

          {/* Col 4: Order by message WhatsApp (4 cols) */}
          <div className="md:col-span-4 flex flex-col items-start md:items-end">
            <p className="text-xs font-medium text-neutral-300 mb-3 font-[Outfit]">
              Prefer to order by message?
            </p>
            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}?text=${waOrderMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-neutral-900 hover:bg-neutral-100 rounded-xl font-bold text-xs font-[Outfit] tracking-wide transition-all shadow-sm hover:scale-102"
            >
              <i className="fa-brands fa-whatsapp text-emerald-600 text-sm" />
              <span>Order on WhatsApp</span>
            </a>
          </div>

        </div>

        <div className="pt-6 border-t border-neutral-800 flex flex-col sm:flex-row items-center justify-between text-[11px] text-neutral-500 gap-2">
          <div className="text-center sm:text-left">
            <p>© {new Date().getFullYear()} Prakriti Greens & Naturals. All rights reserved.</p>
            <p className="mt-1">FSSAI Reg. No. {FSSAI_NUMBER}</p>
          </div>
          <div className="flex gap-4">
            <span>Harvested in Maharashtra</span>
            <span>•</span>
            <span>100% Pesticide Free</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
