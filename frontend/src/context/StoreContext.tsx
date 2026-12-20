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
}

interface StoreContextValue {
  user: User | null;
  loadingUser: boolean;
  cart: CartItem[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  reserveAndAddToCart: (item: Omit<CartItem, "expiresAt">) => Promise<void>;
  removeFromCart: (productId: string) => Promise<void>;
  clearCartLocal: () => void;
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
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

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

  // Persist cart in localStorage across refreshes
  useEffect(() => {
    try {
      const saved = localStorage.getItem("kalyani_cart");
      if (saved) {
        const parsed: CartItem[] = JSON.parse(saved);
        setCart(parsed);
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
      setCart(serverCart);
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
    // Optimistic UI update
    setCart((prev) => [
      ...prev.filter((i) => i.productId !== item.productId),
      { ...item, expiresAt: null, available: true },
    ]);
    showToast("Added to Cart");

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
  };

  return (
    <StoreContext.Provider
      value={{
        user,
        loadingUser,
        cart,
        drawerOpen,
        setDrawerOpen,
        refreshUser,
        logout,
        reserveAndAddToCart,
        removeFromCart,
        clearCartLocal,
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
