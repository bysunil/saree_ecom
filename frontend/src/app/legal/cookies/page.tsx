"use client";

import { LegalLayout } from "@/components/LegalLayout";
import { openCookiePreferences } from "@/components/CookieConsentBanner";

export default function CookiePolicyPage() {
  return (
    <LegalLayout title="Cookie Policy">
      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          1. How We Use Cookies
        </h2>
        <p>
          Kalyani Heritage Handlooms uses a minimal set of cookies and local storage keys to keep
          the storefront secure and functional. Non-essential analytics and marketing trackers are{" "}
          <strong>blocked by default</strong> until you give explicit opt-in consent.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          2. Cookie Categories
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border border-antique-gold/40 bg-sandstone-card">
            <thead>
              <tr className="border-b border-antique-gold/40 text-left">
                <th className="p-3 font-semibold">Category</th>
                <th className="p-3 font-semibold">Purpose</th>
                <th className="p-3 font-semibold">Consent Required</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-antique-gold/30">
              <tr>
                <td className="p-3 font-medium">Essential</td>
                <td className="p-3">
                  HTTP-only authentication cookie (<code>saree_access_token</code>), bag
                  reservations, and storing your cookie consent choice (
                  <code>kalyani_cookie_consent_v1</code>).
                </td>
                <td className="p-3">No (strictly necessary)</td>
              </tr>
              <tr>
                <td className="p-3 font-medium">Analytics</td>
                <td className="p-3">
                  Aggregate site performance measurement. Currently no third-party analytics scripts
                  are loaded by default.
                </td>
                <td className="p-3">Yes (opt-in)</td>
              </tr>
              <tr>
                <td className="p-3 font-medium">Marketing</td>
                <td className="p-3">
                  Optional promotional measurement pixels. Currently none are loaded by default.
                </td>
                <td className="p-3">Yes (opt-in)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          3. Session Replay &amp; Fonts
        </h2>
        <p>
          We do <strong>not</strong> run session replay tools by default. Fonts are self-hosted via
          Next.js build-time bundling so visitor IP addresses are not sent to Google Fonts CDNs when
          browsing our site.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl font-semibold text-kanjeevaram-maroon">
          4. Manage Your Preferences
        </h2>
        <p>
          You can update or withdraw your cookie consent at any time:
        </p>
        <button
          type="button"
          onClick={openCookiePreferences}
          className="px-4 py-2 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon transition"
        >
          Open Cookie Preferences
        </button>
      </section>
    </LegalLayout>
  );
}
