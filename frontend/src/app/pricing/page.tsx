import Link from "next/link";
import { LegalLayout } from "@/components/LegalLayout";

export const revalidate = 3600;

export const metadata = {
  title: "Pricing, Taxes & Shipping | Kalyani Heritage Handlooms",
};

export default function PricingPage() {
  return (
    <LegalLayout title="Pricing, Taxes & Shipping">
      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          Transparent All-In Pricing (INR)
        </h2>
        <p>
          All prices on Kalyani Heritage Handlooms are listed in Indian Rupees (INR). We do not
          charge hidden platform, packaging, or convenience fees. Before you confirm payment, your
          checkout summary displays the itemized subtotal, coupon discounts, 5% Handloom GST,
          shipping charge, and exact total payable.
        </p>
      </section>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border border-antique-gold/40 bg-sandstone-card">
          <thead>
            <tr className="border-b border-antique-gold/40 text-left">
              <th className="p-3 font-semibold">Category</th>
              <th className="p-3 font-semibold">Typical Price Range (INR)</th>
              <th className="p-3 font-semibold">GST Rate</th>
              <th className="p-3 font-semibold">Insured Shipping</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-antique-gold/30">
            <tr>
              <td className="p-3 font-medium">Handwoven Cotton &amp; Linen Sarees</td>
              <td className="p-3">₹8,000 – ₹22,000</td>
              <td className="p-3">5% (HSN 5007 / applicable)</td>
              <td className="p-3">Complimentary (₹0)</td>
            </tr>
            <tr>
              <td className="p-3 font-medium">Kanchipuram &amp; Banarasi Silk Sarees</td>
              <td className="p-3">₹18,000 – ₹95,000+</td>
              <td className="p-3">5% (HSN 5007)</td>
              <td className="p-3">Complimentary (₹0)</td>
            </tr>
            <tr>
              <td className="p-3 font-medium">Bespoke Bridal Commissions</td>
              <td className="p-3">Custom quote (advance + balance)</td>
              <td className="p-3">5% (HSN 5007)</td>
              <td className="p-3">Complimentary (₹0)</td>
            </tr>
          </tbody>
        </table>
      </div>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          Payment Modes
        </h2>
        <p>
          We accept UPI, Credit/Debit Cards, and NetBanking via Razorpay. Cash on Delivery (COD) is
          available only on eligible products as resolved on each product page and at checkout.
        </p>
      </section>

      <div className="pt-2">
        <Link
          href="/collections"
          className="inline-block px-5 py-2.5 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon transition"
        >
          Browse Live Catalog &amp; Exact Prices
        </Link>
      </div>
    </LegalLayout>
  );
}
