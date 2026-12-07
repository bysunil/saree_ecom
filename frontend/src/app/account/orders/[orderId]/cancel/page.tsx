"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";
import { useStore } from "@/context/StoreContext";

const THUMB_CACHE_KEY = "kalyani_order_thumbs";

interface CancelOption {
  option_code: string;
  label: string;
  description: string;
  refund_amount: number;
  clawback_amount: number;
}

interface CancelPreview {
  parent_order_id: string;
  target_sub_order_id: string;
  order_number: string;
  sub_order_number: string;
  weaver_name: string;
  requires_clawback_choice: boolean;
  remaining_active_subtotal: number;
  coupon_min_order_value: number;
  refund_breakup: {
    item_subtotal: number;
    allocated_discount: number;
    cgst: number;
    sgst: number;
    igst: number;
    tax_total: number;
    gross_paid: number;
    delivery_fee: number;
    refund_delivery_fee: boolean;
    delivery_fee_deducted: number;
    items: {
      title: string;
      slug?: string;
      image_url?: string | null;
      quantity: number;
      unit_price: number;
    }[];
  };
  options: CancelOption[];
}

const CANCELLATION_REASONS = [
  "Ordered by mistake",
  "Expected delivery time is too long",
  "Found a different weave or color",
  "Need to change delivery address",
  "Price or payment issue",
  "Other",
];

function CancelOrderWizardInner() {
  const params = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loadingUser } = useStore();

  const orderId = params?.orderId;
  const subId = searchParams.get("sub");

  const [step, setStep] = useState<"reason" | "breakup" | "done">("reason");
  const [reason, setReason] = useState(CANCELLATION_REASONS[0]);
  const [otherNotes, setOtherNotes] = useState("");
  const [preview, setPreview] = useState<CancelPreview | null>(null);
  const [selectedOption, setSelectedOption] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finalRefund, setFinalRefund] = useState<number>(0);
  const [cachedThumb, setCachedThumb] = useState<{
    image_url: string;
    slug: string;
    title: string;
  } | null>(null);

  useEffect(() => {
    if (!subId) return;
    try {
      const map = JSON.parse(localStorage.getItem(THUMB_CACHE_KEY) || "{}") as Record<
        string,
        { image_url: string; slug: string; title: string }
      >;
      if (map[subId]) setCachedThumb(map[subId]);
    } catch {
      // ignore
    }
  }, [subId]);

  useEffect(() => {
    if (!loadingUser && !user) {
      router.push(`/login?next=/account/orders/${orderId}/cancel?sub=${subId || ""}`);
      return;
    }
    if (!user || !orderId || !subId) return;

    setLoading(true);
    apiFetch<CancelPreview>(`/orders/${orderId}/sub-orders/${subId}/cancel-preview`, {
      method: "POST",
    })
      .then((data) => {
        setPreview(data);
        if (data.options.length > 0) {
          setSelectedOption(data.options[0].option_code);
        }
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load cancellation details");
      })
      .finally(() => setLoading(false));
  }, [user, loadingUser, orderId, subId, router]);

  const handleConfirmCancel = async () => {
    if (!preview || !orderId || !subId || !selectedOption) return;
    setSubmitting(true);
    setError(null);
    const fullReason =
      reason === "Other" && otherNotes.trim()
        ? `Other: ${otherNotes.trim()}`
        : otherNotes.trim()
          ? `${reason} — ${otherNotes.trim()}`
          : reason;
    try {
      const res = await apiFetch<{ refund_amount: number }>(
        `/orders/${orderId}/sub-orders/${subId}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({
            option_code: selectedOption,
            reason: fullReason,
          }),
        }
      );
      setFinalRefund(res.refund_amount);
      setStep("done");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Cancellation failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || loadingUser) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-sm text-muted-bronze">
        Loading cancellation details...
      </div>
    );
  }

  if (!subId || (!preview && error)) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 space-y-4">
        <div className="p-5 bg-sandstone-card border border-kanjeevaram-maroon/40 rounded-lg text-sm text-kanjeevaram-maroon">
          {error || "Missing shipment selection."}
        </div>
        <Link href="/account/orders" className="text-xs text-kanjeevaram-maroon underline">
          Back to My Orders
        </Link>
      </div>
    );
  }

  const chosenOpt =
    preview?.options.find((o) => o.option_code === selectedOption) || preview?.options[0];
  const br = preview?.refund_breakup;
  const firstImageUrl =
    cachedThumb?.image_url ||
    br?.items[0]?.image_url ||
    "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=300&q=80";
  const firstProductSlug = cachedThumb?.slug || br?.items[0]?.slug || "";

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="border-b border-antique-gold/30 pb-4 flex items-center gap-3.5">
        <Link
          href={firstProductSlug ? `/products/${firstProductSlug}` : "/collections"}
          className="shrink-0 w-14 h-18 rounded border border-antique-gold/40 overflow-hidden bg-sandstone-card"
        >
          <img
            src={firstImageUrl}
            alt={br?.items[0]?.title || cachedThumb?.title || "Ordered saree"}
            className="w-full h-full object-cover"
          />
        </Link>
        <div>
          <h1 className="font-serif text-3xl font-bold text-kanjeevaram-maroon">
            Cancel Shipment
          </h1>
          {preview && (
            <p className="text-xs text-muted-bronze mt-1">
              Order {preview.order_number} &bull; {preview.sub_order_number} ({preview.weaver_name})
            </p>
          )}
        </div>
      </div>

      {/* Step Indicator */}
      <div className="flex items-center gap-2 text-xs font-medium">
        <span
          className={`px-3 py-1 rounded-full ${
            step === "reason"
              ? "bg-kanjeevaram-maroon text-ivory-silk"
              : "bg-sandstone-card text-charcoal-ink/70 border border-antique-gold/40"
          }`}
        >
          1. Reason
        </span>
        <span className="text-muted-bronze">&rarr;</span>
        <span
          className={`px-3 py-1 rounded-full ${
            step === "breakup"
              ? "bg-kanjeevaram-maroon text-ivory-silk"
              : "bg-sandstone-card text-charcoal-ink/70 border border-antique-gold/40"
          }`}
        >
          2. Refund Breakup &amp; Confirm
        </span>
      </div>

      {error && (
        <div className="p-3 rounded bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {step === "reason" && preview && (
        <div className="bg-sandstone-card border border-antique-gold/50 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
              Why are you cancelling this shipment?
            </h2>
            <p className="text-xs text-muted-bronze mt-1">
              Select a reason so we can review your refund breakup next.
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            {CANCELLATION_REASONS.map((r) => (
              <label
                key={r}
                className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition ${
                  reason === r
                    ? "bg-ivory-silk border-kanjeevaram-maroon font-medium"
                    : "bg-ivory-silk/60 border-antique-gold/30"
                }`}
              >
                <input
                  type="radio"
                  name="cancel_reason"
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="accent-kanjeevaram-maroon"
                />
                <span>{r}</span>
              </label>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              Additional Comments (Optional)
            </label>
            <textarea
              rows={3}
              value={otherNotes}
              onChange={(e) => setOtherNotes(e.target.value)}
              placeholder="Share any details to help our atelier team..."
              className="w-full p-3 rounded-lg border border-antique-gold/40 bg-ivory-silk text-xs"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <Link
              href="/account/orders"
              className="px-4 py-2.5 border border-antique-gold rounded text-xs font-medium text-charcoal-ink"
            >
              Keep Order
            </Link>
            <button
              type="button"
              onClick={() => setStep("breakup")}
              className="px-6 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon transition"
            >
              Continue to Refund Breakup
            </button>
          </div>
        </div>
      )}

      {step === "breakup" && preview && br && chosenOpt && (
        <div className="bg-sandstone-card border border-antique-gold/50 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
              Confirm Cancellation &amp; Refund Breakup
            </h2>
            <p className="text-xs text-muted-bronze mt-1">
              Reason: <strong className="text-charcoal-ink">{reason}</strong>
            </p>
          </div>

          {/* Items Being Cancelled */}
          <div className="p-3.5 bg-ivory-silk rounded-lg border border-antique-gold/30 space-y-1.5 text-xs">
            {br.items.map((it, idx) => (
              <div key={idx} className="flex justify-between">
                <span>
                  {it.title} &times; {it.quantity}
                </span>
                <span className="tabular-nums font-medium">{formatINR(it.unit_price)}</span>
              </div>
            ))}
          </div>

          {/* Clawback Choices if Threshold Coupon applies */}
          {preview.requires_clawback_choice && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-kanjeevaram-maroon">
                <AlertTriangle className="w-4 h-4" />
                Threshold Coupon Adjustment
              </div>
              {preview.options.map((opt) => (
                <label
                  key={opt.option_code}
                  className={`block p-3.5 rounded-lg border cursor-pointer text-xs space-y-1 ${
                    selectedOption === opt.option_code
                      ? "bg-ivory-silk border-kanjeevaram-maroon"
                      : "bg-ivory-silk/60 border-antique-gold/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold text-kanjeevaram-maroon">
                      <input
                        type="radio"
                        name="cancel_option"
                        checked={selectedOption === opt.option_code}
                        onChange={() => setSelectedOption(opt.option_code)}
                        className="accent-kanjeevaram-maroon"
                      />
                      {opt.label}
                    </span>
                    <span className="font-bold tabular-nums">
                      {formatINR(opt.refund_amount)}
                    </span>
                  </div>
                  <p className="text-charcoal-ink/75 pl-5">{opt.description}</p>
                </label>
              ))}
            </div>
          )}

          {/* Itemized Refund Breakup */}
          <div className="p-4 bg-ivory-silk rounded-lg border border-antique-gold/40 space-y-2 text-xs">
            <p className="font-semibold text-kanjeevaram-maroon uppercase tracking-wider text-[11px] pb-1 border-b border-antique-gold/25">
              Refund Breakup
            </p>
            <div className="flex justify-between">
              <span className="text-muted-bronze">Item Subtotal</span>
              <span className="tabular-nums">{formatINR(br.item_subtotal)}</span>
            </div>
            {br.allocated_discount > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-bronze">Coupon Discount</span>
                <span className="tabular-nums">-{formatINR(br.allocated_discount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-bronze">GST (CGST / SGST / IGST)</span>
              <span className="tabular-nums">{formatINR(br.tax_total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-bronze">Total Paid for Shipment</span>
              <span className="tabular-nums font-medium">{formatINR(br.gross_paid)}</span>
            </div>

            {chosenOpt.clawback_amount > 0 && (
              <div className="flex justify-between text-kanjeevaram-maroon">
                <span>Threshold Coupon Clawback</span>
                <span className="tabular-nums">-{formatINR(chosenOpt.clawback_amount)}</span>
              </div>
            )}

            <div className="flex justify-between">
              <span className="text-muted-bronze">
                Delivery Fee{" "}
                {br.refund_delivery_fee ? "(Refundable)" : "(Non-Refundable per Policy)"}
              </span>
              <span className="tabular-nums">
                {br.delivery_fee_deducted > 0
                  ? `-${formatINR(br.delivery_fee_deducted)}`
                  : br.delivery_fee > 0
                    ? `${formatINR(br.delivery_fee)} (Refunded)`
                    : "₹0.00"}
              </span>
            </div>

            <div className="flex justify-between pt-2 border-t border-antique-gold/40 text-sm font-bold text-kanjeevaram-maroon">
              <span>Net Refund Amount</span>
              <span className="tabular-nums">{formatINR(chosenOpt.refund_amount)}</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmCancel}
              className="w-full sm:w-auto px-6 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon disabled:opacity-60 transition"
            >
              {submitting
                ? "Cancelling..."
                : `Confirm & Cancel Order (${formatINR(chosenOpt.refund_amount)})`}
            </button>
          </div>
        </div>
      )}

      {step === "done" && preview && (
        <div className="bg-sandstone-card border border-antique-gold rounded-xl p-8 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-kanjeevaram-maroon mx-auto" />
          <h2 className="font-serif text-3xl font-bold text-kanjeevaram-maroon">
            Shipment Cancelled
          </h2>
          <p className="text-sm text-charcoal-ink/80">
            Shipment <strong>{preview.sub_order_number}</strong> has been cancelled. Net refund
            of <strong className="tabular-nums">{formatINR(finalRefund)}</strong> has been
            initiated, and your Credit Note / Cancelled Invoice is updated.
          </p>
          <Link
            href="/account/orders"
            className="inline-block px-6 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon transition"
          >
            View My Orders
          </Link>
        </div>
      )}
    </div>
  );
}

export default function CancelOrderPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center">Loading cancellation...</div>}>
      <CancelOrderWizardInner />
    </Suspense>
  );
}
