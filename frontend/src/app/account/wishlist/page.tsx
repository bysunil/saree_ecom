"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, Trash2, Sparkles } from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";
import { useStore } from "@/context/StoreContext";

interface WishlistProduct {
  id: string;
  title: string;
  slug: string;
  weave_type: string;
  fabric: string;
  base_price: number;
  stock_qty: number;
  status: string;
  weaver?: { name: string; cluster_region: string } | null;
  media: { id: string; url: string; media_type: string }[];
}

export default function WishlistPage() {
  const router = useRouter();
  const { user, loadingUser, toggleWishlist } = useStore();
  const [items, setItems] = useState<WishlistProduct[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    apiFetch<WishlistProduct[]>("/wishlist")
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!loadingUser && !user) {
      router.push("/login?next=/account/wishlist");
      return;
    }
    if (user) load();
  }, [user, loadingUser, router]);

  const handleRemove = async (productId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== productId));
    await toggleWishlist(productId);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-antique-gold/30 pb-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon">
            My Wishlist
          </h1>
          <p className="text-xs text-muted-bronze mt-1">
            Your saved heritage sarees and curated weaves.
          </p>
        </div>
        <Link
          href="/collections"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon transition"
        >
          <Sparkles className="w-3.5 h-3.5 text-gold-shimmer" />
          Explore Collections
        </Link>
      </div>

      {loading ? (
        <p className="text-sm text-muted-bronze">Loading your wishlist...</p>
      ) : items.length === 0 ? (
        <div className="p-12 bg-sandstone-card border border-antique-gold/40 rounded-xl text-center space-y-3">
          <Heart className="w-8 h-8 text-kanjeevaram-maroon mx-auto" />
          <p className="font-serif text-2xl text-kanjeevaram-maroon">
            Your wishlist is empty
          </p>
          <p className="text-xs text-muted-bronze">
            Tap the heart icon on any saree to save it here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {items.map((p) => {
            const img =
              p.media?.[0]?.url ||
              "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80";
            const isArchived = p.status === "SOLD_ARCHIVE" || p.stock_qty === 0;
            return (
              <div
                key={p.id}
                className="bg-sandstone-card border border-antique-gold/40 rounded-lg overflow-hidden flex flex-col"
              >
                <Link
                  href={`/products/${p.slug}`}
                  className="relative aspect-[4/5] overflow-hidden bg-ivory-silk block"
                >
                  <img
                    src={img}
                    alt={p.title}
                    className={`w-full h-full object-cover hover:scale-105 transition duration-500 ${
                      isArchived ? "opacity-80 grayscale-[20%]" : ""
                    }`}
                  />
                  {(isArchived || p.stock_qty < 10) && (
                    <span
                      className={`absolute top-2 left-2 px-2 py-0.5 text-[10px] font-semibold rounded border ${
                        isArchived
                          ? "bg-charcoal-ink/90 text-antique-gold border-antique-gold"
                          : "bg-ivory-silk/95 text-kanjeevaram-maroon border-antique-gold"
                      }`}
                    >
                      {isArchived ? "Archived" : `${p.stock_qty} left`}
                    </span>
                  )}
                </Link>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-kanjeevaram-maroon font-medium truncate">
                      {p.weaver?.cluster_region || "Handloom"} &bull; {p.weave_type}
                    </p>
                    <Link
                      href={`/products/${p.slug}`}
                      className="font-serif text-base font-bold text-charcoal-ink hover:text-kanjeevaram-maroon line-clamp-2 block mt-0.5"
                    >
                      {p.title}
                    </Link>
                  </div>

                  <div className="pt-2 border-t border-antique-gold/25 flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-kanjeevaram-maroon tabular-nums">
                      {formatINR(p.base_price)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemove(p.id)}
                      title="Remove from wishlist"
                      aria-label="Remove from wishlist"
                      className="p-1.5 rounded border border-error/40 text-error hover:bg-error hover:text-on-error transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
