"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, formatINR } from "@/lib/api";
import { HeritageSelect } from "@/components/ui/HeritageSelect";
import { ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";

interface AdminOrderSummary {
  id: string;
  order_number: string;
  customer_name: string;
  grand_total: number;
  payment_mode?: string;
  payment_status: string;
  created_at?: string;
  sub_orders: {
    id: string;
    sub_order_number: string;
    status: string;
    awb_tracking_number?: string;
  }[];
}

const SUB_STATUSES = [
  "PENDING_PROCUREMENT",
  "QC_AT_HUB",
  "PACKED",
  "READY_FOR_PICKUP",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrderSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterSubStatus, setFilterSubStatus] = useState("ALL");
  const [filterPaymentStatus, setFilterPaymentStatus] = useState("ALL");
  const [filterPaymentMode, setFilterPaymentMode] = useState("ALL");
  const [filtersModalOpen, setFiltersModalOpen] = useState(false);

  useEffect(() => {
    apiFetch<AdminOrderSummary[]>("/admin/orders")
      .then(setOrders)
      .catch(() => setOrders([]));
  }, []);

  const activeFilterCount =
    (filterSubStatus !== "ALL" ? 1 : 0) +
    (filterPaymentStatus !== "ALL" ? 1 : 0) +
    (filterPaymentMode !== "ALL" ? 1 : 0);

  const resetOrderFilters = () => {
    setFilterSubStatus("ALL");
    setFilterPaymentStatus("ALL");
    setFilterPaymentMode("ALL");
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredOrders = orders.filter((o) => {
    if (filterPaymentStatus !== "ALL" && o.payment_status !== filterPaymentStatus) {
      return false;
    }
    if (filterPaymentMode !== "ALL" && (o.payment_mode || "PREPAID") !== filterPaymentMode) {
      return false;
    }
    if (filterSubStatus !== "ALL" && !o.sub_orders.some((so) => so.status === filterSubStatus)) {
      return false;
    }
    if (!q) return true;
    return (
      o.order_number.toLowerCase().includes(q) ||
      o.id.toLowerCase().includes(q) ||
      o.customer_name.toLowerCase().includes(q) ||
      o.sub_orders.some(
        (so) =>
          so.sub_order_number.toLowerCase().includes(q) ||
          so.id.toLowerCase().includes(q) ||
          (so.awb_tracking_number || "").toLowerCase().includes(q)
      )
    );
  });

  return (
    <div className="space-y-6">
      {/* Search & Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-sandstone-card border border-outline-subtle rounded-lg p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-muted-bronze absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Order ID (e.g. KLY-...), Sub-Order ID, AWB #, or Customer..."
            className="w-full pl-9 pr-9 py-2 rounded border border-outline-strong bg-ivory-silk text-sm text-charcoal-ink placeholder:text-muted-bronze focus:outline-none focus:border-kanjeevaram-maroon focus:ring-2 focus:ring-kanjeevaram-maroon/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-bronze hover:text-kanjeevaram-maroon"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setFiltersModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-outline-subtle bg-ivory-silk text-xs font-medium text-kanjeevaram-maroon hover:bg-parchment-hover transition"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
          </button>
          <span className="text-xs text-muted-bronze">
            Showing <strong className="text-kanjeevaram-maroon">{filteredOrders.length}</strong> of{" "}
            {orders.length} orders
          </span>
        </div>
      </div>

      {/* Frosted-Glass Filters Modal */}
      {filtersModalOpen && (
        <div
          className="fixed inset-0 z-[70] bg-charcoal-ink/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setFiltersModalOpen(false)}
        >
          <div
            className="bg-ivory-silk/95 backdrop-blur-md border border-outline-subtle rounded-xl shadow-2xl max-w-md w-full p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline-subtle pb-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">Filter Orders</h2>
                <p className="text-[11px] text-muted-bronze">
                  Refine by fulfillment stage, payment status, or mode.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFiltersModalOpen(false)}
                aria-label="Close filters"
                className="p-1.5 rounded-lg text-muted-bronze hover:text-kanjeevaram-maroon hover:bg-sandstone-card transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Fulfillment Stage
                </label>
                <HeritageSelect
                  value={filterSubStatus}
                  onChange={setFilterSubStatus}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "ALL", label: "All Fulfillment Stages" },
                    ...SUB_STATUSES.map((s) => ({ value: s, label: s })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Payment Status
                </label>
                <HeritageSelect
                  value={filterPaymentStatus}
                  onChange={setFilterPaymentStatus}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "ALL", label: "All Payment Statuses" },
                    { value: "PAID", label: "PAID" },
                    { value: "PENDING", label: "PENDING" },
                    { value: "PARTIALLY_REFUNDED", label: "PARTIALLY_REFUNDED" },
                    { value: "REFUNDED", label: "REFUNDED" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Payment Mode
                </label>
                <HeritageSelect
                  value={filterPaymentMode}
                  onChange={setFilterPaymentMode}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "ALL", label: "All Payment Modes" },
                    { value: "PREPAID", label: "Prepaid (Online)" },
                    { value: "COD", label: "Cash on Delivery" },
                  ]}
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2 border-t border-outline-subtle">
              <button
                type="button"
                onClick={() => {
                  resetOrderFilters();
                  setFiltersModalOpen(false);
                }}
                className="w-1/3 py-2.5 border border-antique-gold rounded text-xs font-medium text-charcoal-ink hover:bg-sandstone-card transition"
              >
                Reset All
              </button>
              <button
                type="button"
                onClick={() => setFiltersModalOpen(false)}
                className="w-2/3 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon transition"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {filteredOrders.length === 0 ? (
        <div className="p-12 bg-sandstone-card border border-outline-subtle rounded-lg text-center text-sm text-muted-bronze">
          {q ? `No orders matching "${searchQuery}".` : "No customer orders found yet."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5">
          {filteredOrders.map((order) => {
            const uniqueStatuses = Array.from(new Set(order.sub_orders.map((s) => s.status)));
            return (
              <Link
                key={order.id}
                href={`/admin/orders/${order.id}`}
                className="flex flex-col justify-between gap-2.5 bg-sandstone-card border border-outline-subtle rounded-lg p-4 hover:border-kanjeevaram-maroon hover:bg-ivory-silk/70 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-serif text-lg font-bold text-kanjeevaram-maroon block truncate">
                      {order.order_number}
                    </span>
                    <span className="text-xs text-muted-bronze truncate block">
                      {order.customer_name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-semibold text-base text-kanjeevaram-maroon tabular-nums">
                      {formatINR(order.grand_total)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-kanjeevaram-maroon" />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-antique-gold/20 text-kanjeevaram-maroon border border-outline-subtle">
                    {order.payment_status}
                  </span>
                  {order.payment_mode && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-ivory-silk text-charcoal-ink border border-outline-subtle">
                      {order.payment_mode}
                    </span>
                  )}
                  {uniqueStatuses.length > 0 && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-ivory-silk text-kanjeevaram-maroon border border-outline-strong truncate max-w-full">
                      {order.sub_orders.length}{" "}
                      {order.sub_orders.length === 1 ? "shipment" : "shipments"} •{" "}
                      {uniqueStatuses.join(", ")}
                    </span>
                  )}
                </div>

                {order.created_at && (
                  <p className="text-[11px] text-muted-bronze">
                    {new Date(order.created_at).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
