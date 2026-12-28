import React from 'react';

interface CategoryTilesProps {
  onSelectCategory?: (category: string) => void;
}

export const CategoryTiles: React.FC<CategoryTilesProps> = ({ onSelectCategory }) => {
  const categories = [
    {
      id: 'vegetables',
      name: 'Vegetables',
      icon: 'fa-solid fa-carrot',
      color: 'bg-amber-50 text-amber-700 border-amber-200',
      href: '#vegetables',
      count: '20 Fresh Varieties',
    },
    {
      id: 'fruits',
      name: 'Fruits',
      icon: 'fa-solid fa-apple-whole',
      color: 'bg-purple-50 text-purple-700 border-purple-200',
      href: '#fruits',
      count: '9 Fresh Varieties',
    },
    {
      id: 'dryfruits',
      name: 'Dry Fruits',
      icon: 'fa-solid fa-cookie-bite',
      color: 'bg-orange-50 text-orange-700 border-orange-200',
      href: '#dryfruits',
      count: 'Premium Quality',
    },
    {
      id: 'microgreens',
      name: 'Microgreens',
      icon: 'fa-solid fa-seedling',
      color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      href: '#microgreens',
      count: '5 Live & Cut Trays',
    },
  ];

  const handleClick = (e: React.MouseEvent, catId: string, href: string) => {
    e.preventDefault();
    if (onSelectCategory) {
      onSelectCategory(catId);
    }
    const target = document.querySelector(href);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section className="py-6 sm:py-8 bg-[#faf9f5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 mb-3 sm:mb-4 font-[Outfit]">
          Shop by category
        </h2>

        {/* Desktop Grid Layout */}
        <div className="hidden sm:grid grid-cols-2 lg:grid-cols-4 gap-4">
          {categories.map((cat) => (
            <a
              key={cat.id}
              href={cat.href}
              onClick={(e) => handleClick(e, cat.id, cat.href)}
              className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-emerald-500/50 hover:shadow-md transition-all duration-200 flex items-center gap-3.5 group cursor-pointer"
            >
              <div className={`w-12 h-12 rounded-full flex items-center justify-center text-lg border ${cat.color} group-hover:scale-110 transition-transform`}>
                <i className={cat.icon} />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-slate-900 text-sm group-hover:text-[#15803d] transition-colors font-[Outfit]">
                  {cat.name}
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  {cat.count}
                </span>
              </div>
            </a>
          ))}
        </div>

        {/* Mobile Layout (Row of 4 small circular icons with labels below them) */}
        <div className="sm:hidden grid grid-cols-4 gap-2 pt-1">
          {categories.map((cat) => (
            <a
              key={cat.id}
              href={cat.href}
              onClick={(e) => handleClick(e, cat.id, cat.href)}
              className="flex flex-col items-center text-center group cursor-pointer"
            >
              <div className={`w-14 h-14 rounded-full flex items-center justify-center text-lg border ${cat.color} shadow-2xs group-hover:scale-105 transition-transform mb-1.5`}>
                <i className={cat.icon} />
              </div>
              <span className="text-[11px] font-bold text-slate-800 leading-tight font-[Outfit]">
                {cat.name}
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
};

export default CategoryTiles;
