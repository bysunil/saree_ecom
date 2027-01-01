"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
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
      {loading ? (
        <p className="text-sm text-muted-bronze">Loading order details...</p>
      ) : error || !order ? (
        <div className="p-8 bg-sandstone-card border border-outline-subtle rounded-sm text-center text-sm text-muted-bronze">
          {error || "Order not found."}
        </div>
      ) : (
        <OrderDetailView order={order} onOrderUpdated={setOrder} />
      )}
    </div>
  );
}
