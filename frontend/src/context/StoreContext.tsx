"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { apiFetch, getToken, setToken } from "@/lib/api";

export interface User {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  role: "CUSTOMER" | "DESIGNER" | "OPS_ADMIN" | "SUPER_ADMIN";
}

export interface CartItem {
  productId: string;
  slug: string;
  title: string;
  weaveType: string;
  weaverName: string;
  price: number;
  imageUrl: string;
  expiresAt: number; // unix epoch seconds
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

  // 1-second tick for live 04:59 countdown timer
  useEffect(() => {
    const id = setInterval(() => {
      const current = Math.floor(Date.now() / 1000);
      setNowEpoch(current);
      setCart((prev) => prev.filter((item) => item.expiresAt > current));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Persist cart in localStorage across refreshes
  useEffect(() => {
    try {
      const saved = localStorage.getItem("kalyani_cart");
      if (saved) {
        const parsed: CartItem[] = JSON.parse(saved);
        const current = Math.floor(Date.now() / 1000);
        setCart(parsed.filter((i) => i.expiresAt > current));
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
      const current = Math.floor(Date.now() / 1000);
      setCart(serverCart.filter((i) => i.expiresAt > current));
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
    }
    return true;
  };

  const reserveAndAddToCart = async (item: Omit<CartItem, "expiresAt">) => {
    const res = await apiFetch<{ expires_at: number }>("/cart/reserve", {
      method: "POST",
      body: JSON.stringify({ product_id: item.productId }),
    });
    setCart((prev) => {
      const filtered = prev.filter((i) => i.productId !== item.productId);
      return [...filtered, { ...item, expiresAt: res.expires_at }];
    });
    showToast("Added to Cart (5-Min Hold)");
  };

  const removeFromCart = async (productId: string) => {
    try {
      await apiFetch(`/cart/release/${productId}`, { method: "DELETE" });
    } catch {
      // ignore if already expired
    }
    setCart((prev) => prev.filter((i) => i.productId !== productId));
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
