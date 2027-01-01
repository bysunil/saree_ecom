import { LegalLayout } from "@/components/LegalLayout";

export const revalidate = 3600;

export const metadata = {
  title: "Privacy Policy | Kalyani Heritage Handlooms",
};

export default function PrivacyPolicyPage() {
  return (
    <LegalLayout title="Privacy Policy">
      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          1. Data We Collect &amp; Data Minimization
        </h2>
        <p>
          We collect only the personal information strictly necessary to fulfill your handloom
          orders, bespoke commissions, and account services: your full name, email address, phone
          number (for WhatsApp verification and dispatch notifications), delivery addresses, optional
          GSTIN for tax invoices, and order/consultation records.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          2. Children&apos;s Privacy (Under 13)
        </h2>
        <p>
          Our platform is intended for adults and individuals aged 13 years and older. We do not
          knowingly collect personal information from children under 13 without verifiable parental
          consent. Account registration requires explicit age confirmation.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          3. Consent, Marketing &amp; Communications
        </h2>
        <p>
          Account acceptance of our Terms of Service and Privacy Policy is recorded with a timestamp
          and policy version. Promotional and marketing communications require a separate,
          unchecked opt-in and are never bundled with transactional checkout or order updates. Every
          marketing email includes a working one-click unsubscribe link and our physical postal
          address.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          4. No Unauthorized AI Model Training
        </h2>
        <p>
          Your personal data, bespoke consultation messages, and uploaded reference images are{" "}
          <strong>never</strong> sent to external AI providers that train foundation models on
          customer data. We do not use customer content to train AI models.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          5. Data Retention Limits
        </h2>
        <ul className="list-disc pl-6 space-y-1">
          <li><strong>OTPs &amp; Verification Challenges:</strong> Automatically expire within 5 minutes.</li>
          <li><strong>Temporary / Unlinked Uploads:</strong> Purged after 30 days.</li>
          <li><strong>Security &amp; Admin Audit Logs:</strong> Retained for 365 days.</li>
          <li><strong>Inactive Accounts:</strong> Flagged for review and deletion after 24 months of inactivity (unless subject to statutory retention).</li>
          <li><strong>GST Tax Invoices &amp; Order Ledgers:</strong> Retained strictly as required under Indian tax and accounting laws.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          6. Your Rights: Access, Export &amp; Deletion
        </h2>
        <p>
          Signed-in customers can download a machine-readable JSON copy of their personal data,
          update marketing preferences, or submit an account deletion request directly from their{" "}
          <a href="/account" className="text-kanjeevaram-maroon underline font-medium">
            Account Profile
          </a>{" "}
          page. Deletion requests are processed within 30 days, subject to mandatory statutory
          invoice retention.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          7. Security &amp; Cookies
        </h2>
        <p>
          We protect data in transit with HTTPS/TLS, store passwords using bcrypt hashing, use
          HTTP-only authentication cookies, and validate all uploaded files. Non-essential cookies
          and trackers remain blocked until explicit consent is granted via our Cookie Preferences
          banner.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          8. Governing Indian Laws
        </h2>
        <p>
          This notice is structured to support compliance with the{" "}
          <strong>Digital Personal Data Protection (DPDP) Act, 2023</strong>, the{" "}
          <strong>Information Technology Act, 2000</strong> (and SPDI Rules), and the{" "}
          <strong>Consumer Protection (E-Commerce) Rules, 2020</strong>. You may contact our
          Grievance Officer below for consent withdrawal, data correction, or complaints.
        </p>
      </section>
    </LegalLayout>
  );
}
