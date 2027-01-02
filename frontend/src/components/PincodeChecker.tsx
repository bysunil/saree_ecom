"use client";

import { useEffect, useState } from "react";
import { MapPin, CheckCircle2, XCircle, Loader2, Truck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useStore } from "@/context/StoreContext";
import { DeliveryLocationModal } from "@/components/DeliveryLocationModal";

export interface PincodeCheckResult {
  pincode: string;
  serviceable: boolean;
  cod_available: boolean;
  prepaid_available: boolean;
  city: string | null;
  state_code: string | null;
  estimated_days: string | null;
  estimated_delivery_date: string | null;
  message: string;
}

interface PincodeCheckerProps {
  initialPincode?: string;
  autoCheck?: boolean;
  label?: string;
  compact?: boolean;
  className?: string;
  allowAddressPicker?: boolean;
}

export function PincodeChecker({
  initialPincode = "",
  autoCheck = false,
  label = "Check Delivery Availability",
  compact = false,
  className = "",
  allowAddressPicker = false,
}: PincodeCheckerProps) {
  const { setDeliveryLocation } = useStore();
  const [pin, setPin] = useState(initialPincode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PincodeCheckResult | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const checkPin = async (value: string, userInitiated = false) => {
    const clean = value.replace(/\D/g, "").slice(0, 6);
    setPin(clean);
    if (clean.length !== 6) {
      setResult({
        pincode: clean,
        serviceable: false,
        cod_available: false,
        prepaid_available: false,
        city: null,
        state_code: null,
        estimated_days: null,
        estimated_delivery_date: null,
        message: "Please enter a valid 6-digit pincode.",
      });
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<PincodeCheckResult>(
        `/delivery/check?pincode=${encodeURIComponent(clean)}`
      );
      setResult(res);
      if (allowAddressPicker && userInitiated) {
        setDeliveryLocation({
          addressId: null,
          city: res.city || undefined,
          stateCode: res.state_code || undefined,
          pincode: clean,
        });
      }
    } catch {
      setResult({
        pincode: clean,
        serviceable: false,
        cod_available: false,
        prepaid_available: false,
        city: null,
        state_code: null,
        estimated_days: null,
        estimated_delivery_date: null,
        message: "Unable to check pincode right now. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!initialPincode) return;
    const clean = initialPincode.replace(/\D/g, "").slice(0, 6);
    setPin(clean);
    if (autoCheck && clean.length === 6) {
      checkPin(clean);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPincode, autoCheck]);

  return (
    <div
      className={`${
        compact
          ? "space-y-2"
          : "p-3.5 bg-sandstone-card border border-outline-subtle rounded-lg space-y-2"
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-kanjeevaram-maroon min-w-0 truncate">
          <Truck className="w-3.5 h-3.5 text-antique-gold shrink-0" />
          <span className="truncate">{label}</span>
        </div>
        {allowAddressPicker && (
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="px-2.5 py-1 rounded border border-kanjeevaram-maroon text-kanjeevaram-maroon text-[11px] font-semibold hover:bg-parchment-hover transition shrink-0"
          >
            {pin ? "Change" : "Select Address"}
          </button>
        )}
      </div>

      {(!allowAddressPicker || !pin) && (
        <div className="flex gap-2 min-w-0">
          <div className="flex-1 min-w-0 flex items-center gap-1.5 bg-ivory-silk border border-outline-strong rounded px-2.5 focus-within:border-kanjeevaram-maroon focus-within:ring-2 focus-within:ring-kanjeevaram-maroon/20">
            <MapPin className="w-3.5 h-3.5 text-muted-bronze shrink-0" />
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="Enter 6-digit pincode"
              value={pin}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                setPin(digits);
                if (result) setResult(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  checkPin(pin, true);
                }
              }}
              className="w-full min-w-0 py-2 text-xs bg-transparent outline-none tabular-nums"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => checkPin(pin, true)}
            className="px-3.5 py-2 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-medium hover:bg-deep-maroon transition disabled:opacity-50 shrink-0 inline-flex items-center gap-1.5"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            {loading ? "Checking" : "Check"}
          </button>
        </div>
      )}

      {result && (
        <div
          className={`flex items-start gap-2 px-2.5 py-2 rounded border text-[11px] leading-snug ${
            result.serviceable
              ? "bg-success/10 border-success/35 text-success"
              : "bg-error/10 border-error/35 text-error"
          }`}
        >
          {result.serviceable ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium">{result.message}</p>
            {result.serviceable && (
              <p className="text-[10px] opacity-90">
                {result.estimated_delivery_date
                  ? `Est. delivery by ${result.estimated_delivery_date}`
                  : ""}
                {result.estimated_delivery_date ? " • " : ""}
                {result.cod_available ? "COD & Prepaid available" : "Prepaid only"}
              </p>
            )}
          </div>
        </div>
      )}
      {allowAddressPicker && (
        <DeliveryLocationModal open={pickerOpen} onClose={() => setPickerOpen(false)} />
      )}
    </div>
  );
}
