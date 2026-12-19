"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, MessageSquarePlus, Sparkles } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { CartDrawer } from "@/components/CartDrawer";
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
      <Navbar />
      <CartDrawer />
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-24 sm:bottom-6 inset-x-0 z-[95] flex justify-center px-4 pointer-events-none"
        >
          <div className="px-4 py-2 rounded-full bg-kanjeevaram-maroon text-ivory-silk border border-antique-gold shadow-lg flex items-center gap-2 text-xs font-semibold max-w-full animate-bounce">
            <Sparkles className="w-3.5 h-3.5 text-gold-shimmer shrink-0" />
            <span className="truncate">{toast.message}</span>
          </div>
        </div>
      )}
      <main className="flex-1">{children}</main>
      {!isActiveChatRoom && (
        <footer className="border-t border-antique-gold/40 bg-sandstone-card py-10 px-6 mt-16">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between gap-6 text-sm text-charcoal-ink/80">
            <div>
              <p className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                Kalyani Heritage Handlooms
              </p>
              <p className="mt-1 text-xs">
                Bengaluru Atelier &amp; Quality Studio • Karnataka • GSTIN 29AABCK1234F1Z5
              </p>
            </div>
            <div className="text-xs space-y-1">
              <p>100% Pure Handloom &amp; Tested Zari • 5% Handloom GST</p>
              <p>Bespoke Co-Creation via Atelier Live Chat &amp; Video Salon</p>
            </div>
          </div>
        </footer>
      )}

      {!isActiveChatRoom && (
        <Link
          href={isCallsList ? "/bespoke" : "/account/calls"}
          title={isCallsList ? "New Atelier Live Chat" : "Atelier Live Chat & Logs"}
          aria-label={isCallsList ? "New Atelier Live Chat" : "Atelier Live Chat & Logs"}
          className={`fixed right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-kanjeevaram-maroon text-ivory-silk shadow-lg border border-antique-gold/60 hover:bg-deep-maroon transition ${chatBottomClass}`}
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
