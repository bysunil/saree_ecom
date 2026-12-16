"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, PhoneCall, MapPin, Heart, LogOut, User as UserIcon, ChevronRight } from "lucide-react";
import { useStore } from "@/context/StoreContext";

export default function AccountProfilePage() {
  const router = useRouter();
  const { user, loadingUser, logout } = useStore();

  useEffect(() => {
    if (!loadingUser && !user) {
      router.push("/login?next=/account");
    }
  }, [loadingUser, user, router]);

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  if (loadingUser || !user) {
    return <div className="max-w-3xl mx-auto p-12 text-center text-sm">Loading profile...</div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      {/* Profile Header */}
      <div className="bg-sandstone-card border border-antique-gold/50 rounded-xl p-6 flex items-center gap-4">
        <div className="w-14 h-14 rounded-full bg-kanjeevaram-maroon text-gold-shimmer flex items-center justify-center shrink-0">
          <UserIcon className="w-6 h-6" />
        </div>
        <div>
          <h1 className="font-serif text-3xl font-bold text-kanjeevaram-maroon">{user.full_name}</h1>
          <p className="text-xs text-charcoal-ink/75 mt-0.5">
            {user.email} &bull; {user.phone}
          </p>
        </div>
      </div>

      {/* Primary Profile Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Link
          href="/account/wishlist"
          className="px-4 py-4 sm:p-5 bg-sandstone-card border border-antique-gold/50 rounded-lg hover:border-kanjeevaram-maroon hover:bg-parchment-hover/50 transition flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-3.5 sm:gap-2"
        >
          <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-2">
            <Heart className="w-5 h-5 text-kanjeevaram-maroon shrink-0" />
            <div>
              <span className="font-serif text-lg sm:text-xl font-bold text-charcoal-ink block leading-tight">
                My Wishlist
              </span>
              <span className="block text-xs text-muted-bronze mt-0.5">
                Saved sarees &amp; weaves
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-bronze sm:hidden shrink-0" />
        </Link>

        <Link
          href="/account/orders"
          className="px-4 py-4 sm:p-5 bg-sandstone-card border border-antique-gold/50 rounded-lg hover:border-kanjeevaram-maroon hover:bg-parchment-hover/50 transition flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-3.5 sm:gap-2"
        >
          <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-2">
            <Package className="w-5 h-5 text-kanjeevaram-maroon shrink-0" />
            <div>
              <span className="font-serif text-lg sm:text-xl font-bold text-charcoal-ink block leading-tight">
                My Orders
              </span>
              <span className="block text-xs text-muted-bronze mt-0.5">
                Track shipments &amp; invoices
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-bronze sm:hidden shrink-0" />
        </Link>

        <Link
          href="/account/calls"
          className="px-4 py-4 sm:p-5 bg-sandstone-card border border-antique-gold/50 rounded-lg hover:border-kanjeevaram-maroon hover:bg-parchment-hover/50 transition flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-3.5 sm:gap-2"
        >
          <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-2">
            <PhoneCall className="w-5 h-5 text-kanjeevaram-maroon shrink-0" />
            <div>
              <span className="font-serif text-lg sm:text-xl font-bold text-charcoal-ink block leading-tight">
                Atelier Live &amp; Call Logs
              </span>
              <span className="block text-xs text-muted-bronze mt-0.5">
                Scheduled video &amp; chat sessions
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-bronze sm:hidden shrink-0" />
        </Link>

        <Link
          href="/account/addresses"
          className="px-4 py-4 sm:p-5 bg-sandstone-card border border-antique-gold/50 rounded-lg hover:border-kanjeevaram-maroon hover:bg-parchment-hover/50 transition flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-3.5 sm:gap-2"
        >
          <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-2">
            <MapPin className="w-5 h-5 text-kanjeevaram-maroon shrink-0" />
            <div>
              <span className="font-serif text-lg sm:text-xl font-bold text-charcoal-ink block leading-tight">
                Saved Addresses
              </span>
              <span className="block text-xs text-muted-bronze mt-0.5">
                Add, edit &amp; manage delivery
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-bronze sm:hidden shrink-0" />
        </Link>

        <button
          onClick={handleLogout}
          className="text-left px-4 py-4 sm:p-5 bg-error/10 border border-error/40 rounded-lg hover:bg-error hover:border-error transition flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-3.5 sm:gap-2 group"
        >
          <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-2">
            <LogOut className="w-5 h-5 text-error group-hover:text-on-error transition shrink-0" />
            <div>
              <span className="font-serif text-lg sm:text-xl font-bold text-error group-hover:text-on-error transition block leading-tight">
                Logout
              </span>
              <span className="block text-xs text-error/80 group-hover:text-on-error/85 mt-0.5 transition">
                Sign out of your account
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-error/70 group-hover:text-on-error sm:hidden shrink-0" />
        </button>
      </div>
    </div>
  );
}
