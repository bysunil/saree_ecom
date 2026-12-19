"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiFetch, formatINR } from "@/lib/api";
import { HeritageSelect } from "@/components/ui/HeritageSelect";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  MapPin,
  PackageCheck,
  RefreshCw,
  Truck,
} from "lucide-react";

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

interface AdminOrderItem {
  id: string;
  product_title: string;
  sku: string;
  weave_type: string;
  quantity: number;
  unit_price: number;
  weaver_cost: number;
}

interface AdminOrder {
  id: string;
  order_number: string;
  billing_invoice_number?: string | null;
  customer_name: string;
  customer_email?: string;
  customer_phone?: string;
  subtotal?: number;
  coupon_discount_amount?: number;
  tax_total?: number;
  grand_total: number;
  payment_mode?: string;
  payment_status: string;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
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
    item_subtotal?: number;
    allocated_discount?: number;
    cgst?: number;
    sgst?: number;
    igst?: number;
    net_payable: number;
    courier_name?: string;
    awb_tracking_number?: string;
    delhivery_pickup_id?: string | null;
    pickup_scheduled_at?: string | null;
    tracking_details?: TrackingDetails | null;
    cancellation_reason?: string | null;
    cancelled_at?: string | null;
    updated_at?: string | null;
    items?: AdminOrderItem[];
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

export default function AdminOrderDetailPage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params?.orderId;

  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [awbMap, setAwbMap] = useState<Record<string, string>>({});
  const [statusMap, setStatusMap] = useState<Record<string, string>>({});
  const [expandedSubIds, setExpandedSubIds] = useState<Record<string, boolean>>({});
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const data = await apiFetch<AdminOrder>(`/admin/orders/${orderId}`);
      setOrder(data);
      const awbs: Record<string, string> = {};
      const stats: Record<string, string> = {};
      data.sub_orders.forEach((so) => {
        awbs[so.id] = so.awb_tracking_number || "";
        stats[so.id] = so.status;
      });
      setAwbMap(awbs);
      setStatusMap(stats);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load order details");
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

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
    await loadOrder();
  };

  const syncDelhivery = async (subId: string) => {
    setSyncingId(subId);
    try {
      await apiFetch(`/admin/orders/sub-orders/${subId}/sync-tracking`, {
        method: "POST",
      });
      setMessage("Delhivery shipment & tracking details synced.");
      setExpandedSubIds((prev) => ({ ...prev, [subId]: true }));
      await loadOrder();
    } finally {
      setSyncingId(null);
    }
  };

  const toggleExpanded = (subId: string) => {
    setExpandedSubIds((prev) => ({ ...prev, [subId]: !prev[subId] }));
  };

  if (loading) {
    return (
      <div className="p-8 text-sm text-muted-bronze">
        Loading order details...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-kanjeevaram-maroon hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Orders
        </Link>
        <div className="p-6 bg-sandstone-card border border-antique-gold/50 rounded-lg text-sm text-error">
          {error || "Order not found."}
        </div>
      </div>
    );
  }

  const addr = order.shipping_address;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-kanjeevaram-maroon hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Orders
        </Link>
        {order.created_at && (
          <span className="text-xs text-muted-bronze">
            Ordered on{" "}
            <strong className="text-charcoal-ink">
              {new Date(order.created_at).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </strong>
          </span>
        )}
      </div>

      {message && (
        <div className="p-3 bg-antique-gold/15 border border-antique-gold text-kanjeevaram-maroon text-xs rounded-lg">
          {message}
        </div>
      )}

      {/* Order Summary Header */}
      <div className="bg-sandstone-card border border-antique-gold/50 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap justify-between items-center gap-3 border-b border-antique-gold/30 pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
              {order.order_number}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-antique-gold/20 text-kanjeevaram-maroon border border-antique-gold/50">
              {order.payment_status}
            </span>
            {order.payment_mode && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-ivory-silk text-charcoal-ink border border-antique-gold/40">
                {order.payment_mode}
              </span>
            )}
          </div>
          <span className="font-semibold text-xl text-kanjeevaram-maroon tabular-nums">
            {formatINR(order.grand_total)}
          </span>
        </div>

        {/* Customer, Address & Payment Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="bg-ivory-silk/90 border border-antique-gold/35 rounded-lg p-4 space-y-1.5">
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-bronze">
              Order &amp; Customer
            </p>
            <p className="font-semibold text-sm text-kanjeevaram-maroon">{order.customer_name}</p>
            {order.customer_email && <p className="text-charcoal-ink">{order.customer_email}</p>}
            {order.customer_phone && <p className="text-charcoal-ink">{order.customer_phone}</p>}
            {order.created_at && (
              <p className="text-muted-bronze pt-1">
                Placed:{" "}
                <span className="text-charcoal-ink font-medium">
                  {new Date(order.created_at).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </p>
            )}
            {order.billing_invoice_number && (
              <p className="text-muted-bronze">
                Invoice:{" "}
                <span className="font-mono text-charcoal-ink">{order.billing_invoice_number}</span>
              </p>
            )}
          </div>

          <div className="bg-ivory-silk/90 border border-antique-gold/35 rounded-lg p-4 space-y-1.5">
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-bronze flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" /> Shipping Address
            </p>
            {addr ? (
              <>
                {addr.full_name && <p className="font-semibold text-charcoal-ink">{addr.full_name}</p>}
                {addr.line1 && <p className="text-charcoal-ink">{addr.line1}</p>}
                {addr.line2 && <p className="text-charcoal-ink">{addr.line2}</p>}
                <p className="text-charcoal-ink">
                  {[addr.city, addr.state_code, addr.pincode].filter(Boolean).join(", ")}
                </p>
                {addr.phone && <p className="text-muted-bronze">Phone: {addr.phone}</p>}
              </>
            ) : (
              <p className="text-muted-bronze">No shipping address recorded.</p>
            )}
          </div>

          <div className="bg-ivory-silk/90 border border-antique-gold/35 rounded-lg p-4 space-y-1.5">
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-bronze">
              Payment &amp; Totals
            </p>
            <p>
              Mode: <span className="font-medium">{order.payment_mode || "—"}</span> • Status:{" "}
              <span className="font-medium">{order.payment_status}</span>
            </p>
            {typeof order.subtotal === "number" && (
              <p className="text-muted-bronze">
                Subtotal:{" "}
                <span className="text-charcoal-ink tabular-nums">{formatINR(order.subtotal)}</span>
              </p>
            )}
            {typeof order.coupon_discount_amount === "number" && order.coupon_discount_amount > 0 && (
              <p className="text-emerald-800">
                Discount: -{formatINR(order.coupon_discount_amount)}
              </p>
            )}
            {typeof order.tax_total === "number" && (
              <p className="text-muted-bronze">
                GST Total:{" "}
                <span className="text-charcoal-ink tabular-nums">{formatINR(order.tax_total)}</span>
              </p>
            )}
            <p className="font-semibold text-kanjeevaram-maroon pt-0.5">
              Grand Total: <span className="tabular-nums">{formatINR(order.grand_total)}</span>
            </p>
            {order.razorpay_order_id && (
              <p className="text-[11px] text-muted-bronze font-mono truncate">
                RZP Order: {order.razorpay_order_id}
              </p>
            )}
            {order.razorpay_payment_id && (
              <p className="text-[11px] text-muted-bronze font-mono truncate">
                RZP Pay: {order.razorpay_payment_id}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Sub-Orders, Ordered Items & Fulfillment */}
      <div className="space-y-4">
        <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
          Sub-Orders &amp; Fulfillment ({order.sub_orders.length})
        </h2>

        {order.sub_orders.map((so) => {
          const td = so.tracking_details;
          const isExpanded = !!expandedSubIds[so.id];
          return (
            <div
              key={so.id}
              className="bg-sandstone-card rounded-lg border border-antique-gold/50 text-xs overflow-hidden"
            >
              <div className="p-4 grid md:grid-cols-5 gap-3 items-center bg-ivory-silk/70">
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
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded border border-antique-gold/60 text-kanjeevaram-maroon hover:bg-antique-gold/15 transition"
                    title="Show Delhivery Shipment Details"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Ordered Items & Tax Breakdown */}
              <div className="p-4 border-t border-antique-gold/30 space-y-2 bg-ivory-silk/40">
                <div className="flex flex-wrap justify-between gap-2 text-[11px] font-medium text-kanjeevaram-maroon">
                  <span>Items in this shipment</span>
                  <span className="tabular-nums">
                    Net: {formatINR(so.net_payable)}
                    {typeof so.cgst === "number" && typeof so.sgst === "number" && typeof so.igst === "number"
                      ? ` (CGST ${formatINR(so.cgst)} • SGST ${formatINR(so.sgst)} • IGST ${formatINR(so.igst)})`
                      : ""}
                  </span>
                </div>
                {so.items && so.items.length > 0 && (
                  <div className="space-y-1 text-xs text-charcoal-ink">
                    {so.items.map((item) => (
                      <div key={item.id} className="flex flex-wrap justify-between gap-2">
                        <span>
                          {item.product_title}{" "}
                          <span className="text-muted-bronze">
                            ({item.sku} • {item.weave_type})
                          </span>{" "}
                          × {item.quantity}
                        </span>
                        <span className="tabular-nums">
                          Unit: {formatINR(item.unit_price)} (Weaver cost: {formatINR(item.weaver_cost)})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {so.cancellation_reason && (
                  <p className="text-[11px] text-error">
                    Cancelled: {so.cancellation_reason}
                    {so.cancelled_at ? ` (${new Date(so.cancelled_at).toLocaleString("en-IN")})` : ""}
                  </p>
                )}
              </div>

              {/* Delhivery Details & Scans */}
              {isExpanded && (
                <div className="border-t border-antique-gold/30 p-4 bg-sandstone-card/60 space-y-4">
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-2.5 bg-ivory-silk rounded border border-antique-gold/30">
                      <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Waybill / AWB</p>
                      <p className="font-mono font-semibold text-kanjeevaram-maroon mt-0.5">
                        {td?.waybill || so.awb_tracking_number || "Not assigned"}
                      </p>
                      {td?.upload_wbn && (
                        <p className="text-[10px] text-muted-bronze mt-0.5">Manifest: {td.upload_wbn}</p>
                      )}
                    </div>
                    <div className="p-2.5 bg-ivory-silk rounded border border-antique-gold/30">
                      <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Delhivery Status</p>
                      <p className="font-semibold text-kanjeevaram-maroon mt-0.5">
                        {td?.current_status || so.status}
                      </p>
                      {td?.status_location && (
                        <p className="text-[10px] text-muted-bronze mt-0.5 flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {td.status_location}
                        </p>
                      )}
                    </div>
                    <div className="p-2.5 bg-ivory-silk rounded border border-antique-gold/30">
                      <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Pickup Schedule</p>
                      <p className="font-semibold text-charcoal-ink mt-0.5">
                        {td?.pickup_id || so.delhivery_pickup_id || "Pending READY_FOR_PICKUP"}
                      </p>
                      {td?.pickup_date && (
                        <p className="text-[10px] text-muted-bronze mt-0.5">
                          {td.pickup_date} {td.pickup_time ? `at ${td.pickup_time}` : ""}
                        </p>
                      )}
                    </div>
                    <div className="p-2.5 bg-ivory-silk rounded border border-antique-gold/30">
                      <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Route &amp; ETA</p>
                      <p className="font-semibold text-charcoal-ink mt-0.5">
                        {td?.origin || "Hub"} → {td?.destination || order.shipping_address?.city || "Customer"}
                      </p>
                      {td?.expected_delivery_date && (
                        <p className="text-[10px] text-muted-bronze mt-0.5">
                          ETA: {new Date(td.expected_delivery_date).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-kanjeevaram-maroon flex items-center gap-1.5">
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
  );
}
