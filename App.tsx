import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import TrustBanner from './components/TrustBanner';
import CategoryTiles from './components/CategoryTiles';
import Products from './components/Products';
import FarmStoryAndDelivery from './components/FarmStoryAndDelivery';
import Footer from './components/Footer';
import MobileBottomBar from './components/MobileBottomBar';
import CartDrawer from './components/CartDrawer';
import { Product, ProductVariant, CartItem } from './types';
import { fetchProducts } from './lib/shop';
import { CustomerProvider, PastOrder } from './lib/customer';
import { reorderItems, mergeIntoCart } from './lib/reorder';
import AccountPage from './components/AccountPage';
import ReorderStrip from './components/ReorderStrip';

// Loaded only when someone opens /admin, so customers never download it.
const AdminPage = lazy(() => import('./components/admin/AdminPage'));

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

// ── Customer shop (/ and /shop) ──────────────────────────────────
const Storefront: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [pincode, setPincode] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProducts = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    fetchProducts()
      .then(setProducts)
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Unknown error'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(loadProducts, [loadProducts]);

  // Cart Management: one line per pack size
  const handleAddToCart = (product: Product, variant: ProductVariant) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.variant.id === variant.id);
      if (existing) {
        return prev.map((item) =>
          item.variant.id === variant.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, variant, quantity: 1 }];
    });
  };

  const handleUpdateQuantity = (variantId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.variant.id === variantId ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (variantId: string) => {
    setCart((prev) => prev.filter((item) => item.variant.id !== variantId));
  };

  // "Order again": put a past order back in the cart at today's prices.
  const handleOrderAgain = (order: PastOrder) => {
    const { items, unavailable } = reorderItems(order, products);
    setCart((prev) => mergeIntoCart(prev, items));
    setCartNotice(
      unavailable.length
        ? `Not available today, so not added: ${unavailable.join(', ')}.`
        : null
    );
    setIsCartOpen(true);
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

  const productGrid = (
    <Products
      products={products}
      loading={loading}
      loadError={loadError}
      onRetry={loadProducts}
      searchQuery={searchQuery}
      cart={cart}
      onAddToCart={handleAddToCart}
      onUpdateQuantity={handleUpdateQuantity}
      filterCategory={filterCategory}
      onClearFilter={() => setFilterCategory(null)}
    />
  );

  return (
    <div className="min-h-screen bg-[#faf9f5] text-slate-900 font-sans pb-16 md:pb-0 flex flex-col justify-between">
      <div>
        <Navbar
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          cartCount={totalCartCount}
          onOpenCart={() => setIsCartOpen(true)}
          pincode={pincode}
          setPincode={setPincode}
        />

        <TrustBanner />

        <Routes>
          <Route
            path="/"
            element={
              <main>
                <ReorderStrip onOrderAgain={handleOrderAgain} />
                <div id="categories">
                  <CategoryTiles onSelectCategory={(cat) => setFilterCategory(cat)} />
                </div>
                {productGrid}
                <div id="questions">
                  <FarmStoryAndDelivery />
                </div>
              </main>
            }
          />
          <Route
            path="/shop"
            element={
              <main className="py-6">
                <ReorderStrip onOrderAgain={handleOrderAgain} />
                <div id="categories">
                  <CategoryTiles onSelectCategory={(cat) => setFilterCategory(cat)} />
                </div>
                {productGrid}
              </main>
            }
          />
          <Route path="/account" element={<AccountPage onOrderAgain={handleOrderAgain} />} />
        </Routes>
      </div>

      <Footer />

      <MobileBottomBar
        cartCount={totalCartCount}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenCategories={handleScrollToCategories}
      />

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => {
          setIsCartOpen(false);
          setCartNotice(null);
        }}
        cart={cart}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onOrderPlaced={() => {
          setCart([]);
          setCartNotice(null);
        }}
        notice={cartNotice}
      />
    </div>
  );
};

// ── Main App Component ───────────────────────────────────────────
const App: React.FC = () => (
  <BrowserRouter>
    <ScrollToHash />
    <Routes>
      <Route
        path="/admin/*"
        element={
          <Suspense fallback={<p className="p-8 text-center text-sm text-slate-500">Loading admin...</p>}>
            <AdminPage />
          </Suspense>
        }
      />
      <Route
        path="/*"
        element={
          <CustomerProvider>
            <Storefront />
          </CustomerProvider>
        }
      />
    </Routes>
  </BrowserRouter>
);

export default App;
