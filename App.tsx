import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import TrustBanner from './components/TrustBanner';
import CategoryTiles from './components/CategoryTiles';
import Products from './components/Products';
import FarmStoryAndDelivery from './components/FarmStoryAndDelivery';
import Footer from './components/Footer';
import MobileBottomBar from './components/MobileBottomBar';
import CartDrawer from './components/CartDrawer';
import NutriBot from './components/NutriBot';
import { Product, CartItem } from './types';

// Scroll to Hash / Top Helper
const ScrollToHash: React.FC = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const id = hash.replace('#', '');
      const element = document.getElementById(id);
      if (element) {
        const timer = setTimeout(() => {
          element.scrollIntoView({ behavior: 'smooth' });
        }, 150);
        return () => clearTimeout(timer);
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [pathname, hash]);

  return null;
};

// ── Main App Component ───────────────────────────────────────────
const App: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [pincode, setPincode] = useState('411001');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string | null>(null);

  // Cart Management
  const handleAddToCart = (product: Product, selectedWeight?: string) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1, selectedWeight }];
    });
  };

  const handleUpdateQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const handleRemoveItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleScrollToCategories = () => {
    const el = document.getElementById('categories');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 300, behavior: 'smooth' });
    }
  };

  return (
    <BrowserRouter>
      <ScrollToHash />
      <div className="min-h-screen bg-[#faf9f5] text-slate-900 font-sans pb-16 md:pb-0 flex flex-col justify-between">
        <div>
          {/* ── 1. HEADER (Logo, Pincode, Search, Log in, Cart) ────── */}
          <Navbar
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            cartCount={totalCartCount}
            onOpenCart={() => setIsCartOpen(true)}
            pincode={pincode}
            setPincode={setPincode}
          />

          {/* ── 2. SLIM BANNER (One line, 4 trust points) ──────────── */}
          <TrustBanner />

          <Routes>
            {/* ── Home Page with sections in exact wireframe order ──── */}
            <Route
              path="/"
              element={
                <main>
                  {/* ── 3. SHOP BY CATEGORY TILES ────────────────────── */}
                  <div id="categories">
                    <CategoryTiles onSelectCategory={(cat) => setFilterCategory(cat)} />
                  </div>

                  {/* ── 4, 5, 6, 7, 8. PRODUCT GRIDS & INFO STRIPS ──── */}
                  <Products
                    searchQuery={searchQuery}
                    cart={cart}
                    onAddToCart={handleAddToCart}
                    onUpdateQuantity={handleUpdateQuantity}
                    filterCategory={filterCategory}
                    onClearFilter={() => setFilterCategory(null)}
                  />

                  {/* ── 9. FARM STORY, HOW DELIVERY WORKS, REVIEWS & FAQ ── */}
                  <div id="questions">
                    <FarmStoryAndDelivery />
                  </div>
                </main>
              }
            />

            {/* ── Shop Page ────────────────────────────────────────── */}
            <Route
              path="/shop"
              element={
                <main className="py-6">
                  <div id="categories">
                    <CategoryTiles onSelectCategory={(cat) => setFilterCategory(cat)} />
                  </div>
                  <Products
                    searchQuery={searchQuery}
                    cart={cart}
                    onAddToCart={handleAddToCart}
                    onUpdateQuantity={handleUpdateQuantity}
                    filterCategory={filterCategory}
                    onClearFilter={() => setFilterCategory(null)}
                  />
                </main>
              }
            />
          </Routes>
        </div>

        {/* ── 10. FOOTER ─────────────────────────────────────────── */}
        <Footer />

        {/* ── 11. MOBILE BOTTOM TAB BAR ──────────────────────────── */}
        <MobileBottomBar
          cartCount={totalCartCount}
          onOpenCart={() => setIsCartOpen(true)}
          onOpenCategories={handleScrollToCategories}
        />

        {/* ── 12. CART DRAWER (WhatsApp Checkout) ────────────────── */}
        <CartDrawer
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          cart={cart}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveItem}
          pincode={pincode}
        />

        {/* ── AI NUTRITION BOT (Floating Widget) ──────────────────── */}
        {/* <NutriBot /> */}
      </div>
    </BrowserRouter>
  );
};

export default App;
