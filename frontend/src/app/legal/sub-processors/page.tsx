import { LegalLayout } from "@/components/LegalLayout";

export const revalidate = 3600;

export const metadata = {
  title: "Sub-Processor List | Kalyani Heritage Handlooms",
};

const SUB_PROCESSORS = [
  {
    vendor: "Razorpay Software Pvt. Ltd.",
    purpose: "Payment processing, UPI/Card checkout, payment links, and refunds",
    data: "Order amounts, customer name, email, phone, payment references (cards never touch our servers)",
    location: "India",
  },
  {
    vendor: "Delhivery Limited",
    purpose: "Shipping, AWB tracking, pickup scheduling, and delivery notifications",
    data: "Recipient name, phone, delivery address, package metadata",
    location: "India",
  },
  {
    vendor: "Resend / Brevo (configurable)",
    purpose: "Transactional order confirmation, cancellation, and bespoke update emails",
    data: "Customer name, email address, order/bespoke references",
    location: "US / EU (depending on active provider)",
  },
  {
    vendor: "Cloudflare R2 (when configured)",
    purpose: "Object storage & delivery for product and bespoke reference media",
    data: "Uploaded product/reference images and videos",
    location: "Global edge / configured region",
  },
  {
    vendor: "Cloudflare Turnstile (optional)",
    purpose: "Bot protection on public unauthenticated signup forms (when keys are set)",
    data: "Request metadata and challenge verification token",
    location: "Global edge",
  },
  {
    vendor: "wacrm (Self-Hosted WhatsApp CRM)",
    purpose: "WhatsApp OTP verification, bespoke consultation CRM, and dispatch alerts",
    data: "Name, phone number, email, bespoke inquiry stage/notes",
    location: "Self-hosted deployment region",
  },
  {
    vendor: "Infrastructure Hosting (PostgreSQL, Redis, App Servers)",
    purpose: "Application hosting, database storage, and cart/OTP TTL caching",
    data: "All operational storefront and account data",
    location: "Configured production hosting region",
  },
];

export default function SubProcessorsPage() {
  return (
    <LegalLayout title="Sub-Processor List">
      <p>
        The table below lists the third-party service providers (&ldquo;sub-processors&rdquo;) that
        may process personal data on behalf of Kalyani Heritage Handlooms Pvt. Ltd. to operate our
        storefront, fulfill orders, and deliver customer support.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border border-outline-subtle bg-sandstone-card">
          <thead>
            <tr className="border-b border-outline-subtle text-left">
              <th className="p-3 font-semibold">Sub-Processor</th>
              <th className="p-3 font-semibold">Purpose</th>
              <th className="p-3 font-semibold">Personal Data Processed</th>
              <th className="p-3 font-semibold">Primary Region</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-subtle">
            {SUB_PROCESSORS.map((sp) => (
              <tr key={sp.vendor}>
                <td className="p-3 font-medium text-kanjeevaram-maroon">{sp.vendor}</td>
                <td className="p-3">{sp.purpose}</td>
                <td className="p-3">{sp.data}</td>
                <td className="p-3">{sp.location}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-bronze">
        We update this list before onboarding any new sub-processor that processes customer personal
        data. For DPA inquiries, contact{" "}
        <a href="mailto:concierge@kalyaniheritage.in" className="text-kanjeevaram-maroon underline">
          concierge@kalyaniheritage.in
        </a>
        .
      </p>
    </LegalLayout>
  );
}
