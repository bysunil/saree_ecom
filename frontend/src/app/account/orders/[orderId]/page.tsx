"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { OrderDetailView, ParentOrderDetail } from "@/components/OrderDetailView";

export default function OrderDetailPage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params?.orderId;
  const [order, setOrder] = useState<ParentOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) return;
    setLoading(true);
    apiFetch<ParentOrderDetail>(`/orders/${orderId}`)
      .then((data) => {
        setOrder(data);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load order"))
      .finally(() => setLoading(false));
  }, [orderId]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <Link
        href="/account/orders"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-kanjeevaram-maroon hover:underline"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to My Orders
      </Link>

      {loading ? (
        <p className="text-sm text-charcoal-ink/70">Loading order details...</p>
      ) : error || !order ? (
        <div className="p-8 bg-sandstone-card border border-antique-gold/40 rounded-sm text-center text-sm text-charcoal-ink/80">
          {error || "Order not found."}
        </div>
      ) : (
        <OrderDetailView order={order} onOrderUpdated={setOrder} />
      )}
    </div>
  );
}
