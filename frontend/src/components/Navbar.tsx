"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShoppingBag, Sparkles, User as UserIcon, ShieldCheck, Search, Menu, X, Store } from "lucide-react";
import { useStore } from "@/context/StoreContext";

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, cart, drawerOpen, setDrawerOpen } = useStore();
  const [searchText, setSearchText] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const isAdmin =
    user && ["DESIGNER", "OPS_ADMIN", "SUPER_ADMIN"].includes(user.role);

  useEffect(() => {
    setMenuOpen(false);
    setMobileSearchOpen(false);
  }, [pathname]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    setMobileSearchOpen(false);
    setMenuOpen(false);
    router.push(q ? `/collections?q=${encodeURIComponent(q)}` : "/collections");
  };

  return (
    <div className="sticky top-2 z-50 px-3 sm:px-5 mt-2">
    <header className="relative z-50 max-w-[1440px] mx-auto rounded border border-antique-gold/40 bg-ivory-silk/95 backdrop-blur shadow-sm">
      <div className="px-4 sm:px-6 h-16 flex items-center justify-between">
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
          {/* Mobile Search Toggle (Separate from Hamburger Menu) */}
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              setMenuOpen(false);
              setMobileSearchOpen((o) => !o);
            }}
            aria-label={mobileSearchOpen ? "Close search" : "Search weaves"}
            title="Search"
            className={`sm:hidden p-2 rounded-full border transition ${
              mobileSearchOpen
                ? "bg-kanjeevaram-maroon text-gold-shimmer border-kanjeevaram-maroon"
                : "border-antique-gold/60 bg-sandstone-card text-kanjeevaram-maroon hover:bg-parchment-hover"
            }`}
          >
            {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>

          <form
            onSubmit={(e) => {
              setDrawerOpen(false);
              handleSearch(e);
            }}
            className="hidden sm:flex items-center gap-1.5 bg-sandstone-card border border-antique-gold/50 rounded px-3 py-1.5 w-48 lg:w-64 focus-within:border-kanjeevaram-maroon transition"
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
              className={`hidden md:inline-flex p-2 rounded-full border transition ${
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
              className={`hidden md:flex items-center gap-1.5 text-sm font-medium hover:underline ${
                pathname === "/login" ? "text-kanjeevaram-maroon font-semibold" : "text-kanjeevaram-maroon"
              }`}
            >
              <UserIcon className="w-4 h-4" />
              <span>Sign In</span>
            </Link>
          )}

          <button
            onClick={() => setDrawerOpen(!drawerOpen)}
            aria-label="Bag"
            className={`hidden md:flex relative items-center gap-1.5 px-3 py-1.5 rounded border text-sm font-medium transition ${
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
            <span>Bag</span>
            {cart.length > 0 && (
              <span
                className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-bold leading-none rounded tabular-nums shadow-sm ${
                  drawerOpen || pathname === "/checkout"
                    ? "bg-gold-shimmer text-charcoal-ink"
                    : "bg-kanjeevaram-maroon text-ivory-silk"
                }`}
              >
                {cart.length}
              </span>
            )}
          </button>

          {/* Hamburger Menu Button (Smaller Screens) */}
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              setMobileSearchOpen(false);
              setMenuOpen((o) => !o);
            }}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className={`md:hidden p-2 rounded border transition ${
              menuOpen
                ? "bg-kanjeevaram-maroon text-gold-shimmer border-kanjeevaram-maroon"
                : "border-antique-gold/60 bg-sandstone-card text-kanjeevaram-maroon hover:bg-parchment-hover"
            }`}
          >
            {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>

    {/* Separate Mobile Search Bar */}
    {mobileSearchOpen && (
      <form
        onSubmit={(e) => {
          setDrawerOpen(false);
          handleSearch(e);
        }}
        className="sm:hidden max-w-[1440px] mx-auto mt-2 flex items-center gap-2 bg-ivory-silk border border-antique-gold/50 rounded px-3.5 py-2.5 shadow-sm focus-within:border-kanjeevaram-maroon transition"
      >
        <Search className="w-4 h-4 text-muted-bronze shrink-0" />
        <input
          type="text"
          autoFocus
          placeholder="Search weaves, silk, zari..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          className="w-full bg-transparent outline-none text-sm text-charcoal-ink placeholder:text-muted-bronze"
        />
        {searchText && (
          <button
            type="button"
            onClick={() => setSearchText("")}
            aria-label="Clear search"
            className="text-muted-bronze hover:text-kanjeevaram-maroon"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          type="submit"
          className="px-3 py-1 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold shrink-0"
        >
          Go
        </button>
      </form>
    )}

    {/* Mobile Hamburger Navigation Menu (Floating Overlay) */}
    {menuOpen && (
      <div className="md:hidden">
        <div
          className="fixed inset-0 z-40 bg-charcoal-ink/35 backdrop-blur-[2px]"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
        <nav
          aria-label="Mobile navigation"
          className="fixed top-[5.25rem] left-3 right-3 sm:left-5 sm:right-5 z-50 bg-ivory-silk border border-antique-gold/50 rounded p-3 shadow-2xl space-y-2 text-sm font-medium"
        >
        <Link
          href="/collections"
          onClick={() => setMenuOpen(false)}
          className={`flex items-center gap-2.5 px-4 py-3 rounded border shadow-sm transition active:scale-[0.99] ${
            pathname === "/collections"
              ? "bg-kanjeevaram-maroon text-ivory-silk border-kanjeevaram-maroon"
              : "bg-sandstone-card text-charcoal-ink border-antique-gold/45 hover:border-kanjeevaram-maroon hover:text-kanjeevaram-maroon"
          }`}
        >
          <Store className={`w-4 h-4 shrink-0 ${pathname === "/collections" ? "text-gold-shimmer" : "text-kanjeevaram-maroon"}`} />
          <span>Collections &amp; Archive</span>
        </Link>
        <Link
          href="/bespoke"
          onClick={() => setMenuOpen(false)}
          className={`flex items-center gap-2.5 px-4 py-3 rounded border shadow-sm transition active:scale-[0.99] ${
            pathname === "/bespoke"
              ? "bg-kanjeevaram-maroon text-ivory-silk border-kanjeevaram-maroon"
              : "bg-sandstone-card text-charcoal-ink border-antique-gold/45 hover:border-kanjeevaram-maroon hover:text-kanjeevaram-maroon"
          }`}
        >
          <Sparkles className={`w-4 h-4 shrink-0 ${pathname === "/bespoke" ? "text-gold-shimmer" : "text-antique-gold"}`} />
          <span>Bespoke Atelier</span>
        </Link>
        {isAdmin && (
          <Link
            href="/admin/dashboard"
            onClick={() => setMenuOpen(false)}
            className="flex items-center gap-2.5 px-4 py-3 rounded border border-antique-gold/55 bg-sandstone-card text-kanjeevaram-maroon font-semibold shadow-sm hover:border-kanjeevaram-maroon transition active:scale-[0.99]"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Ops Portal</span>
          </Link>
        )}
        <div className="border-t border-antique-gold/30 pt-2 mt-2 space-y-2">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setDrawerOpen(true);
            }}
            className="w-full flex items-center justify-between px-4 py-3 rounded border border-antique-gold/55 bg-sandstone-card text-charcoal-ink font-medium shadow-sm hover:border-kanjeevaram-maroon hover:text-kanjeevaram-maroon transition active:scale-[0.99]"
          >
            <span className="flex items-center gap-2.5">
              <ShoppingBag className="w-4 h-4 text-kanjeevaram-maroon shrink-0" />
              <span>Bag</span>
            </span>
            {cart.length > 0 && (
              <span className="min-w-[22px] h-5 px-1.5 flex items-center justify-center text-[10px] font-bold rounded bg-kanjeevaram-maroon text-ivory-silk tabular-nums">
                {cart.length}
              </span>
            )}
          </button>
          {user ? (
            <Link
              href="/account"
              onClick={() => setMenuOpen(false)}
              className={`flex items-center gap-2.5 px-4 py-3 rounded border shadow-sm transition active:scale-[0.99] ${
                pathname.startsWith("/account")
                  ? "bg-kanjeevaram-maroon text-ivory-silk border-kanjeevaram-maroon"
                  : "bg-sandstone-card text-charcoal-ink border-antique-gold/45 hover:border-kanjeevaram-maroon hover:text-kanjeevaram-maroon"
              }`}
            >
              <UserIcon className={`w-4 h-4 shrink-0 ${pathname.startsWith("/account") ? "text-gold-shimmer" : "text-kanjeevaram-maroon"}`} />
              <span>My Account</span>
            </Link>
          ) : (
            <Link
              href={
                pathname && pathname !== "/login"
                  ? `/login?next=${encodeURIComponent(pathname)}`
                  : "/login"
              }
              onClick={() => setMenuOpen(false)}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded border border-kanjeevaram-maroon bg-kanjeevaram-maroon text-ivory-silk font-semibold shadow-sm hover:bg-deep-maroon transition active:scale-[0.99]"
            >
              <UserIcon className="w-4 h-4 shrink-0" />
              <span>Sign In</span>
            </Link>
          )}
        </div>
        </nav>
      </div>
    )}
    </div>
  );
}
