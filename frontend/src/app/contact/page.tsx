import { LegalLayout } from "@/components/LegalLayout";

export const revalidate = 3600;

export const metadata = {
  title: "Contact Us & Grievance Officer | Kalyani Heritage Handlooms",
};

export default function ContactPage() {
  return (
    <LegalLayout title="Contact Us">
      <section className="grid sm:grid-cols-2 gap-6">
        <div className="bg-sandstone-card border border-antique-gold/40 rounded-lg p-5 space-y-2 text-xs">
          <h2 className="font-serif text-xl font-semibold text-kanjeevaram-maroon">
            Customer Support &amp; Atelier
          </h2>
          <p><strong>Business Name:</strong> Kalyani Heritage Handlooms Pvt. Ltd.</p>
          <p>
            <strong>Address:</strong> 14, Weaver&apos;s Guild Lane, Indiranagar, Bengaluru,
            Karnataka - 560038, India
          </p>
          <p>
            <strong>Email:</strong>{" "}
            <a href="mailto:concierge@kalyaniheritage.in" className="text-kanjeevaram-maroon underline">
              concierge@kalyaniheritage.in
            </a>
          </p>
          <p>
            <strong>Phone:</strong> +91-80-4123-4567
          </p>
          <p><strong>Hours:</strong> Mon – Sat, 10:00 AM – 6:00 PM IST</p>
        </div>

        <div className="bg-sandstone-card border border-antique-gold/40 rounded-lg p-5 space-y-2 text-xs">
          <h2 className="font-serif text-xl font-semibold text-kanjeevaram-maroon">
            Grievance Officer (IT Act &amp; DPDP Act, 2023)
          </h2>
          <p><strong>Name:</strong> [Replace with Appointed Grievance Officer Name]</p>
          <p>
            <strong>Email:</strong>{" "}
            <a href="mailto:grievance@kalyaniheritage.in" className="text-kanjeevaram-maroon underline">
              grievance@kalyaniheritage.in
            </a>
          </p>
          <p><strong>Phone:</strong> +91-80-4123-4567</p>
          <p>
            <strong>Acknowledgement SLA:</strong> Within 48 hours of receipt
          </p>
          <p>
            <strong>Resolution SLA:</strong> Within 30 days as required under Indian E-Commerce &amp;
            DPDP rules
          </p>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          Order Help &amp; Data Requests
        </h2>
        <p>
          For order tracking, cancellations, or GST invoices, visit{" "}
          <a href="/account/orders" className="text-kanjeevaram-maroon underline font-medium">
            My Orders
          </a>
          . To download a copy of your personal data, update email preferences, or request account
          deletion, visit your{" "}
          <a href="/account" className="text-kanjeevaram-maroon underline font-medium">
            Account Profile
          </a>
          .
        </p>
      </section>
    </LegalLayout>
  );
}
