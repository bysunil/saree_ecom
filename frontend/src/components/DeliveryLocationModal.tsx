"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, X, CheckCircle2, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useStore } from "@/context/StoreContext";

interface SavedAddress {
  id: string;
  full_name: string;
  line1: string;
  city: string;
  state_code: string;
  pincode: string;
  is_default?: boolean;
}

interface DeliveryLocationModalProps {
  open: boolean;
  onClose: () => void;
}

export function DeliveryLocationModal({ open, onClose }: DeliveryLocationModalProps) {
  const { user, deliveryLocation, setDeliveryLocation } = useStore();
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loading, setLoading] = useState(false);
  const [pinInput, setPinInput] = useState(deliveryLocation?.pincode || "");
  const [pinError, setPinError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPinInput(deliveryLocation?.pincode || "");
    setPinError(null);
    if (!user) {
      setAddresses([]);
      return;
    }
    setLoading(true);
    apiFetch<SavedAddress[]>("/addresses")
      .then(setAddresses)
      .catch(() => setAddresses([]))
      .finally(() => setLoading(false));
  }, [open, user, deliveryLocation?.pincode]);

  if (!open) return null;

  const selectSaved = (addr: SavedAddress) => {
    setDeliveryLocation({
      addressId: addr.id,
      city: addr.city,
      stateCode: addr.state_code,
      pincode: addr.pincode,
      label: addr.full_name,
    });
    onClose();
  };

  const applyPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.replace(/\D/g, "").slice(0, 6);
    if (clean.length !== 6) {
      setPinError("Please enter a valid 6-digit Indian pincode.");
      return;
    }
    setChecking(true);
    setPinError(null);
    try {
      const res = await apiFetch<{
        serviceable: boolean;
        city: string | null;
        state_code: string | null;
        message: string;
      }>(`/delivery/check?pincode=${encodeURIComponent(clean)}`);
      setDeliveryLocation({
        addressId: null,
        city: res.city || undefined,
        stateCode: res.state_code || undefined,
        pincode: clean,
      });
      if (!res.serviceable) {
        setPinError(res.message);
        return;
      }
      onClose();
    } catch {
      setDeliveryLocation({ addressId: null, pincode: clean });
      onClose();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose your delivery location"
      style={{ marginTop: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-[90] bg-charcoal-ink/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-sandstone-card border border-outline-subtle rounded-xl max-w-md w-full max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-outline-subtle pb-2.5">
          <div>
            <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
              Choose Delivery Location
            </h2>
            <p className="text-[11px] text-muted-bronze">
              Used to show delivery estimates across products &amp; checkout
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location modal"
            className="h-8 w-8 flex items-center justify-center rounded-full hover:bg-ivory-silk text-charcoal-ink transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Saved Addresses */}
        {user ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-kanjeevaram-maroon">Saved Addresses</p>
              <Link
                href="/account/addresses"
                onClick={onClose}
                className="text-[11px] font-medium text-kanjeevaram-maroon underline"
              >
                Manage
              </Link>
            </div>
            {loading ? (
              <p className="text-xs text-muted-bronze flex items-center gap-1.5 py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading addresses...
              </p>
            ) : addresses.length === 0 ? (
              <p className="text-xs text-muted-bronze py-1">
                No saved addresses yet. Enter a pincode below or{" "}
                <Link href="/account/addresses" onClick={onClose} className="underline text-kanjeevaram-maroon">
                  add one
                </Link>
                .
              </p>
            ) : (
              <div className="space-y-2">
                {addresses.map((addr) => {
                  const isActive =
                    deliveryLocation?.addressId === addr.id ||
                    (!deliveryLocation?.addressId && deliveryLocation?.pincode === addr.pincode);
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => selectSaved(addr)}
                      className={`w-full text-left p-3 rounded-lg border text-xs transition flex items-start justify-between gap-2 ${
                        isActive
                          ? "bg-ivory-silk border-kanjeevaram-maroon ring-1 ring-kanjeevaram-maroon/20"
                          : "bg-ivory-silk/70 border-outline-subtle hover:border-kanjeevaram-maroon/60"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-kanjeevaram-maroon">
                          {addr.full_name}
                          {addr.is_default && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-antique-gold/20 text-[10px] font-medium">
                              Default
                            </span>
                          )}
                        </p>
                        <p className="text-charcoal-ink truncate mt-0.5">{addr.line1}</p>
                        <p className="text-muted-bronze mt-0.5">
                          {addr.city}, {addr.state_code} —{" "}
                          <span className="tabular-nums font-medium">{addr.pincode}</span>
                        </p>
                      </div>
                      {isActive && (
                        <CheckCircle2 className="w-4 h-4 text-kanjeevaram-maroon shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="p-3 rounded-lg border border-outline-subtle bg-ivory-silk text-xs flex items-center justify-between gap-2">
            <span className="text-muted-bronze">Sign in to pick from saved addresses</span>
            <Link
              href="/login"
              onClick={onClose}
              className="px-3 py-1.5 rounded bg-kanjeevaram-maroon text-ivory-silk font-semibold hover:bg-deep-maroon transition shrink-0"
            >
              Sign In
            </Link>
          </div>
        )}

        {/* Or enter pincode */}
        <form onSubmit={applyPincode} className="space-y-2 pt-3 border-t border-outline-subtle/70">
          <label className="block text-xs font-semibold text-kanjeevaram-maroon">
            Or Enter an Indian Pincode
          </label>
          <div className="flex gap-2">
            <div className="flex-1 min-w-0 flex items-center gap-1.5 bg-ivory-silk border border-outline-strong rounded px-2.5 focus-within:border-kanjeevaram-maroon focus-within:ring-2 focus-within:ring-kanjeevaram-maroon/20">
              <MapPin className="w-3.5 h-3.5 text-muted-bronze shrink-0" />
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6-digit pincode"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value.replace(/\D/g, "").slice(0, 6));
                  if (pinError) setPinError(null);
                }}
                className="w-full min-w-0 py-2 text-xs bg-transparent outline-none tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={checking}
              className="px-4 py-2 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon transition disabled:opacity-50 shrink-0"
            >
              {checking ? "..." : "Apply"}
            </button>
          </div>
          {pinError && <p className="text-[11px] text-error font-medium">{pinError}</p>}
        </form>
      </div>
    </div>
  );
}
