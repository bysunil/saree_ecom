import { LegalLayout } from "@/components/LegalLayout";

export const revalidate = 3600;

export const metadata = {
  title: "Refund & Return Policy | Kalyani Heritage Handlooms",
};

export default function RefundPolicyPage() {
  return (
    <LegalLayout title="Refund, Return & Cancellation Policy">
      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          1. Product-Specific Policy Transparency
        </h2>
        <p>
          Because our sarees include 1-of-1 heirloom weaves, delicate pure zari pieces, and bespoke
          made-to-order commissions, the exact return type (<code>NO_RETURN</code>,{" "}
          <code>EXCHANGE_ONLY</code>, or <code>REFUND_ALLOWED</code>), return window, and unboxing
          video requirement are resolved and displayed on each product page and saved as a snapshot
          on your order at checkout.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          2. Cancellations Before Dispatch
        </h2>
        <p>
          You may request cancellation of eligible unshipped sub-orders from{" "}
          <strong>My Orders</strong>. If a threshold coupon was applied to a multi-weave order and
          cancelling one package drops the remaining subtotal below the coupon minimum, our
          cancellation preview clearly shows both refund options before you confirm—no surprise
          deductions.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          3. Refund Timelines
        </h2>
        <p>
          Approved prepaid refunds are initiated back to your original payment method via Razorpay.
          Banks and card issuers typically reflect credited funds within 5–7 business days.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          4. Bespoke Commissions
        </h2>
        <p>
          Custom-woven bespoke sarees begin loom allocation once the advance payment is confirmed.
          Because yarns and designs are commissioned uniquely for you, advances for in-progress
          weaving are generally non-refundable except where Kalyani Heritage cannot fulfill the
          agreed specification.
        </p>
      </section>
    </LegalLayout>
  );
}
