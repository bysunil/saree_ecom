"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, formatINR } from "@/lib/api";
import { useStore } from "@/context/StoreContext";
import { ShieldCheck, Tag, PartyPopper, Sparkles, CheckCircle2 } from "lucide-react";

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
  const { user, cart, clearCartLocal } = useStore();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | undefined>(undefined);
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [paymentMode, setPaymentMode] = useState<"PREPAID" | "COD">("PREPAID");
  const [couponOptions, setCouponOptions] = useState<{
    applicable: {
      id: string;
      code: string;
      discount_type: string;
      discount_value: number;
      estimated_savings: number;
      reason: string;
    }[];
    not_applicable: {
      id: string;
      code: string;
      discount_type: string;
      discount_value: number;
      shortfall: number;
      reason: string;
    }[];
  }>({ applicable: [], not_applicable: [] });
  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<{
    order_number: string;
    amount_due_now: number;
    grand_total: number;
    payment_mode: string;
  } | null>(null);

  // Quick add address form
  const [newLine1, setNewLine1] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newState, setNewState] = useState("KA");
  const [newPin, setNewPin] = useState("");

  useEffect(() => {
    if (!user) return;
    apiFetch<Address[]>("/addresses").then((list) => {
      setAddresses(list);
      if (list.length > 0) setSelectedAddressId(list[0].id);
    });
  }, [user]);

  useEffect(() => {
    if (!user || cart.length === 0) return;
    setError(null);
    apiFetch<CheckoutPreview>("/checkout/preview", {
      method: "POST",
      body: JSON.stringify({
        items: cart.map((c) => ({ product_id: c.productId, quantity: 1 })),
        address_id: selectedAddressId || null,
        coupon_code: appliedCoupon || null,
      }),
    })
      .then((prev) => {
        setPreview(prev);
        apiFetch<typeof couponOptions>(`/checkout/coupons?subtotal=${prev.subtotal}`)
          .then(setCouponOptions)
          .catch(() => {});
      })
      .catch((e) => setError(e.message));
  }, [user, cart, selectedAddressId, appliedCoupon]);

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const created = await apiFetch<Address>("/addresses", {
      method: "POST",
      body: JSON.stringify({
        full_name: user.full_name,
        phone: user.phone,
        line1: newLine1,
        city: newCity,
        state_code: newState.toUpperCase(),
        pincode: newPin,
        is_default: true,
      }),
    });
    setAddresses((prev) => [created, ...prev]);
    setSelectedAddressId(created.id);
    setNewLine1("");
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
        body: JSON.stringify({
          items: cart.map((c) => ({ product_id: c.productId, quantity: 1 })),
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
              name: "Kalyani Heritage Handlooms",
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
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-10 grid lg:grid-cols-3 gap-8">
      <div className="lg:col-span-2 min-w-0 space-y-6">
        <h1 className="font-serif text-3xl font-bold text-kanjeevaram-maroon">
          Checkout &amp; Order Summary
        </h1>

        {/* Address Selection */}
        <div className="t-card-in bg-sandstone-card border border-outline-subtle rounded-lg p-6 space-y-4">
          <h2 className="font-serif text-xl font-semibold">1. Delivery Address</h2>
          {addresses.map((addr) => (
            <label
              key={addr.id}
              className={`block p-3 rounded border cursor-pointer text-sm ${
                selectedAddressId === addr.id
                  ? "border-kanjeevaram-maroon bg-ivory-silk"
                  : "border-outline-subtle"
              }`}
            >
              <input
                type="radio"
                name="address"
                checked={selectedAddressId === addr.id}
                onChange={() => setSelectedAddressId(addr.id)}
                className="mr-2 accent-kanjeevaram-maroon"
              />
              <strong>{addr.full_name}</strong> — {addr.line1}, {addr.city}, {addr.state_code}{" "}
              {addr.pincode}
            </label>
          ))}

          <form onSubmit={handleAddAddress} className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2">
            <p className="col-span-2 sm:col-span-6 text-[11px] text-muted-bronze">
              Fields marked <span className="text-error font-semibold">*</span> are mandatory.
            </p>
            <input
              required
              placeholder="Address line 1 *"
              value={newLine1}
              onChange={(e) => setNewLine1(e.target.value)}
              className="col-span-2 sm:col-span-3 min-w-0 px-3 py-2 rounded border border-outline-strong bg-ivory-silk text-xs"
            />
            <input
              required
              placeholder="City *"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              className="col-span-2 sm:col-span-1 min-w-0 px-3 py-2 rounded border border-outline-strong bg-ivory-silk text-xs"
            />
            <input
              required
              placeholder="State (KA) *"
              value={newState}
              onChange={(e) => setNewState(e.target.value)}
              className="col-span-1 min-w-0 px-2.5 py-2 rounded border border-outline-strong bg-ivory-silk text-xs uppercase"
            />
            <input
              required
              placeholder="PIN *"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              className="col-span-1 min-w-0 px-2.5 py-2 rounded border border-outline-strong bg-ivory-silk text-xs"
            />
            <button
              type="submit"
              className="col-span-2 sm:col-span-6 py-2 border border-kanjeevaram-maroon text-kanjeevaram-maroon rounded text-xs font-medium hover:bg-parchment-hover transition"
            >
              + Save New Delivery Address
            </button>
          </form>
        </div>

        {/* Split Sub-Orders Preview */}
        {preview && preview.sub_orders.length > 0 && (
          <div className="bg-sandstone-card border border-outline-subtle rounded-lg p-6 space-y-3">
            <h2 className="font-serif text-xl font-semibold">
              2. Atelier Dispatch Packages ({preview.sub_orders.length})
            </h2>
            {preview.sub_orders.map((so, idx) => (
              <div
                key={idx}
                className="p-3 bg-ivory-silk rounded border border-outline-subtle text-xs flex justify-between items-center"
              >
                <div>
                  <p className="font-semibold text-sm text-kanjeevaram-maroon">{so.weaver_name}</p>
                  <p className="text-muted-bronze mt-0.5">
                    CGST: {formatINR(so.cgst)} • SGST: {formatINR(so.sgst)} • IGST:{" "}
                    {formatINR(so.igst)}
                  </p>
                </div>
                <span className="font-semibold text-sm tabular-nums">{formatINR(so.net_payable)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right Summary */}
      <div
        style={{ "--stagger-index": 1 } as React.CSSProperties}
        className="t-card-in bg-sandstone-card border border-outline-subtle rounded-lg p-6 h-fit space-y-4"
      >
        <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">Order Summary</h2>

        {cart.length > 0 && (
          <div className="space-y-2.5 border-b border-outline-subtle pb-3">
            {cart.map((item) => (
              <div key={item.productId} className="flex items-center gap-3 text-xs">
                <img
                  src={
                    item.imageUrl ||
                    "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=200&q=80"
                  }
                  alt={item.title}
                  className="w-12 h-14 rounded object-cover border border-outline-subtle shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-serif font-semibold text-sm text-charcoal-ink truncate">
                    {item.title}
                  </p>
                  <p className="text-muted-bronze truncate">{item.weaverName}</p>
                </div>
                <span className="font-semibold tabular-nums shrink-0">
                  {formatINR(item.price)}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <div className="flex-1 flex items-center gap-1.5 bg-ivory-silk border border-outline-strong rounded px-2.5 focus-within:border-kanjeevaram-maroon focus-within:ring-2 focus-within:ring-kanjeevaram-maroon/20">
            <Tag className="w-3.5 h-3.5 text-antique-gold" />
            <input
              placeholder="Coupon (e.g. FESTIVE2000)"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              className="w-full py-2 text-xs bg-transparent outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setAppliedCoupon(couponCode || undefined)}
            className="px-3 py-2 bg-charcoal-ink text-ivory-silk text-xs rounded font-medium"
          >
            Apply
          </button>
        </div>

        {(couponOptions.applicable.length > 0 || couponOptions.not_applicable.length > 0) && (
          <div className="space-y-2 text-xs">
            {couponOptions.applicable.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-kanjeevaram-maroon uppercase tracking-wider text-[10px]">
                  Applicable Coupons
                </p>
                {couponOptions.applicable.map((c) => {
                  const isApplied = appliedCoupon === c.code;
                  return (
                    <div
                      key={c.id}
                      className={`p-2.5 rounded border flex items-center justify-between gap-2 ${
                        isApplied
                          ? "bg-success/10 border-success/40"
                          : "bg-ivory-silk border-outline-subtle"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-kanjeevaram-maroon">{c.code}</p>
                        <p className="text-[11px] text-success">{c.reason}</p>
                      </div>
                      {isApplied ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedCoupon(undefined);
                            setCouponCode("");
                          }}
                          className="px-2.5 py-1 rounded border border-error/50 text-error text-[11px] font-medium shrink-0"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setCouponCode(c.code);
                            setAppliedCoupon(c.code);
                          }}
                          className="px-2.5 py-1 rounded bg-kanjeevaram-maroon text-ivory-silk text-[11px] font-semibold shrink-0 hover:bg-deep-maroon"
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {couponOptions.not_applicable.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="font-semibold text-muted-bronze uppercase tracking-wider text-[10px]">
                  Not Applicable Yet
                </p>
                {couponOptions.not_applicable.map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded border border-outline-subtle bg-ivory-silk/50 flex items-center justify-between gap-2 opacity-80"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-charcoal-ink">{c.code}</p>
                      <p className="text-[11px] text-muted-bronze">{c.reason}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-charcoal-ink/10 text-muted-bronze text-[10px] font-medium shrink-0">
                      Locked
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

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
              <span>Handloom GST (5%)</span>
              <span className="tabular-nums">{formatINR(preview.tax_total)}</span>
            </div>
            <div className="flex justify-between">
              <span>Shipping (Insured)</span>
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
          disabled={placing || !selectedAddressId || cart.length === 0}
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
  );
}
