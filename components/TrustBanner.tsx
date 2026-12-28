import React from 'react';

export const TrustBanner: React.FC = () => {
  return (
    <div className="bg-[#15803d] text-white text-[11px] sm:text-xs py-2 px-3 overflow-x-auto whitespace-nowrap scrollbar-none font-[Outfit] border-b border-emerald-800">
      <div className="max-w-7xl mx-auto flex items-center justify-between sm:justify-center gap-4 sm:gap-8 px-2">
        <span className="flex items-center gap-1.5 shrink-0">
          <i className="fa-solid fa-truck-fast text-emerald-300" />
          <span>Farm-fresh, delivered within 24 hours</span>
        </span>
        <span className="hidden sm:inline text-emerald-300/60">•</span>
        <span className="flex items-center gap-1.5 shrink-0">
          <i className="fa-solid fa-seedling text-emerald-300" />
          <span>Harvested daily at daybreak</span>
        </span>
        <span className="hidden sm:inline text-emerald-300/60">•</span>
        <span className="flex items-center gap-1.5 shrink-0">
          <i className="fa-solid fa-shield-halved text-emerald-300" />
          <span>100% Pesticide & chemical-free</span>
        </span>
        <span className="hidden sm:inline text-emerald-300/60">•</span>
        <span className="flex items-center gap-1.5 shrink-0 text-emerald-100 font-bold">
          <i className="fa-solid fa-gift text-amber-300" />
          <span>Free delivery above ₹499</span>
        </span>
      </div>
    </div>
  );
};

export default TrustBanner;
