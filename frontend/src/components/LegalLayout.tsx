import Link from "next/link";

const LEGAL_LINKS = [
  { href: "/legal/privacy", label: "Privacy Policy" },
  { href: "/legal/terms", label: "Terms of Service" },
  { href: "/legal/cookies", label: "Cookie Policy" },
  { href: "/legal/refunds", label: "Refund & Return Policy" },
  { href: "/legal/sub-processors", label: "Sub-Processor List" },
];

export function LegalLayout({
  title,
  lastUpdated = "December 20, 2026",
  children,
}: {
  title: string;
  lastUpdated?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="border-b border-outline-subtle pb-6">
        <p className="text-xs uppercase tracking-widest text-muted-bronze font-semibold">
          Kalyani Heritage Handlooms Pvt. Ltd. • Legal &amp; Compliance
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon mt-2">
          {title}
        </h1>
        <p className="text-xs text-muted-bronze mt-2">
          Policy Version: 2026-12-20 • Last Updated: {lastUpdated}
        </p>
        <nav
          aria-label="Legal documents"
          className="mt-4 flex flex-wrap gap-2 text-xs"
        >
          {LEGAL_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="px-3 py-1 rounded bg-sandstone-card border border-outline-subtle text-charcoal-ink hover:border-kanjeevaram-maroon hover:text-kanjeevaram-maroon transition"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      <article className="space-y-6 text-sm text-charcoal-ink leading-relaxed">
        {children}
      </article>

      <div className="bg-sandstone-card border border-outline-subtle rounded-lg p-5 text-xs space-y-1">
        <p className="font-semibold text-kanjeevaram-maroon">
          Business Contact &amp; Grievance Officer (IT Act 2000 &amp; DPDP Act 2023)
        </p>
        <p>Kalyani Heritage Handlooms Pvt. Ltd.</p>
        <p>14, Weaver&apos;s Guild Lane, Indiranagar, Bengaluru, Karnataka - 560038, India</p>
        <p>
          Grievance Officer: [Replace with Appointed Name] •{" "}
          <a href="mailto:grievance@kalyaniheritage.in" className="text-kanjeevaram-maroon underline">
            grievance@kalyaniheritage.in
          </a>{" "}
          • Support:{" "}
          <a href="mailto:concierge@kalyaniheritage.in" className="text-kanjeevaram-maroon underline">
            concierge@kalyaniheritage.in
          </a>{" "}
          • +91-80-4123-4567
        </p>
        <p>Hours: Mon – Sat, 10:00 AM – 6:00 PM IST • Acknowledgement: within 48 hrs • Resolution: within 30 days</p>
        <p>GSTIN: 29AABCK1234F1Z5</p>
        <p className="text-muted-bronze pt-2 italic">
          Draft engineering policy notice: Have qualified legal counsel review and finalize these
          policies for your operating jurisdictions prior to public launch.
        </p>
      </div>
    </div>
  );
}
