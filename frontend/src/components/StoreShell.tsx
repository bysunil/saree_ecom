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
          <div className="t-toast-in px-4 py-2 rounded bg-kanjeevaram-maroon text-ivory-silk border border-antique-gold shadow-lg flex items-center gap-2 text-xs font-semibold max-w-full">
            <Sparkles className="w-3.5 h-3.5 text-gold-shimmer shrink-0" aria-hidden="true" />
            <span className="truncate">{toast.message}</span>
          </div>
        </div>
      )}
      <main id="main-content" className="flex-1">{children}</main>
      {!isActiveChatRoom && (
        <footer className="mt-14 bg-deep-maroon text-ivory-silk">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-xs text-ivory-silk/80">
            <div className="space-y-2">
              <img
                src="/brand/sasilks-dark-lockup.png"
                alt="Sasilks"
                className="h-14 w-auto object-contain"
              />
              <p className="text-ivory-silk/80">Sasilks Pvt. Ltd.</p>
              <p className="text-ivory-silk/80">14, Weaver&apos;s Guild Lane, Indiranagar, Bengaluru, Karnataka - 560038</p>
              <p className="text-ivory-silk/80">GSTIN: 29AABCK1234F1Z5</p>
              <p className="text-ivory-silk/80">
                <a href="mailto:concierge@sasilks.com" className="text-gold-shimmer hover:text-ivory-silk underline transition-colors">
                  concierge@sasilks.com
                </a>{" "}
                • +91-80-4123-4567
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold text-gold-shimmer uppercase tracking-wider text-[11px]">
                Company &amp; Policies
              </p>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                <li>
                  <Link href="/about" className="hover:text-gold-shimmer transition-colors">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-gold-shimmer transition-colors">
                    Contact Us
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="hover:text-gold-shimmer transition-colors">
                    Pricing &amp; Shipping
                  </Link>
                </li>
                <li>
                  <Link href="/legal/privacy" className="hover:text-gold-shimmer transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/legal/terms" className="hover:text-gold-shimmer transition-colors">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/legal/cookies" className="hover:text-gold-shimmer transition-colors">
                    Cookie Policy
                  </Link>
                </li>
                <li>
                  <Link href="/legal/refunds" className="hover:text-gold-shimmer transition-colors">
                    Refund &amp; Return Policy
                  </Link>
                </li>
                <li>
                  <Link href="/legal/sub-processors" className="hover:text-gold-shimmer transition-colors">
                    Sub-Processor List
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={openCookiePreferences}
                    className="hover:text-gold-shimmer transition-colors"
                  >
                    Cookie Preferences
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold text-gold-shimmer uppercase tracking-wider text-[11px]">
                Craft &amp; Transparency
              </p>
              <p className="text-ivory-silk/80">Direct from Master Weavers • 5% Handloom GST</p>
              <p className="text-ivory-silk/80">Bespoke Co-Creation via Atelier Live Chat &amp; Video Salon</p>
              <p className="text-ivory-silk/80">
                Service availability is provided on a best-effort basis.
              </p>
            </div>
          </div>
          </div>
        </footer>
      )}

      {!isActiveChatRoom && (
        <Link
          href={isCallsList ? "/bespoke" : "/account/calls"}
          title={isCallsList ? "New Atelier Live Chat" : "Atelier Live Chat & Logs"}
          aria-label={isCallsList ? "New Atelier Live Chat" : "Atelier Live Chat & Logs"}
          className={`group t-press fixed right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded bg-kanjeevaram-maroon text-ivory-silk shadow-lg border border-outline-subtle hover:bg-deep-maroon hover:-translate-y-0.5 hover:shadow-xl ${chatBottomClass}`}
        >
          {isCallsList ? (
            <>
              <MessageSquarePlus className="ico-chat w-5 h-5 text-gold-shimmer" />
              <span className="text-xs font-semibold hidden sm:inline">New Chat</span>
            </>
          ) : (
            <>
              <MessageCircle className="ico-chat w-5 h-5 text-gold-shimmer" />
              <span className="text-xs font-semibold hidden sm:inline">Atelier Live</span>
            </>
          )}
        </Link>
      )}
    </div>
  );
}
