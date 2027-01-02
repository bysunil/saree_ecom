"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";
import { OrderDetailView, ParentOrderDetail } from "@/components/OrderDetailView";

const ORDERS_BATCH_SIZE = 5;
const THUMB_CACHE_KEY = "sasilks_order_thumbs";

function getOrderSummaryStatus(order: ParentOrderDetail): string {
  const statuses = order.sub_orders.map((s) => s.status);
  if (statuses.length === 0) return order.payment_status;
  if (statuses.every((s) => s === "CANCELLED" || s === "REFUNDED")) return "CANCELLED";
  if (statuses.every((s) => s === "DELIVERED")) return "DELIVERED";
  if (statuses.some((s) => s === "SHIPPED")) return "IN TRANSIT";
  if (statuses.some((s) => s === "READY_FOR_PICKUP")) return "READY FOR PICKUP";
  return statuses[0].replaceAll("_", " ");
}

export default function MyOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<ParentOrderDetail[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const cacheOrderThumbs = (batch: ParentOrderDetail[]) => {
    try {
      const existing = JSON.parse(localStorage.getItem(THUMB_CACHE_KEY) || "{}") as Record<
        string,
        { image_url: string; slug: string; title: string }
      >;
      for (const ord of batch) {
        for (const so of ord.sub_orders) {
          const first = so.items[0];
          if (first) {
            existing[so.id] = {
              image_url: first.image_url || "",
              slug: first.slug || "",
              title: first.title,
            };
          }
        }
      }
      localStorage.setItem(THUMB_CACHE_KEY, JSON.stringify(existing));
    } catch {
      // ignore storage quota errors
    }
  };

  const fetchBatch = useCallback(async (offset: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const batch = await apiFetch<ParentOrderDetail[]>(
        `/orders?limit=${ORDERS_BATCH_SIZE}&offset=${offset}`
      );
      cacheOrderThumbs(batch);
      setHasMore(batch.length === ORDERS_BATCH_SIZE);
      setOrders((prev) => {
        const next = !append
          ? batch
          : [...prev, ...batch.filter((o) => !new Set(prev.map((p) => p.id)).has(o.id))];
        if (!append && next.length > 0) {
          setSelectedOrderId((curr) => curr ?? next[0].id);
        }
        return next;
      });
    } catch {
      if (!append) setOrders([]);
      setHasMore(false);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    fetchBatch(0, false);
  }, [fetchBatch]);

  useEffect(() => {
    if (!hasMore || loading || loadingMore) return;
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchBatch(orders.length, true);
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, orders.length, fetchBatch]);

  const handleSelectOrder = (orderId: string) => {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches) {
      setSelectedOrderId(orderId);
    } else {
      router.push(`/account/orders/${orderId}`);
    }
  };

  const selectedOrder =
    orders.find((o) => o.id === selectedOrderId) ?? orders[0] ?? null;

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-8 sm:py-10 space-y-6">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon">
          My Orders &amp; Shipments
        </h1>
        <p className="text-xs text-muted-bronze mt-1">
          Select an order to view full details, invoice, and Delhivery shipment tracking.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-muted-bronze">Loading your orders...</p>
      ) : orders.length === 0 ? (
        <div className="p-12 bg-sandstone-card border border-outline-subtle rounded-sm text-center">
          <p className="font-serif text-2xl text-kanjeevaram-maroon">No orders placed yet</p>
        </div>
      ) : (
        <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-stretch">
          {/* Left Pane (Desktop) / Full List (Mobile): Minimal Order Cards */}
          <div className="lg:col-span-5 min-w-0 space-y-3">
            {orders.map((order) => {
              const firstItem = order.sub_orders[0]?.items[0];
              const thumbUrl =
                firstItem?.image_url ||
                "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=300&q=80";
              const totalItems = order.sub_orders.reduce(
                (acc, so) => acc + so.items.reduce((s, it) => s + it.quantity, 0),
                0
              );
              const primaryTitle = firstItem?.title || "Handwoven Saree";
              const extraCount = totalItems > 1 ? totalItems - 1 : 0;
              const summaryStatus = getOrderSummaryStatus(order);
              const isSelected = selectedOrder?.id === order.id;

              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => handleSelectOrder(order.id)}
                  className={`w-full text-left p-4 rounded-sm border transition flex items-center justify-between gap-3 ${
                    isSelected
                      ? "bg-sandstone-card border-kanjeevaram-maroon ring-1 ring-kanjeevaram-maroon/20"
                      : "bg-sandstone-card border-outline-subtle hover:border-kanjeevaram-maroon/60 hover:bg-sandstone-card"
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={thumbUrl}
                      alt={primaryTitle}
                      className="w-12 h-16 rounded object-cover border border-outline-subtle shrink-0 bg-ivory-silk"
                    />
                    <div className="min-w-0">
                      <p className="font-serif text-base font-bold text-kanjeevaram-maroon truncate">
                        {primaryTitle}
                        {extraCount > 0 ? ` + ${extraCount} more` : ""}
                      </p>
                      <p className="text-[11px] text-muted-bronze mt-0.5">
                        {new Date(order.created_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}{" "}
                        • {totalItems} {totalItems === 1 ? "item" : "items"}
                      </p>
                      <span className="inline-block mt-1.5 px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-antique-gold/20 text-kanjeevaram-maroon border border-outline-subtle">
                        {summaryStatus}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-sm text-charcoal-ink tabular-nums">
                      {formatINR(order.grand_total)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-muted-bronze" />
                  </div>
                </button>
              );
            })}

            {/* Lazy Load Sentinel & Fallback Button */}
            {!loading && hasMore && (
              <div ref={sentinelRef} className="py-3 text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => fetchBatch(orders.length, true)}
                  className="px-5 py-2 rounded border border-outline-subtle bg-sandstone-card text-xs font-medium text-kanjeevaram-maroon hover:bg-parchment-hover hover:border-kanjeevaram-maroon/60 hover:shadow-sm transition disabled:opacity-50"
                >
                  {loadingMore ? "Loading more orders..." : "Load More Orders"}
                </button>
              </div>
            )}
          </div>

          {/* Right Pane (Desktop only): Full Order Details */}
          <div className="hidden lg:flex lg:flex-col lg:col-span-7">
            {selectedOrder && (
              <OrderDetailView
                order={selectedOrder}
                onOrderUpdated={(updated) =>
                  setOrders((prev) =>
                    prev.map((o) => (o.id === updated.id ? updated : o))
                  )
                }
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
