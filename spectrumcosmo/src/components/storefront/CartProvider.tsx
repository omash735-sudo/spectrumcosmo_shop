'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
} from 'react';

export type CartItem = {
  id: string;
  productId?: string;
  variantId?: string | null;
  name: string;
  image_url?: string;
  imageUrl?: string;
  priceMwk: number;
  /** @deprecated Alias for priceMwk during migration; represents MWK base unit. */
  priceUsd: number;
  quantity: number;
  selectedSize?: string | null;
  selectedColor?: string | null;
};

export type AddCartItemInput = Omit<CartItem, 'quantity' | 'priceMwk' | 'priceUsd'> & {
  priceMwk?: number;
  priceUsd?: number;
};

type CartContextType = {
  items: CartItem[];
  addItem: (item: AddCartItemInput, qty?: number) => void;
  removeItem: (id: string) => void;
  updateQty: (id: string, qty: number) => void;
  updateQuantity: (id: string, qty: number) => void;
  clearCart: () => void;
  totalItems: number;
  subtotalMwk: number;
  /** @deprecated Alias for subtotalMwk during migration. */
  subtotalUsd: number;
  isLoading: boolean;
};

const CartContext = createContext<CartContextType | null>(null);
const STORAGE_KEY = 'spectrumcosmo_cart';

function normalizeCartItem(raw: any): CartItem {
  const image = raw?.imageUrl ?? raw?.image_url ?? '';
  const productId =
    raw?.productId ?? (typeof raw?.id === 'string' ? raw.id.split('__')[0] : raw?.id);
  const variantId = raw?.variantId ?? null;
  const basePrice = Number(raw?.priceMwk ?? raw?.priceUsd ?? raw?.price_usd ?? 0);

  return {
    id: String(raw?.id ?? (variantId ? `${productId}__${variantId}` : productId)),
    productId: productId ? String(productId) : undefined,
    variantId: variantId ? String(variantId) : null,
    name: String(raw?.name ?? ''),
    image_url: image,
    imageUrl: image,
    priceMwk: basePrice,
    priceUsd: basePrice,
    quantity: Math.max(1, Number(raw?.quantity ?? 1)),
    selectedSize: raw?.selectedSize ?? null,
    selectedColor: raw?.selectedColor ?? null,
  };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const isSyncingRef = useRef(false);
  const lastSyncRef = useRef<number>(0);
  const localItemsRef = useRef<CartItem[]>([]);

  useEffect(() => {
    localItemsRef.current = items;
  }, [items]);

  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setIsLoggedIn(!!data?.user))
      .catch(() => setIsLoggedIn(false));
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadCart = async () => {
      let initialItems: CartItem[] = [];
      try {
        const localCart = localStorage.getItem(STORAGE_KEY);
        if (localCart) {
          const parsed = JSON.parse(localCart);
          initialItems = Array.isArray(parsed) ? parsed.map(normalizeCartItem) : [];
          if (!cancelled) setItems(initialItems);
        }
      } catch {
        // Ignore malformed local storage
      }

      try {
        const res = await fetch('/api/cart', { cache: 'no-store' });
        if (res.ok && !cancelled) {
          const data = await res.json();
          const serverItems = Array.isArray(data.items)
            ? data.items.map(normalizeCartItem)
            : [];

          if (serverItems.length > 0) {
            setItems(serverItems);
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(serverItems));
            } catch {
              // Ignore quota errors
            }
            lastSyncRef.current = Date.now();
          } else if (initialItems.length > 0 && !isLoggedIn) {
            await fetch('/api/cart', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ items: initialItems }),
            });
          }
        }
      } catch (err) {
        console.error('Failed to load cart:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadCart();
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn]);

  const persistCart = useCallback(async (newItems: CartItem[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newItems));
    } catch {
      // Ignore quota errors
    }
    lastSyncRef.current = Date.now();

    try {
      await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: newItems }),
      });
    } catch (err) {
      console.error('Failed to save cart to server:', err);
    }
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;

    const handleVisibilityChange = async () => {
      if (document.visibilityState !== 'visible') return;
      if (isSyncingRef.current) return;
      if (Date.now() - lastSyncRef.current < 5000) return;

      isSyncingRef.current = true;
      try {
        const res = await fetch('/api/cart', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const serverItems = Array.isArray(data.items)
          ? data.items.map(normalizeCartItem)
          : [];
        const currentItems = localItemsRef.current;

        if (currentItems.length > 0 && serverItems.length === 0) return;

        const currentStr = JSON.stringify(currentItems);
        const serverStr = JSON.stringify(serverItems);
        if (currentStr !== serverStr) {
          setItems(serverItems);
          try {
            localStorage.setItem(STORAGE_KEY, serverStr);
          } catch {
            // Ignore quota errors
          }
        }
      } catch (err) {
        console.error('Visibility sync error:', err);
      } finally {
        isSyncingRef.current = false;
        lastSyncRef.current = Date.now();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isLoggedIn]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      try {
        const parsed = event.newValue ? JSON.parse(event.newValue) : [];
        const nextItems = Array.isArray(parsed) ? parsed.map(normalizeCartItem) : [];
        setItems(nextItems);
        lastSyncRef.current = Date.now();
      } catch {
        // Ignore malformed cross-tab payload
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const addItem = useCallback(
    (item: AddCartItemInput, qty = 1) => {
      const normalized = normalizeCartItem(item);
      setItems((prev) => {
        const existing = prev.find((i) => i.id === normalized.id);
        const nextItems = existing
          ? prev.map((i) =>
              i.id === normalized.id ? { ...i, quantity: i.quantity + qty } : i
            )
          : [...prev, { ...normalized, quantity: Math.max(1, qty) }];
        void persistCart(nextItems);
        return nextItems;
      });
    },
    [persistCart]
  );

  const removeItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const nextItems = prev.filter((i) => i.id !== id);
        void persistCart(nextItems);
        return nextItems;
      });
    },
    [persistCart]
  );

  const updateQty = useCallback(
    (id: string, qty: number) => {
      if (qty < 1) return;
      setItems((prev) => {
        const nextItems = prev.map((i) => (i.id === id ? { ...i, quantity: qty } : i));
        void persistCart(nextItems);
        return nextItems;
      });
    },
    [persistCart]
  );

  const clearCart = useCallback(() => {
    setItems([]);
    void persistCart([]);
  }, [persistCart]);

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const subtotalMwk = useMemo(
    () => items.reduce((sum, item) => sum + item.priceMwk * item.quantity, 0),
    [items]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQty,
        updateQuantity: updateQty,
        clearCart,
        totalItems,
        subtotalMwk,
        subtotalUsd: subtotalMwk,
        isLoading,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
};
