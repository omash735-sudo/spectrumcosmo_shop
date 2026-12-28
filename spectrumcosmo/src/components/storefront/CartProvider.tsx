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
  priceUsd: number;
  quantity: number;
  selectedSize?: string | null;
  selectedColor?: string | null;
};

export type AddCartItemInput = Omit<CartItem, 'quantity'>;

type CartContextType = {
  items: CartItem[];
  addItem: (item: AddCartItemInput, qty?: number) => void;
  removeItem: (id: string) => void;
  updateQty: (id: string, qty: number) => void;
  updateQuantity: (id: string, qty: number) => void;
  clearCart: () => void;
  totalItems: number;
  subtotalUsd: number;
  isLoading: boolean;
};

const CartContext = createContext<CartContextType | null>(null);
const STORAGE_KEY = 'spectrumcosmo_cart';
const SYNC_INTERVAL_MS = 30000;

function normalizeCartItem(raw: any): CartItem {
  const image = raw?.imageUrl ?? raw?.image_url ?? '';
  const productId = raw?.productId ?? (typeof raw?.id === 'string' ? raw.id.split('__')[0] : raw?.id);
  const variantId = raw?.variantId ?? null;
  return {
    id: String(raw?.id ?? (variantId ? `${productId}__${variantId}` : productId)),
    productId: productId ? String(productId) : undefined,
    variantId: variantId ? String(variantId) : null,
    name: String(raw?.name ?? ''),
    image_url: image,
    imageUrl: image,
    priceUsd: Number(raw?.priceUsd ?? raw?.price_usd ?? 0),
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
  const lastSyncRef = useRef<number>(Date.now());
  const localItemsRef = useRef<CartItem[]>([]);

  useEffect(() => {
    localItemsRef.current = items;
  }, [items]);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setIsLoggedIn(!!data?.user))
      .catch(() => setIsLoggedIn(false));
  }, []);

  useEffect(() => {
    const loadCart = async () => {
      try {
        const localCart = localStorage.getItem(STORAGE_KEY);
        let initialItems: CartItem[] = [];

        if (localCart) {
          const parsed = JSON.parse(localCart);
          initialItems = Array.isArray(parsed) ? parsed.map(normalizeCartItem) : [];
          setItems(initialItems);
        }

        const res = await fetch('/api/cart', { cache: 'no-store' });

        if (res.ok) {
          const data = await res.json();
          const serverItems = Array.isArray(data.items)
            ? data.items.map(normalizeCartItem)
            : [];

          if (serverItems.length > 0) {
            setItems(serverItems);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(serverItems));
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
        setIsLoading(false);
      }
    };

    loadCart();
  }, [isLoggedIn]);

  const saveCart = useCallback(async (newItems: CartItem[], skipSyncRef = false) => {
    setItems(newItems);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newItems));

    if (!skipSyncRef) {
      lastSyncRef.current = Date.now();
    }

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

    const syncWithServer = async () => {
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

        if (currentItems.length > 0 && serverItems.length === 0) {
          return;
        }

        const currentStr = JSON.stringify(currentItems);
        const serverStr = JSON.stringify(serverItems);

        if (currentStr !== serverStr) {
          setItems(serverItems);
          localStorage.setItem(STORAGE_KEY, serverStr);
        }
      } catch (err) {
        console.error('Sync error:', err);
      } finally {
        isSyncingRef.current = false;
      }
    };

    const interval = setInterval(syncWithServer, SYNC_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setTimeout(async () => {
          if (isSyncingRef.current) return;
          if (Date.now() - lastSyncRef.current < 3000) return;

          isSyncingRef.current = true;
          try {
            const res = await fetch('/api/cart', { cache: 'no-store' });
            if (res.ok) {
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
                localStorage.setItem(STORAGE_KEY, serverStr);
              }
            }
          } catch (err) {
            console.error('Visibility sync error:', err);
          } finally {
            isSyncingRef.current = false;
            lastSyncRef.current = Date.now();
          }
        }, 100);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isLoggedIn]);

  const addItem = useCallback(
    (item: AddCartItemInput, qty = 1) => {
      const normalized = normalizeCartItem(item);
      setItems((prev) => {
        const existing = prev.find((i) => i.id === normalized.id);
        const newItems = existing
          ? prev.map((i) =>
              i.id === normalized.id ? { ...i, quantity: i.quantity + qty } : i
            )
          : [...prev, { ...normalized, quantity: Math.max(1, qty) }];
        saveCart(newItems, true);
        return newItems;
      });
    },
    [saveCart]
  );

  const removeItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const newItems = prev.filter((i) => i.id !== id);
        saveCart(newItems, true);
        return newItems;
      });
    },
    [saveCart]
  );

  const updateQty = useCallback(
    (id: string, qty: number) => {
      if (qty < 1) return;
      setItems((prev) => {
        const newItems = prev.map((i) => (i.id === id ? { ...i, quantity: qty } : i));
        saveCart(newItems, true);
        return newItems;
      });
    },
    [saveCart]
  );

  const clearCart = useCallback(() => {
    setItems([]);
    saveCart([], true);
  }, [saveCart]);

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const subtotalUsd = useMemo(
    () => items.reduce((sum, item) => sum + item.priceUsd * item.quantity, 0),
    [items]
  );

  if (isLoading) {
    return null;
  }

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
        subtotalUsd,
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
