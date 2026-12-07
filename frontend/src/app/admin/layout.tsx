"use client";

import { useState } from "react";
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
} from "lucide-react";
import { useStore } from "@/context/StoreContext";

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
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const isAuthorizedAdmin = Boolean(user && ADMIN_ROLES.has(user.role));
  const isOpsAdmin = Boolean(user && OPS_ONLY_ROLES.has(user.role));

  // Filter nav items by role (DESIGNER only sees Bespoke & wacrm)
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
      <div className="min-h-screen flex items-center justify-center bg-ivory-silk px-4">
        <div className="max-w-md w-full bg-sandstone-card border border-antique-gold rounded-xl p-8 text-center space-y-4">
          <p className="text-xs uppercase tracking-widest text-error font-semibold">
            403 &bull; Restricted Access
          </p>
          <h1 className="font-serif text-3xl font-bold text-kanjeevaram-maroon">
            Atelier Operations Only
          </h1>
          <p className="text-sm text-muted-bronze">
            {user
              ? `Your account (${user.email}) has role ${user.role} and does not have permission to access the Ops Portal.`
              : "Please sign in with an authorized Ops Admin or Designer account to access this portal."}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href="/"
              className="flex-1 py-2.5 border border-antique-gold text-kanjeevaram-maroon rounded text-xs font-semibold hover:bg-parchment-hover"
            >
              Return to Storefront
            </Link>
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon"
              >
                Switch Account
              </button>
            ) : (
              <Link
                href="/login"
                className="flex-1 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon"
              >
                Admin Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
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
      <header className="sticky top-0 z-40 bg-ivory-silk/95 backdrop-blur border-b border-antique-gold/40">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-14 flex items-center justify-between">
          <Link
            href="/admin/dashboard"
            className="flex items-center gap-2.5 hover:opacity-85 transition"
            title="Go to Admin Dashboard"
          >
            <span className="font-serif text-xl font-bold text-kanjeevaram-maroon">
              Kalyani Heritage
            </span>
            <span className="text-[10px] uppercase tracking-widest px-2 py-0.5 rounded bg-sandstone-card border border-antique-gold/40 text-muted-bronze font-semibold">
              Ops Portal
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-antique-gold/60 bg-sandstone-card text-kanjeevaram-maroon text-xs font-medium hover:bg-parchment-hover transition"
              title="Go to Storefront Home"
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
                  className="p-2 rounded-full border border-antique-gold/60 bg-sandstone-card text-kanjeevaram-maroon hover:bg-parchment-hover transition"
                >
                  <UserIcon className="w-4 h-4" />
                </button>
                {accountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-ivory-silk border border-antique-gold rounded-lg p-3 space-y-2.5 z-50">
                    <div className="border-b border-antique-gold/30 pb-2">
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
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-antique-gold/60 bg-sandstone-card text-kanjeevaram-maroon text-xs font-medium hover:bg-parchment-hover transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </Link>
            )}
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-6 pb-24 lg:py-8 grid lg:grid-cols-[260px_1fr] gap-6 lg:gap-8 items-start">
        {/* Persistent Desktop Kanjeevaram Maroon Atelier Sidebar */}
        <aside className="hidden lg:block bg-kanjeevaram-maroon text-ivory-silk border border-antique-gold/60 rounded-lg p-5 space-y-6 sticky top-24">
          <div className="border-b border-antique-gold/35 pb-4">
            <p className="text-[10px] uppercase tracking-[0.22em] text-gold-shimmer font-semibold">
              Internal Command
            </p>
            <h1 className="font-serif text-2xl font-bold text-ivory-silk mt-1">
              Atelier Ops Portal
            </h1>
            {user && (
              <span className="inline-block mt-2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded bg-deep-maroon text-gold-shimmer border border-antique-gold/40">
                {user.role.replace("_", " ")}
              </span>
            )}
          </div>

          <nav className="flex flex-col gap-5">
            {visibleGroups.map((group) => (
              <div key={group.key} className="space-y-1.5">
                <p className="px-3 text-[10px] uppercase tracking-[0.2em] text-gold-shimmer/75 font-semibold">
                  {group.label}
                </p>
                {group.items.map((item) => {
                  const active = pathname === item.href;
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded text-xs font-medium transition ${
                        active
                          ? "bg-deep-maroon text-gold-shimmer border-l-2 border-antique-gold"
                          : "text-ivory-silk/85 hover:bg-deep-maroon/60 hover:text-ivory-silk"
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? "text-antique-gold" : "text-gold-shimmer/70"
                        }`}
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="pt-4 border-t border-antique-gold/30">
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2 text-xs text-gold-shimmer/90 hover:text-ivory-silk transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="min-w-0 space-y-5">
          <div className="bg-sandstone-card border border-antique-gold/40 rounded-lg px-4 sm:px-6 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-2">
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
                        : "bg-sandstone-card text-charcoal-ink hover:bg-parchment-hover"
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
        className={`lg:hidden fixed bottom-0 inset-x-0 z-40 bg-kanjeevaram-maroon text-ivory-silk border-t border-antique-gold/70 grid ${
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
