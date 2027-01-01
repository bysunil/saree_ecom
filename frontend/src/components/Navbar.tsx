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
    <header className="relative z-50 max-w-[1440px] mx-auto rounded border border-outline-subtle bg-ivory-silk/95 backdrop-blur shadow-sm">
      <div className="px-4 sm:px-6 h-[52px] flex items-center justify-between">
        <Link href="/" onClick={() => setDrawerOpen(false)} className="flex items-center gap-2">
          <span className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-kanjeevaram-maroon leading-none">
            Kalyani Heritage
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-charcoal-ink">
          <Link
            href="/collections"
            onClick={() => setDrawerOpen(false)}
            className={`transition ${
              pathname === "/collections"
                ? "text-kanjeevaram-maroon font-semibold underline decoration-antique-gold underline-offset-4"
                : "hover:text-kanjeevaram-maroon"
            }`}
          >
            Collections
          </Link>
          <Link
            href="/bespoke"
            onClick={() => setDrawerOpen(false)}
            className={`transition flex items-center gap-1 ${
              pathname === "/bespoke"
                ? "text-kanjeevaram-maroon font-semibold underline decoration-antique-gold underline-offset-4"
                : "hover:text-kanjeevaram-maroon"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-antique-gold" />
            Custom Orders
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
            className={`sm:hidden h-8 w-8 flex items-center justify-center rounded-full border transition ${
              mobileSearchOpen
                ? "bg-kanjeevaram-maroon text-gold-shimmer border-kanjeevaram-maroon"
                : "border-outline-subtle bg-ivory-silk text-charcoal-ink hover:bg-parchment-hover"
            }`}
          >
            {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>

          <form
            onSubmit={(e) => {
              setDrawerOpen(false);
              handleSearch(e);
            }}
            className="hidden sm:flex items-center gap-1.5 h-8 bg-ivory-silk border border-outline-subtle rounded px-3 w-48 lg:w-64 focus-within:border-kanjeevaram-maroon focus-within:ring-2 focus-within:ring-kanjeevaram-maroon/20 transition"
          >
            <Search className="w-3.5 h-3.5 text-muted-bronze shrink-0" />
            <input
              id="header-search-desktop"
              name="q"
              type="text"
              aria-label="Search sarees"
              placeholder="Search sarees, silk..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full bg-transparent outline-none text-xs text-charcoal-ink placeholder:text-muted-bronze leading-none"
            />
          </form>

          {user ? (
            <Link
              href="/account"
              onClick={() => setDrawerOpen(false)}
              title="Profile"
              aria-label="Profile"
              className={`hidden md:inline-flex items-center justify-center h-8 w-8 rounded-full border transition ${
                pathname.startsWith("/account")
                  ? "bg-kanjeevaram-maroon text-gold-shimmer border-kanjeevaram-maroon"
                  : "border-outline-subtle bg-ivory-silk text-charcoal-ink hover:bg-parchment-hover hover:text-kanjeevaram-maroon"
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
              className={`hidden md:flex items-center gap-1.5 h-8 text-xs font-medium hover:underline ${
                pathname === "/login" ? "text-kanjeevaram-maroon font-semibold" : "text-charcoal-ink hover:text-kanjeevaram-maroon"
              }`}
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setMobileSearchOpen(false);
              setDrawerOpen(!drawerOpen);
            }}
            aria-label="Bag"
            className={`flex relative items-center justify-center gap-1.5 h-8 w-8 md:w-auto md:px-3 rounded border text-xs font-medium transition ${
              drawerOpen || pathname === "/checkout"
                ? "bg-kanjeevaram-maroon text-gold-shimmer border-kanjeevaram-maroon"
                : "border-outline-subtle bg-ivory-silk text-charcoal-ink hover:bg-parchment-hover hover:border-kanjeevaram-maroon"
            }`}
          >
            <ShoppingBag
              className={`ico-bag w-4 h-4 ${
                drawerOpen || pathname === "/checkout" ? "text-gold-shimmer" : "text-charcoal-ink"
              }`}
            />
            <span className="hidden md:inline">Bag</span>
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
            className={`md:hidden h-8 w-8 flex items-center justify-center rounded border transition ${
              menuOpen
                ? "bg-kanjeevaram-maroon text-gold-shimmer border-kanjeevaram-maroon"
                : "border-outline-subtle bg-ivory-silk text-charcoal-ink hover:bg-parchment-hover"
            }`}
          >
            {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>

    {/* Separate Mobile Search Bar (Floating Overlay matching Hamburger Menu) */}
    {mobileSearchOpen && (
      <div className="sm:hidden">
        <div
          className="t-backdrop-in fixed inset-0 z-40 bg-charcoal-ink/35 backdrop-blur-[2px]"
          onClick={() => setMobileSearchOpen(false)}
          aria-hidden="true"
        />
        <form
          onSubmit={(e) => {
            setDrawerOpen(false);
            handleSearch(e);
          }}
          className="t-popover-top-right fixed top-[4.25rem] left-3 right-3 z-50 flex items-center gap-2 bg-ivory-silk border border-outline-subtle rounded p-3 shadow-2xl focus-within:border-kanjeevaram-maroon focus-within:ring-2 focus-within:ring-kanjeevaram-maroon/20 transition"
        >
          <Search className="w-4 h-4 text-muted-bronze shrink-0" />
          <input
            id="header-search-mobile"
            name="q"
            type="text"
            aria-label="Search sarees"
            autoFocus
            placeholder="Search sarees, silk, zari..."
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
            className="px-3 py-1.5 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold shrink-0 hover:bg-deep-maroon transition"
          >
            Go
          </button>
        </form>
      </div>
    )}

    {/* Mobile Hamburger Navigation Menu (Floating Overlay) */}
    {menuOpen && (
      <div className="md:hidden">
        <div
          className="t-backdrop-in fixed inset-0 z-40 bg-charcoal-ink/35 backdrop-blur-[2px]"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
        <nav
          aria-label="Mobile navigation"
          className="t-popover-top-right fixed top-[4.25rem] left-3 right-3 sm:left-5 sm:right-5 z-50 bg-ivory-silk border border-outline-subtle rounded p-3 shadow-2xl space-y-2 text-sm font-medium"
        >
        <Link
          href="/collections"
          onClick={() => setMenuOpen(false)}
          className={`flex items-center gap-2.5 px-4 py-3 rounded border shadow-sm transition active:scale-[0.99] ${
            pathname === "/collections"
              ? "bg-kanjeevaram-maroon text-ivory-silk border-kanjeevaram-maroon"
              : "bg-sandstone-card text-charcoal-ink border-outline-subtle hover:border-kanjeevaram-maroon hover:text-kanjeevaram-maroon"
          }`}
        >
          <Store className={`w-4 h-4 shrink-0 ${pathname === "/collections" ? "text-gold-shimmer" : "text-kanjeevaram-maroon"}`} />
          <span>Collections</span>
        </Link>
        <Link
          href="/bespoke"
          onClick={() => setMenuOpen(false)}
          className={`flex items-center gap-2.5 px-4 py-3 rounded border shadow-sm transition active:scale-[0.99] ${
            pathname === "/bespoke"
              ? "bg-kanjeevaram-maroon text-ivory-silk border-kanjeevaram-maroon"
              : "bg-sandstone-card text-charcoal-ink border-outline-subtle hover:border-kanjeevaram-maroon hover:text-kanjeevaram-maroon"
          }`}
        >
          <Sparkles className={`w-4 h-4 shrink-0 ${pathname === "/bespoke" ? "text-gold-shimmer" : "text-antique-gold"}`} />
          <span>Custom Orders</span>
        </Link>
        {isAdmin && (
          <Link
            href="/admin/dashboard"
            onClick={() => setMenuOpen(false)}
            className="flex items-center gap-2.5 px-4 py-3 rounded border border-outline-subtle bg-sandstone-card text-kanjeevaram-maroon font-semibold shadow-sm hover:border-kanjeevaram-maroon transition active:scale-[0.99]"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Ops Portal</span>
          </Link>
        )}
        <div className="border-t border-outline-subtle pt-2 mt-2 space-y-2">
          {user ? (
            <Link
              href="/account"
              onClick={() => setMenuOpen(false)}
              className={`flex items-center gap-2.5 px-4 py-3 rounded border shadow-sm transition active:scale-[0.99] ${
                pathname.startsWith("/account")
                  ? "bg-kanjeevaram-maroon text-ivory-silk border-kanjeevaram-maroon"
                  : "bg-sandstone-card text-charcoal-ink border-outline-subtle hover:border-kanjeevaram-maroon hover:text-kanjeevaram-maroon"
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
