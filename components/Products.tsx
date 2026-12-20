import React from 'react';
import { PRODUCTS } from '../constants';
import { Product, CartItem } from '../types';
import ProductCard from './ProductCard';
import MicrogreensInfoStrip from './MicrogreensInfoStrip';
import SubscriptionStrip from './SubscriptionStrip';

interface ProductsProps {
  searchQuery: string;
  cart: CartItem[];
  onAddToCart: (product: Product, selectedWeight?: string) => void;
  onUpdateQuantity: (productId: string, delta: number) => void;
  filterCategory?: string | null;
  onClearFilter?: () => void;
}

export const Products: React.FC<ProductsProps> = ({
  searchQuery,
  cart,
  onAddToCart,
  onUpdateQuantity,
  filterCategory = null,
  onClearFilter,
}) => {
  // Helper to get cart quantity for a product
  const getQuantity = (id: string) => {
    const item = cart.find((i) => i.product.id === id);
    return item ? item.quantity : 0;
  };

  // Filter products by search query if active
  const searchNormalized = searchQuery.trim().toLowerCase();
  const searchResults = searchNormalized
    ? PRODUCTS.filter(
        (p) =>
          p.name.toLowerCase().includes(searchNormalized) ||
          p.description.toLowerCase().includes(searchNormalized) ||
          p.category.toLowerCase().includes(searchNormalized) ||
          (p.benefits && p.benefits.some((b) => b.toLowerCase().includes(searchNormalized)))
      )
    : null;

  // Categorized product groups
  const vegetableProducts = PRODUCTS.filter((p) => p.category === 'vegetables');
  const microgreenProducts = PRODUCTS.filter((p) => p.category === 'microgreens');
  const fruitProducts = PRODUCTS.filter((p) => p.category === 'fruits');
  const dryfruitProducts = PRODUCTS.filter((p) => p.category === 'dryfruits');

  // If a category filter is active (from clicking "View all" or category tile)
  const singleCategoryProducts = filterCategory
    ? filterCategory === 'vegetables' || filterCategory === 'cut-vegetables'
      ? vegetableProducts
      : filterCategory === 'microgreens'
      ? microgreenProducts
      : filterCategory === 'fruits'
      ? fruitProducts
      : filterCategory === 'dryfruits'
      ? dryfruitProducts
      : PRODUCTS
    : null;

  return (
    <div className="py-2">
      {/* ── Search Active View ─────────────────────────────────── */}
      {searchResults !== null && (
        <section className="py-6 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-4 text-left">
            <div>
              <h2 className="text-lg sm:text-xl font-serif font-bold text-slate-900">
                Search Results for "{searchQuery}"
              </h2>
              <p className="text-xs text-slate-500">
                Showing {searchResults.length} matching product{searchResults.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {searchResults.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 my-4">
              <i className="fa-solid fa-magnifying-glass text-3xl text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-700 font-[Outfit]">No products found</p>
              <p className="text-xs text-slate-400 mt-1">
                Try searching for "tomato", "bhendi", "mango", "kaju", or "radish".
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {searchResults.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  quantityInCart={getQuantity(product.id)}
                  onAddToCart={onAddToCart}
                  onUpdateQuantity={onUpdateQuantity}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── Single Filtered Category View (e.g. from "View all") ── */}
      {searchResults === null && singleCategoryProducts !== null && (
        <section className="py-6 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-left">
          <div className="flex items-center justify-between mb-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#15803d] font-[Outfit]">
                Category View
              </span>
              <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 capitalize">
                {filterCategory}
              </h2>
            </div>
            {onClearFilter && (
              <button
                onClick={onClearFilter}
                className="text-xs font-bold text-[#15803d] hover:text-[#166534] underline underline-offset-4 font-[Outfit]"
              >
                Back to All Sections
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {singleCategoryProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                quantityInCart={getQuantity(product.id)}
                onAddToCart={onAddToCart}
                onUpdateQuantity={onUpdateQuantity}
              />
            ))}
          </div>
        </section>
      )}

      {/* ── Default Homepage Sections in Exact Wireframe Order ─── */}
      {searchResults === null && singleCategoryProducts === null && (
        <>
          {/* ── SECTION 4: Fresh vegetables today ─────────────────── */}
          <section id="vegetables" className="py-6 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-4 text-left">
              <h2 className="text-lg sm:text-xl font-serif font-bold text-slate-900">
                Fresh vegetables today
              </h2>
              <a
                href="#vegetables"
                className="text-xs font-bold text-slate-900 hover:text-[#15803d] underline underline-offset-4 font-[Outfit]"
              >
                View all
              </a>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {vegetableProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  quantityInCart={getQuantity(product.id)}
                  onAddToCart={onAddToCart}
                  onUpdateQuantity={onUpdateQuantity}
                />
              ))}
            </div>
          </section>

          {/* ── SECTION 5: "What are microgreens?" Info Strip ─────── */}
          <MicrogreensInfoStrip />

          {/* ── SECTION 6: Microgreens ────────────────────────────── */}
          <section id="microgreens" className="py-6 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-4 text-left">
              <h2 className="text-lg sm:text-xl font-serif font-bold text-slate-900">
                Microgreens
              </h2>
              <a
                href="#microgreens"
                className="text-xs font-bold text-slate-900 hover:text-[#15803d] underline underline-offset-4 font-[Outfit]"
              >
                View all
              </a>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {microgreenProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  quantityInCart={getQuantity(product.id)}
                  onAddToCart={onAddToCart}
                  onUpdateQuantity={onUpdateQuantity}
                />
              ))}
            </div>
          </section>

          {/* ── SECTION 7: Weekly Microgreens Box Subscription Strip ─ */}
          <SubscriptionStrip />

          {/* ── SECTION 8: Fresh fruits ───────────────────────────── */}
          <section id="fruits" className="py-6 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-4 text-left">
              <h2 className="text-lg sm:text-xl font-serif font-bold text-slate-900">
                Fresh fruits
              </h2>
              <a
                href="#fruits"
                className="text-xs font-bold text-slate-900 hover:text-[#15803d] underline underline-offset-4 font-[Outfit]"
              >
                View all
              </a>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {fruitProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  quantityInCart={getQuantity(product.id)}
                  onAddToCart={onAddToCart}
                  onUpdateQuantity={onUpdateQuantity}
                />
              ))}
            </div>
          </section>

          {/* ── SECTION 9: Premium Dry Fruits ──────────────────────── */}
          <section id="dryfruits" className="py-6 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-4 text-left">
              <h2 className="text-lg sm:text-xl font-serif font-bold text-slate-900">
                Premium Dry Fruits
              </h2>
              <a
                href="#dryfruits"
                className="text-xs font-bold text-slate-900 hover:text-[#15803d] underline underline-offset-4 font-[Outfit]"
              >
                View all
              </a>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {dryfruitProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  quantityInCart={getQuantity(product.id)}
                  onAddToCart={onAddToCart}
                  onUpdateQuantity={onUpdateQuantity}
                />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export default Products;
