"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, formatINR } from "@/lib/api";
import { useStore } from "@/context/StoreContext";
import { ShieldCheck, Tag, PartyPopper, Sparkles, CheckCircle2, Plus, X, Truck, XCircle, Loader2 } from "lucide-react";
import { HeritageSelect } from "@/components/ui/HeritageSelect";
import type { PincodeCheckResult } from "@/components/PincodeChecker";

interface Address {
  id: string;
  full_name: string;
  phone: string;
  line1: string;
  city: string;
  state_code: string;
  pincode: string;
}

interface CheckoutPreview {
  subtotal: number;
  coupon_code: string | null;
  coupon_discount_amount: number;
  is_threshold_coupon: boolean;
  coupon_min_order_value: number;
  tax_total: number;
  grand_total: number;
  cod_eligible: boolean;
  cod_advance_amount: number;
  cod_balance_due: number;
  sub_orders: {
    weaver_name: string;
    item_subtotal: number;
    allocated_discount: number;
    cgst: number;
    sgst: number;
    igst: number;
    net_payable: number;
  }[];
}

export default function CheckoutPage() {
  const router = useRouter();
  const { user, cart, clearCartLocal, appliedCoupon, setAppliedCoupon, setDrawerOpen, setOpenCouponsView, deliveryLocation, setDeliveryLocation } = useStore();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [paymentMode, setPaymentMode] = useState<"PREPAID" | "COD">("PREPAID");
  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [deliveryStatus, setDeliveryStatus] = useState<PincodeCheckResult | null>(null);
  const [checkingDelivery, setCheckingDelivery] = useState(false);

  // Stable idempotency key per cart + address + coupon combination so double-tapping Pay charges once
  const idempotencyKey = useMemo(() => {
    const cartSig = cart.map((c) => c.productId).sort().join(",");
    const base = `${cartSig}|${selectedAddressId}|${appliedCoupon || ""}|${paymentMode}`;
    if (typeof window !== "undefined" && window.crypto?.randomUUID) {
      return `chk-${window.crypto.randomUUID()}`;
    }
    return `chk-${Date.now()}-${base.length}`;
  }, [cart, selectedAddressId, appliedCoupon, paymentMode]);
  const [placedOrder, setPlacedOrder] = useState<{
    order_number: string;
    amount_due_now: number;
    grand_total: number;
    payment_mode: string;
  } | null>(null);

  // Quick add address form (standard e-commerce fields)
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newLine1, setNewLine1] = useState("");
  const [newLine2, setNewLine2] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newState, setNewState] = useState("KA");
  const [newPin, setNewPin] = useState("");

  useEffect(() => {
    if (!user) return;
    setNewName((v) => v || user.full_name || "");
    setNewPhone((v) => v || user.phone || "");
    apiFetch<Address[]>("/addresses").then((list) => {
      setAddresses(list);
      if (list.length > 0) {
        const matched =
          (deliveryLocation?.addressId && list.find((a) => a.id === deliveryLocation.addressId)) ||
          (deliveryLocation?.pincode && list.find((a) => a.pincode === deliveryLocation.pincode)) ||
          list[0];
        setSelectedAddressId(matched.id);
        setShowNewAddressForm(false);
      } else {
        setShowNewAddressForm(true);
      }
    });
  }, [user]);

  useEffect(() => {
    if (!user || cart.length === 0) return;
    let active = true;
    setError(null);
    apiFetch<CheckoutPreview>("/checkout/preview", {
      method: "POST",
      body: JSON.stringify({
        items: cart.map((c) => ({ product_id: c.productId, quantity: c.quantity ?? 1 })),
        address_id: selectedAddressId || null,
        coupon_code: appliedCoupon || null,
      }),
    })
      .then((prev) => {
        if (!active) return;
        setPreview(prev);
      })
      .catch((e) => {
        if (!active) return;
        const msg = e instanceof Error ? e.message : "Failed to calculate order summary";
        if (appliedCoupon) {
          // Applied coupon is no longer valid (e.g., cart subtotal dropped or expired); clear it and reload preview
          setAppliedCoupon(null);
          setError(`Coupon ${appliedCoupon} was removed: ${msg}`);
        } else {
          setError(msg);
        }
      });
    return () => {
      active = false;
    };
  }, [user, cart, selectedAddressId, appliedCoupon, setAppliedCoupon]);

  // Automatically verify deliverability for the selected address (Myntra/Flipkart style)
  useEffect(() => {
    const activeAddr = addresses.find((a) => a.id === selectedAddressId);
    const pin = activeAddr?.pincode?.replace(/\D/g, "").slice(0, 6);
    if (!pin || pin.length !== 6) {
      setDeliveryStatus(null);
      return;
    }
    let active = true;
    setCheckingDelivery(true);
    apiFetch<PincodeCheckResult>(`/delivery/check?pincode=${encodeURIComponent(pin)}`)
      .then((res) => {
        if (active) setDeliveryStatus(res);
      })
      .catch(() => {
        if (active) setDeliveryStatus(null);
      })
      .finally(() => {
        if (active) setCheckingDelivery(false);
      });
    return () => {
      active = false;
    };
  }, [addresses, selectedAddressId]);

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const created = await apiFetch<Address>("/addresses", {
      method: "POST",
      body: JSON.stringify({
        full_name: newName.trim() || user.full_name,
        phone: newPhone.trim() || user.phone,
        line1: newLine1.trim(),
        line2: newLine2.trim() || null,
        city: newCity.trim(),
        state_code: newState.toUpperCase(),
        pincode: newPin.trim(),
        is_default: addresses.length === 0,
      }),
    });
    setAddresses((prev) => [created, ...prev]);
    setSelectedAddressId(created.id);
    setDeliveryLocation({
      addressId: created.id,
      city: created.city,
      stateCode: created.state_code,
      pincode: created.pincode,
      label: created.full_name,
    });
    setShowNewAddressForm(false);
    setNewLine1("");
    setNewLine2("");
    setNewCity("");
    setNewPin("");
  };

  const loadRazorpayScript = (): Promise<boolean> =>
    new Promise((resolve) => {
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handlePlaceOrder = async () => {
    if (!selectedAddressId || cart.length === 0) return;
    setPlacing(true);
    setError(null);
    try {
      const created = await apiFetch<{
        order_number: string;
        amount_due_now: number;
        razorpay_order_id: string | null;
        razorpay_key_id: string;
      }>("/checkout/create-order", {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          items: cart.map((c) => ({ product_id: c.productId, quantity: c.quantity ?? 1 })),
          address_id: selectedAddressId,
          coupon_code: appliedCoupon || null,
          payment_mode: paymentMode,
        }),
      });

      if (
        created.razorpay_order_id &&
        created.amount_due_now > 0 &&
        !created.razorpay_key_id.startsWith("rzp_test_placeholder")
      ) {
        const loaded = await loadRazorpayScript();
        if (loaded) {
          const Rzp = (window as unknown as { Razorpay: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
          await new Promise<void>((resolve) => {
            const rzp = new Rzp({
              key: created.razorpay_key_id,
              amount: Math.round(created.amount_due_now * 100),
              currency: "INR",
              name: "Sasilks",
              description: `Order ${created.order_number}`,
              order_id: created.razorpay_order_id,
              prefill: { name: user?.full_name, email: user?.email, contact: user?.phone },
              theme: { color: "#5B1422" },
              handler: () => resolve(),
              modal: { ondismiss: () => resolve() },
            });
            rzp.open();
          });
        }
      } else if (
        process.env.NODE_ENV === "development" &&
        created.razorpay_order_id &&
        created.amount_due_now > 0
      ) {
        // Dev-only placeholder mode: simulate Razorpay payment.captured webhook so order marks PAID cleanly
        await apiFetch("/webhooks/razorpay", {
          method: "POST",
          body: JSON.stringify({
            event: "payment.captured",
            payload: {
              payment: {
                entity: {
                  id: `pay_mock_${Date.now()}`,
                  order_id: created.razorpay_order_id,
                },
              },
            },
          }),
        });
      }

      clearCartLocal();
      setPlacedOrder({
        order_number: created.order_number,
        amount_due_now: created.amount_due_now,
        grand_total: preview?.grand_total ?? created.amount_due_now,
        payment_mode: paymentMode,
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to create order");
    } finally {
      setPlacing(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto p-12 text-center">
        <p className="font-serif text-2xl text-kanjeevaram-maroon">Please sign in to checkout</p>
      </div>
    );
  }

  if (placedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <div className="relative overflow-hidden bg-sandstone-card border-2 border-antique-gold rounded-2xl p-8 sm:p-10 text-center space-y-5 shadow-xl">
          <div className="flex items-center justify-center gap-3 text-kanjeevaram-maroon">
            <Sparkles className="w-6 h-6 text-antique-gold animate-pulse" />
            <div className="w-16 h-16 rounded-full bg-kanjeevaram-maroon text-ivory-silk flex items-center justify-center shadow-md">
              <PartyPopper className="w-8 h-8 text-gold-shimmer" />
            </div>
            <Sparkles className="w-6 h-6 text-antique-gold animate-pulse" />
          </div>

          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-success/10 border border-success/35 text-success text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Order Confirmed &amp; Loom Reserved
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon">
              Thank You for Celebrating Handloom Heritage!
            </h1>
            <p className="text-sm text-muted-bronze max-w-md mx-auto">
              Your 1-of-1 heirloom saree order has been placed and our master weaver guild has
              been notified to prepare your insured dispatch.
            </p>
          </div>

          <div className="bg-ivory-silk border border-outline-subtle rounded-xl p-4 max-w-md mx-auto text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-muted-bronze">Order Number</span>
              <strong className="text-kanjeevaram-maroon">{placedOrder.order_number}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-bronze">Payment Mode</span>
              <strong className="text-charcoal-ink">{placedOrder.payment_mode}</strong>
            </div>
            <div className="flex justify-between pt-2 border-t border-outline-subtle text-sm font-bold text-kanjeevaram-maroon">
              <span>Order Total</span>
              <span className="tabular-nums">{formatINR(placedOrder.grand_total)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/account/orders"
              className="px-6 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded-lg text-xs font-semibold hover:bg-deep-maroon transition"
            >
              View Order &amp; GST Invoice
            </Link>
            <Link
              href="/collections"
              className="px-6 py-2.5 border border-antique-gold bg-ivory-silk text-kanjeevaram-maroon rounded-lg text-xs font-semibold hover:bg-parchment-hover transition"
            >
              Explore More Weaves
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-8 sm:py-10 space-y-6">
      <h1 className="font-serif text-3xl font-bold text-kanjeevaram-maroon">
        Checkout &amp; Order Summary
      </h1>

      <div className="grid lg:grid-cols-3 gap-8 items-start">
      <div className="lg:col-span-2 min-w-0 space-y-6">

        {/* Address Selection */}
        <div className="t-card-in bg-sandstone-card border border-outline-subtle rounded-lg p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-xl font-semibold">Delivery Address</h2>
            <button
              type="button"
              onClick={() => setShowNewAddressForm(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-kanjeevaram-maroon text-kanjeevaram-maroon text-xs font-medium hover:bg-parchment-hover transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Add New Address
            </button>
          </div>

          {addresses.length > 0 && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-muted-bronze mb-1">
                  Select Saved Address
                </label>
                <HeritageSelect
                  value={selectedAddressId}
                  onChange={(id) => {
                    setSelectedAddressId(id);
                    const picked = addresses.find((a) => a.id === id);
                    if (picked) {
                      setDeliveryLocation({
                        addressId: picked.id,
                        city: picked.city,
                        stateCode: picked.state_code,
                        pincode: picked.pincode,
                        label: picked.full_name,
                      });
                    }
                  }}
                  placeholder="Choose a delivery address"
                  options={addresses.map((addr) => ({
                    value: addr.id,
                    label: `${addr.full_name} — ${addr.city}, ${addr.state_code} ${addr.pincode}`,
                  }))}
                />
              </div>

              {(() => {
                const activeAddr = addresses.find((a) => a.id === selectedAddressId);
                if (!activeAddr) return null;
                return (
                  <div className="p-3 rounded border border-outline-subtle bg-ivory-silk text-xs space-y-1">
                    <p className="font-semibold text-sm text-kanjeevaram-maroon">
                      {activeAddr.full_name}
                      <span className="ml-2 font-normal text-xs text-muted-bronze">
                        {activeAddr.phone}
                      </span>
                    </p>
                    <p className="text-charcoal-ink leading-relaxed">
                      {activeAddr.line1}, {activeAddr.city}, {activeAddr.state_code}{" "}
                      <span className="tabular-nums font-medium">{activeAddr.pincode}</span>
                    </p>
                    <div className="pt-2 mt-2 border-t border-outline-subtle/70 flex items-center gap-2 text-xs">
                      {checkingDelivery ? (
                        <span className="inline-flex items-center gap-1.5 text-muted-bronze">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Checking delivery for {activeAddr.pincode}...
                        </span>
                      ) : deliveryStatus ? (
                        deliveryStatus.serviceable ? (
                          <span className="inline-flex items-center gap-1.5 text-success font-medium">
                            <Truck className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Deliverable by{" "}
                              <strong>{deliveryStatus.estimated_delivery_date || deliveryStatus.estimated_days}</strong>
                              {" • "}
                              {deliveryStatus.cod_available ? "COD & Prepaid available" : "Prepaid only"}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-error font-medium">
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{deliveryStatus.message}</span>
                          </span>
                        )
                      ) : null}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

        </div>

        {/* Order Items (balanced Myntra/Flipkart style left pane) */}
        {cart.length > 0 && (
          <div className="t-card-in bg-sandstone-card border border-outline-subtle rounded-lg p-4 sm:p-6 space-y-3">
            <h2 className="font-serif text-xl font-semibold">
              Order Items ({cart.reduce((sum, i) => sum + (i.quantity ?? 1), 0)})
            </h2>
            <div className="divide-y divide-outline-subtle/70">
              {cart.map((item) => (
                <div key={item.productId} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3.5">
                  <img
                    src={
                      item.imageUrl ||
                      "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=200&q=80"
                    }
                    alt={item.title}
                    className="w-16 h-20 rounded-md object-cover border border-outline-subtle shrink-0 bg-ivory-silk"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-serif font-semibold text-sm sm:text-base text-charcoal-ink line-clamp-2 leading-snug">
                      {item.title}
                    </p>
                    <p className="text-xs text-muted-bronze truncate">{item.weaverName}</p>
                    <p className="text-xs text-muted-bronze">
                      Qty: <strong className="text-charcoal-ink">{item.quantity ?? 1}</strong>
                      {(item.quantity ?? 1) > 1 ? ` • ${formatINR(item.price)} each` : ""}
                    </p>
                  </div>
                  <span className="font-semibold text-sm sm:text-base text-kanjeevaram-maroon tabular-nums shrink-0">
                    {formatINR(item.price * (item.quantity ?? 1))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Summary */}
      <div
        style={{ "--stagger-index": 1 } as React.CSSProperties}
        className="t-card-in lg:sticky lg:top-20 min-w-0 w-full bg-sandstone-card border border-outline-subtle rounded-lg p-4 sm:p-6 h-fit space-y-4"
      >
        <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">Order Summary</h2>

        {/* Coupon summary link — coupons are managed exclusively inside the Bag Coupons view */}
        <button
          type="button"
          onClick={() => {
            setOpenCouponsView(true);
            setDrawerOpen(true);
          }}
          className={`w-full px-3 py-2.5 rounded-lg border flex items-center justify-between gap-2 text-left text-xs transition ${
            appliedCoupon
              ? "bg-success/10 border-success/40 hover:bg-success/15"
              : "bg-ivory-silk border-outline-subtle hover:bg-parchment-hover hover:border-kanjeevaram-maroon/50"
          }`}
        >
          <span className="flex items-center gap-2 min-w-0 truncate font-medium">
            <Tag
              className={`w-3.5 h-3.5 shrink-0 ${
                appliedCoupon ? "text-success" : "text-antique-gold"
              }`}
            />
            <span className={appliedCoupon ? "text-success truncate" : "text-kanjeevaram-maroon truncate"}>
              {appliedCoupon
                ? `Coupon ${appliedCoupon} applied`
                : "Apply a coupon in your bag"}
            </span>
          </span>
          <span className="text-[11px] font-semibold text-kanjeevaram-maroon underline shrink-0">
            {appliedCoupon ? "Change" : "View Coupons"}
          </span>
        </button>

        {preview && (
          <div className="space-y-2 text-sm border-t border-outline-subtle pt-4">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatINR(preview.subtotal)}</span>
            </div>
            {preview.coupon_discount_amount > 0 && (
              <div className="flex justify-between text-kanjeevaram-maroon">
                <span>Coupon ({preview.coupon_code})</span>
                <span className="tabular-nums">-{formatINR(preview.coupon_discount_amount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>
                Handloom GST (5%){" "}
                <Link href="/pricing" className="text-[11px] text-kanjeevaram-maroon underline">
                  Policy
                </Link>
              </span>
              <span className="tabular-nums">{formatINR(preview.tax_total)}</span>
            </div>
            <div className="flex justify-between">
              <span>
                Atelier Dispatch (Insured){" "}
                <Link href="/legal/refunds" className="text-[11px] text-kanjeevaram-maroon underline">
                  Policy
                </Link>
              </span>
              <span className="text-success font-medium">Complimentary (₹0)</span>
            </div>
            <div className="flex justify-between font-bold text-base text-kanjeevaram-maroon border-t border-outline-subtle pt-2">
              <span>Total Payable</span>
              <span className="tabular-nums">{formatINR(preview.grand_total)}</span>
            </div>
            {paymentMode === "COD" && preview.cod_eligible && preview.cod_advance_amount > 0 && (
              <div className="p-2.5 bg-ivory-silk rounded border border-outline-subtle text-xs space-y-1">
                <div className="flex justify-between font-semibold text-kanjeevaram-maroon">
                  <span>Advance Due Now (Online)</span>
                  <span className="tabular-nums">{formatINR(preview.cod_advance_amount)}</span>
                </div>
                <div className="flex justify-between text-muted-bronze">
                  <span>Balance on Delivery (COD)</span>
                  <span className="tabular-nums">{formatINR(preview.cod_balance_due)}</span>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-2 text-xs pt-2">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              checked={paymentMode === "PREPAID"}
              onChange={() => setPaymentMode("PREPAID")}
              className="accent-kanjeevaram-maroon"
            />
            Online Payment (UPI, Cards &amp; NetBanking)
          </label>
          <label className="flex items-center gap-2 opacity-80">
            <input
              type="radio"
              disabled={!preview?.cod_eligible}
              checked={paymentMode === "COD"}
              onChange={() => setPaymentMode("COD")}
              className="accent-kanjeevaram-maroon"
            />
            Cash on Delivery {preview?.cod_eligible ? "" : "(Not available for this weave)"}
          </label>
        </div>

        {error && <p className="text-xs text-error font-medium">{error}</p>}

        <button
          onClick={handlePlaceOrder}
          disabled={
            placing ||
            !selectedAddressId ||
            cart.length === 0 ||
            (deliveryStatus !== null && !deliveryStatus.serviceable)
          }
          className="w-full py-3 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium text-sm flex items-center justify-center gap-2 hover:bg-deep-maroon transition disabled:opacity-50"
        >
          <ShieldCheck className="w-4 h-4 text-antique-gold" />
          {placing ? "Securing Order..." : "Create Order & Pay"}
        </button>

        <p className="text-[11px] text-muted-bronze leading-relaxed text-center">
          No hidden fees — total payable above includes taxes and insured shipping. By placing this
          order, you acknowledge our{" "}
          <Link href="/legal/terms" className="text-kanjeevaram-maroon underline">
            Terms
          </Link>
          ,{" "}
          <Link href="/legal/privacy" className="text-kanjeevaram-maroon underline">
            Privacy Policy
          </Link>
          , and{" "}
          <Link href="/legal/refunds" className="text-kanjeevaram-maroon underline">
            Refund &amp; Return Policy
          </Link>
          .
        </p>
      </div>
      </div>

      {showNewAddressForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add New Delivery Address"
          style={{ marginTop: 0 }}
          onClick={() => setShowNewAddressForm(false)}
          className="fixed inset-0 z-[80] bg-charcoal-ink/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddAddress}
            className="bg-sandstone-card border border-outline-subtle rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-3 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-outline-subtle pb-2.5">
              <div>
                <h3 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                  Add Delivery Address
                </h3>
                <p className="text-[11px] text-muted-bronze">
                  Fields marked <span className="text-error font-semibold">*</span> are mandatory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewAddressForm(false)}
                aria-label="Close address form"
                className="h-8 w-8 flex items-center justify-center rounded-full hover:bg-ivory-silk text-charcoal-ink transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">
                  Full Name <span className="text-error">*</span>
                </label>
                <input
                  required
                  placeholder="Recipient full name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full min-w-0 px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Mobile Number <span className="text-error">*</span>
                </label>
                <input
                  required
                  type="tel"
                  inputMode="tel"
                  placeholder="10-digit mobile number"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full min-w-0 px-3 py-2 rounded border border-outline-strong bg-ivory-silk tabular-nums"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Pincode <span className="text-error">*</span>
                </label>
                <input
                  required
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit pincode"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full min-w-0 px-3 py-2 rounded border border-outline-strong bg-ivory-silk tabular-nums"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">
                  State <span className="text-error">*</span>
                </label>
                <HeritageSelect
                  required
                  value={newState}
                  onChange={setNewState}
                  options={[
                    { value: "KA", label: "Karnataka (KA)" },
                    { value: "MH", label: "Maharashtra (MH)" },
                    { value: "TN", label: "Tamil Nadu (TN)" },
                    { value: "KL", label: "Kerala (KL)" },
                    { value: "TS", label: "Telangana (TS)" },
                    { value: "AP", label: "Andhra Pradesh (AP)" },
                    { value: "DL", label: "Delhi (DL)" },
                    { value: "WB", label: "West Bengal (WB)" },
                    { value: "GJ", label: "Gujarat (GJ)" },
                    { value: "RJ", label: "Rajasthan (RJ)" },
                    { value: "UP", label: "Uttar Pradesh (UP)" },
                    { value: "HR", label: "Haryana (HR)" },
                    { value: "PB", label: "Punjab (PB)" },
                    { value: "MP", label: "Madhya Pradesh (MP)" },
                    { value: "OR", label: "Odisha (OR)" },
                    { value: "BR", label: "Bihar (BR)" },
                    { value: "AS", label: "Assam (AS)" },
                    { value: "GA", label: "Goa (GA)" },
                    { value: "UK", label: "Uttarakhand (UK)" },
                    { value: "HP", label: "Himachal Pradesh (HP)" },
                    { value: "JH", label: "Jharkhand (JH)" },
                    { value: "CG", label: "Chhattisgarh (CG)" },
                    { value: "JK", label: "Jammu & Kashmir (JK)" },
                  ]}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">
                  Flat / House No., Building, Street <span className="text-error">*</span>
                </label>
                <input
                  required
                  placeholder="House/Flat No., Apartment, Street"
                  value={newLine1}
                  onChange={(e) => setNewLine1(e.target.value)}
                  className="w-full min-w-0 px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Area, Landmark (Optional)
                </label>
                <input
                  placeholder="Colony, Sector, Landmark"
                  value={newLine2}
                  onChange={(e) => setNewLine2(e.target.value)}
                  className="w-full min-w-0 px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">
                  City / Town <span className="text-error">*</span>
                </label>
                <input
                  required
                  placeholder="City or Town"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  className="w-full min-w-0 px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-subtle">
              <button
                type="button"
                onClick={() => setShowNewAddressForm(false)}
                className="px-4 py-2 rounded border border-outline-strong text-charcoal-ink hover:bg-ivory-silk transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded font-semibold hover:bg-deep-maroon transition"
              >
                Save Address
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
