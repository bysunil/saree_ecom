"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { apiFetch, getToken, setToken } from "@/lib/api";

export interface User {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  role: "CUSTOMER" | "DESIGNER" | "OPS_ADMIN" | "SUPER_ADMIN";
  age_verified?: boolean;
  terms_accepted_at?: string | null;
  privacy_policy_version?: string | null;
  marketing_opt_in?: boolean;
  deletion_requested_at?: string | null;
}

export interface CartItem {
  productId: string;
  slug: string;
  title: string;
  weaveType: string;
  weaverName: string;
  price: number;
  imageUrl: string;
  expiresAt?: number | null;
  stockQty?: number;
  available?: boolean;
  inCartCount?: number;
  quantity?: number;
}

interface StoreContextValue {
  user: User | null;
  loadingUser: boolean;
  cart: CartItem[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  openCouponsView: boolean;
  setOpenCouponsView: (open: boolean) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  reserveAndAddToCart: (item: Omit<CartItem, "expiresAt">) => Promise<void>;
  updateCartQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => Promise<void>;
  clearCartLocal: () => void;
  appliedCoupon: string | null;
  setAppliedCoupon: (code: string | null) => void;
  wishlistIds: string[];
  toggleWishlist: (productId: string) => Promise<boolean>;
  toast: { id: number; message: string } | null;
  showToast: (message: string) => void;
  nowEpoch: number;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [appliedCoupon, setAppliedCouponState] = useState<string | null>(null);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openCouponsView, setOpenCouponsView] = useState(false);

  const showToast = useCallback((message: string) => {
    const id = Date.now();
    setToast({ id, message });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 2600);
  }, []);
  const [nowEpoch, setNowEpoch] = useState(() => Math.floor(Date.now() / 1000));

  // 1-second tick for live timers if needed
  useEffect(() => {
    const id = setInterval(() => {
      setNowEpoch(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Persist cart & applied coupon in localStorage across refreshes
  useEffect(() => {
    try {
      const saved = localStorage.getItem("kalyani_cart");
      if (saved) {
        const parsed: CartItem[] = JSON.parse(saved);
        setCart(parsed);
      }
      const savedCoupon = localStorage.getItem("kalyani_coupon");
      if (savedCoupon) {
        setAppliedCouponState(savedCoupon);
      }
    } catch {
      // ignore
    }
  }, []);

  const setAppliedCoupon = useCallback((code: string | null) => {
    const clean = code ? code.trim().toUpperCase() : null;
    setAppliedCouponState(clean);
    try {
      if (clean) {
        localStorage.setItem("kalyani_coupon", clean);
      } else {
        localStorage.removeItem("kalyani_coupon");
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("kalyani_cart", JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  const refreshCart = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    try {
      const serverCart = await apiFetch<CartItem[]>("/cart");
      setCart((prev) => {
        const qtyMap = new Map(prev.map((i) => [i.productId, i.quantity ?? 1]));
        return serverCart.map((item) => {
          const prevQty = qtyMap.get(item.productId) ?? 1;
          const maxQty =
            item.available === false
              ? 1
              : item.stockQty !== undefined && item.stockQty > 0
              ? item.stockQty
              : 1;
          return {
            ...item,
            quantity: Math.min(Math.max(1, prevQty), maxQty),
          };
        });
      });
    } catch {
      // ignore if offline
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setWishlistIds([]);
      return;
    }
    try {
      const ids = await apiFetch<string[]>("/wishlist/ids");
      setWishlistIds(ids);
    } catch {
      // ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setWishlistIds([]);
      setLoadingUser(false);
      return;
    }
    try {
      const me = await apiFetch<User>("/auth/me");
      setUser(me);
      await Promise.all([refreshCart(), refreshWishlist()]);
    } catch {
      setToken(null);
      setUser(null);
      setWishlistIds([]);
    } finally {
      setLoadingUser(false);
    }
  }, [refreshCart, refreshWishlist]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setToken(null);
    setUser(null);
    setCart([]);
    setAppliedCoupon(null);
    setWishlistIds([]);
  };

  const toggleWishlist = async (productId: string): Promise<boolean> => {
    if (!user) return false;
    const exists = wishlistIds.includes(productId);
    setWishlistIds((prev) =>
      exists ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
    showToast(exists ? "Removed from Wishlist" : "Added to Wishlist");
    try {
      await apiFetch(`/wishlist/${productId}`, {
        method: exists ? "DELETE" : "POST",
      });
    } catch {
      // revert on error
      setWishlistIds((prev) =>
        exists ? [...prev, productId] : prev.filter((id) => id !== productId)
      );
      showToast("Could not update wishlist. Please retry.");
    }
    return true;
  };

  const reserveAndAddToCart = async (item: Omit<CartItem, "expiresAt">) => {
    const previousCart = cart;
    const existing = cart.find((i) => i.productId === item.productId);
    const maxQty =
      item.stockQty !== undefined && item.stockQty > 0 ? item.stockQty : 1;
    const nextQty = existing
      ? Math.min((existing.quantity ?? 1) + 1, maxQty)
      : 1;

    // Optimistic UI update
    setCart((prev) => [
      ...prev.filter((i) => i.productId !== item.productId),
      { ...item, expiresAt: null, available: true, quantity: nextQty },
    ]);
    showToast(
      existing && (existing.quantity ?? 1) >= maxQty
        ? `Only ${maxQty} available in stock`
        : "Added to Cart"
    );

    try {
      const res = await apiFetch<{ expires_at?: number | null; in_cart_count?: number }>(
        "/cart/reserve",
        {
          method: "POST",
          body: JSON.stringify({ product_id: item.productId }),
        }
      );
      setCart((prev) =>
        prev.map((i) =>
          i.productId === item.productId
            ? {
                ...i,
                expiresAt: res.expires_at ?? null,
                inCartCount: res.in_cart_count ?? i.inCartCount,
              }
            : i
        )
      );
    } catch (err) {
      setCart(previousCart);
      showToast("Could not add to bag. Please retry.");
      throw err;
    }
  };

  const updateCartQuantity = (productId: string, nextQty: number) => {
    const target = cart.find((i) => i.productId === productId);
    if (!target) return;
    if (target.available === false) {
      showToast("This item is currently sold out.");
      return;
    }
    const maxQty =
      target.stockQty !== undefined && target.stockQty > 0 ? target.stockQty : 1;
    if (nextQty > maxQty) {
      showToast(
        maxQty === 1 ? "Only 1 piece available in stock." : `Only ${maxQty} available in stock.`
      );
      return;
    }
    const clamped = Math.max(1, nextQty);
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantity: clamped } : i))
    );
  };

  const removeFromCart = async (productId: string) => {
    const previousCart = cart;
    // Optimistic removal
    setCart((prev) => prev.filter((i) => i.productId !== productId));
    try {
      await apiFetch(`/cart/release/${productId}`, { method: "DELETE" });
    } catch {
      setCart(previousCart);
      showToast("Could not remove item. Please retry.");
    }
  };

  const clearCartLocal = () => {
    setCart([]);
    setAppliedCoupon(null);
  };

  return (
    <StoreContext.Provider
      value={{
        user,
        loadingUser,
        cart,
        drawerOpen,
        setDrawerOpen,
        openCouponsView,
        setOpenCouponsView,
        refreshUser,
        logout,
        reserveAndAddToCart,
        updateCartQuantity,
        removeFromCart,
        clearCartLocal,
        appliedCoupon,
        setAppliedCoupon,
        wishlistIds,
        toggleWishlist,
        toast,
        showToast,
        nowEpoch,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
