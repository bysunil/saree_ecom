"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  X,
  ShoppingBag,
  Trash2,
  ArrowRight,
  Flame,
  Minus,
  Plus,
  Tag,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { apiFetch, formatINR } from "@/lib/api";

interface CouponOption {
  id: string;
  code: string;
  discount_type: string;
  discount_value: number;
  estimated_savings?: number;
  shortfall?: number;
  reason: string;
}

export function CartDrawer() {
  const pathname = usePathname();
  const {
    user,
    cart,
    drawerOpen,
    setDrawerOpen,
    openCouponsView,
    setOpenCouponsView,
    removeFromCart,
    updateCartQuantity,
    appliedCoupon,
    setAppliedCoupon,
  } = useStore();

  const [couponInput, setCouponInput] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponApplying, setCouponApplying] = useState(false);
  const showCouponsList = openCouponsView;
  const setShowCouponsList = setOpenCouponsView;
  const [couponMessage, setCouponMessage] = useState<{
    type: "error" | "warning" | "success";
    text: string;
  } | null>(null);
  const [couponOptions, setCouponOptions] = useState<{
    applicable: CouponOption[];
    not_applicable: CouponOption[];
  }>({ applicable: [], not_applicable: [] });

  const subtotal = cart.reduce((sum, item) => sum + item.price * (item.quantity ?? 1), 0);

  useEffect(() => {
    setDrawerOpen(false);
    setShowCouponsList(false);
  }, [pathname, setDrawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen, setDrawerOpen]);

  useEffect(() => {
    if (!drawerOpen || !user || cart.length === 0) return;
    let active = true;
    apiFetch<typeof couponOptions>(`/checkout/coupons?subtotal=${subtotal}`)
      .then((opts) => {
        if (active) setCouponOptions(opts);
      })
      .catch(() => {});

    if (appliedCoupon) {
      apiFetch<{ coupon_discount_amount: number }>("/checkout/preview", {
        method: "POST",
        body: JSON.stringify({
          items: cart.map((c) => ({ product_id: c.productId, quantity: c.quantity ?? 1 })),
          coupon_code: appliedCoupon,
        }),
      })
        .then((prev) => {
          if (active) {
            setCouponDiscount(prev.coupon_discount_amount || 0);
            setCouponInput(appliedCoupon);
          }
        })
        .catch((e: unknown) => {
          if (!active) return;
          const removed = appliedCoupon;
          const msg = e instanceof Error ? e.message : "Coupon is no longer valid.";
          setAppliedCoupon(null);
          setCouponDiscount(0);
          setCouponMessage({
            type: "warning",
            text: `Coupon ${removed} was removed: ${msg}`,
          });
        });
    } else {
      setCouponDiscount(0);
    }

    return () => {
      active = false;
    };
  }, [drawerOpen, user, cart, subtotal, appliedCoupon, setAppliedCoupon]);

  const applyCouponInCart = async (rawCode: string) => {
    if (!user || cart.length === 0) return;
    const trimmed = rawCode.trim().toUpperCase();
    const prevCoupon = appliedCoupon;

    if (prevCoupon && prevCoupon !== trimmed) {
      setAppliedCoupon(null);
      setCouponDiscount(0);
    }

    if (!trimmed) {
      setCouponMessage({
        type: "warning",
        text: "Please enter a coupon code before clicking Apply.",
      });
      return;
    }
    if (/[,+;|/]/.test(trimmed) || trimmed.split(/\s+/).length > 1) {
      setCouponMessage({
        type: "warning",
        text: "Only 1 coupon is applicable per order. You cannot club multiple coupons together.",
      });
      return;
    }
    if (prevCoupon && prevCoupon === trimmed) {
      setCouponMessage({
        type: "warning",
        text: `Coupon ${trimmed} is already applied. Only 1 coupon is applicable per order.`,
      });
      return;
    }

    setCouponApplying(true);
    setCouponMessage(null);
    try {
      const prev = await apiFetch<{ coupon_discount_amount: number }>("/checkout/preview", {
        method: "POST",
        body: JSON.stringify({
          items: cart.map((c) => ({ product_id: c.productId, quantity: c.quantity ?? 1 })),
          coupon_code: trimmed,
        }),
      });
      setCouponInput(trimmed);
      setAppliedCoupon(trimmed);
      setCouponDiscount(prev.coupon_discount_amount || 0);
      setShowCouponsList(false);
      if (prevCoupon && prevCoupon !== trimmed) {
        setCouponMessage({
          type: "warning",
          text: `Only 1 coupon allowed. Removed ${prevCoupon} and applied ${trimmed} — saving ${formatINR(prev.coupon_discount_amount)}.`,
        });
      } else {
        setCouponMessage({
          type: "success",
          text: `Coupon ${trimmed} applied! You saved ${formatINR(prev.coupon_discount_amount)}.`,
        });
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Invalid coupon code. Please try again.";
      setCouponDiscount(0);
      setCouponMessage({
        type: "error",
        text: prevCoupon
          ? `${msg} Previously applied coupon ${prevCoupon} was removed.`
          : msg,
      });
    } finally {
      setCouponApplying(false);
    }
  };

  const removeCouponInCart = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponDiscount(0);
    setCouponMessage(null);
  };

  if (!drawerOpen) return null;

  const totalAfterCoupon = Math.max(0, subtotal - (appliedCoupon ? couponDiscount : 0));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your Heritage Bag"
      onClick={() => setDrawerOpen(false)}
      className="t-backdrop-in fixed inset-0 z-[60] flex justify-end bg-charcoal-ink/50 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="t-drawer-right relative w-full max-w-md bg-ivory-silk h-full flex flex-col border-l border-outline-subtle shadow-2xl overflow-hidden"
      >
        {showCouponsList ? (
          /* Dedicated Coupons Screen on Top of Bag */
          <div className="flex flex-col h-full bg-ivory-silk">
            <div className="p-4 sm:p-5 border-b border-outline-subtle flex items-center justify-between gap-2 bg-sandstone-card">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowCouponsList(false)}
                  aria-label="Back to bag"
                  className="h-8 w-8 flex items-center justify-center rounded-full border border-outline-subtle bg-ivory-silk text-charcoal-ink hover:bg-parchment-hover transition shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <h2 className="font-serif text-xl font-semibold text-kanjeevaram-maroon leading-tight">
                    Apply Coupons
                  </h2>
                  <p className="text-[11px] text-muted-bronze truncate">
                    Only 1 coupon per order • Cannot be clubbed
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCouponsList(false);
                  setDrawerOpen(false);
                }}
                aria-label="Close bag"
                className="h-8 w-8 flex items-center justify-center rounded-full text-charcoal-ink hover:bg-parchment-hover transition shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {user ? (
                <>
                  <div className="space-y-2">
                    <div className="flex gap-2 min-w-0">
                      <div className="flex-1 min-w-0 flex items-center gap-1.5 bg-sandstone-card/40 border border-outline-strong rounded px-2.5 focus-within:border-kanjeevaram-maroon focus-within:ring-2 focus-within:ring-kanjeevaram-maroon/20">
                        <Tag className="w-3.5 h-3.5 text-antique-gold shrink-0" />
                        <input
                          placeholder="Enter coupon code"
                          value={couponInput}
                          onChange={(e) => {
                            setCouponInput(e.target.value.toUpperCase());
                            if (couponMessage?.type === "error") setCouponMessage(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              applyCouponInCart(couponInput);
                            }
                          }}
                          className="w-full min-w-0 py-2.5 text-xs bg-transparent outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={couponApplying}
                        onClick={() => applyCouponInCart(couponInput)}
                        className="px-4 py-2.5 bg-kanjeevaram-maroon text-ivory-silk text-xs rounded font-semibold hover:bg-deep-maroon transition disabled:opacity-50 shrink-0"
                      >
                        {couponApplying ? "..." : "Apply"}
                      </button>
                    </div>

                    {appliedCoupon && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-success/40 bg-success/10 text-xs">
                        <span className="flex items-center gap-1.5 text-success font-medium truncate">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          Applied: <strong>{appliedCoupon}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={removeCouponInCart}
                          className="font-semibold text-error hover:underline shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    )}

                    {couponMessage && (
                      <div
                        role="alert"
                        className={`flex items-start gap-2 px-3 py-2 rounded border text-xs leading-snug ${
                          couponMessage.type === "error"
                            ? "bg-error/10 border-error/40 text-error"
                            : couponMessage.type === "warning"
                            ? "bg-antique-gold/15 border-antique-gold/50 text-kanjeevaram-maroon"
                            : "bg-success/10 border-success/40 text-success"
                        }`}
                      >
                        {couponMessage.type === "error" ? (
                          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : couponMessage.type === "warning" ? (
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span>{couponMessage.text}</span>
                      </div>
                    )}
                  </div>

                  {couponOptions.applicable.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-kanjeevaram-maroon uppercase tracking-wider">
                        Applicable Coupons ({couponOptions.applicable.length})
                      </p>
                      {couponOptions.applicable.map((c) => {
                        const isActive = appliedCoupon === c.code;
                        return (
                          <div
                            key={c.id}
                            className={`p-3 rounded-lg border space-y-1.5 ${
                              isActive
                                ? "bg-success/10 border-success/40"
                                : "bg-sandstone-card/60 border-outline-subtle"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-dashed border-kanjeevaram-maroon/50 bg-ivory-silk text-xs font-bold text-kanjeevaram-maroon tracking-wide">
                                {c.code}
                              </span>
                              {isActive ? (
                                <button
                                  type="button"
                                  onClick={removeCouponInCart}
                                  className="px-3 py-1 rounded border border-error/50 text-error text-xs font-semibold hover:bg-error/5 transition shrink-0"
                                >
                                  Remove
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={couponApplying}
                                  onClick={() => applyCouponInCart(c.code)}
                                  className="px-3 py-1 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon transition disabled:opacity-50 shrink-0"
                                >
                                  Apply
                                </button>
                              )}
                            </div>
                            <p className="text-xs text-success leading-snug">{c.reason}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {couponOptions.not_applicable.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-muted-bronze uppercase tracking-wider">
                        Not Applicable Yet ({couponOptions.not_applicable.length})
                      </p>
                      {couponOptions.not_applicable.map((c) => (
                        <div
                          key={c.id}
                          className="p-3 rounded-lg border border-outline-subtle bg-sandstone-card/30 space-y-1 opacity-80"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-dashed border-outline-strong bg-ivory-silk text-xs font-bold text-charcoal-ink tracking-wide">
                              {c.code}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-charcoal-ink/10 text-muted-bronze text-[10px] font-semibold shrink-0">
                              Locked
                            </span>
                          </div>
                          <p className="text-xs text-muted-bronze leading-snug">{c.reason}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {couponOptions.applicable.length === 0 &&
                    couponOptions.not_applicable.length === 0 && (
                      <p className="text-xs text-muted-bronze text-center py-6">
                        No active coupons available right now.
                      </p>
                    )}
                </>
              ) : (
                <div className="text-center py-12 space-y-3">
                  <Tag className="w-8 h-8 text-antique-gold mx-auto" />
                  <p className="text-sm font-medium text-charcoal-ink">
                    Sign in to view and apply coupons
                  </p>
                  <Link
                    href="/login?next=/checkout"
                    onClick={() => {
                      setShowCouponsList(false);
                      setDrawerOpen(false);
                    }}
                    className="inline-block px-5 py-2 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon transition"
                  >
                    Sign In
                  </Link>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-outline-subtle bg-sandstone-card flex items-center justify-between gap-3">
              <div className="text-xs">
                <p className="text-muted-bronze">Bag Total (excl. GST)</p>
                <p className="font-semibold text-base text-kanjeevaram-maroon tabular-nums">
                  {formatINR(totalAfterCoupon)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCouponsList(false)}
                className="px-5 py-2.5 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon transition"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="p-5 border-b border-outline-subtle flex items-center justify-between bg-sandstone-card">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
                  Your Heritage Bag
                </h2>
                <p className="text-xs text-muted-bronze">
                  Limited-loom weaves — complete checkout before stock runs out
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close bag"
                className="h-8 w-8 flex items-center justify-center rounded-full text-charcoal-ink hover:bg-parchment-hover transition"
              >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCouponsList(true)}
              className={`w-full px-3.5 py-2.5 rounded-lg border flex items-center justify-between gap-2 text-left transition ${
                appliedCoupon
                  ? "bg-success/10 border-success/40 hover:bg-success/15"
                  : "bg-sandstone-card border-outline-subtle hover:bg-parchment-hover hover:border-kanjeevaram-maroon/50"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Tag
                  className={`w-4 h-4 shrink-0 ${
                    appliedCoupon ? "text-success" : "text-antique-gold"
                  }`}
                />
                <div className="min-w-0">
                  <p
                    className={`text-xs font-semibold truncate ${
                      appliedCoupon ? "text-success" : "text-kanjeevaram-maroon"
                    }`}
                  >
                    {appliedCoupon
                      ? `${appliedCoupon} applied • Saved ${formatINR(couponDiscount)}`
                      : "Apply Coupons"}
                  </p>
                  <p className="text-[11px] text-muted-bronze truncate">
                    {appliedCoupon
                      ? "Tap to change or remove coupon"
                      : user
                      ? `${couponOptions.applicable.length} eligible offer${couponOptions.applicable.length === 1 ? "" : "s"} available`
                      : "Sign in to view available offers"}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-bronze shrink-0" />
            </button>
          )}
          {cart.length === 0 ? (
            <div className="text-center py-16">
              <p className="font-serif text-xl text-muted-bronze mb-2">
                Your bag is currently empty
              </p>
              <p className="text-sm text-muted-bronze mb-6">
                Explore our limited-edition Kanchipuram and Banarasi looms.
              </p>
              <Link
                href="/collections"
                onClick={() => setDrawerOpen(false)}
                className="inline-block px-6 py-2.5 bg-kanjeevaram-maroon text-ivory-silk text-sm font-medium rounded hover:bg-deep-maroon transition"
              >
                Explore Collections
              </Link>
            </div>
          ) : (
            cart.map((item) => {
              const qty = item.quantity ?? 1;
              const isSoldOut = item.available === false || item.stockQty === 0;
              const maxQty =
                isSoldOut
                  ? 1
                  : item.stockQty !== undefined && item.stockQty > 0
                  ? item.stockQty
                  : 1;
              const hasBadges =
                isSoldOut ||
                (item.stockQty !== undefined && item.stockQty < 10) ||
                (item.inCartCount ?? 0) > 1;

              return (
                <div
                  key={item.productId}
                  className="p-3 bg-ivory-silk border border-outline-subtle rounded-lg space-y-2.5"
                >
                  <div className="flex gap-3">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="w-[76px] h-[92px] object-cover rounded bg-sandstone-card shrink-0"
                    />
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <Link
                          href={`/products/${item.slug}`}
                          onClick={() => setDrawerOpen(false)}
                          className="font-serif text-[15px] font-semibold text-charcoal-ink hover:text-kanjeevaram-maroon line-clamp-2 leading-snug"
                        >
                          {item.title}
                        </Link>
                        <p className="text-xs text-muted-bronze truncate mt-0.5">
                          {item.weaverName}
                        </p>
                      </div>
                      <div className="flex items-baseline gap-1.5 mt-1">
                        <p className="text-sm font-semibold text-kanjeevaram-maroon tabular-nums">
                          {formatINR(item.price * qty)}
                        </p>
                        {qty > 1 && (
                          <span className="text-[11px] text-muted-bronze tabular-nums">
                            ({formatINR(item.price)} each)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {hasBadges && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isSoldOut ? (
                        <span className="inline-flex items-center gap-1 text-[11px] leading-none font-medium text-error bg-error/10 border border-error/25 px-2 py-1 rounded">
                          Sold Out
                        </span>
                      ) : (
                        <>
                          {item.stockQty !== undefined && item.stockQty < 10 && (
                            <span className="inline-flex items-center gap-1 text-[11px] leading-none font-medium text-kanjeevaram-maroon bg-kanjeevaram-maroon/10 border border-kanjeevaram-maroon/20 px-2 py-1 rounded">
                              <ShoppingBag className="w-3 h-3 shrink-0" />
                              {item.stockQty === 1 ? "Only 1 left" : `${item.stockQty} left`}
                            </span>
                          )}
                          {(item.inCartCount ?? 0) > 1 && (
                            <span className="inline-flex items-center gap-1 text-[11px] leading-none font-semibold text-warning bg-warning/10 border border-warning/30 px-2 py-1 rounded">
                              <Flame className="w-3 h-3 shrink-0" />
                              In {(item.inCartCount ?? 0) - 1} other{" "}
                              {(item.inCartCount ?? 0) - 1 === 1 ? "bag" : "bags"} • Going fast
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  <div className="pt-2 border-t border-outline-subtle/70 flex items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded border border-outline-subtle bg-sandstone-card/60">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={qty <= 1}
                        onClick={() => updateCartQuantity(item.productId, qty - 1)}
                        className="w-7 h-7 flex items-center justify-center text-charcoal-ink hover:bg-parchment-hover disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-semibold tabular-nums text-charcoal-ink">
                        {qty}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        title={
                          isSoldOut
                            ? "Sold out"
                            : qty >= maxQty
                            ? `Only ${maxQty} available`
                            : "Increase quantity"
                        }
                        disabled={isSoldOut || qty >= maxQty}
                        onClick={() => updateCartQuantity(item.productId, qty + 1)}
                        className="w-7 h-7 flex items-center justify-center text-charcoal-ink hover:bg-parchment-hover disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-muted-bronze hover:text-error hover:bg-error/5 transition"
                    >
                      <Trash2 className="ico-trash w-3.5 h-3.5 shrink-0" />
                      Remove
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-outline-subtle bg-sandstone-card space-y-3">
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-bronze">Subtotal</span>
                <span className="font-medium text-charcoal-ink tabular-nums">
                  {formatINR(subtotal)}
                </span>
              </div>
              {appliedCoupon && couponDiscount > 0 && (
                <div className="flex justify-between text-xs text-kanjeevaram-maroon">
                  <span>Coupon ({appliedCoupon})</span>
                  <span className="font-medium tabular-nums">-{formatINR(couponDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs">
                <span className="text-muted-bronze">
                  Atelier Dispatch (Insured){" "}
                  <Link
                    href="/legal/refunds"
                    onClick={() => setDrawerOpen(false)}
                    className="text-kanjeevaram-maroon underline hover:opacity-80"
                  >
                    Policy
                  </Link>
                </span>
                <span className="font-medium text-success">Complimentary (₹0)</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-outline-subtle/70 font-semibold text-kanjeevaram-maroon">
                <span>Estimated Total</span>
                <span className="tabular-nums">{formatINR(totalAfterCoupon)}</span>
              </div>
              <p className="text-[10px] text-muted-bronze">
                Excl. applicable Handloom GST (5%). See{" "}
                <Link
                  href="/pricing"
                  onClick={() => setDrawerOpen(false)}
                  className="text-kanjeevaram-maroon underline"
                >
                  Pricing &amp; Tax Policy
                </Link>
                .
              </p>
            </div>

            <Link
              href="/checkout"
              onClick={() => setDrawerOpen(false)}
              className="w-full py-3 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium text-sm flex items-center justify-center gap-2 hover:bg-deep-maroon transition"
            >
              Proceed to Checkout
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}
