"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X, ShoppingBag, Trash2, ArrowRight } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatINR } from "@/lib/api";

export function CartDrawer() {
  const pathname = usePathname();
  const { cart, drawerOpen, setDrawerOpen, removeFromCart } = useStore();
  const [topOffset, setTopOffset] = useState(64);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname, setDrawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const syncTop = () => {
      const header = document.querySelector("header");
      if (header) {
        setTopOffset(Math.round(header.getBoundingClientRect().bottom));
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    syncTop();
    window.addEventListener("resize", syncTop);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", syncTop);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen, cart.length, setDrawerOpen]);

  if (!drawerOpen) return null;

  const subtotal = cart.reduce((sum, item) => sum + item.price, 0);

  return (
    <div
      style={{ top: `${topOffset}px` }}
      role="dialog"
      aria-modal="true"
      aria-label="Your Heritage Bag"
      className="fixed inset-x-0 bottom-0 z-40 flex justify-end bg-charcoal-ink/50 backdrop-blur-sm"
    >
      <div className="w-full max-w-md bg-ivory-silk h-full flex flex-col border-l border-antique-gold/50 ">
        <div className="p-5 border-b border-antique-gold/30 flex items-center justify-between bg-sandstone-card">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
              Your Heritage Bag
            </h2>
            <p className="text-xs text-charcoal-ink/70">
              Limited-loom weaves — complete checkout before stock runs out
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close bag"
            className="p-2 rounded-full hover:bg-ivory-silk"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.length === 0 ? (
            <div className="text-center py-16">
              <p className="font-serif text-xl text-charcoal-ink/80 mb-2">
                Your bag is currently empty
              </p>
              <p className="text-sm text-charcoal-ink/60 mb-6">
                Explore our limited-edition Kanchipuram and Banarasi looms.
              </p>
              <Link
                href="/collections"
                onClick={() => setDrawerOpen(false)}
                className="inline-block px-6 py-2.5 bg-kanjeevaram-maroon text-ivory-silk text-sm font-medium rounded"
              >
                Explore Collections
              </Link>
            </div>
          ) : (
            cart.map((item) => (
                <div
                  key={item.productId}
                  className="p-3 bg-sandstone-card border border-antique-gold/40 rounded-sm flex gap-3"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    className="w-20 h-24 object-cover rounded border border-antique-gold/30"
                  />
                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/products/${item.slug}`}
                      onClick={() => setDrawerOpen(false)}
                      className="font-serif text-base font-semibold text-charcoal-ink hover:text-kanjeevaram-maroon line-clamp-1"
                    >
                      {item.title}
                    </Link>
                    <p className="text-xs text-charcoal-ink/70">{item.weaverName}</p>
                    <p className="text-sm font-semibold text-kanjeevaram-maroon tabular-nums mt-1">
                      {formatINR(item.price)}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      {item.available === false ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-error bg-error/10 px-2 py-0.5 rounded">
                          Sold Out
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-kanjeevaram-maroon bg-kanjeevaram-maroon/10 px-2 py-0.5 rounded">
                          <ShoppingBag className="w-3 h-3" />
                          {item.stockQty !== undefined && item.stockQty < 10
                            ? `${item.stockQty} left`
                            : "In your bag"}
                        </span>
                      )}
                      <button
                        onClick={() => removeFromCart(item.productId)}
                        className="text-xs text-muted-bronze hover:text-error flex items-center gap-1 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-5 border-t border-antique-gold/30 bg-sandstone-card space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-charcoal-ink/70">Estimated Subtotal (excl. GST)</span>
              <span className="font-semibold tabular-nums">{formatINR(subtotal)}</span>
            </div>
            <Link
              href="/checkout"
              onClick={() => setDrawerOpen(false)}
              className="w-full py-3 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium text-sm flex items-center justify-center gap-2 hover:bg-kanjeevaram-maroon/90 transition"
            >
              Proceed to Checkout
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
