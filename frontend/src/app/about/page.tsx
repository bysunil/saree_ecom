import Link from "next/link";
import { LegalLayout } from "@/components/LegalLayout";

export const revalidate = 3600;

export const metadata = {
  title: "About Us | Kalyani Heritage Handlooms",
};

export default function AboutPage() {
  return (
    <LegalLayout title="About Kalyani Heritage Handlooms">
      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          Our Story
        </h2>
        <p>
          Kalyani Heritage Handlooms Pvt. Ltd. is a Bengaluru-based direct-to-collector handloom
          house working with master weaving clusters across Kanchipuram, Varanasi, and South India.
          Each saree is curated directly from partner weavers—often in 1-of-1 or limited-loom runs—
          to preserve traditional weave structures, transparent craft attribution, and fair weaver
          settlements.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          What We Offer
        </h2>
        <ul className="list-disc pl-6 space-y-1">
          <li><strong>Limited-Edition Handwoven Sarees:</strong> Ready-to-ship heirloom pieces with weave, zari, and care specifications.</li>
          <li><strong>Bespoke Commissions:</strong> Co-created custom weaves via scheduled atelier chat and video consultations.</li>
          <li><strong>Transparent Pricing &amp; GST Invoices:</strong> Itemized 5% Handloom GST invoices generated for every order.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          Registered Business Details
        </h2>
        <div className="bg-sandstone-card border border-antique-gold/40 rounded-lg p-4 text-xs space-y-1">
          <p><strong>Legal Entity:</strong> Kalyani Heritage Handlooms Pvt. Ltd.</p>
          <p><strong>GSTIN:</strong> 29AABCK1234F1Z5</p>
          <p><strong>Studio Address:</strong> 14, Weaver&apos;s Guild Lane, Indiranagar, Bengaluru, Karnataka - 560038, India</p>
          <p><strong>Email:</strong> concierge@kalyaniheritage.in</p>
          <p><strong>Phone:</strong> +91-80-4123-4567</p>
        </div>
      </section>

      <div className="flex flex-wrap gap-3 pt-2">
        <Link
          href="/collections"
          className="px-5 py-2.5 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon transition"
        >
          Explore Collections
        </Link>
        <Link
          href="/contact"
          className="px-5 py-2.5 rounded border border-kanjeevaram-maroon text-kanjeevaram-maroon text-xs font-semibold hover:bg-kanjeevaram-maroon/5 transition"
        >
          Contact Us
        </Link>
      </div>
    </LegalLayout>
  );
}
