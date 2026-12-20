"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, MessageSquarePlus, Sparkles } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { CartDrawer } from "@/components/CartDrawer";
import { CookieConsentBanner, openCookiePreferences } from "@/components/CookieConsentBanner";
import { useStore } from "@/context/StoreContext";

export function StoreShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { toast } = useStore();
  const isAdminRoute = pathname.startsWith("/admin");
  const isCallsList = pathname === "/account/calls";
  const isActiveChatRoom = pathname.startsWith("/calls/");
  const isProductPage = pathname.startsWith("/products/");
  const isCollectionsPage = pathname === "/collections" || pathname.startsWith("/collections/");
  const chatBottomClass = isProductPage
    ? "bottom-20 sm:bottom-5"
    : isCollectionsPage
      ? "bottom-16 lg:bottom-5"
      : "bottom-5";

  if (isAdminRoute) {
    return <div className="min-h-screen bg-ivory-silk text-charcoal-ink">{children}</div>;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-kanjeevaram-maroon focus:text-ivory-silk focus:rounded focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      <Navbar />
      <CartDrawer />
      <CookieConsentBanner />
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-24 sm:bottom-6 inset-x-0 z-[95] flex justify-center px-4 pointer-events-none"
        >
          <div className="px-4 py-2 rounded bg-kanjeevaram-maroon text-ivory-silk border border-antique-gold shadow-lg flex items-center gap-2 text-xs font-semibold max-w-full animate-bounce">
            <Sparkles className="w-3.5 h-3.5 text-gold-shimmer shrink-0" aria-hidden="true" />
            <span className="truncate">{toast.message}</span>
          </div>
        </div>
      )}
      <main id="main-content" className="flex-1">{children}</main>
      {!isActiveChatRoom && (
        <div className="px-3 sm:px-5 mb-4 mt-14">
        <footer className="max-w-[1440px] mx-auto rounded border border-antique-gold/40 bg-sandstone-card py-10 px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-xs text-charcoal-ink/85">
            <div className="space-y-1.5">
              <p className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                Kalyani Heritage Handlooms
              </p>
              <p>Kalyani Heritage Handlooms Pvt. Ltd.</p>
              <p>14, Weaver&apos;s Guild Lane, Indiranagar, Bengaluru, Karnataka - 560038</p>
              <p>GSTIN: 29AABCK1234F1Z5</p>
              <p>
                <a href="mailto:concierge@kalyaniheritage.in" className="hover:text-kanjeevaram-maroon underline">
                  concierge@kalyaniheritage.in
                </a>{" "}
                • +91-80-4123-4567
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold text-kanjeevaram-maroon uppercase tracking-wider text-[11px]">
                Policies &amp; Disclosures
              </p>
              <ul className="space-y-1">
                <li>
                  <Link href="/legal/privacy" className="hover:text-kanjeevaram-maroon underline">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/legal/terms" className="hover:text-kanjeevaram-maroon underline">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/legal/cookies" className="hover:text-kanjeevaram-maroon underline">
                    Cookie Policy
                  </Link>
                </li>
                <li>
                  <Link href="/legal/refunds" className="hover:text-kanjeevaram-maroon underline">
                    Refund &amp; Return Policy
                  </Link>
                </li>
                <li>
                  <Link href="/legal/sub-processors" className="hover:text-kanjeevaram-maroon underline">
                    Sub-Processor List
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={openCookiePreferences}
                    className="hover:text-kanjeevaram-maroon underline"
                  >
                    Cookie Preferences
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold text-kanjeevaram-maroon uppercase tracking-wider text-[11px]">
                Craft &amp; Transparency
              </p>
              <p>Direct from Master Weavers • 5% Handloom GST</p>
              <p>Bespoke Co-Creation via Atelier Live Chat &amp; Video Salon</p>
              <p className="text-muted-bronze">
                Service availability is provided on a best-effort basis.
              </p>
            </div>
          </div>
        </footer>
        </div>
      )}

      {!isActiveChatRoom && (
        <Link
          href={isCallsList ? "/bespoke" : "/account/calls"}
          title={isCallsList ? "New Atelier Live Chat" : "Atelier Live Chat & Logs"}
          aria-label={isCallsList ? "New Atelier Live Chat" : "Atelier Live Chat & Logs"}
          className={`fixed right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded bg-kanjeevaram-maroon text-ivory-silk shadow-lg border border-antique-gold/60 hover:bg-deep-maroon transition ${chatBottomClass}`}
        >
          {isCallsList ? (
            <>
              <MessageSquarePlus className="w-5 h-5 text-gold-shimmer" />
              <span className="text-xs font-semibold hidden sm:inline">New Chat</span>
            </>
          ) : (
            <>
              <MessageCircle className="w-5 h-5 text-gold-shimmer" />
              <span className="text-xs font-semibold hidden sm:inline">Atelier Live</span>
            </>
          )}
        </Link>
      )}
    </div>
  );
}
