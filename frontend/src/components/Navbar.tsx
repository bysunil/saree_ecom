"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShoppingBag, Sparkles, User as UserIcon, ShieldCheck, Search } from "lucide-react";
import { useStore } from "@/context/StoreContext";

function formatTimer(secondsLeft: number): string {
  const clamped = Math.max(0, secondsLeft);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, cart, drawerOpen, setDrawerOpen, nowEpoch } = useStore();
  const [searchText, setSearchText] = useState("");
  const earliestExpiry =
    cart.length > 0 ? Math.min(...cart.map((c) => c.expiresAt)) : null;
  const isAdmin =
    user && ["DESIGNER", "OPS_ADMIN", "SUPER_ADMIN"].includes(user.role);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    router.push(q ? `/collections?q=${encodeURIComponent(q)}` : "/collections");
  };

  return (
    <header className="sticky top-0 z-50 border-b border-antique-gold/40 bg-ivory-silk/95 backdrop-blur">
      {/* Live 5-Min Reservation Sticky Banner */}
      {earliestExpiry !== null && (
        <div className="bg-antique-gold text-charcoal-ink text-xs py-1.5 px-4 flex items-center justify-center gap-3">
          <span>
            Heirloom piece reserved exclusively in your bag for{" "}
            <strong className="tabular-nums font-semibold">
              {formatTimer(earliestExpiry - nowEpoch)}
            </strong>
          </span>
          <button
            onClick={() => setDrawerOpen(true)}
            className="underline font-medium hover:text-antique-gold"
          >
            View Bag
          </button>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link href="/" onClick={() => setDrawerOpen(false)} className="flex items-center gap-2">
          <span className="font-serif text-2xl font-bold tracking-tight text-kanjeevaram-maroon">
            Kalyani Heritage
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-charcoal-ink">
          <Link
            href="/collections"
            onClick={() => setDrawerOpen(false)}
            className={`transition ${
              pathname === "/collections"
                ? "text-kanjeevaram-maroon font-semibold underline underline-offset-4"
                : "hover:text-kanjeevaram-maroon"
            }`}
          >
            Collections &amp; Archive
          </Link>
          <Link
            href="/bespoke"
            onClick={() => setDrawerOpen(false)}
            className={`transition flex items-center gap-1 ${
              pathname === "/bespoke"
                ? "text-kanjeevaram-maroon font-semibold underline underline-offset-4"
                : "hover:text-kanjeevaram-maroon"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-antique-gold" />
            Bespoke Atelier
          </Link>
          {isAdmin && (
            <Link
              href="/admin/dashboard"
              onClick={() => setDrawerOpen(false)}
              className="text-kanjeevaram-maroon font-semibold flex items-center gap-1 hover:underline"
            >
              <ShieldCheck className="w-4 h-4" />
              Ops Portal
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Mobile Search Icon */}
          <Link
            href="/collections"
            onClick={() => setDrawerOpen(false)}
            aria-label="Search Collections"
            title="Search Collections"
            className={`sm:hidden p-2 rounded-full border transition ${
              pathname === "/collections"
                ? "bg-kanjeevaram-maroon text-gold-shimmer border-kanjeevaram-maroon"
                : "border-antique-gold/60 bg-sandstone-card text-kanjeevaram-maroon hover:bg-parchment-hover"
            }`}
          >
            <Search className="w-4 h-4" />
          </Link>

          <form
            onSubmit={(e) => {
              setDrawerOpen(false);
              handleSearch(e);
            }}
            className="hidden sm:flex items-center gap-1.5 bg-sandstone-card border border-antique-gold/50 rounded-full px-3 py-1.5 w-48 lg:w-64 focus-within:border-kanjeevaram-maroon transition"
          >
            <Search className="w-3.5 h-3.5 text-muted-bronze shrink-0" />
            <input
              type="text"
              placeholder="Search weaves, silk..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full bg-transparent outline-none text-xs text-charcoal-ink placeholder:text-muted-bronze"
            />
          </form>

          {user ? (
            <Link
              href="/account"
              onClick={() => setDrawerOpen(false)}
              title="Profile"
              aria-label="Profile"
              className={`p-2 rounded-full border transition ${
                pathname.startsWith("/account")
                  ? "bg-kanjeevaram-maroon text-gold-shimmer border-kanjeevaram-maroon"
                  : "border-antique-gold/60 bg-sandstone-card text-kanjeevaram-maroon hover:bg-antique-gold/20"
              }`}
            >
              <UserIcon className="w-4 h-4" />
            </Link>
          ) : (
            <Link
              href={
                pathname && pathname !== "/login"
                  ? `/login?next=${encodeURIComponent(pathname)}`
                  : "/login"
              }
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-1.5 text-sm font-medium hover:underline ${
                pathname === "/login" ? "text-kanjeevaram-maroon font-semibold" : "text-kanjeevaram-maroon"
              }`}
            >
              <UserIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Sign In</span>
            </Link>
          )}

          <button
            onClick={() => setDrawerOpen(!drawerOpen)}
            aria-label="Bag"
            className={`relative flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-full border text-sm font-medium transition ${
              drawerOpen || pathname === "/checkout"
                ? "bg-kanjeevaram-maroon text-gold-shimmer border-kanjeevaram-maroon"
                : "border-antique-gold bg-sandstone-card text-charcoal-ink hover:bg-antique-gold/20"
            }`}
          >
            <ShoppingBag
              className={`w-4 h-4 ${
                drawerOpen || pathname === "/checkout" ? "text-gold-shimmer" : "text-kanjeevaram-maroon"
              }`}
            />
            <span className="hidden sm:inline">Bag</span>
            {cart.length > 0 && (
              <span
                className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-bold leading-none rounded-full tabular-nums shadow-sm ${
                  drawerOpen || pathname === "/checkout"
                    ? "bg-gold-shimmer text-charcoal-ink"
                    : "bg-kanjeevaram-maroon text-ivory-silk"
                }`}
              >
                {cart.length}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
