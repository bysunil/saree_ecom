"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch, formatINR, API_BASE } from "@/lib/api";
import { FileText, AlertTriangle, X } from "lucide-react";

const ORDERS_BATCH_SIZE = 5;
const THUMB_CACHE_KEY = "kalyani_order_thumbs";

interface SubOrderItem {
  id: string;
  title: string;
  slug?: string;
  image_url?: string | null;
  unit_price: number;
  quantity: number;
}

interface SubOrder {
  id: string;
  sub_order_number: string;
  weaver_name: string;
  status: string;
  net_payable: number;
  courier_name?: string;
  awb_tracking_number?: string;
  items: SubOrderItem[];
}

interface ParentOrder {
  id: string;
  order_number: string;
  grand_total: number;
  payment_status: string;
  is_threshold_coupon: boolean;
  created_at: string;
  sub_orders: SubOrder[];
}

interface CancelPreview {
  parent_order_id: string;
  target_sub_order_id: string;
  requires_clawback_choice: boolean;
  options: {
    option_code: string;
    label: string;
    description: string;
    refund_amount: number;
    clawback_amount: number;
  }[];
}

export default function MyOrdersPage() {
  const [orders, setOrders] = useState<ParentOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [confirmCancelTarget, setConfirmCancelTarget] = useState<{
    orderId: string;
    subId: string;
    subOrderNumber: string;
    thumbUrl: string;
    title: string;
  } | null>(null);

  const cacheOrderThumbs = (batch: ParentOrder[]) => {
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
      const batch = await apiFetch<ParentOrder[]>(
        `/orders?limit=${ORDERS_BATCH_SIZE}&offset=${offset}`
      );
      cacheOrderThumbs(batch);
      setHasMore(batch.length === ORDERS_BATCH_SIZE);
      setOrders((prev) => {
        if (!append) return batch;
        const seen = new Set(prev.map((o) => o.id));
        return [...prev, ...batch.filter((o) => !seen.has(o.id))];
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

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <h1 className="font-serif text-4xl font-bold text-kanjeevaram-maroon">
        My Orders &amp; Shipments
      </h1>

      {loading ? (
        <p className="text-sm text-charcoal-ink/70">Loading your orders...</p>
      ) : orders.length === 0 ? (
        <div className="p-12 bg-sandstone-card border border-antique-gold/40 rounded-sm text-center">
          <p className="font-serif text-2xl text-kanjeevaram-maroon">No orders placed yet</p>
        </div>
      ) : (
        orders.map((order) => (
          <div
            key={order.id}
            className="bg-sandstone-card border border-antique-gold/50 rounded-sm p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-antique-gold/30 pb-3">
              <div>
                <p className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                  {order.order_number}
                </p>
                <p className="text-xs text-charcoal-ink/70">
                  Payment: {order.payment_status} • Total:{" "}
                  <strong className="tabular-nums">{formatINR(order.grand_total)}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`${API_BASE}/orders/${order.id}/invoice`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-kanjeevaram-maroon text-kanjeevaram-maroon text-xs font-medium hover:bg-kanjeevaram-maroon/5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {order.sub_orders.every(
                    (so) => so.status === "CANCELLED" || so.status === "REFUNDED"
                  )
                    ? "View Credit Note"
                    : "View GST Invoice"}
                </a>
                <a
                  href={`${API_BASE}/orders/${order.id}/invoice?download=1`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-medium hover:bg-deep-maroon"
                >
                  Download PDF
                </a>
              </div>
            </div>

            <div className="space-y-3">
              {order.sub_orders.map((so) => {
                const firstItem = so.items[0];
                const productHref = firstItem?.slug ? `/products/${firstItem.slug}` : "/collections";
                const thumbUrl =
                  firstItem?.image_url ||
                  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=300&q=80";
                return (
                  <div
                    key={so.id}
                    className="p-4 bg-ivory-silk rounded-sm border border-antique-gold/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <Link
                        href={productHref}
                        title={firstItem?.title || "View Product"}
                        className="shrink-0 w-16 h-20 rounded border border-antique-gold/40 overflow-hidden bg-sandstone-card hover:opacity-90 transition"
                      >
                        <img
                          src={thumbUrl}
                          alt={firstItem?.title || "Ordered saree"}
                          className="w-full h-full object-cover"
                        />
                      </Link>
                      <div>
                        <p className="text-xs font-semibold text-kanjeevaram-maroon">
                          {so.sub_order_number} • {so.weaver_name}
                        </p>
                        {so.items.map((it) => (
                          <p key={it.id} className="font-serif text-lg font-semibold">
                            {it.title} ({formatINR(it.unit_price)})
                          </p>
                        ))}
                        <p className="text-xs text-charcoal-ink/70 mt-1">
                          Status: <strong>{so.status}</strong>
                          {so.awb_tracking_number && ` • AWB: ${so.awb_tracking_number}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-sm tabular-nums">
                        {formatINR(so.net_payable)}
                      </span>
                      {["PENDING_PROCUREMENT", "QC_AT_HUB", "PACKED"].includes(so.status) && (
                        <button
                          onClick={() =>
                            setConfirmCancelTarget({
                              orderId: order.id,
                              subId: so.id,
                              subOrderNumber: so.sub_order_number,
                              thumbUrl,
                              title: firstItem?.title || "Ordered saree",
                            })
                          }
                          className="px-3 py-1.5 text-xs border border-outline-subtle text-muted-bronze rounded hover:border-error hover:text-error hover:bg-error/5 transition"
                        >
                          Cancel Shipment
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}

      {/* Lazy Load Sentinel & Fallback Button */}
      {!loading && hasMore && (
        <div ref={sentinelRef} className="py-4 text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => fetchBatch(orders.length, true)}
            className="px-5 py-2 rounded border border-antique-gold/60 bg-sandstone-card text-xs font-medium text-kanjeevaram-maroon hover:bg-parchment-hover disabled:opacity-50"
          >
            {loadingMore ? "Loading more orders..." : "Load More Orders"}
          </button>
        </div>
      )}

      {/* Step 1: Initial Confirmation before Reason & Refund Breakup Page */}
      {confirmCancelTarget && (
        <div className="fixed inset-0 z-50 bg-charcoal-ink/50 flex items-center justify-center p-4">
          <div className="bg-ivory-silk border border-antique-gold rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-antique-gold" />
                Cancel Shipment?
              </h2>
              <button onClick={() => setConfirmCancelTarget(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center gap-3 p-2.5 bg-sandstone-card rounded border border-antique-gold/30">
              <img
                src={confirmCancelTarget.thumbUrl}
                alt={confirmCancelTarget.title}
                className="w-12 h-16 rounded object-cover border border-antique-gold/40 shrink-0"
              />
              <div className="text-xs">
                <p className="font-semibold text-kanjeevaram-maroon">
                  {confirmCancelTarget.subOrderNumber}
                </p>
                <p className="text-charcoal-ink/80">{confirmCancelTarget.title}</p>
              </div>
            </div>
            <p className="text-xs text-charcoal-ink/80 leading-relaxed">
              Are you sure you want to cancel shipment{" "}
              <strong>{confirmCancelTarget.subOrderNumber}</strong>? You will select your
              cancellation reason and review the full refund breakup on the next step.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCancelTarget(null)}
                className="px-4 py-2 border border-antique-gold rounded text-xs font-medium text-charcoal-ink"
              >
                Keep Order
              </button>
              <Link
                href={`/account/orders/${confirmCancelTarget.orderId}/cancel?sub=${confirmCancelTarget.subId}`}
                className="px-4 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon transition"
              >
                Yes, Continue
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
