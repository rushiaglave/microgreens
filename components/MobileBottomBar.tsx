import React from 'react';
import { Link } from 'react-router-dom';
import { WHATSAPP_NUMBER } from '../constants';

interface MobileBottomBarProps {
  cartCount: number;
  onOpenCart: () => void;
  onOpenCategories: () => void;
}

export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  cartCount,
  onOpenCart,
  onOpenCategories,
}) => {
  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg px-2 py-1.5 flex items-center justify-around"
      aria-label="Mobile Navigation"
    >
      {/* Home */}
      <a
        href="#"
        onClick={(e) => {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        className="flex flex-col items-center justify-center p-1 text-slate-600 hover:text-[#15803d] transition-colors min-w-[50px]"
      >
        <i className="fa-solid fa-house text-base" />
        <span className="text-[10px] font-medium font-[Outfit] mt-0.5">Home</span>
      </a>

      {/* Categories */}
      <button
        type="button"
        onClick={onOpenCategories}
        className="flex flex-col items-center justify-center p-1 text-slate-600 hover:text-[#15803d] transition-colors min-w-[50px]"
      >
        <i className="fa-solid fa-layer-group text-base" />
        <span className="text-[10px] font-medium font-[Outfit] mt-0.5">Categories</span>
      </button>

      {/* Cart with Live Count Badge */}
      <button
        type="button"
        onClick={onOpenCart}
        className="flex flex-col items-center justify-center p-1 text-slate-600 hover:text-[#15803d] transition-colors relative min-w-[50px]"
      >
        <div className="relative">
          <i className="fa-solid fa-cart-shopping text-base" />
          {cartCount > 0 && (
            <span className="absolute -top-1.5 -right-2.5 bg-[#15803d] text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
              {cartCount}
            </span>
          )}
        </div>
        <span className="text-[10px] font-medium font-[Outfit] mt-0.5">Cart</span>
      </button>

      {/* Account: saved details and past orders */}
      <Link
        to="/account"
        className="flex flex-col items-center justify-center p-1 text-slate-600 hover:text-[#15803d] transition-colors min-w-[50px]"
      >
        <i className="fa-solid fa-user text-base" />
        <span className="text-[10px] font-medium font-[Outfit] mt-0.5">Account</span>
      </Link>

      {/* Account / WhatsApp Help */}
      <a
        href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Hi Prakriti Greens! I have a question regarding my order.')}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex flex-col items-center justify-center p-1 text-slate-600 hover:text-[#15803d] transition-colors min-w-[50px]"
      >
        <i className="fa-brands fa-whatsapp text-base text-emerald-600" />
        <span className="text-[10px] font-medium font-[Outfit] mt-0.5">Help</span>
      </a>
    </nav>
  );
};

export default MobileBottomBar;
