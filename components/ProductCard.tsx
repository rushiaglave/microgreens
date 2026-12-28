import React, { useState } from 'react';
import { Product, ProductVariant } from '../types';

interface ProductCardProps {
  product: Product;
  getQuantity: (variantId: string) => number;
  onAddToCart: (product: Product, variant: ProductVariant) => void;
  onUpdateQuantity: (variantId: string, delta: number) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  getQuantity,
  onAddToCart,
  onUpdateQuantity,
}) => {
  const [selectedId, setSelectedId] = useState<string | undefined>(product.variants[0]?.id);
  const selected = product.variants.find((v) => v.id === selectedId) ?? product.variants[0];
  const isAvailable = product.inStock && !!selected;
  const quantityInCart = selected ? getQuantity(selected.id) : 0;

  return (
    <div
      className="bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-500/50 hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-hidden group p-3.5 sm:p-4 text-left"
      style={{ minHeight: '340px' }}
    >
      <div>
        {/* Photo Container */}
        <div className="w-full aspect-[4/3] rounded-xl bg-[#f4f3ee] flex items-center justify-center p-3 relative overflow-hidden mb-3">
          {product.badge && (
            <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-white/95 text-emerald-800 border border-emerald-200 shadow-2xs font-[Outfit]">
              {product.badge}
            </span>
          )}
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            className={`w-full h-full object-contain transition-transform duration-300 group-hover:scale-105 ${
              !isAvailable ? 'opacity-40 grayscale' : ''
            }`}
          />
        </div>

        {/* Product Name */}
        <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug line-clamp-1 mb-2 font-[Outfit]">
          {product.name}
        </h3>

        {/* Pack sizes as pills; each has its own price */}
        {isAvailable && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {product.variants.map((variant) => {
              const isSelected = selected?.id === variant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setSelectedId(variant.id)}
                  aria-pressed={isSelected}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all ${
                    isSelected
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {variant.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Price & Action Row */}
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="flex flex-col">
          {selected && (
            <span className="text-base sm:text-lg font-bold text-slate-900 font-serif">
              ₹{selected.price}
            </span>
          )}
        </div>

        <div>
          {!isAvailable ? (
            <span className="inline-block text-[11px] font-semibold text-slate-400 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-center">
              Out of stock today
            </span>
          ) : quantityInCart > 0 ? (
            <div className="inline-flex items-center bg-[#15803d] text-white rounded-lg px-1.5 py-1 shadow-xs">
              <button
                type="button"
                onClick={() => onUpdateQuantity(selected.id, -1)}
                className="w-7 h-7 flex items-center justify-center font-bold text-base hover:bg-emerald-800 rounded transition-colors"
                aria-label={`Remove one ${selected.label}`}
              >
                -
              </button>
              <span className="px-2 font-bold text-sm min-w-[20px] text-center font-[Outfit]">
                {quantityInCart}
              </span>
              <button
                type="button"
                onClick={() => onUpdateQuantity(selected.id, 1)}
                className="w-7 h-7 flex items-center justify-center font-bold text-base hover:bg-emerald-800 rounded transition-colors"
                aria-label={`Add one more ${selected.label}`}
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAddToCart(product, selected)}
              className="px-4 py-2 bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold rounded-lg transition-all duration-200 shadow-xs hover:shadow-md font-[Outfit] min-h-[36px] flex items-center justify-center"
            >
              Add
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductCard;
