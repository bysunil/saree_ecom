"use client";

import { useEffect, useState } from "react";
import { apiFetch, formatINR } from "@/lib/api";
import { HeritageSelect } from "@/components/ui/HeritageSelect";
import { Truck, RefreshCw, ChevronDown, ChevronUp, MapPin, PackageCheck, Search, X, SlidersHorizontal } from "lucide-react";

interface TrackingScan {
  status: string;
  location: string;
  instructions: string;
  timestamp: string;
}

interface TrackingDetails {
  provider?: string;
  mode?: string;
  waybill?: string;
  upload_wbn?: string;
  sort_code?: string;
  current_status?: string;
  status_location?: string;
  pickup_location?: string;
  pickup_id?: string;
  pickup_date?: string;
  pickup_time?: string;
  origin?: string;
  destination?: string;
  expected_delivery_date?: string;
  last_synced_at?: string;
  scans?: TrackingScan[];
}

interface AdminOrder {
  id: string;
  order_number: string;
  customer_name: string;
  grand_total: number;
  payment_mode?: string;
  payment_status: string;
  created_at?: string;
  shipping_address?: {
    full_name?: string;
    phone?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state_code?: string;
    pincode?: string;
  };
  sub_orders: {
    id: string;
    sub_order_number: string;
    weaver_name: string;
    status: string;
    net_payable: number;
    courier_name?: string;
    awb_tracking_number?: string;
    delhivery_pickup_id?: string | null;
    pickup_scheduled_at?: string | null;
    tracking_details?: TrackingDetails | null;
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
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [awbMap, setAwbMap] = useState<Record<string, string>>({});
  const [statusMap, setStatusMap] = useState<Record<string, string>>({});
  const [expandedSubIds, setExpandedSubIds] = useState<Record<string, boolean>>({});
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterSubStatus, setFilterSubStatus] = useState("ALL");
  const [filterPaymentStatus, setFilterPaymentStatus] = useState("ALL");
  const [filterPaymentMode, setFilterPaymentMode] = useState("ALL");
  const [filtersModalOpen, setFiltersModalOpen] = useState(false);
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
    if (statusMap[subId] === "READY_FOR_PICKUP") {
      setMessage("Sub-order marked READY_FOR_PICKUP and Delhivery pickup scheduled automatically.");
      setExpandedSubIds((prev) => ({ ...prev, [subId]: true }));
    } else {
      setMessage("Sub-order updated (weaver ledger credited automatically if DELIVERED).");
    }
    load();
  };

  const syncDelhivery = async (subId: string) => {
    setSyncingId(subId);
    try {
      await apiFetch(`/admin/orders/sub-orders/${subId}/sync-tracking`, {
        method: "POST",
      });
      setMessage("Delhivery shipment & tracking details synced.");
      setExpandedSubIds((prev) => ({ ...prev, [subId]: true }));
      load();
    } finally {
      setSyncingId(null);
    }
  };

  const toggleExpanded = (subId: string) => {
    setExpandedSubIds((prev) => ({ ...prev, [subId]: !prev[subId] }));
  };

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
      <div className="flex flex-wrap items-center justify-between gap-3 bg-sandstone-card border border-antique-gold/40 rounded-lg p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-muted-bronze absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Order ID (e.g. KLY-...), Sub-Order ID, AWB #, or Customer..."
            className="w-full pl-9 pr-9 py-2 rounded border border-antique-gold/40 bg-ivory-silk text-sm text-charcoal-ink placeholder:text-muted-bronze/70 focus:outline-none focus:border-kanjeevaram-maroon"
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
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-antique-gold/60 bg-ivory-silk text-xs font-medium text-kanjeevaram-maroon hover:bg-parchment-hover transition"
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
          style={{ marginTop: 0 }}
          className="fixed inset-0 z-[70] bg-charcoal-ink/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-ivory-silk border border-antique-gold rounded-2xl max-w-lg w-full p-6 space-y-5 text-xs max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-antique-gold/30 pb-3">
              <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
                Filter Orders
              </h2>
              <button
                type="button"
                onClick={() => setFiltersModalOpen(false)}
                className="text-charcoal-ink/70 hover:text-kanjeevaram-maroon"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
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

            <div className="flex items-center gap-3 pt-2 border-t border-antique-gold/25">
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

      {message && (
        <div className="p-3 bg-antique-gold/15 border border-antique-gold text-kanjeevaram-maroon text-xs rounded-lg">
          {message}
        </div>
      )}

      {filteredOrders.length === 0 ? (
        <div className="p-12 bg-sandstone-card border border-antique-gold/40 rounded-lg text-center text-sm text-muted-bronze">
          {q ? `No orders matching "${searchQuery}".` : "No customer orders found yet."}
        </div>
      ) : (
        filteredOrders.map((order) => (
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
              {order.sub_orders.map((so) => {
                const td = so.tracking_details;
                const isExpanded = !!expandedSubIds[so.id];
                return (
                  <div
                    key={so.id}
                    className="bg-ivory-silk rounded-lg border border-antique-gold/35 text-xs"
                  >
                    <div className="p-3.5 grid md:grid-cols-5 gap-3 items-center">
                      <div>
                        <p className="font-semibold text-kanjeevaram-maroon">{so.sub_order_number}</p>
                        <p className="text-muted-bronze mt-0.5">{so.weaver_name}</p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {so.courier_name && (
                            <span className="px-1.5 py-0.5 rounded bg-antique-gold/15 text-kanjeevaram-maroon text-[10px] font-semibold">
                              {so.courier_name}
                            </span>
                          )}
                          {so.delhivery_pickup_id && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-900/10 text-emerald-900 text-[10px] font-medium">
                              Pickup: {so.delhivery_pickup_id}
                            </span>
                          )}
                        </div>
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
                        className="px-2.5 py-2 rounded border border-antique-gold/40 bg-ivory-silk font-mono text-[11px]"
                      />
                      <button
                        onClick={() => updateSubOrder(so.id)}
                        className="px-3 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium hover:bg-deep-maroon transition"
                      >
                        Save &amp; Sync
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => syncDelhivery(so.id)}
                          disabled={syncingId === so.id}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded border border-antique-gold/60 text-kanjeevaram-maroon hover:bg-antique-gold/15 transition disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${syncingId === so.id ? "animate-spin" : ""}`} />
                          Sync
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleExpanded(so.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded border border-kanjeevaram-maroon/30 text-kanjeevaram-maroon hover:bg-kanjeevaram-maroon/5 transition"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-antique-gold/30 bg-sandstone-card/60 rounded-b-lg p-4 space-y-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <div className="p-2.5 rounded bg-ivory-silk border border-antique-gold/30">
                            <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Waybill / AWB</p>
                            <p className="font-mono font-semibold text-kanjeevaram-maroon mt-0.5">
                              {so.awb_tracking_number || td?.waybill || "Not assigned"}
                            </p>
                            {td?.upload_wbn && (
                              <p className="text-[10px] text-muted-bronze mt-0.5">Upload WBN: {td.upload_wbn}</p>
                            )}
                          </div>
                          <div className="p-2.5 rounded bg-ivory-silk border border-antique-gold/30">
                            <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Delhivery Status</p>
                            <p className="font-semibold text-charcoal-ink mt-0.5">
                              {td?.current_status || so.status}
                            </p>
                            <p className="text-[10px] text-muted-bronze mt-0.5">
                              Mode: {td?.mode || "sandbox"} {td?.sort_code ? `• ${td.sort_code}` : ""}
                            </p>
                          </div>
                          <div className="p-2.5 rounded bg-ivory-silk border border-antique-gold/30">
                            <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Pickup Details</p>
                            <p className="font-semibold text-charcoal-ink mt-0.5">
                              {so.delhivery_pickup_id || td?.pickup_id || "Not scheduled"}
                            </p>
                            <p className="text-[10px] text-muted-bronze mt-0.5">
                              {td?.pickup_date
                                ? `${td.pickup_date} ${td.pickup_time || ""}`
                                : td?.pickup_location || "Awaiting READY_FOR_PICKUP"}
                            </p>
                          </div>
                          <div className="p-2.5 rounded bg-ivory-silk border border-antique-gold/30">
                            <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Route &amp; ETA</p>
                            <p className="font-semibold text-charcoal-ink mt-0.5">
                              {td?.origin || "Hub"} → {td?.destination || order.shipping_address?.city || "Customer"}
                            </p>
                            <p className="text-[10px] text-muted-bronze mt-0.5">
                              ETA: {td?.expected_delivery_date || "TBD"}
                            </p>
                          </div>
                        </div>

                        {order.shipping_address && (
                          <div className="flex items-start gap-2 text-[11px] text-charcoal-ink/80 bg-ivory-silk/70 px-3 py-2 rounded border border-antique-gold/25">
                            <MapPin className="w-3.5 h-3.5 text-kanjeevaram-maroon shrink-0 mt-0.5" />
                            <span>
                              <strong>Consignee:</strong> {order.shipping_address.full_name} ({order.shipping_address.phone}) —{" "}
                              {order.shipping_address.line1}
                              {order.shipping_address.line2 ? `, ${order.shipping_address.line2}` : ""},{" "}
                              {order.shipping_address.city}, {order.shipping_address.state_code} - {order.shipping_address.pincode}
                            </span>
                          </div>
                        )}

                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-kanjeevaram-maroon flex items-center gap-1.5">
                              <PackageCheck className="w-3.5 h-3.5" />
                              Delhivery Scan Timeline
                            </p>
                            {td?.last_synced_at && (
                              <span className="text-[10px] text-muted-bronze">
                                Last synced: {new Date(td.last_synced_at).toLocaleString()}
                              </span>
                            )}
                          </div>
                          {td?.scans && td.scans.length > 0 ? (
                            <div className="space-y-2 border-l-2 border-antique-gold/60 pl-3 ml-1">
                              {td.scans.map((scan, idx) => (
                                <div key={idx} className="bg-ivory-silk rounded p-2.5 border border-antique-gold/25">
                                  <div className="flex flex-wrap justify-between gap-2">
                                    <span className="font-semibold text-kanjeevaram-maroon">{scan.status}</span>
                                    <span className="text-[10px] text-muted-bronze">
                                      {new Date(scan.timestamp).toLocaleString()}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-charcoal-ink/80 mt-0.5">{scan.instructions}</p>
                                  {scan.location && (
                                    <p className="text-[10px] text-muted-bronze mt-0.5">Hub: {scan.location}</p>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-muted-bronze italic">
                              No Delhivery scans recorded yet. Click &ldquo;Sync&rdquo; to manifest or fetch live scans.
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
