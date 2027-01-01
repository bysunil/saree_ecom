"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Package,
  PhoneCall,
  MapPin,
  Heart,
  LogOut,
  User as UserIcon,
  ChevronRight,
  Download,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { apiFetch } from "@/lib/api";

export default function AccountProfilePage() {
  const router = useRouter();
  const { user, loadingUser, logout, refreshUser } = useStore();
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [privacyMessage, setPrivacyMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!loadingUser && !user) {
      router.push("/login?next=/account");
    }
  }, [loadingUser, user, router]);

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const handleLogoutAllDevices = async () => {
    setPrivacyBusy(true);
    setPrivacyMessage(null);
    try {
      await apiFetch("/auth/logout-all", { method: "POST" });
      await logout();
      router.push("/login");
    } catch (err: unknown) {
      setPrivacyMessage(err instanceof Error ? err.message : "Could not sign out all devices.");
      setPrivacyBusy(false);
    }
  };

  const handleExportData = async () => {
    setPrivacyBusy(true);
    setPrivacyMessage(null);
    try {
      const data = await apiFetch<Record<string, unknown>>("/auth/privacy/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "kalyani-heritage-my-data.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setPrivacyMessage("Your personal data export has been downloaded.");
    } catch (err: unknown) {
      setPrivacyMessage(err instanceof Error ? err.message : "Could not export data.");
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleToggleMarketing = async (nextOptIn: boolean) => {
    setPrivacyBusy(true);
    setPrivacyMessage(null);
    try {
      await apiFetch("/auth/privacy/preferences", {
        method: "PATCH",
        body: JSON.stringify({ marketing_opt_in: nextOptIn }),
      });
      await refreshUser();
      setPrivacyMessage(
        nextOptIn
          ? "Marketing email updates enabled."
          : "You have been unsubscribed from promotional emails."
      );
    } catch (err: unknown) {
      setPrivacyMessage(err instanceof Error ? err.message : "Could not update preference.");
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleRequestDeletion = async () => {
    setPrivacyBusy(true);
    setPrivacyMessage(null);
    try {
      const res = await apiFetch<{ message: string }>("/auth/privacy/delete-request", {
        method: "POST",
        body: JSON.stringify({ reason: "Requested by user from Account Profile" }),
      });
      await refreshUser();
      setConfirmDelete(false);
      setPrivacyMessage(res.message);
    } catch (err: unknown) {
      setPrivacyMessage(err instanceof Error ? err.message : "Could not submit deletion request.");
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleCancelDeletion = async () => {
    setPrivacyBusy(true);
    setPrivacyMessage(null);
    try {
      const res = await apiFetch<{ message: string }>("/auth/privacy/delete-request", {
        method: "DELETE",
      });
      await refreshUser();
      setPrivacyMessage(res.message);
    } catch (err: unknown) {
      setPrivacyMessage(err instanceof Error ? err.message : "Could not cancel request.");
    } finally {
      setPrivacyBusy(false);
    }
  };

  if (loadingUser || !user) {
    return <div className="max-w-3xl mx-auto p-12 text-center text-sm">Loading profile...</div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      {/* Profile Header */}
      <div className="pb-6 border-b border-outline-subtle flex items-center gap-4">
        <div className="w-14 h-14 rounded-full bg-kanjeevaram-maroon text-gold-shimmer flex items-center justify-center shrink-0">
          <UserIcon className="w-6 h-6" />
        </div>
        <div>
          <h1 className="font-serif text-3xl font-bold text-kanjeevaram-maroon">{user.full_name}</h1>
          <p className="text-xs text-muted-bronze mt-0.5">
            {user.email} &bull; {user.phone}
          </p>
        </div>
      </div>

      {/* Primary Profile Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Link
          href="/account/wishlist"
          className="t-press group px-4 py-4 sm:p-5 bg-sandstone-card border border-outline-subtle rounded-lg hover:bg-parchment-hover hover:border-kanjeevaram-maroon/60 hover:shadow-md transition flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-3.5 sm:gap-2"
        >
          <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-2">
            <Heart className="ico-heart w-5 h-5 text-kanjeevaram-maroon shrink-0" />
            <div>
              <span className="font-serif text-lg sm:text-xl font-bold text-charcoal-ink group-hover:text-kanjeevaram-maroon transition block leading-tight">
                My Wishlist
              </span>
              <span className="block text-xs text-muted-bronze mt-0.5">
                Saved sarees
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-bronze group-hover:text-kanjeevaram-maroon transition sm:hidden shrink-0" />
        </Link>

        <Link
          href="/account/orders"
          className="t-press group px-4 py-4 sm:p-5 bg-sandstone-card border border-outline-subtle rounded-lg hover:bg-parchment-hover hover:border-kanjeevaram-maroon/60 hover:shadow-md transition flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-3.5 sm:gap-2"
        >
          <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-2">
            <Package className="ico-bag w-5 h-5 text-kanjeevaram-maroon shrink-0" />
            <div>
              <span className="font-serif text-lg sm:text-xl font-bold text-charcoal-ink group-hover:text-kanjeevaram-maroon transition block leading-tight">
                My Orders
              </span>
              <span className="block text-xs text-muted-bronze mt-0.5">
                Track shipments &amp; invoices
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-bronze group-hover:text-kanjeevaram-maroon transition sm:hidden shrink-0" />
        </Link>

        <Link
          href="/account/calls"
          className="t-press group px-4 py-4 sm:p-5 bg-sandstone-card border border-outline-subtle rounded-lg hover:bg-parchment-hover hover:border-kanjeevaram-maroon/60 hover:shadow-md transition flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-3.5 sm:gap-2"
        >
          <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-2">
            <PhoneCall className="ico-chat w-5 h-5 text-kanjeevaram-maroon shrink-0" />
            <div>
              <span className="font-serif text-lg sm:text-xl font-bold text-charcoal-ink group-hover:text-kanjeevaram-maroon transition block leading-tight">
                Live Chat &amp; Calls
              </span>
              <span className="block text-xs text-muted-bronze mt-0.5">
                Video &amp; chat sessions
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-bronze group-hover:text-kanjeevaram-maroon transition sm:hidden shrink-0" />
        </Link>

        <Link
          href="/account/addresses"
          className="t-press group px-4 py-4 sm:p-5 bg-sandstone-card border border-outline-subtle rounded-lg hover:bg-parchment-hover hover:border-kanjeevaram-maroon/60 hover:shadow-md transition flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-3.5 sm:gap-2"
        >
          <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-2">
            <MapPin className="ico-pin w-5 h-5 text-kanjeevaram-maroon shrink-0" />
            <div>
              <span className="font-serif text-lg sm:text-xl font-bold text-charcoal-ink group-hover:text-kanjeevaram-maroon transition block leading-tight">
                Saved Addresses
              </span>
              <span className="block text-xs text-muted-bronze mt-0.5">
                Manage delivery addresses
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-bronze group-hover:text-kanjeevaram-maroon transition sm:hidden shrink-0" />
        </Link>

        <button
          onClick={handleLogout}
          className="t-press text-left px-4 py-4 sm:p-5 bg-error/10 rounded-lg hover:bg-error flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-3.5 sm:gap-2 group"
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

      {/* Privacy & Data Rights */}
      <section className="bg-sandstone-card rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-kanjeevaram-maroon">
          <ShieldCheck className="w-5 h-5" />
          <h2 className="font-serif text-2xl font-bold">Privacy &amp; Your Data</h2>
        </div>

        <label className="flex items-start justify-between gap-4 py-3 border-y border-outline-subtle text-xs cursor-pointer">
          <div>
            <span className="font-semibold block text-charcoal-ink">
              Promotional &amp; New Release Emails
            </span>
            <span className="text-muted-bronze">
              Optional. Transactional order and dispatch alerts are sent separately.
            </span>
          </div>
          <input
            type="checkbox"
            disabled={privacyBusy}
            checked={Boolean(user.marketing_opt_in)}
            onChange={(e) => handleToggleMarketing(e.target.checked)}
            className="mt-1 accent-kanjeevaram-maroon"
          />
        </label>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={privacyBusy}
            onClick={handleExportData}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-kanjeevaram-maroon text-kanjeevaram-maroon text-xs font-semibold hover:bg-kanjeevaram-maroon hover:text-ivory-silk disabled:opacity-60 transition"
          >
            <Download className="ico-download w-4 h-4" />
            Download My Data (JSON)
          </button>

          <button
            type="button"
            disabled={privacyBusy}
            onClick={handleLogoutAllDevices}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-antique-gold bg-ivory-silk text-charcoal-ink text-xs font-semibold hover:bg-parchment-hover hover:border-kanjeevaram-maroon/60 hover:shadow-sm disabled:opacity-60 transition"
          >
            <LogOut className="w-4 h-4" />
            Sign Out All Devices
          </button>

          {user.deletion_requested_at ? (
            <button
              type="button"
              disabled={privacyBusy}
              onClick={handleCancelDeletion}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-antique-gold bg-ivory-silk text-charcoal-ink text-xs font-semibold hover:bg-parchment-hover hover:border-kanjeevaram-maroon/60 hover:shadow-sm disabled:opacity-60 transition"
            >
              Withdraw Deletion Request
            </button>
          ) : confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={privacyBusy}
                onClick={handleRequestDeletion}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-error text-on-error text-xs font-semibold hover:opacity-90 disabled:opacity-60 transition"
              >
                <Trash2 className="ico-trash w-4 h-4" />
                Confirm Account Deletion
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-2 text-xs text-muted-bronze underline"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={privacyBusy}
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-error/50 text-error text-xs font-semibold hover:bg-error/10 disabled:opacity-60 transition"
            >
              <Trash2 className="ico-trash w-4 h-4" />
              Request Account Deletion
            </button>
          )}
        </div>

        {privacyMessage && (
          <p role="status" className="text-xs text-kanjeevaram-maroon font-medium">
            {privacyMessage}
          </p>
        )}

        <p className="text-[11px] text-muted-bronze">
          Learn more in our{" "}
          <Link href="/legal/privacy" className="text-kanjeevaram-maroon underline">
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/legal/sub-processors" className="text-kanjeevaram-maroon underline">
            Sub-Processor List
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
