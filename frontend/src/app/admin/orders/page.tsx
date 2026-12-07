"use client";

import { useEffect, useState } from "react";
import { apiFetch, formatINR } from "@/lib/api";
import { HeritageSelect } from "@/components/ui/HeritageSelect";

interface AdminOrder {
  id: string;
  order_number: string;
  customer_name: string;
  grand_total: number;
  payment_status: string;
  sub_orders: {
    id: string;
    sub_order_number: string;
    weaver_name: string;
    status: string;
    net_payable: number;
    courier_name?: string;
    awb_tracking_number?: string;
  }[];
}

const SUB_STATUSES = [
  "PENDING_PROCUREMENT",
  "QC_AT_HUB",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [awbMap, setAwbMap] = useState<Record<string, string>>({});
  const [statusMap, setStatusMap] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const load = () => {
    apiFetch<AdminOrder[]>("/admin/orders")
      .then((data) => {
        setOrders(data);
        const awbs: Record<string, string> = {};
        const stats: Record<string, string> = {};
        data.forEach((o) =>
          o.sub_orders.forEach((so) => {
            awbs[so.id] = so.awb_tracking_number || "";
            stats[so.id] = so.status;
          })
        );
        setAwbMap(awbs);
        setStatusMap(stats);
      })
      .catch(() => setOrders([]));
  };

  useEffect(() => {
    load();
  }, []);

  const updateSubOrder = async (subId: string) => {
    await apiFetch(`/admin/orders/sub-orders/${subId}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: statusMap[subId],
        awb_tracking_number: awbMap[subId] || null,
      }),
    });
    setMessage("Sub-order updated (weaver ledger credited automatically if DELIVERED).");
    load();
  };

  const allSubs = orders.flatMap((o) => o.sub_orders);
  const pendingCount = allSubs.filter((s) =>
    ["PENDING_PROCUREMENT", "QC_AT_HUB", "PACKED"].includes(s.status)
  ).length;
  const shippedCount = allSubs.filter((s) => s.status === "SHIPPED").length;
  const totalRevenue = orders.reduce((sum, o) => sum + o.grand_total, 0);

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-sandstone-card border border-antique-gold/40 rounded-lg p-4">
          <p className="text-[11px] uppercase tracking-wider text-muted-bronze font-semibold">
            Parent Orders
          </p>
          <p className="font-serif text-3xl font-bold text-kanjeevaram-maroon tabular-nums mt-1">
            {orders.length}
          </p>
        </div>
        <div className="bg-sandstone-card border border-antique-gold/40 rounded-lg p-4">
          <p className="text-[11px] uppercase tracking-wider text-muted-bronze font-semibold">
            In Hub / Procurement
          </p>
          <p className="font-serif text-3xl font-bold text-charcoal-ink tabular-nums mt-1">
            {pendingCount}
          </p>
        </div>
        <div className="bg-sandstone-card border border-antique-gold/40 rounded-lg p-4">
          <p className="text-[11px] uppercase tracking-wider text-muted-bronze font-semibold">
            Dispatched / Transit
          </p>
          <p className="font-serif text-3xl font-bold text-charcoal-ink tabular-nums mt-1">
            {shippedCount}
          </p>
        </div>
        <div className="bg-sandstone-card border border-antique-gold/40 rounded-lg p-4">
          <p className="text-[11px] uppercase tracking-wider text-muted-bronze font-semibold">
            Order Volume
          </p>
          <p className="font-serif text-3xl font-bold text-kanjeevaram-maroon tabular-nums mt-1">
            {formatINR(totalRevenue)}
          </p>
        </div>
      </div>

      {message && (
        <div className="p-3 bg-antique-gold/15 border border-antique-gold text-kanjeevaram-maroon text-xs rounded-lg">
          {message}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="p-12 bg-sandstone-card border border-antique-gold/40 rounded-lg text-center text-sm text-muted-bronze">
          No customer orders found yet.
        </div>
      ) : (
        orders.map((order) => (
          <div
            key={order.id}
            className="bg-sandstone-card border border-antique-gold/50 rounded-lg p-5 space-y-4"
          >
            <div className="flex flex-wrap justify-between items-center gap-3 border-b border-antique-gold/30 pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                  {order.order_number}
                </span>
                <span className="text-xs text-muted-bronze">{order.customer_name}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-antique-gold/20 text-kanjeevaram-maroon border border-antique-gold/50">
                  {order.payment_status}
                </span>
              </div>
              <span className="font-semibold text-base text-kanjeevaram-maroon tabular-nums">
                {formatINR(order.grand_total)}
              </span>
            </div>

            <div className="space-y-3">
              {order.sub_orders.map((so) => (
                <div
                  key={so.id}
                  className="p-3.5 bg-ivory-silk rounded-lg border border-antique-gold/35 grid md:grid-cols-4 gap-3 items-center text-xs"
                >
                  <div>
                    <p className="font-semibold text-kanjeevaram-maroon">{so.sub_order_number}</p>
                    <p className="text-muted-bronze mt-0.5">{so.weaver_name}</p>
                  </div>
                  <HeritageSelect
                    value={statusMap[so.id] || so.status}
                    onChange={(val) => setStatusMap({ ...statusMap, [so.id]: val })}
                    buttonClassName="bg-sandstone-card font-medium"
                    options={SUB_STATUSES.map((s) => ({ value: s, label: s }))}
                  />
                  <input
                    placeholder="Enter AWB Tracking #"
                    value={awbMap[so.id] || ""}
                    onChange={(e) => setAwbMap({ ...awbMap, [so.id]: e.target.value })}
                    className="px-2.5 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                  />
                  <button
                    onClick={() => updateSubOrder(so.id)}
                    className="px-3 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium hover:bg-deep-maroon transition"
                  >
                    Save &amp; Sync
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
