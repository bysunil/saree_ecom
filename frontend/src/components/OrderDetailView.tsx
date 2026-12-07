"use client";

import { useState } from "react";
import Link from "next/link";
import { apiFetch, formatINR, API_BASE } from "@/lib/api";
import {
  FileText,
  AlertTriangle,
  X,
  Truck,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  MapPin,
  ExternalLink,
} from "lucide-react";

function getCourierTrackingUrl(courierName?: string, awb?: string): string | null {
  if (!awb) return null;
  const code = encodeURIComponent(awb.trim());
  const courier = (courierName || "DELHIVERY").toUpperCase();
  if (courier.includes("BLUEDART")) {
    return `https://www.bluedart.com/web/guest/trackdartresult?trackFor=0&trackNo=${code}`;
  }
  if (courier.includes("DTDC")) {
    return `https://www.dtdc.in/tracking.asp?strCnno=${code}`;
  }
  return `https://www.delhivery.com/track-v2/package/${code}`;
}

export interface TrackingScan {
  status: string;
  location: string;
  instructions: string;
  timestamp: string;
}

export interface TrackingDetails {
  provider?: string;
  waybill?: string;
  current_status?: string;
  pickup_id?: string;
  pickup_date?: string;
  pickup_time?: string;
  pickup_location?: string;
  origin?: string;
  destination?: string;
  expected_delivery_date?: string;
  last_synced_at?: string;
  scans?: TrackingScan[];
}

export interface SubOrderItem {
  id: string;
  title: string;
  slug?: string;
  image_url?: string | null;
  unit_price: number;
  quantity: number;
}

export interface SubOrderDetail {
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
  items: SubOrderItem[];
}

export interface ParentOrderDetail {
  id: string;
  order_number: string;
  billing_invoice_number?: string;
  subtotal?: number;
  coupon_discount_amount?: number;
  tax_total?: number;
  grand_total: number;
  payment_mode?: string;
  payment_status: string;
  is_threshold_coupon: boolean;
  created_at: string;
  shipping_address?: {
    full_name?: string;
    phone?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state_code?: string;
    pincode?: string;
  } | null;
  sub_orders: SubOrderDetail[];
}

interface OrderDetailViewProps {
  order: ParentOrderDetail;
  onOrderUpdated?: (updated: ParentOrderDetail) => void;
}

export function OrderDetailView({ order, onOrderUpdated }: OrderDetailViewProps) {
  const [expandedTracking, setExpandedTracking] = useState<Record<string, boolean>>({});
  const [refreshingTrackingId, setRefreshingTrackingId] = useState<string | null>(null);
  const [confirmCancelTarget, setConfirmCancelTarget] = useState<{
    orderId: string;
    subId: string;
    subOrderNumber: string;
    thumbUrl: string;
    title: string;
  } | null>(null);

  const refreshSubTracking = async (subId: string) => {
    setRefreshingTrackingId(subId);
    try {
      const data = await apiFetch<{
        status: string;
        courier_name?: string;
        awb_tracking_number?: string;
        delhivery_pickup_id?: string | null;
        pickup_scheduled_at?: string | null;
        tracking_details?: TrackingDetails | null;
      }>(`/orders/${order.id}/sub-orders/${subId}/tracking`);
      if (onOrderUpdated) {
        onOrderUpdated({
          ...order,
          sub_orders: order.sub_orders.map((s) =>
            s.id !== subId
              ? s
              : {
                  ...s,
                  status: data.status,
                  courier_name: data.courier_name,
                  awb_tracking_number: data.awb_tracking_number,
                  delhivery_pickup_id: data.delhivery_pickup_id,
                  pickup_scheduled_at: data.pickup_scheduled_at,
                  tracking_details: data.tracking_details,
                }
          ),
        });
      }
    } finally {
      setRefreshingTrackingId(null);
    }
  };

  const allCancelled = order.sub_orders.every(
    (so) => so.status === "CANCELLED" || so.status === "REFUNDED"
  );

  return (
    <div className="bg-sandstone-card border border-antique-gold/50 rounded-sm p-5 sm:p-6 space-y-5 h-full">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-antique-gold/30 pb-4">
        <div>
          <p className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
            {order.order_number}
          </p>
          <p className="text-xs text-charcoal-ink/70 mt-1">
            Placed {new Date(order.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
            {order.payment_mode ? ` • ${order.payment_mode}` : ""} • Payment:{" "}
            <strong>{order.payment_status}</strong>
          </p>
          {order.billing_invoice_number && (
            <p className="text-[11px] text-muted-bronze mt-0.5">
              Invoice: {order.billing_invoice_number}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`${API_BASE}/orders/${order.id}/invoice`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-kanjeevaram-maroon text-kanjeevaram-maroon text-xs font-medium hover:bg-kanjeevaram-maroon/5"
          >
            <FileText className="w-3.5 h-3.5" />
            {allCancelled ? "View Credit Note" : "View GST Invoice"}
          </a>
          <a
            href={`${API_BASE}/orders/${order.id}/invoice?download=1`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-medium hover:bg-deep-maroon"
          >
            Download PDF
          </a>
        </div>
      </div>

      {/* Price & Address Summary */}
      <div className="grid sm:grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-sm bg-ivory-silk border border-antique-gold/30 space-y-1.5">
          <p className="text-[10px] uppercase tracking-wider text-muted-bronze font-semibold">
            Order Summary
          </p>
          {order.subtotal !== undefined && (
            <div className="flex justify-between text-charcoal-ink/80">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatINR(order.subtotal)}</span>
            </div>
          )}
          {order.coupon_discount_amount !== undefined && order.coupon_discount_amount > 0 && (
            <div className="flex justify-between text-emerald-800">
              <span>Coupon Discount</span>
              <span className="tabular-nums">-{formatINR(order.coupon_discount_amount)}</span>
            </div>
          )}
          {order.tax_total !== undefined && (
            <div className="flex justify-between text-charcoal-ink/80">
              <span>GST (Handloom 5%)</span>
              <span className="tabular-nums">{formatINR(order.tax_total)}</span>
            </div>
          )}
          <div className="flex justify-between font-semibold text-sm text-kanjeevaram-maroon pt-1 border-t border-antique-gold/25">
            <span>Grand Total</span>
            <span className="tabular-nums">{formatINR(order.grand_total)}</span>
          </div>
        </div>

        {order.shipping_address && (
          <div className="p-3.5 rounded-sm bg-ivory-silk border border-antique-gold/30 space-y-1">
            <p className="text-[10px] uppercase tracking-wider text-muted-bronze font-semibold flex items-center gap-1">
              <MapPin className="w-3 h-3 text-kanjeevaram-maroon" />
              Delivery Address
            </p>
            <p className="font-semibold text-charcoal-ink">{order.shipping_address.full_name}</p>
            <p className="text-charcoal-ink/80">
              {order.shipping_address.line1}
              {order.shipping_address.line2 ? `, ${order.shipping_address.line2}` : ""}
            </p>
            <p className="text-charcoal-ink/80">
              {order.shipping_address.city}, {order.shipping_address.state_code} -{" "}
              {order.shipping_address.pincode}
            </p>
            {order.shipping_address.phone && (
              <p className="text-muted-bronze">Phone: {order.shipping_address.phone}</p>
            )}
          </div>
        )}
      </div>

      {/* Sub-orders */}
      <div className="space-y-3">
        {order.sub_orders.map((so) => {
          const firstItem = so.items[0];
          const productHref = firstItem?.slug ? `/products/${firstItem.slug}` : "/collections";
          const thumbUrl =
            firstItem?.image_url ||
            "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=300&q=80";
          const td = so.tracking_details;
          const isTrackOpen = expandedTracking[so.id] ?? true;
          const courierTrackingUrl = getCourierTrackingUrl(
            so.courier_name,
            so.awb_tracking_number || td?.waybill
          );
          const steps = [
            { key: "PENDING_PROCUREMENT", label: "Order Placed" },
            { key: "PACKED", label: "QC & Packed" },
            { key: "READY_FOR_PICKUP", label: "Ready for Pickup" },
            { key: "SHIPPED", label: "In Transit" },
            { key: "DELIVERED", label: "Delivered" },
          ];
          const statusOrder: Record<string, number> = {
            PENDING_PROCUREMENT: 0,
            QC_AT_HUB: 1,
            PACKED: 1,
            READY_FOR_PICKUP: 2,
            SHIPPED: 3,
            DELIVERED: 4,
          };
          const currentStep = statusOrder[so.status] ?? 0;

          return (
            <div
              key={so.id}
              className="bg-ivory-silk rounded-sm border border-antique-gold/30 overflow-hidden"
            >
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
                      Status: <strong>{so.status.replaceAll("_", " ")}</strong>
                      {so.courier_name && ` • ${so.courier_name}`}
                      {so.awb_tracking_number && ` • AWB: ${so.awb_tracking_number}`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-semibold text-sm tabular-nums mr-1">
                    {formatINR(so.net_payable)}
                  </span>
                  {(so.status !== "CANCELLED" && so.status !== "REFUNDED") ||
                  so.awb_tracking_number ||
                  so.tracking_details ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTracking((prev) => ({
                          ...prev,
                          [so.id]: !(prev[so.id] ?? true),
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-antique-gold/70 text-kanjeevaram-maroon rounded hover:bg-antique-gold/15 transition font-medium"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Track Shipment
                      {isTrackOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ) : null}
                  {["PENDING_PROCUREMENT", "QC_AT_HUB", "PACKED", "READY_FOR_PICKUP"].includes(so.status) && (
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

              {isTrackOpen &&
                ((so.status !== "CANCELLED" && so.status !== "REFUNDED") ||
                  so.awb_tracking_number ||
                  so.tracking_details) && (
                <div className="border-t border-antique-gold/30 bg-sandstone-card/60 p-4 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-semibold text-kanjeevaram-maroon">
                        {so.courier_name || "DELHIVERY"} Tracking
                      </span>
                      {so.awb_tracking_number && (
                        <span className="font-mono px-2 py-0.5 rounded bg-ivory-silk border border-antique-gold/40">
                          AWB: {so.awb_tracking_number}
                        </span>
                      )}
                      {td?.expected_delivery_date && (
                        <span className="text-muted-bronze">
                          Est. Delivery: <strong>{td.expected_delivery_date}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {courierTrackingUrl && (
                        <a
                          href={courierTrackingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-kanjeevaram-maroon text-ivory-silk hover:bg-deep-maroon transition font-medium"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Track on {so.courier_name || "Delhivery"}
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => refreshSubTracking(so.id)}
                        disabled={refreshingTrackingId === so.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-antique-gold/60 text-kanjeevaram-maroon hover:bg-antique-gold/15 transition disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${
                            refreshingTrackingId === so.id ? "animate-spin" : ""
                          }`}
                        />
                        Refresh
                      </button>
                    </div>
                  </div>

                  {/* Milestone Progress Bar */}
                  <div className="grid grid-cols-5 gap-2">
                    {steps.map((step, idx) => {
                      const active = idx <= currentStep;
                      return (
                        <div key={step.key} className="space-y-1">
                          <div
                            className={`h-1.5 rounded-full ${
                              active ? "bg-kanjeevaram-maroon" : "bg-antique-gold/25"
                            }`}
                          />
                          <p
                            className={`text-[10px] ${
                              active
                                ? "font-semibold text-kanjeevaram-maroon"
                                : "text-muted-bronze"
                            }`}
                          >
                            {step.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Mapped Delhivery Details */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-2.5 rounded bg-ivory-silk border border-antique-gold/25">
                      <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Current Status</p>
                      <p className="font-semibold text-charcoal-ink mt-0.5">
                        {td?.current_status || so.status.replaceAll("_", " ")}
                      </p>
                    </div>
                    <div className="p-2.5 rounded bg-ivory-silk border border-antique-gold/25">
                      <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Pickup</p>
                      <p className="font-semibold text-charcoal-ink mt-0.5">
                        {so.delhivery_pickup_id || td?.pickup_id || "Pending Hub"}
                      </p>
                      {td?.pickup_date && (
                        <p className="text-[10px] text-muted-bronze">{td.pickup_date}</p>
                      )}
                    </div>
                    <div className="p-2.5 rounded bg-ivory-silk border border-antique-gold/25">
                      <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Origin</p>
                      <p className="font-semibold text-charcoal-ink mt-0.5">
                        {td?.origin || td?.pickup_location || "Kalyani Heritage Hub"}
                      </p>
                    </div>
                    <div className="p-2.5 rounded bg-ivory-silk border border-antique-gold/25">
                      <p className="text-[10px] uppercase tracking-wider text-muted-bronze">Destination</p>
                      <p className="font-semibold text-charcoal-ink mt-0.5">
                        {td?.destination || "Your Shipping Address"}
                      </p>
                    </div>
                  </div>

                  {/* Scan Timeline */}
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
                            <p className="text-[10px] text-muted-bronze mt-0.5">Location: {scan.location}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-bronze italic">
                      Shipment details are being prepared. Tracking scans will appear here once manifested.
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Cancel Confirmation Modal */}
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
