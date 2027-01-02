"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  PackageCheck,
  Sparkles,
  Image as ImageIcon,
  Tag,
  TicketPercent,
  ShieldCheck,
  Landmark,
  LogOut,
  LogIn,
  User as UserIcon,
  Store,
  Settings2,
  Home,
  MessageCircle,
  LayoutDashboard,
  ChevronDown,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { HeritageStatusScene } from "@/components/HeritageStatusScene";

const NAV_ITEMS = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/orders", label: "Split Orders & AWB", icon: PackageCheck },
  { href: "/admin/bespoke", label: "Bespoke & wacrm", icon: Sparkles },
  { href: "/admin/banners", label: "Hero Banners", icon: ImageIcon },
  { href: "/admin/catalog", label: "Products", icon: Tag },
  { href: "/admin/coupons", label: "Coupons", icon: TicketPercent },
  { href: "/admin/policies", label: "Policy Matrix", icon: ShieldCheck },
  { href: "/admin/weavers", label: "Weaver Ledger", icon: Landmark },
  { href: "/admin/wacrm", label: "wacrm Setup", icon: MessageCircle },
];

const MOBILE_GROUPS = [
  {
    key: "orders",
    label: "Orders",
    icon: PackageCheck,
    items: [
      { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/admin/orders", label: "Split Orders & AWB", icon: PackageCheck },
      { href: "/admin/bespoke", label: "Bespoke & wacrm", icon: Sparkles },
    ],
  },
  {
    key: "storefront",
    label: "Storefront",
    icon: Store,
    items: [
      { href: "/admin/catalog", label: "Products", icon: Tag },
      { href: "/admin/coupons", label: "Coupons", icon: TicketPercent },
      { href: "/admin/banners", label: "Hero Banners", icon: ImageIcon },
    ],
  },
  {
    key: "ops",
    label: "Operations",
    icon: Settings2,
    items: [
      { href: "/admin/weavers", label: "Weaver Ledger", icon: Landmark },
      { href: "/admin/policies", label: "Policy Matrix", icon: ShieldCheck },
      { href: "/admin/wacrm", label: "wacrm Setup", icon: MessageCircle },
    ],
  },
];

const ADMIN_ROLES = new Set(["DESIGNER", "OPS_ADMIN", "SUPER_ADMIN"]);
const OPS_ONLY_ROLES = new Set(["OPS_ADMIN", "SUPER_ADMIN"]);

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loadingUser, logout } = useStore();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [openDesktopGroup, setOpenDesktopGroup] = useState<string | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const desktopNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (desktopNavRef.current && !desktopNavRef.current.contains(e.target as Node)) {
        setOpenDesktopGroup(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const isAuthorizedAdmin = Boolean(user && ADMIN_ROLES.has(user.role));
  const isOpsAdmin = Boolean(user && OPS_ONLY_ROLES.has(user.role));

  // Filter nav items by role (DESIGNER only sees Bespoke & wacrm)
  const visibleNavItems = NAV_ITEMS.filter((item) =>
    item.href === "/admin/bespoke" ? isAuthorizedAdmin : isOpsAdmin
  );
  const visibleGroups = MOBILE_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((item) =>
      item.href === "/admin/bespoke" ? isAuthorizedAdmin : isOpsAdmin
    ),
  })).filter((g) => g.items.length > 0);

  const currentNav = NAV_ITEMS.find((n) => n.href === pathname);
  const activeGroup = visibleGroups.find((g) => g.items.some((i) => i.href === pathname));
  const selectedGroupObj = visibleGroups.find((g) => g.key === openGroup);

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    await logout();
    router.push("/login");
  };

  // Block rendering admin UI while checking auth or for non-admin users (e.g. CUSTOMER)
  if (loadingUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ivory-silk text-sm text-muted-bronze">
        Verifying atelier access...
      </div>
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <HeritageStatusScene
        status={403}
        description={
          user
            ? "Peek backstage another time — lovely sarees await in the showroom."
            : "Sign in to step backstage, or head back to explore our sarees."
        }
        secondaryAction={
          user ? (
            <button
              type="button"
              onClick={handleLogout}
              className="w-full sm:w-auto px-6 py-2.5 border border-antique-gold bg-ivory-silk text-kanjeevaram-maroon rounded text-xs font-semibold hover:bg-parchment-hover transition"
            >
              Switch Account
            </button>
          ) : (
            <Link
              href="/login"
              className="w-full sm:w-auto px-6 py-2.5 border border-antique-gold bg-ivory-silk text-kanjeevaram-maroon rounded text-xs font-semibold hover:bg-parchment-hover transition"
            >
              Sign In
            </Link>
          )
        }
      />
    );
  }

  if (!isOpsAdmin && pathname !== "/admin/bespoke") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ivory-silk px-4">
        <div className="max-w-md w-full bg-sandstone-card border border-antique-gold rounded-xl p-8 text-center space-y-4">
          <h1 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
            Designer Access Limited to Bespoke Pipeline
          </h1>
          <Link
            href="/admin/bespoke"
            className="inline-block px-6 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold"
          >
            Go to Bespoke &amp; wacrm
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Dedicated Ops Portal Topbar */}
      <div className="sticky top-2 z-40 px-3 sm:px-5 mt-2">
      <header className="max-w-[1440px] mx-auto rounded bg-ivory-silk/95 backdrop-blur border border-outline-subtle shadow-sm">
        <div className="px-4 sm:px-6 h-[52px] flex items-center justify-between">
          <Link
            href="/admin/dashboard"
            className="flex items-center gap-2.5 hover:opacity-85 transition shrink-0"
            title="Go to Admin Dashboard"
            aria-label="Sasilks Ops Portal"
          >
            <img
              src="/brand/sasilks-horizontal.png"
              alt="Sasilks"
              className="h-6 sm:h-7 w-auto object-contain"
            />
            <span className="text-[10px] uppercase tracking-widest px-2 py-0.5 rounded bg-sandstone-card border border-outline-subtle text-muted-bronze font-semibold">
              Ops Portal
            </span>
          </Link>

          {/* Desktop Parent Group Dropdowns in Static Top Navbar */}
          <nav
            ref={desktopNavRef}
            aria-label="Ops Portal Navigation"
            className="hidden lg:flex items-center gap-2"
          >
            {visibleGroups.map((group) => {
              const GroupIcon = group.icon;
              const isGroupActive = group.items.some(
                (i) =>
                  pathname === i.href ||
                  (i.href !== "/admin/dashboard" && pathname.startsWith(`${i.href}/`))
              );
              const isOpen = openDesktopGroup === group.key;

              return (
                <div
                  key={group.key}
                  className="relative"
                  onMouseEnter={() => setOpenDesktopGroup(group.key)}
                  onMouseLeave={() =>
                    setOpenDesktopGroup((curr) => (curr === group.key ? null : curr))
                  }
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenDesktopGroup((curr) => (curr === group.key ? null : group.key))
                    }
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded text-xs font-medium border transition ${
                      isGroupActive || isOpen
                        ? "bg-kanjeevaram-maroon text-ivory-silk border-kanjeevaram-maroon shadow-sm"
                        : "bg-ivory-silk text-charcoal-ink border-outline-subtle hover:border-kanjeevaram-maroon hover:text-kanjeevaram-maroon"
                    }`}
                  >
                    <GroupIcon
                      className={`w-3.5 h-3.5 ${
                        isGroupActive || isOpen ? "text-gold-shimmer" : "text-kanjeevaram-maroon/80"
                      }`}
                    />
                    <span>{group.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="absolute left-0 top-full pt-1.5 z-50">
                      <div className="t-popover-in w-56 bg-ivory-silk border border-antique-gold rounded-xl shadow-xl p-1.5 space-y-1">
                        {group.items.map((item) => {
                          const active =
                            pathname === item.href ||
                            (item.href !== "/admin/dashboard" &&
                              pathname.startsWith(`${item.href}/`));
                          const ItemIcon = item.icon;
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setOpenDesktopGroup(null)}
                              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition ${
                                active
                                  ? "bg-kanjeevaram-maroon text-ivory-silk"
                                  : "text-charcoal-ink hover:bg-sandstone-card hover:text-kanjeevaram-maroon"
                              }`}
                            >
                              <ItemIcon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  active ? "text-gold-shimmer" : "text-kanjeevaram-maroon/80"
                                }`}
                              />
                              <span>{item.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 h-8 w-8 sm:w-auto sm:px-3 rounded border border-outline-subtle bg-ivory-silk text-charcoal-ink text-xs font-medium hover:bg-parchment-hover hover:border-kanjeevaram-maroon transition"
              title="Go to Storefront Home"
              aria-label="Go to Storefront Home"
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Storefront</span>
            </Link>

            <div className="relative">
              {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  aria-label="Ops Account"
                  className="h-8 w-8 flex items-center justify-center rounded-full border border-outline-subtle bg-ivory-silk text-charcoal-ink hover:bg-parchment-hover hover:text-kanjeevaram-maroon transition"
                >
                  <UserIcon className="w-4 h-4" />
                </button>
                {accountMenuOpen && (
                  <div className="t-popover-top-right absolute right-0 mt-2 w-56 bg-ivory-silk border border-outline-subtle rounded-lg p-3 space-y-2.5 z-50 shadow-xl">
                    <div className="border-b border-outline-subtle pb-2">
                      <p className="text-xs font-semibold text-charcoal-ink truncate">
                        {user.full_name}
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-kanjeevaram-maroon font-semibold">
                        {user.role.replace("_", " ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-muted-bronze hover:text-error hover:bg-error/5 transition"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                )}
              </>
            ) : (
              <Link
                href="/login"
                className="flex items-center gap-1.5 h-8 px-3 rounded border border-outline-subtle bg-sandstone-card text-kanjeevaram-maroon text-xs font-medium hover:bg-parchment-hover hover:border-kanjeevaram-maroon/60 hover:shadow-sm transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </Link>
            )}
            </div>
          </div>
        </div>
      </header>
      </div>

      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 pt-6 pb-24 lg:py-8">
        {/* Main Workspace */}
        <div className="min-w-0 space-y-5">
          <div className="bg-sandstone-card border border-outline-subtle rounded-lg px-4 sm:px-6 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] sm:text-[11px] uppercase tracking-widest text-muted-bronze font-semibold">
                Atelier Ops Portal {activeGroup ? `• ${activeGroup.label}` : ""}
              </p>
              <h2 className="font-serif text-xl sm:text-3xl font-bold text-kanjeevaram-maroon">
                {currentNav?.label || "Operations Workspace"}
              </h2>
            </div>
            <div className="hidden sm:block text-xs text-muted-bronze">
              Bengaluru Hub &bull; Live Database Sync
            </div>
          </div>

          {children}
        </div>
      </div>

      {/* Mobile Category Popover Sheet */}
      {selectedGroupObj && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-charcoal-ink/40"
          onClick={() => setOpenGroup(null)}
        >
          <div
            className="fixed bottom-16 inset-x-4 bg-ivory-silk border border-antique-gold rounded-lg p-3 space-y-2 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[10px] uppercase tracking-widest text-muted-bronze font-semibold px-2">
              {selectedGroupObj.label}
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {selectedGroupObj.items.map((sub) => {
                const SubIcon = sub.icon;
                const isCurrent = pathname === sub.href;
                return (
                  <Link
                    key={sub.href}
                    href={sub.href}
                    onClick={() => setOpenGroup(null)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded text-xs font-medium transition ${
                      isCurrent
                        ? "bg-kanjeevaram-maroon text-gold-shimmer"
                        : "bg-sandstone-card text-charcoal-ink hover:bg-parchment-hover hover:text-kanjeevaram-maroon transition"
                    }`}
                  >
                    <SubIcon className="w-4 h-4 shrink-0" />
                    <span>{sub.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Navbar (Categorized Tabs) */}
      <nav
        className={`lg:hidden fixed bottom-0 inset-x-0 z-40 bg-kanjeevaram-maroon text-ivory-silk border-t border-outline-subtle grid ${
          visibleGroups.length === 1 ? "grid-cols-1" : visibleGroups.length === 2 ? "grid-cols-2" : "grid-cols-3"
        }`}
      >
        {visibleGroups.map((group) => {
          const isGroupActive = activeGroup?.key === group.key;
          const isOpen = openGroup === group.key;
          const highlighted = openGroup ? isOpen : isGroupActive;
          const Icon = group.icon;
          return (
            <button
              key={group.key}
              type="button"
              onClick={() => setOpenGroup(isOpen ? null : group.key)}
              className={`flex flex-col items-center justify-center py-2.5 px-2 text-[11px] font-medium transition ${
                highlighted
                  ? "bg-deep-maroon text-gold-shimmer border-t-2 border-antique-gold"
                  : "text-ivory-silk/80 hover:text-ivory-silk"
              }`}
            >
              <Icon className={`w-4 h-4 mb-0.5 ${highlighted ? "text-antique-gold" : ""}`} />
              <span>{group.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
