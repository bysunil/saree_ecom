import { LegalLayout } from "@/components/LegalLayout";

export const revalidate = 3600;

export const metadata = {
  title: "Terms of Service | Kalyani Heritage Handlooms",
};

export default function TermsPage() {
  return (
    <LegalLayout title="Terms of Service">
      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          1. Overview &amp; Eligibility
        </h2>
        <p>
          By creating an account or placing an order with Kalyani Heritage Handlooms Pvt. Ltd., you
          agree to these Terms of Service and confirm that you are at least 13 years of age (or have
          verifiable parental/guardian consent if required by local law).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          2. Handwoven Products &amp; Pricing Transparency
        </h2>
        <p>
          Many of our Kanchipuram, Banarasi, and bespoke heirloom sarees are 1-of-1 or limited-loom
          handcrafted pieces. Minor variations in weave tension, zari sheen, or motif placement are
          natural hallmarks of genuine handloom craftsmanship. All prices, discounts, applicable
          Handloom GST (5%), shipping charges, and the final total payable are displayed clearly
          before you confirm payment.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          3. Bespoke Commissions &amp; User Uploads
        </h2>
        <p>
          When uploading reference images for bespoke weaving consultations, you confirm that you
          own or have permission to share those images and that they do not infringe third-party
          copyrights or trademarks. We do not use uploaded reference images to train AI models.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          4. Realistic Service Availability (SLA)
        </h2>
        <p>
          We aim to keep our storefront and atelier services reliably available on a commercially
          reasonable, best-effort basis. We do <strong>not</strong> guarantee uninterrupted,
          error-free, or 100% continuous uptime. Planned maintenance, payment gateway outages, or
          courier disruptions may occasionally affect availability.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          5. Account Security &amp; Acceptable Use
        </h2>
        <p>
          You are responsible for safeguarding your account credentials. Attempting to bypass
          inventory locks, rate limits, payment verification, or access other users&apos; records is
          strictly prohibited and may result in account suspension.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          6. Intellectual Property &amp; Copyright Complaints
        </h2>
        <p>
          All original photography, weaver stories, branding, and site content belong to Kalyani
          Heritage Handlooms Pvt. Ltd. or their respective licensors. If you believe user-submitted
          content infringes your copyright, please send a written takedown notice to{" "}
          <a href="mailto:concierge@kalyaniheritage.in" className="text-kanjeevaram-maroon underline">
            concierge@kalyaniheritage.in
          </a>{" "}
          at our Bengaluru postal address below.
        </p>
      </section>
    </LegalLayout>
  );
}
