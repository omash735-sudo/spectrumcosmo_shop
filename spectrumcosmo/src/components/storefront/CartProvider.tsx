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

function normalizeCartItem(raw: Record<string, unknown>): CartItem {
  const image = String(raw?.imageUrl ?? raw?.image_url ?? '');
  const rawId = raw?.id;
  const productId =
    raw?.productId ?? (typeof rawId === 'string' ? rawId.split('__')[0] : rawId);
  const variantId = raw?.variantId ?? null;
  const basePrice = Number(raw?.priceMwk ?? raw?.priceUsd ?? raw?.price_usd ?? 0);

  return {
    id: String(rawId ?? (variantId ? `${productId}__${variantId}` : productId ?? '')),
    productId: productId ? String(productId) : undefined,
    variantId: variantId ? String(variantId) : null,
    name: String(raw?.name ?? ''),
    image_url: image,
    imageUrl: image,
    priceMwk: Number.isFinite(basePrice) ? basePrice : 0,
    priceUsd: Number.isFinite(basePrice) ? basePrice : 0,
    quantity: Math.max(1, Math.floor(Number(raw?.quantity ?? 1) || 1)),
    selectedSize: (raw?.selectedSize as string | null | undefined) ?? null,
    selectedColor: (raw?.selectedColor as string | null | undefined) ?? null,
  };
}

function readLocalCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((entry) => normalizeCartItem((entry ?? {}) as Record<string, unknown>))
      : [];
  } catch {
    return [];
  }
}

function writeLocalCart(nextItems: CartItem[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextItems));
  } catch {
    // Ignore quota errors on restricted Android browsers
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);

  const itemsRef = useRef<CartItem[]>([]);
  itemsRef.current = items;

  const isSyncingRef = useRef(false);
  const lastSyncRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setIsLoggedIn(Boolean(data?.user));
      })
      .catch(() => {
        if (!cancelled) setIsLoggedIn(false);
      })
      .finally(() => {
        if (!cancelled) setAuthChecked(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const persistCart = useCallback(async (nextItems: CartItem[]) => {
    writeLocalCart(nextItems);
    lastSyncRef.current = Date.now();

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: nextItems }),
        signal: controller.signal,
      });
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        console.error('Failed to save cart to server:', err);
      }
    }
  }, []);

  useEffect(() => {
    if (!authChecked) return;
    let cancelled = false;

    const loadCart = async () => {
      const initialItems = readLocalCart();
      if (!cancelled && initialItems.length > 0 && itemsRef.current.length === 0) {
        setItems(initialItems);
        itemsRef.current = initialItems;
      }

      try {
        const res = await fetch('/api/cart', { cache: 'no-store' });
        if (res.ok && !cancelled) {
          const data = await res.json();
          const serverItems = Array.isArray(data?.items)
            ? data.items.map((entry: unknown) =>
                normalizeCartItem((entry ?? {}) as Record<string, unknown>)
              )
            : [];

          if (serverItems.length > 0) {
            setItems(serverItems);
            itemsRef.current = serverItems;
            writeLocalCart(serverItems);
            lastSyncRef.current = Date.now();
          } else if (initialItems.length > 0 && !isLoggedIn) {
            void persistCart(initialItems);
          }
        }
      } catch (err) {
        console.error('Failed to load cart:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadCart();
    return () => {
      cancelled = true;
    };
  }, [authChecked, isLoggedIn, persistCart]);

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
        const serverItems = Array.isArray(data?.items)
          ? data.items.map((entry: unknown) =>
              normalizeCartItem((entry ?? {}) as Record<string, unknown>)
            )
          : [];
        const currentItems = itemsRef.current;

        if (currentItems.length > 0 && serverItems.length === 0) return;
        if (serverItems.length === 0) return;

        const currentStr = JSON.stringify(currentItems);
        const serverStr = JSON.stringify(serverItems);
        if (currentStr !== serverStr) {
          setItems(serverItems);
          itemsRef.current = serverItems;
          writeLocalCart(serverItems);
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
      const nextItems = readLocalCart();
      setItems(nextItems);
      itemsRef.current = nextItems;
      lastSyncRef.current = Date.now();
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const commitCart = useCallback(
    (nextItems: CartItem[]) => {
      itemsRef.current = nextItems;
      setItems(nextItems);
      void persistCart(nextItems);
    },
    [persistCart]
  );

  const addItem = useCallback(
    (item: AddCartItemInput, qty = 1) => {
      const safeQty = Math.max(1, Math.floor(Number(qty) || 1));
      const normalized = normalizeCartItem(item as Record<string, unknown>);
      const prev = itemsRef.current;
      const existing = prev.find((i) => i.id === normalized.id);
      const nextItems = existing
        ? prev.map((i) =>
            i.id === normalized.id ? { ...i, quantity: i.quantity + safeQty } : i
          )
        : [...prev, { ...normalized, quantity: safeQty }];
      commitCart(nextItems);
    },
    [commitCart]
  );

  const removeItem = useCallback(
    (id: string) => {
      const nextItems = itemsRef.current.filter((i) => i.id !== id);
      commitCart(nextItems);
    },
    [commitCart]
  );

  const updateQty = useCallback(
    (id: string, qty: number) => {
      const safeQty = Math.floor(Number(qty));
      if (!Number.isFinite(safeQty) || safeQty < 1) return;
      const nextItems = itemsRef.current.map((i) =>
        i.id === id ? { ...i, quantity: safeQty } : i
      );
      commitCart(nextItems);
    },
    [commitCart]
  );

  const clearCart = useCallback(() => {
    commitCart([]);
  }, [commitCart]);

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
